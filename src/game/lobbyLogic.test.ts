import test from 'node:test';
import assert from 'node:assert/strict';
import {
  areAllPlayersLoaded,
  buildInviteUrl,
  canHostStartLobby,
  canJoinTeam,
  connectionLabelFa,
  countTeamPlayers,
  DEFAULT_LOBBY_SETTINGS,
  generateLobbyCode,
  isLobbyFull,
  mapRtdbErrorFa,
  normalizeLobbyCode,
  parseLobbyCodeFromUrl,
  pickBalancedTeam,
  QUICK_CHAT_PRESETS,
  sanitizeQuickChatText,
  selectNextHostUid,
} from './lobbyLogic';
import { LobbyData, LobbyPlayer } from './onlineTypes';

function makePlayer(overrides: Partial<LobbyPlayer> & { uid: string; team: 'blue' | 'red'; joinedAt: number }): LobbyPlayer {
  return {
    name: overrides.uid,
    photoURL: null,
    ready: false,
    loaded: false,
    lastSeen: Date.now(),
    characterId: 'char_classic',
    equippedWeaponId: 'awp',
    equippedSkinId: null,
    equippedKnifeId: 'knife_tactical',
    pingMs: 0,
    connectionType: 'webrtc',
    ...overrides,
  };
}

test('lobby codes generate 6 digits and normalize Persian/Arabic digits', () => {
  for (let i = 0; i < 20; i++) {
    const c = generateLobbyCode();
    assert.match(c, /^\d{6}$/);
  }
  assert.equal(normalizeLobbyCode('۱۲۳۴۵۶'), '123456');
  assert.equal(normalizeLobbyCode('  98-76-54 '), '987654');
  assert.equal(normalizeLobbyCode('١٢٣٤٥٦'), '123456');
  assert.equal(normalizeLobbyCode('12345'), null);
  assert.equal(normalizeLobbyCode('abcdef'), null);
});

test('invite URL builder and parser round-trip 6-digit lobby code', () => {
  const url = buildInviteUrl('482913', 'https://atashekoshtar.web.app/');
  assert.ok(url.includes('lobby=482913'));
  assert.equal(parseLobbyCodeFromUrl(url), '482913');
  assert.equal(parseLobbyCodeFromUrl('https://atashekoshtar.web.app/?lobby=invalid'), null);
  assert.equal(parseLobbyCodeFromUrl('https://atashekoshtar.web.app/'), null);
});

test('team balancing and 5-per-team / 10-total caps are enforced', () => {
  const players: Record<string, LobbyPlayer> = {};
  for (let i = 0; i < 5; i++) {
    players[`b${i}`] = makePlayer({ uid: `b${i}`, team: 'blue', joinedAt: i });
  }
  assert.equal(countTeamPlayers(players, 'blue'), 5);
  assert.equal(canJoinTeam(players, 'blue', 'newcomer'), false);
  assert.equal(canJoinTeam(players, 'red', 'newcomer'), true);
  assert.equal(pickBalancedTeam(players), 'red');
  assert.equal(isLobbyFull(players), false);

  for (let i = 0; i < 5; i++) {
    players[`r${i}`] = makePlayer({ uid: `r${i}`, team: 'red', joinedAt: 10 + i });
  }
  assert.equal(countTeamPlayers(players, 'red'), 5);
  assert.equal(isLobbyFull(players), true);
  assert.equal(pickBalancedTeam(players), null);
});

test('only host can start when all other players are ready, and all must load', () => {
  const players: Record<string, LobbyPlayer> = {
    h: makePlayer({ uid: 'h', team: 'blue', joinedAt: 1, ready: true, loaded: true }),
    p2: makePlayer({ uid: 'p2', team: 'red', joinedAt: 2, ready: false, loaded: false }),
  };
  const lobby: LobbyData = {
    code: '123456',
    hostUid: 'h',
    status: 'lobby',
    createdAt: 1,
    countdownEndsAt: null,
    settings: { ...DEFAULT_LOBBY_SETTINGS },
    players,
  };

  assert.equal(canHostStartLobby(lobby, 'p2').ok, false);
  assert.equal(canHostStartLobby(lobby, 'h').ok, false);
  assert.equal(areAllPlayersLoaded(players), false);

  players.p2.ready = true;
  assert.equal(canHostStartLobby(lobby, 'h').ok, true);

  players.p2.loaded = true;
  assert.equal(areAllPlayersLoaded(players), true);
});

test('host migration selects earliest remaining player', () => {
  const players: Record<string, LobbyPlayer> = {
    host: makePlayer({ uid: 'host', team: 'blue', joinedAt: 100 }),
    late: makePlayer({ uid: 'late', team: 'red', joinedAt: 300 }),
    next: makePlayer({ uid: 'next', team: 'blue', joinedAt: 200 }),
  };
  assert.equal(selectNextHostUid(players, 'host'), 'next');
  assert.equal(selectNextHostUid({ host: players.host }, 'host'), null);
});

test('quick chat presets, sanitization, labels, and Persian error messages work', () => {
  assert.ok(QUICK_CHAT_PRESETS.length >= 6);
  assert.equal(sanitizeQuickChatText('  سلام   همگی  '), 'سلام همگی');
  assert.equal(sanitizeQuickChatText('a'.repeat(200)).length, 120);
  assert.equal(connectionLabelFa('webrtc'), 'P2P');
  assert.equal(connectionLabelFa('relay'), 'Relay');
  assert.ok(mapRtdbErrorFa(new Error('LOBBY_FULL')).includes('تکمیل'));
  assert.ok(mapRtdbErrorFa(new Error('LOBBY_NOT_FOUND')).includes('پیدا نشد'));
  assert.ok(mapRtdbErrorFa(new Error('LOBBY_KICKED')).includes('اخراج'));
  assert.ok(mapRtdbErrorFa(new Error('PERMISSION_DENIED')).includes('Realtime Database'));
});
