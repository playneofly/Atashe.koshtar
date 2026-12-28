import { BotDifficulty, MapId, RoundEndSummary, TeamId } from './types';

export type LobbyStatus = 'lobby' | 'countdown' | 'loading' | 'playing' | 'ended';
export type ConnectionType = 'host' | 'webrtc' | 'relay' | 'connecting';

export interface LobbySettings {
  mapId: MapId;
  roundsToWin: number;
  fillBots: boolean;
  botDifficulty: BotDifficulty;
  friendlyFire: boolean;
}

export interface LobbyPlayer {
  uid: string;
  name: string;
  photoURL: string | null;
  team: TeamId;
  ready: boolean;
  loaded: boolean;
  joinedAt: number;
  lastSeen: number;
  characterId: string;
  equippedWeaponId: string;
  equippedSkinId: string | null;
  equippedKnifeId: string;
  pingMs: number;
  connectionType: ConnectionType;
}

export interface LobbyChatMessage {
  id: string;
  uid: string;
  name: string;
  team: TeamId;
  text: string;
  ts: number;
}

export interface LobbyData {
  code: string;
  hostUid: string;
  status: LobbyStatus;
  createdAt: number;
  countdownEndsAt: number | null;
  settings: LobbySettings;
  players: Record<string, LobbyPlayer>;
  kicked?: Record<string, boolean>;
  chat?: Record<string, Omit<LobbyChatMessage, 'id'>>;
}

export interface ClientInputFrame {
  seq: number;
  dt: number;
  moveX: number;
  moveY: number;
  yaw: number;
  pitch: number;
  jump: boolean;
  crouch: boolean;
  sprint: boolean;
  defuse: boolean;
  slot: number;
  reloading: boolean;
  shooting: boolean;
  ts: number;
}

export interface ClientFireAction {
  seq: number;
  ox: number;
  oy: number;
  oz: number;
  dx: number;
  dy: number;
  dz: number;
  weaponId: string;
  ts: number;
}

export interface ClientMeleeAction {
  ox: number;
  oy: number;
  oz: number;
  dx: number;
  dy: number;
  dz: number;
  ts: number;
}

export interface ClientGrenadeAction {
  kind: 'he' | 'flash' | 'smoke' | 'molotov';
  ox: number;
  oy: number;
  oz: number;
  dx: number;
  dy: number;
  dz: number;
  ts: number;
}

export interface NetPlayerAuthState {
  uid: string;
  name: string;
  team: TeamId;
  characterId: string;
  skinId: string | null;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  hp: number;
  armor: number;
  hasHelmet: boolean;
  hasDefuseKit: boolean;
  hasTaser: boolean;
  money: number;
  alive: boolean;
  crouching: boolean;
  grounded: boolean;
  shooting: boolean;
  activeSlot: number;
  primaryId: string | null;
  pistolId: string;
  weaponId: string;
  grenadeCount: number;
  kills: number;
  deaths: number;
  headshots: number;
  ackSeq: number;
}

export interface NetBotAuthState {
  id: string;
  nameFa: string;
  team: TeamId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  hp: number;
  armor: number;
  hasHelmet: boolean;
  hasDefuseKit: boolean;
  money: number;
  alive: boolean;
  crouching: boolean;
  weaponId: string;
  shooting: boolean;
  carryingBomb: boolean;
  kills: number;
  deaths: number;
  headshots: number;
}

export interface OnlineAuthoritativeSnapshot {
  seq: number;
  hostUid: string;
  roundNumber: number;
  phase: 'buy' | 'live' | 'round_end';
  phaseTimer: number;
  blueRounds: number;
  redRounds: number;
  blueLossStreak: number;
  redLossStreak: number;
  bomberTeam: TeamId;
  bombPlanted: boolean;
  plantedSiteId: 'A' | 'B' | null;
  bombTimer: number;
  bombDropped: boolean;
  bombX: number;
  bombY: number;
  bombZ: number;
  bombCarrierId: string | null;
  plantProgress: number;
  defuseProgress: number;
  bannerText: string | null;
  bannerWin: boolean | null;
  roundEndSummary?: RoundEndSummary | null;
  players: NetPlayerAuthState[];
  bots: NetBotAuthState[];
  ts: number;
}

/**
 * Compact delta snapshot sent from the host at 20Hz (WebRTC) / 10Hz (RTDB relay).
 * Full keyframes carry all players & bots; deltas carry only changed fields.
 */
export interface OnlineDeltaSnapshot {
  seq: number;
  baseSeq: number;
  full: boolean;
  hostUid: string;
  ts: number;
  roundNumber?: number;
  phase?: 'buy' | 'live' | 'round_end';
  phaseTimer?: number;
  blueRounds?: number;
  redRounds?: number;
  blueLossStreak?: number;
  redLossStreak?: number;
  bomberTeam?: TeamId;
  bombPlanted?: boolean;
  plantedSiteId?: 'A' | 'B' | null;
  bombTimer?: number;
  bombDropped?: boolean;
  bombX?: number;
  bombY?: number;
  bombZ?: number;
  bombCarrierId?: string | null;
  plantProgress?: number;
  defuseProgress?: number;
  bannerText?: string | null;
  bannerWin?: boolean | null;
  roundEndSummary?: RoundEndSummary | null;
  players?: (Partial<NetPlayerAuthState> & { uid: string })[];
  removedPlayerUids?: string[];
  bots?: (Partial<NetBotAuthState> & { id: string })[];
}

export interface NetShotEvent {
  fromUid: string;
  ox: number;
  oy: number;
  oz: number;
  ex: number;
  ey: number;
  ez: number;
  weaponId: string;
  skinId?: string | null;
  nx?: number;
  ny?: number;
  nz?: number;
  hitKind: 'none' | 'world' | 'body' | 'head';
  hitTargetUid?: string;
  damage?: number;
  killed?: boolean;
  ts: number;
}

export interface NetKillFeedEvent {
  killer: string;
  victim: string;
  killerUid?: string;
  victimUid?: string;
  weaponNameFa: string;
  weaponSubType: string;
  headshot: boolean;
  ts: number;
}

export interface NetBuyResultEvent {
  targetUid: string;
  itemId: string;
  ok: boolean;
  reasonFa?: string;
  money: number;
  primaryId: string | null;
  pistolId: string;
  armor: number;
  hasHelmet: boolean;
  hasDefuseKit: boolean;
  hasTaser: boolean;
  grenadeCount: number;
  ts: number;
}

export interface NetAudioEvent {
  kind: 'round_start' | 'round_end' | 'bomb_planted' | 'bomb_defused' | 'bomb_exploded' | 'hit' | 'hurt';
  targetUid?: string;
  headshot?: boolean;
  killed?: boolean;
  won?: boolean;
  damage?: number;
  siteId?: 'A' | 'B';
  roundEndSummary?: RoundEndSummary;
  ts: number;
}

export type NetPacket =
  | { kind: 'ping'; from: string; ts: number }
  | { kind: 'pong'; from: string; echoTs: number; ts: number }
  | { kind: 'input'; from: string; input: ClientInputFrame }
  | { kind: 'fire'; from: string; action: ClientFireAction }
  | { kind: 'melee'; from: string; action: ClientMeleeAction }
  | { kind: 'grenade'; from: string; action: ClientGrenadeAction }
  | { kind: 'buy_req'; from: string; itemId: string; ts: number }
  | { kind: 'skip_buy_req'; from: string; ts: number }
  | { kind: 'delta_snapshot'; from: string; delta: OnlineDeltaSnapshot }
  | { kind: 'req_keyframe'; from: string; ts: number }
  | { kind: 'shot_fx'; from: string; event: NetShotEvent }
  | { kind: 'kill_event'; from: string; event: NetKillFeedEvent }
  | { kind: 'buy_result'; from: string; result: NetBuyResultEvent }
  | { kind: 'audio_event'; from: string; event: NetAudioEvent }
  | { kind: 'loaded'; from: string; ts: number };

export interface NetDebugStats {
  connectionType: ConnectionType;
  pingMs: number;
  snapshotsPerSec: number;
  lastSnapshotBytes: number;
  avgSnapshotBytes: number;
  droppedPackets: number;
  fps: number;
  isHost: boolean;
  lastDeltaFull: boolean;
}

export interface PeerLinkStatus {
  uid: string;
  connectionType: ConnectionType;
  pingMs: number;
}

export const ONLINE_MAX_PLAYERS = 10;
export const ONLINE_MAX_PER_TEAM = 5;
export const ONLINE_COUNTDOWN_SEC = 3;
export const ONLINE_LOADING_TIMEOUT_MS = 12000;
export const WEBRTC_FALLBACK_TIMEOUT_MS = 4500;
export const PLAYER_STALE_MS = 22000;
export const INTERP_DELAY_MS = 100;
export const HOST_SNAPSHOT_HZ_P2P_MS = 50; // 20 Hz
export const HOST_SNAPSHOT_HZ_RELAY_MS = 100; // 10 Hz
export const KEYFRAME_INTERVAL = 20;
