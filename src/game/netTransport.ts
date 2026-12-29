import {
  get,
  limitToLast,
  onChildAdded,
  onDisconnect,
  onValue,
  push,
  query,
  ref,
  remove,
  runTransaction,
  set,
  Unsubscribe,
  update,
} from 'firebase/database';
import { CosmeticSaveState, getEquippedCharacterIdForTeam, getEquippedSkinForTarget } from './cosmetics';
import type { AppAuthUser } from './authHelpers';
import { rtdb } from './firebaseRtdb';
type User = AppAuthUser;
import {
  areAllPlayersLoaded,
  canHostStartLobby,
  canJoinTeam,
  DEFAULT_LOBBY_SETTINGS,
  generateLobbyCode,
  isLobbyFull,
  normalizeLobbyCode,
  pickBalancedTeam,
  sanitizeQuickChatText,
  selectNextHostUid,
} from './lobbyLogic';
import {
  applyDeltaSnapshot,
  buildDeltaSnapshot,
  clampInputFrame,
  compactSnapshot,
} from './netSim';
import {
  ClientFireAction,
  ClientGrenadeAction,
  ClientInputFrame,
  ClientMeleeAction,
  ConnectionType,
  HOST_SNAPSHOT_HZ_P2P_MS,
  HOST_SNAPSHOT_HZ_RELAY_MS,
  KEYFRAME_INTERVAL,
  LobbyChatMessage,
  LobbyData,
  LobbyPlayer,
  LobbySettings,
  LobbyStatus,
  NetAudioEvent,
  NetBuyResultEvent,
  NetDebugStats,
  NetKillFeedEvent,
  NetPacket,
  NetShotEvent,
  ONLINE_COUNTDOWN_SEC,
  ONLINE_LOADING_TIMEOUT_MS,
  OnlineAuthoritativeSnapshot,
  OnlineDeltaSnapshot,
  PLAYER_STALE_MS,
  WEBRTC_FALLBACK_TIMEOUT_MS,
} from './onlineTypes';
import { TeamId } from './types';

interface SignalPayload {
  from: string;
  type: 'offer' | 'answer' | 'ice';
  sdp?: string;
  candidate?: string;
  ts: number;
}

interface PeerLink {
  uid: string;
  pc: RTCPeerConnection;
  fastDc: RTCDataChannel | null;
  reliableDc: RTCDataChannel | null;
  connectionType: ConnectionType;
  pingMs: number;
  fallbackTimer: number | null;
  iceQueue: RTCIceCandidateInit[];
  makingOffer: boolean;
  closed: boolean;
}

export interface NetCallbacks {
  onLobbyChange: (lobby: LobbyData | null) => void;
  onChatMessages: (messages: LobbyChatMessage[]) => void;
  onNotice: (textFa: string, kind: 'info' | 'warn' | 'error') => void;
  onKicked: () => void;
  onHostMigrated: (newHostUid: string, isNowHost: boolean) => void;
  // Host-only callbacks (received from clients)
  onClientInput: (fromUid: string, input: ClientInputFrame) => void;
  onClientFire: (fromUid: string, action: ClientFireAction) => void;
  onClientMelee: (fromUid: string, action: ClientMeleeAction) => void;
  onClientGrenade: (fromUid: string, action: ClientGrenadeAction) => void;
  onClientBuyRequest: (fromUid: string, itemId: string) => void;
  onClientSkipBuyRequest: (fromUid: string) => void;
  // Client callbacks (received from authoritative host)
  onAuthSnapshot: (snapshot: OnlineAuthoritativeSnapshot) => void;
  onShotFx: (event: NetShotEvent) => void;
  onKillEvent: (event: NetKillFeedEvent) => void;
  onBuyResult: (result: NetBuyResultEvent) => void;
  onAudioEvent: (event: NetAudioEvent) => void;
}

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

export class OnlineNetManager {
  private readonly callbacks: NetCallbacks;
  private code: string | null = null;
  private user: User | null = null;
  private cosmetics: CosmeticSaveState | null = null;
  private lobby: LobbyData | null = null;
  private unsubs: Unsubscribe[] = [];
  private roleUnsubs: Unsubscribe[] = [];
  private roleUnsubMode: 'host' | 'client' | null = null;
  private peers = new Map<string, PeerLink>();
  private seenRelayIds = new Set<string>();
  private heartbeatTimer: number | null = null;
  private pingTimer: number | null = null;
  private countdownCheckTimer: number | null = null;
  private loadingTimeoutTimer: number | null = null;
  private lastRelayInputSent = 0;
  private lastRelaySnapshotSent = 0;
  private lastP2pSnapshotSent = 0;
  private lastPresenceWrite = 0;
  private lastReportedHostUid: string | null = null;
  private lastProcessedSeqByClient = new Map<string, number>();
  private lastSentAuthSnapshot: OnlineAuthoritativeSnapshot | null = null;
  private lastRecvAuthSnapshot: OnlineAuthoritativeSnapshot | null = null;
  private snapsSinceKeyframe = 0;
  private forceNextKeyframe = true;
  private lastKeyframeReqSent = 0;
  private joinTimestamp = 0;
  private destroyed = false;

  // Granular lobby state mirrors (prevents root onValue download storm)
  private lobbyHostUid = '';
  private lobbyStatus: LobbyStatus = 'lobby';
  private lobbyCountdownEndsAt: number | null = null;
  private lobbySettings: LobbySettings = { ...DEFAULT_LOBBY_SETTINGS };
  private lobbyPlayers: Record<string, LobbyPlayer> = {};
  private lobbyInitialized = false;

  // Debug telemetry counters
  private snapTimestamps: number[] = [];
  private snapByteSamples: number[] = [];
  private lastSnapshotBytes = 0;
  private droppedPackets = 0;
  private lastDeltaFull = false;

  constructor(callbacks: NetCallbacks) {
    this.callbacks = callbacks;
  }

  public getLobbyCode(): string | null {
    return this.code;
  }

  public getLobby(): LobbyData | null {
    return this.lobby;
  }

  public getMyUid(): string | null {
    return this.user?.uid ?? null;
  }

  public isHost(): boolean {
    return Boolean(this.lobby && this.user && this.lobby.hostUid === this.user.uid);
  }

  public hasRelayPeers(): boolean {
    for (const link of this.peers.values()) {
      if (link.connectionType !== 'webrtc') return true;
    }
    return false;
  }

  public getPreferredSnapshotIntervalMs(): number {
    if (!this.isHost()) return HOST_SNAPSHOT_HZ_P2P_MS;
    if (this.peers.size === 0) return HOST_SNAPSHOT_HZ_P2P_MS;
    for (const link of this.peers.values()) {
      if (link.connectionType === 'webrtc') return HOST_SNAPSHOT_HZ_P2P_MS;
    }
    return HOST_SNAPSHOT_HZ_RELAY_MS;
  }

  public getDebugStats(fps: number): NetDebugStats {
    const now = Date.now();
    // Keep only snapshots in the last 1000ms
    while (this.snapTimestamps.length > 0 && now - this.snapTimestamps[0] > 1000) {
      this.snapTimestamps.shift();
    }
    const avgBytes =
      this.snapByteSamples.length > 0
        ? Math.round(
            this.snapByteSamples.reduce((a, b) => a + b, 0) / this.snapByteSamples.length,
          )
        : 0;
    const summary = this.summarizeMyConnection();
    return {
      connectionType: summary.connectionType,
      pingMs: summary.pingMs,
      snapshotsPerSec: this.snapTimestamps.length,
      lastSnapshotBytes: this.lastSnapshotBytes,
      avgSnapshotBytes: avgBytes,
      droppedPackets: this.droppedPackets,
      fps: Math.round(fps),
      isHost: this.isHost(),
      lastDeltaFull: this.lastDeltaFull,
    };
  }

  public resetDeltaState(): void {
    this.lastSentAuthSnapshot = null;
    this.lastRecvAuthSnapshot = null;
    this.snapsSinceKeyframe = 0;
    this.forceNextKeyframe = true;
    this.snapTimestamps.length = 0;
    this.snapByteSamples.length = 0;
    this.lastSnapshotBytes = 0;
    this.droppedPackets = 0;
  }

  private recordSnapshotMetric(bytes: number, isFull: boolean): void {
    const now = Date.now();
    this.snapTimestamps.push(now);
    if (this.snapTimestamps.length > 60) this.snapTimestamps.shift();
    this.lastSnapshotBytes = bytes;
    this.lastDeltaFull = isFull;
    this.snapByteSamples.push(bytes);
    if (this.snapByteSamples.length > 20) this.snapByteSamples.shift();
  }

  public updateCosmetics(cosmetics: CosmeticSaveState, equippedWeaponId = 'awp'): void {
    this.cosmetics = cosmetics;
    if (!this.code || !this.user) return;
    const eqSkin = getEquippedSkinForTarget(equippedWeaponId, cosmetics);
    const myTeam = this.lobby?.players[this.user.uid]?.team ?? 'blue';
    void update(ref(rtdb, `lobbies/${this.code}/players/${this.user.uid}`), {
      characterId: getEquippedCharacterIdForTeam(cosmetics, myTeam),
      equippedKnifeId: cosmetics.equippedKnifeId,
      equippedWeaponId,
      equippedSkinId: eqSkin?.id ?? null,
    }).catch(() => {});
  }

  public async createLobby(
    user: User,
    cosmetics: CosmeticSaveState,
    initialSettings: Partial<LobbySettings> = {},
  ): Promise<string> {
    await this.leaveLobby();
    this.user = user;
    this.cosmetics = cosmetics;
    this.joinTimestamp = Date.now();
    this.resetDeltaState();

    let chosenCode = generateLobbyCode();
    for (let attempt = 0; attempt < 5; attempt++) {
      const snap = await get(ref(rtdb, `lobbies/${chosenCode}/hostUid`));
      if (!snap.exists()) break;
      chosenCode = generateLobbyCode();
    }

    const now = Date.now();
    const eqSkin = getEquippedSkinForTarget('awp', cosmetics);
    const hostPlayer: LobbyPlayer = {
      uid: user.uid,
      name: (user.displayName || 'بازیکن').slice(0, 40),
      photoURL: user.photoURL ?? null,
      team: 'blue',
      ready: true,
      loaded: false,
      joinedAt: now,
      lastSeen: now,
      characterId: getEquippedCharacterIdForTeam(cosmetics, 'blue'),
      equippedWeaponId: 'awp',
      equippedSkinId: eqSkin?.id ?? null,
      equippedKnifeId: cosmetics.equippedKnifeId,
      pingMs: 0,
      connectionType: 'host',
    };

    const settings: LobbySettings = { ...DEFAULT_LOBBY_SETTINGS, ...initialSettings };
    const lobbyObj: LobbyData = {
      code: chosenCode,
      hostUid: user.uid,
      status: 'lobby',
      createdAt: now,
      countdownEndsAt: null,
      settings,
      players: { [user.uid]: hostPlayer },
    };

    await set(ref(rtdb, `lobbies/${chosenCode}`), lobbyObj);
    this.code = chosenCode;
    this.lobbyHostUid = user.uid;
    this.lobbyStatus = 'lobby';
    this.lobbyCountdownEndsAt = null;
    this.lobbySettings = settings;
    this.lobbyPlayers = { [user.uid]: hostPlayer };
    this.lobbyInitialized = true;
    this.lastReportedHostUid = user.uid;
    this.emitLobbySnapshot(chosenCode, user.uid);
    this.attachLobbyListeners(chosenCode, user.uid);
    this.callbacks.onNotice(`لابی ${chosenCode} ساخته شد! شما میزبان و سرور اصلی هستید.`, 'info');
    return chosenCode;
  }

  public async joinLobby(rawCode: string, user: User, cosmetics: CosmeticSaveState): Promise<string> {
    const code = normalizeLobbyCode(rawCode);
    if (!code) {
      throw new Error('LOBBY_NOT_FOUND');
    }

    await this.leaveLobby();
    this.user = user;
    this.cosmetics = cosmetics;
    this.joinTimestamp = Date.now();
    this.resetDeltaState();

    // Read only the metadata fields needed to validate join (not old chat/relay/snapshots)
    const [hostSnap, statusSnap, settingsSnap, playersSnap, kickedSnap] = await Promise.all([
      get(ref(rtdb, `lobbies/${code}/hostUid`)),
      get(ref(rtdb, `lobbies/${code}/status`)),
      get(ref(rtdb, `lobbies/${code}/settings`)),
      get(ref(rtdb, `lobbies/${code}/players`)),
      get(ref(rtdb, `lobbies/${code}/kicked/${user.uid}`)),
    ]);

    if (!hostSnap.exists()) {
      throw new Error('LOBBY_NOT_FOUND');
    }
    if (kickedSnap.exists() && kickedSnap.val()) {
      throw new Error('LOBBY_KICKED');
    }
    const status = (statusSnap.val() as LobbyStatus | null) ?? 'lobby';
    if (status !== 'lobby') {
      throw new Error('LOBBY_ALREADY_STARTED');
    }
    const existingPlayers = (playersSnap.val() as Record<string, LobbyPlayer> | null) ?? {};
    if (!existingPlayers[user.uid] && isLobbyFull(existingPlayers)) {
      throw new Error('LOBBY_FULL');
    }

    const assignedTeam = existingPlayers[user.uid]?.team ?? pickBalancedTeam(existingPlayers);
    if (!assignedTeam) {
      throw new Error('LOBBY_FULL');
    }

    const now = Date.now();
    const eqSkin = getEquippedSkinForTarget('awp', cosmetics);
    const playerObj: LobbyPlayer = {
      uid: user.uid,
      name: (user.displayName || 'بازیکن').slice(0, 40),
      photoURL: user.photoURL ?? null,
      team: assignedTeam,
      ready: false,
      loaded: false,
      joinedAt: existingPlayers[user.uid]?.joinedAt ?? now,
      lastSeen: now,
      characterId: getEquippedCharacterIdForTeam(cosmetics, assignedTeam),
      equippedWeaponId: 'awp',
      equippedSkinId: eqSkin?.id ?? null,
      equippedKnifeId: cosmetics.equippedKnifeId,
      pingMs: 0,
      connectionType: 'connecting',
    };

    const hostUid = String(hostSnap.val());
    await set(ref(rtdb, `lobbies/${code}/players/${user.uid}`), playerObj);
    this.code = code;
    this.lobbyHostUid = hostUid;
    this.lobbyStatus = status;
    this.lobbyCountdownEndsAt = null;
    this.lobbySettings = { ...DEFAULT_LOBBY_SETTINGS, ...((settingsSnap.val() as Partial<LobbySettings>) ?? {}) };
    this.lobbyPlayers = { ...existingPlayers, [user.uid]: playerObj };
    this.lobbyInitialized = true;
    this.lastReportedHostUid = hostUid;
    this.emitLobbySnapshot(code, user.uid);
    this.attachLobbyListeners(code, user.uid);
    this.callbacks.onNotice(`به لابی ${code} متصل شدید.`, 'info');
    return code;
  }

  private emitLobbySnapshot(code: string, myUid: string): void {
    if (!this.lobbyInitialized || this.destroyed || this.code !== code) return;
    if (!this.lobbyHostUid) return;

    const players = this.lobbyPlayers;
    const prevHost = this.lastReportedHostUid;
    const hostChanged = Boolean(prevHost && this.lobbyHostUid && this.lobbyHostUid !== prevHost);
    this.lastReportedHostUid = this.lobbyHostUid;

    // Trigger atomic host migration if current host vanished
    if (this.lobbyHostUid && Object.keys(players).length > 0 && !players[this.lobbyHostUid]) {
      const candidate = selectNextHostUid(players, this.lobbyHostUid);
      if (candidate === myUid) {
        void runTransaction(ref(rtdb, `lobbies/${code}/hostUid`), (cur) => {
          if (!cur || !players[cur as string]) return myUid;
          return cur;
        }).catch(() => {});
      }
    }

    // Check loading completion (host moves lobby -> playing once everyone has loaded)
    if (this.lobbyStatus === 'loading' && this.lobbyHostUid === myUid && areAllPlayersLoaded(players)) {
      this.clearLoadingTimeout();
      void set(ref(rtdb, `lobbies/${code}/status`), 'playing').catch(() => {});
    }

    this.lobby = {
      code,
      hostUid: this.lobbyHostUid,
      status: this.lobbyStatus,
      createdAt: this.joinTimestamp,
      countdownEndsAt: this.lobbyCountdownEndsAt,
      settings: { ...DEFAULT_LOBBY_SETTINGS, ...this.lobbySettings },
      players,
    };

    // Ensure role-specific RTDB listeners match current host/client role
    this.syncRoleListeners(code, myUid);

    // Reconcile star-to-host WebRTC connections
    this.syncStarTopology(players, this.lobbyHostUid, myUid);

    if (hostChanged) {
      this.resetDeltaState();
      const isNowHost = this.lobbyHostUid === myUid;
      const newHostName = players[this.lobbyHostUid]?.name ?? 'بازیکن جدید';
      this.callbacks.onNotice(
        isNowHost
          ? 'میزبان خارج شد — دستگاه شما سرور اصلی (میزبان) جدید شد!'
          : `میزبان خارج شد — ${newHostName} سرور اصلی جدید شد.`,
        'warn',
      );
      this.callbacks.onHostMigrated(this.lobbyHostUid, isNowHost);
      if (isNowHost) {
        void update(ref(rtdb, `lobbies/${code}/players/${myUid}`), {
          connectionType: 'host',
          pingMs: 0,
        }).catch(() => {});
      }
    }

    this.callbacks.onLobbyChange(this.lobby);
  }

  /**
   * Role-gated RTDB listeners:
   *  - Host listens ONLY to `inputs` (never `hostSnapshot`)
   *  - Client listens ONLY to `hostSnapshot` (never `inputs`)
   * Immediately unsubscribes previous role listeners on migration/leave.
   */
  private syncRoleListeners(code: string, myUid: string): void {
    const desiredMode: 'host' | 'client' = this.lobbyHostUid === myUid ? 'host' : 'client';
    if (this.roleUnsubMode === desiredMode) return;

    for (const unsub of this.roleUnsubs) {
      try {
        unsub();
      } catch {
        // ignore
      }
    }
    this.roleUnsubs.length = 0;
    this.roleUnsubMode = desiredMode;

    if (desiredMode === 'host') {
      this.roleUnsubs.push(
        onValue(ref(rtdb, `lobbies/${code}/inputs`), (snap) => {
          if (this.destroyed || this.code !== code || !this.isHost()) return;
          const all = snap.val() as Record<string, ClientInputFrame> | null;
          if (!all) return;
          for (const [uid, rawInput] of Object.entries(all)) {
            if (uid === myUid || !rawInput) continue;
            const peer = this.peers.get(uid);
            if (peer && peer.connectionType === 'webrtc') continue;
            const lastSeq = this.lastProcessedSeqByClient.get(uid) ?? -1;
            if (typeof rawInput.seq === 'number' && rawInput.seq <= lastSeq) {
              this.droppedPackets += 1;
              continue;
            }
            const clean = clampInputFrame(rawInput);
            this.lastProcessedSeqByClient.set(uid, clean.seq);
            this.callbacks.onClientInput(uid, clean);
          }
        }),
      );
    } else {
      this.roleUnsubs.push(
        onValue(ref(rtdb, `lobbies/${code}/hostSnapshot`), (snap) => {
          if (this.destroyed || this.code !== code || this.isHost()) return;
          const delta = snap.val() as OnlineDeltaSnapshot | null;
          if (!delta || !this.lobby || delta.hostUid !== this.lobby.hostUid) return;
          const hostPeer = this.peers.get(this.lobby.hostUid);
          if (hostPeer && hostPeer.connectionType === 'webrtc') return;
          this.handleIncomingDelta(delta);
        }),
      );
    }
  }

  private handleIncomingDelta(delta: OnlineDeltaSnapshot): void {
    let bytes = 0;
    try {
      bytes = JSON.stringify(delta).length;
    } catch {
      bytes = 0;
    }
    const res = applyDeltaSnapshot(this.lastRecvAuthSnapshot, delta);
    if (res.dropped) {
      this.droppedPackets += 1;
      if (res.needsKeyframe) {
        this.requestKeyframeFromHost();
      }
      return;
    }
    if (res.snapshot) {
      this.lastRecvAuthSnapshot = res.snapshot;
      this.recordSnapshotMetric(bytes, delta.full);
      this.callbacks.onAuthSnapshot(res.snapshot);
    }
  }

  private requestKeyframeFromHost(): void {
    if (!this.user || this.isHost() || !this.lobby) return;
    const now = Date.now();
    if (now - this.lastKeyframeReqSent < 400) return;
    this.lastKeyframeReqSent = now;
    this.sendToHost({ kind: 'req_keyframe', from: this.user.uid, ts: now }, false, true);
  }

  private attachLobbyListeners(code: string, myUid: string): void {
    const playerRef = ref(rtdb, `lobbies/${code}/players/${myUid}`);
    const inputRef = ref(rtdb, `lobbies/${code}/inputs/${myUid}`);
    void onDisconnect(playerRef).remove().catch(() => {});
    void onDisconnect(inputRef).remove().catch(() => {});

    // 1. Granular lobby field listeners (NO root onValue listener — stops download storm!)
    this.unsubs.push(
      onValue(ref(rtdb, `lobbies/${code}/hostUid`), (snap) => {
        if (this.destroyed || this.code !== code) return;
        if (!snap.exists()) {
          this.callbacks.onNotice('لابی بسته شد.', 'warn');
          void this.leaveLobby(true);
          return;
        }
        this.lobbyHostUid = String(snap.val());
        this.emitLobbySnapshot(code, myUid);
      }),
    );

    this.unsubs.push(
      onValue(ref(rtdb, `lobbies/${code}/status`), (snap) => {
        if (this.destroyed || this.code !== code || !snap.exists()) return;
        this.lobbyStatus = snap.val() as LobbyStatus;
        if (this.lobbyStatus === 'playing') {
          this.resetDeltaState();
        }
        this.emitLobbySnapshot(code, myUid);
      }),
    );

    this.unsubs.push(
      onValue(ref(rtdb, `lobbies/${code}/countdownEndsAt`), (snap) => {
        if (this.destroyed || this.code !== code) return;
        this.lobbyCountdownEndsAt = snap.exists() ? (snap.val() as number) : null;
        this.emitLobbySnapshot(code, myUid);
      }),
    );

    this.unsubs.push(
      onValue(ref(rtdb, `lobbies/${code}/settings`), (snap) => {
        if (this.destroyed || this.code !== code) return;
        this.lobbySettings = {
          ...DEFAULT_LOBBY_SETTINGS,
          ...((snap.val() as Partial<LobbySettings>) ?? {}),
        };
        this.emitLobbySnapshot(code, myUid);
      }),
    );

    this.unsubs.push(
      onValue(ref(rtdb, `lobbies/${code}/players`), (snap) => {
        if (this.destroyed || this.code !== code) return;
        this.lobbyPlayers = (snap.val() as Record<string, LobbyPlayer> | null) ?? {};
        this.emitLobbySnapshot(code, myUid);
      }),
    );

    this.unsubs.push(
      onValue(ref(rtdb, `lobbies/${code}/kicked/${myUid}`), (snap) => {
        if (this.destroyed || this.code !== code) return;
        if (snap.exists() && snap.val()) {
          this.callbacks.onKicked();
          void this.leaveLobby(true);
        }
      }),
    );

    // 2. Bounded chat listener (only last 25 messages)
    this.unsubs.push(
      onValue(query(ref(rtdb, `lobbies/${code}/chat`), limitToLast(25)), (snap) => {
        if (this.destroyed || this.code !== code) return;
        const val = snap.val() as Record<string, Omit<LobbyChatMessage, 'id'>> | null;
        if (!val) {
          this.callbacks.onChatMessages([]);
          return;
        }
        const list = Object.entries(val)
          .map(([id, msg]) => ({ id, ...msg }))
          .sort((a, b) => a.ts - b.ts)
          .slice(-25);
        this.callbacks.onChatMessages(list);
      }),
    );

    // 3. WebRTC signaling inbox (private per-user path)
    this.unsubs.push(
      onChildAdded(ref(rtdb, `lobbies/${code}/signals/${myUid}`), (snap) => {
        if (this.destroyed || this.code !== code) return;
        const sig = snap.val() as SignalPayload | null;
        void remove(snap.ref).catch(() => {});
        if (!sig || !sig.from || sig.from === myUid) return;
        void this.handleIncomingSignal(sig);
      }),
    );

    // 4. Bounded RTDB relay inbox for discrete reliable events only (shots, kills, buy, audio, req_keyframe)
    this.unsubs.push(
      onChildAdded(query(ref(rtdb, `lobbies/${code}/relay`), limitToLast(15)), (snap) => {
        if (this.destroyed || this.code !== code) return;
        const id = snap.key;
        if (!id || this.seenRelayIds.has(id)) return;
        this.seenRelayIds.add(id);
        if (this.seenRelayIds.size > 300) {
          const first = this.seenRelayIds.values().next().value;
          if (first) this.seenRelayIds.delete(first);
        }
        const pkt = snap.val() as (NetPacket & { ts?: number }) | null;
        if (!pkt || pkt.from === myUid) return;
        if (pkt.ts && pkt.ts < this.joinTimestamp - 2000) return;
        this.handleNetPacket(pkt);
      }),
    );

    // 5. Role-specific RTDB listener (inputs for host, hostSnapshot for client)
    this.syncRoleListeners(code, myUid);

    // 6. Heartbeat & host stale-player pruning
    this.heartbeatTimer = window.setInterval(() => {
      if (!this.code || !this.user || !this.lobby) return;
      const now = Date.now();
      void update(ref(rtdb, `lobbies/${this.code}/players/${this.user.uid}`), {
        lastSeen: now,
      }).catch(() => {});

      if (this.isHost()) {
        for (const p of Object.values(this.lobby.players)) {
          if (p.uid === this.user.uid) continue;
          if (p.lastSeen && now - p.lastSeen > PLAYER_STALE_MS) {
            void remove(ref(rtdb, `lobbies/${this.code}/players/${p.uid}`)).catch(() => {});
            void remove(ref(rtdb, `lobbies/${this.code}/inputs/${p.uid}`)).catch(() => {});
            this.callbacks.onNotice(`${p.name} قطع شد و از لابی خارج گردید.`, 'warn');
          }
        }
      }
    }, 5000);

    // 7. Real RTT ping loop (works on BOTH WebRTC P2P and RTDB relay fallback)
    this.pingTimer = window.setInterval(() => {
      if (!this.code || !this.user || !this.lobby) return;
      const now = Date.now();
      if (this.isHost()) {
        for (const link of this.peers.values()) {
          if (link.connectionType === 'webrtc') {
            this.sendToPeer(link, { kind: 'ping', from: this.user.uid, ts: now }, false);
          }
        }
      } else {
        const hostLink = this.peers.get(this.lobby.hostUid);
        if (hostLink && hostLink.connectionType === 'webrtc') {
          this.sendToPeer(hostLink, { kind: 'ping', from: this.user.uid, ts: now }, false);
        } else {
          void push(ref(rtdb, `lobbies/${this.code}/relay`), {
            kind: 'ping',
            from: this.user.uid,
            ts: now,
          }).catch(() => {});
        }
      }
      if (now - this.lastPresenceWrite > 3500) {
        this.lastPresenceWrite = now;
        const myLink = this.summarizeMyConnection();
        void update(ref(rtdb, `lobbies/${this.code}/players/${this.user.uid}`), {
          connectionType: myLink.connectionType,
          pingMs: myLink.pingMs,
        }).catch(() => {});
      }
    }, 2200);

    // 8. Host countdown watcher (3-2-1 -> loading)
    this.countdownCheckTimer = window.setInterval(() => {
      if (!this.code || !this.lobby || !this.isHost()) return;
      if (this.lobby.status === 'countdown' && this.lobby.countdownEndsAt) {
        if (Date.now() >= this.lobby.countdownEndsAt) {
          void update(ref(rtdb, `lobbies/${this.code}`), {
            status: 'loading',
            countdownEndsAt: null,
          }).catch(() => {});
          this.armLoadingSafetyTimeout();
        }
      }
    }, 150);
  }

  private summarizeMyConnection(): { connectionType: ConnectionType; pingMs: number } {
    if (this.isHost()) {
      let maxPing = 0;
      for (const p of this.peers.values()) {
        if (p.pingMs > maxPing) maxPing = p.pingMs;
      }
      return { connectionType: 'host', pingMs: maxPing };
    }
    const hostUid = this.lobby?.hostUid;
    if (hostUid) {
      const hostPeer = this.peers.get(hostUid);
      if (hostPeer) {
        return { connectionType: hostPeer.connectionType, pingMs: hostPeer.pingMs };
      }
    }
    return { connectionType: 'connecting', pingMs: 0 };
  }

  /**
   * Star-to-Host WebRTC topology:
   *  - Host connects directly to every active client.
   *  - Each client connects directly ONLY to the current host.
   */
  private syncStarTopology(players: Record<string, LobbyPlayer>, hostUid: string, myUid: string): void {
    const desiredUids = new Set<string>();
    if (myUid === hostUid) {
      for (const uid of Object.keys(players)) {
        if (uid !== myUid) desiredUids.add(uid);
      }
    } else if (hostUid && players[hostUid]) {
      desiredUids.add(hostUid);
    }

    for (const [uid, link] of this.peers.entries()) {
      if (!desiredUids.has(uid)) {
        this.closePeer(link);
        this.peers.delete(uid);
        this.lastProcessedSeqByClient.delete(uid);
      }
    }

    for (const uid of desiredUids) {
      if (!this.peers.has(uid)) {
        this.createPeerLink(uid, myUid);
      }
    }
  }

  private createPeerLink(remoteUid: string, myUid: string): PeerLink {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    const link: PeerLink = {
      uid: remoteUid,
      pc,
      fastDc: null,
      reliableDc: null,
      connectionType: 'connecting',
      pingMs: 0,
      fallbackTimer: null,
      iceQueue: [],
      makingOffer: false,
      closed: false,
    };
    this.peers.set(remoteUid, link);

    // Automatically fall back to RTDB relay if WebRTC doesn't open in time
    link.fallbackTimer = window.setTimeout(() => {
      if (link.closed) return;
      if (link.connectionType !== 'webrtc') {
        link.connectionType = 'relay';
        this.updateOwnConnectionStatus();
      }
    }, WEBRTC_FALLBACK_TIMEOUT_MS);

    pc.onicecandidate = (ev) => {
      if (!ev.candidate || !this.code) return;
      this.sendSignal(remoteUid, {
        from: myUid,
        type: 'ice',
        candidate: JSON.stringify(ev.candidate.toJSON()),
        ts: Date.now(),
      });
    };

    pc.onconnectionstatechange = () => {
      if (link.closed) return;
      const st = pc.connectionState;
      if (st === 'failed' || st === 'disconnected' || st === 'closed') {
        if (link.connectionType !== 'relay') {
          link.connectionType = 'relay';
          this.updateOwnConnectionStatus();
        }
      }
    };

    const bindChannel = (dc: RTCDataChannel, isFast: boolean) => {
      if (isFast) link.fastDc = dc;
      else link.reliableDc = dc;

      dc.onopen = () => {
        if (link.closed) return;
        if (link.fallbackTimer !== null) {
          window.clearTimeout(link.fallbackTimer);
          link.fallbackTimer = null;
        }
        link.connectionType = 'webrtc';
        if (this.isHost()) {
          this.forceNextKeyframe = true;
        }
        this.updateOwnConnectionStatus();
        this.sendToPeer(link, { kind: 'ping', from: myUid, ts: Date.now() }, false);
      };

      dc.onclose = () => {
        if (link.closed) return;
        if (link.fastDc?.readyState !== 'open' && link.reliableDc?.readyState !== 'open') {
          link.connectionType = 'relay';
          this.updateOwnConnectionStatus();
        }
      };

      dc.onmessage = (ev) => {
        if (typeof ev.data !== 'string') return;
        try {
          const pkt = JSON.parse(ev.data) as NetPacket;
          this.handleNetPacket(pkt);
        } catch {
          // ignore malformed packet
        }
      };
    };

    // Host always initiates the offer toward each client (or deterministic uid tie-break)
    const isOfferer = this.isHost() ? true : myUid < remoteUid && !this.lobby?.hostUid;
    if (isOfferer) {
      bindChannel(pc.createDataChannel('game-fast', { ordered: false, maxRetransmits: 0 }), true);
      bindChannel(pc.createDataChannel('game-reliable', { ordered: true }), false);
      void this.sendOffer(link, myUid);
    } else {
      pc.ondatachannel = (ev) => {
        bindChannel(ev.channel, ev.channel.label === 'game-fast');
      };
    }

    return link;
  }

  private async sendOffer(link: PeerLink, myUid: string): Promise<void> {
    try {
      link.makingOffer = true;
      const offer = await link.pc.createOffer();
      if (link.closed) return;
      await link.pc.setLocalDescription(offer);
      this.sendSignal(link.uid, {
        from: myUid,
        type: 'offer',
        sdp: offer.sdp,
        ts: Date.now(),
      });
    } catch {
      link.connectionType = 'relay';
    } finally {
      link.makingOffer = false;
    }
  }

  private async handleIncomingSignal(sig: SignalPayload): Promise<void> {
    const myUid = this.user?.uid;
    if (!myUid) return;
    let link = this.peers.get(sig.from);
    if (!link) {
      if (!this.isHost() && this.lobby?.hostUid !== sig.from) return;
      link = this.createPeerLink(sig.from, myUid);
    }
    if (link.closed) return;

    try {
      if (sig.type === 'offer' && sig.sdp) {
        await link.pc.setRemoteDescription({ type: 'offer', sdp: sig.sdp });
        for (const c of link.iceQueue) {
          await link.pc.addIceCandidate(c).catch(() => {});
        }
        link.iceQueue.length = 0;
        const answer = await link.pc.createAnswer();
        await link.pc.setLocalDescription(answer);
        this.sendSignal(sig.from, {
          from: myUid,
          type: 'answer',
          sdp: answer.sdp,
          ts: Date.now(),
        });
      } else if (sig.type === 'answer' && sig.sdp) {
        await link.pc.setRemoteDescription({ type: 'answer', sdp: sig.sdp });
        for (const c of link.iceQueue) {
          await link.pc.addIceCandidate(c).catch(() => {});
        }
        link.iceQueue.length = 0;
      } else if (sig.type === 'ice' && sig.candidate) {
        const init = JSON.parse(sig.candidate) as RTCIceCandidateInit;
        if (link.pc.remoteDescription) {
          await link.pc.addIceCandidate(init).catch(() => {});
        } else {
          link.iceQueue.push(init);
        }
      }
    } catch {
      link.connectionType = 'relay';
    }
  }

  private sendSignal(toUid: string, payload: SignalPayload): void {
    if (!this.code) return;
    void push(ref(rtdb, `lobbies/${this.code}/signals/${toUid}`), payload).catch(() => {});
  }

  private updateOwnConnectionStatus(): void {
    if (!this.code || !this.user) return;
    const summary = this.summarizeMyConnection();
    void update(ref(rtdb, `lobbies/${this.code}/players/${this.user.uid}`), summary).catch(() => {});
  }

  private sendToPeer(link: PeerLink, pkt: NetPacket, reliable: boolean): boolean {
    const dc = reliable ? link.reliableDc : link.fastDc ?? link.reliableDc;
    if (dc && dc.readyState === 'open') {
      try {
        dc.send(JSON.stringify(pkt));
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  private sendToHost(pkt: NetPacket, reliable: boolean, allowRelayFallback = true): void {
    if (!this.lobby || this.isHost()) return;
    const hostLink = this.peers.get(this.lobby.hostUid);
    const sent = hostLink ? this.sendToPeer(hostLink, pkt, reliable) : false;
    if (!sent && allowRelayFallback && this.code) {
      void push(ref(rtdb, `lobbies/${this.code}/relay`), { ...pkt, ts: Date.now() }).catch(() => {});
    }
  }

  private broadcastFromHost(pkt: NetPacket, reliable: boolean, allowRelayFallback = true): void {
    if (!this.isHost() || !this.code) return;
    let anyMissed = false;
    for (const link of this.peers.values()) {
      const sent = this.sendToPeer(link, pkt, reliable);
      if (!sent) anyMissed = true;
    }
    if (anyMissed && allowRelayFallback && this.peers.size > 0) {
      void push(ref(rtdb, `lobbies/${this.code}/relay`), { ...pkt, ts: Date.now() }).catch(() => {});
    }
  }

  private handleNetPacket(pkt: NetPacket): void {
    const myUid = this.user?.uid;
    if (!myUid || !this.lobby || pkt.from === myUid) return;

    if (pkt.kind === 'ping') {
      const link = this.peers.get(pkt.from);
      const pong: NetPacket = { kind: 'pong', from: myUid, echoTs: pkt.ts, ts: Date.now() };
      const sent = link ? this.sendToPeer(link, pong, false) : false;
      if (!sent && this.code && this.isHost()) {
        void push(ref(rtdb, `lobbies/${this.code}/relay`), pong).catch(() => {});
      }
      return;
    }
    if (pkt.kind === 'pong') {
      const link = this.peers.get(pkt.from);
      if (link) {
        link.pingMs = Math.max(1, Math.min(999, Math.round(Date.now() - pkt.echoTs)));
      }
      return;
    }

    // HOST-only message intake (strictly ignores spoofed client broadcasts)
    if (this.isHost()) {
      if (pkt.kind === 'input') {
        const clean = clampInputFrame(pkt.input);
        const lastSeq = this.lastProcessedSeqByClient.get(pkt.from) ?? -1;
        if (clean.seq <= lastSeq) {
          this.droppedPackets += 1;
          return;
        }
        this.lastProcessedSeqByClient.set(pkt.from, clean.seq);
        this.callbacks.onClientInput(pkt.from, clean);
      } else if (pkt.kind === 'fire') {
        this.callbacks.onClientFire(pkt.from, pkt.action);
      } else if (pkt.kind === 'melee') {
        this.callbacks.onClientMelee(pkt.from, pkt.action);
      } else if (pkt.kind === 'grenade') {
        this.callbacks.onClientGrenade(pkt.from, pkt.action);
      } else if (pkt.kind === 'buy_req') {
        this.callbacks.onClientBuyRequest(pkt.from, pkt.itemId);
      } else if (pkt.kind === 'skip_buy_req') {
        this.callbacks.onClientSkipBuyRequest(pkt.from);
      } else if (pkt.kind === 'req_keyframe') {
        this.forceNextKeyframe = true;
      }
      return;
    }

    // CLIENT-only authoritative intake (strictly accepts ONLY from current hostUid!)
    if (pkt.from !== this.lobby.hostUid) return;
    if (pkt.kind === 'delta_snapshot') {
      this.handleIncomingDelta(pkt.delta);
    } else if (pkt.kind === 'shot_fx') {
      this.callbacks.onShotFx(pkt.event);
    } else if (pkt.kind === 'kill_event') {
      this.callbacks.onKillEvent(pkt.event);
    } else if (pkt.kind === 'buy_result') {
      if (pkt.result.targetUid === myUid) {
        this.callbacks.onBuyResult(pkt.result);
      }
    } else if (pkt.kind === 'audio_event') {
      this.callbacks.onAudioEvent(pkt.event);
    }
  }

  private closePeer(link: PeerLink): void {
    link.closed = true;
    if (link.fallbackTimer !== null) {
      window.clearTimeout(link.fallbackTimer);
      link.fallbackTimer = null;
    }
    try { link.fastDc?.close(); } catch {}
    try { link.reliableDc?.close(); } catch {}
    try { link.pc.close(); } catch {}
  }

  private clearLoadingTimeout(): void {
    if (this.loadingTimeoutTimer !== null) {
      window.clearTimeout(this.loadingTimeoutTimer);
      this.loadingTimeoutTimer = null;
    }
  }

  private armLoadingSafetyTimeout(): void {
    this.clearLoadingTimeout();
    this.loadingTimeoutTimer = window.setTimeout(() => {
      if (this.code && this.lobby?.status === 'loading' && this.isHost()) {
        void set(ref(rtdb, `lobbies/${this.code}/status`), 'playing').catch(() => {});
      }
    }, ONLINE_LOADING_TIMEOUT_MS);
  }

  // ==================== LOBBY ACTIONS ====================

  public async switchTeam(team: TeamId): Promise<boolean> {
    if (!this.code || !this.user || !this.lobby) return false;
    if (this.lobby.status !== 'lobby') return false;
    const me = this.lobby.players[this.user.uid];
    if (!me || me.team === team) return false;
    if (!canJoinTeam(this.lobby.players, team, this.user.uid)) {
      this.callbacks.onNotice('این تیم پر است (حداکثر ۵ نفر).', 'warn');
      return false;
    }
    const updates: Record<string, unknown> = {
      team,
      ready: false,
    };
    if (this.cosmetics) {
      updates.characterId = getEquippedCharacterIdForTeam(this.cosmetics, team);
    }
    await update(ref(rtdb, `lobbies/${this.code}/players/${this.user.uid}`), updates);
    return true;
  }

  public async toggleReady(): Promise<void> {
    if (!this.code || !this.user || !this.lobby) return;
    if (this.lobby.status !== 'lobby') return;
    const me = this.lobby.players[this.user.uid];
    if (!me) return;
    await update(ref(rtdb, `lobbies/${this.code}/players/${this.user.uid}`), {
      ready: !me.ready,
    });
  }

  public async updateSettings(partial: Partial<LobbySettings>): Promise<void> {
    if (!this.code || !this.isHost() || !this.lobby) return;
    if (this.lobby.status !== 'lobby') return;
    await update(ref(rtdb, `lobbies/${this.code}/settings`), partial);
  }

  public async kickPlayer(targetUid: string): Promise<void> {
    if (!this.code || !this.isHost() || !this.user) return;
    if (targetUid === this.user.uid) return;
    await set(ref(rtdb, `lobbies/${this.code}/kicked/${targetUid}`), true);
    await remove(ref(rtdb, `lobbies/${this.code}/players/${targetUid}`));
    await remove(ref(rtdb, `lobbies/${this.code}/inputs/${targetUid}`));
    this.callbacks.onNotice('بازیکن از لابی اخراج شد.', 'info');
  }

  public async sendQuickChat(rawText: string): Promise<void> {
    if (!this.code || !this.user || !this.lobby) return;
    const text = sanitizeQuickChatText(rawText);
    if (!text) return;
    const me = this.lobby.players[this.user.uid];
    await push(ref(rtdb, `lobbies/${this.code}/chat`), {
      uid: this.user.uid,
      name: (me?.name ?? this.user.displayName ?? 'بازیکن').slice(0, 40),
      team: me?.team ?? 'blue',
      text,
      ts: Date.now(),
    });
  }

  public async startCountdown(): Promise<{ ok: boolean; reasonFa: string | null }> {
    const check = canHostStartLobby(this.lobby, this.user?.uid ?? null);
    if (!check.ok || !this.code || !this.lobby) {
      if (check.reasonFa) this.callbacks.onNotice(check.reasonFa, 'warn');
      return check;
    }
    const resets: Record<string, boolean> = {};
    for (const uid of Object.keys(this.lobby.players)) {
      resets[`players/${uid}/loaded`] = false;
    }
    await update(ref(rtdb, `lobbies/${this.code}`), {
      ...resets,
      status: 'countdown',
      countdownEndsAt: Date.now() + ONLINE_COUNTDOWN_SEC * 1000,
    });
    return { ok: true, reasonFa: null };
  }

  public async markLoaded(): Promise<void> {
    if (!this.code || !this.user) return;
    await update(ref(rtdb, `lobbies/${this.code}/players/${this.user.uid}`), {
      loaded: true,
    });
    if (!this.isHost()) {
      this.sendToHost({ kind: 'loaded', from: this.user.uid, ts: Date.now() }, true, false);
    }
  }

  public async returnToLobby(): Promise<void> {
    if (!this.code || !this.user) return;
    if (this.isHost()) {
      const updates: Record<string, unknown> = {
        status: 'lobby',
        countdownEndsAt: null,
      };
      for (const uid of Object.keys(this.lobby?.players ?? {})) {
        updates[`players/${uid}/loaded`] = false;
        updates[`players/${uid}/ready`] = uid === this.user.uid;
      }
      await update(ref(rtdb, `lobbies/${this.code}`), updates).catch(() => {});
    }
  }

  // ==================== CLIENT -> HOST (INPUT ONLY) ====================

  public sendClientInput(input: ClientInputFrame): void {
    if (!this.code || !this.user || !this.lobby || this.isHost()) return;
    const hostLink = this.peers.get(this.lobby.hostUid);
    const sent = hostLink ? this.sendToPeer(hostLink, { kind: 'input', from: this.user.uid, input }, false) : false;
    if (!sent) {
      const now = Date.now();
      if (now - this.lastRelayInputSent >= HOST_SNAPSHOT_HZ_RELAY_MS) {
        this.lastRelayInputSent = now;
        void set(ref(rtdb, `lobbies/${this.code}/inputs/${this.user.uid}`), input).catch(() => {});
      }
    }
  }

  public sendClientFire(action: ClientFireAction): void {
    if (!this.user || this.isHost()) return;
    this.sendToHost({ kind: 'fire', from: this.user.uid, action }, true, true);
  }

  public sendClientMelee(action: ClientMeleeAction): void {
    if (!this.user || this.isHost()) return;
    this.sendToHost({ kind: 'melee', from: this.user.uid, action }, true, true);
  }

  public sendClientGrenade(action: ClientGrenadeAction): void {
    if (!this.user || this.isHost()) return;
    this.sendToHost({ kind: 'grenade', from: this.user.uid, action }, true, true);
  }

  public sendClientBuyRequest(itemId: string): void {
    if (!this.user || this.isHost()) return;
    this.sendToHost({ kind: 'buy_req', from: this.user.uid, itemId, ts: Date.now() }, true, true);
  }

  public sendClientSkipBuyRequest(): void {
    if (!this.user || this.isHost()) return;
    this.sendToHost({ kind: 'skip_buy_req', from: this.user.uid, ts: Date.now() }, true, true);
  }

  // ==================== HOST -> CLIENTS (COMPACT DELTA SNAPSHOTS & EVENTS) ====================

  public broadcastAuthSnapshot(rawSnapshot: OnlineAuthoritativeSnapshot): void {
    if (!this.code || !this.user || !this.isHost()) return;
    const now = Date.now();
    if (now - this.lastP2pSnapshotSent < HOST_SNAPSHOT_HZ_P2P_MS - 4) return;
    this.lastP2pSnapshotSent = now;

    const compacted = compactSnapshot(rawSnapshot);
    const shouldFull =
      this.forceNextKeyframe ||
      !this.lastSentAuthSnapshot ||
      this.snapsSinceKeyframe >= KEYFRAME_INTERVAL;

    const delta = buildDeltaSnapshot(this.lastSentAuthSnapshot, compacted, shouldFull);
    const pkt: NetPacket = { kind: 'delta_snapshot', from: this.user.uid, delta };

    let bytes = 0;
    try {
      bytes = JSON.stringify(delta).length;
    } catch {
      bytes = 0;
    }

    let anyMissed = false;
    for (const link of this.peers.values()) {
      const sent = this.sendToPeer(link, pkt, shouldFull);
      if (!sent) anyMissed = true;
    }

    // Update base only after building delta; advance keyframe counter
    this.lastSentAuthSnapshot = compacted;
    this.snapsSinceKeyframe = shouldFull ? 0 : this.snapsSinceKeyframe + 1;
    if (shouldFull) this.forceNextKeyframe = false;

    this.recordSnapshotMetric(bytes, shouldFull);

    // RTDB relay fallback: capped strictly at 10Hz (100ms), sending compact deltas (never huge root writes)
    if (anyMissed && this.peers.size > 0 && now - this.lastRelaySnapshotSent >= HOST_SNAPSHOT_HZ_RELAY_MS - 4) {
      this.lastRelaySnapshotSent = now;
      void set(ref(rtdb, `lobbies/${this.code}/hostSnapshot`), delta).catch(() => {});
    }
  }

  public broadcastShotFx(event: NetShotEvent): void {
    if (!this.user || !this.isHost()) return;
    this.broadcastFromHost({ kind: 'shot_fx', from: this.user.uid, event }, false, true);
  }

  public broadcastKillEvent(event: NetKillFeedEvent): void {
    if (!this.user || !this.isHost()) return;
    this.broadcastFromHost({ kind: 'kill_event', from: this.user.uid, event }, true, true);
  }

  public broadcastBuyResult(result: NetBuyResultEvent): void {
    if (!this.user || !this.isHost()) return;
    const targetLink = this.peers.get(result.targetUid);
    const sent = targetLink
      ? this.sendToPeer(targetLink, { kind: 'buy_result', from: this.user.uid, result }, true)
      : false;
    if (!sent && this.code) {
      void push(ref(rtdb, `lobbies/${this.code}/relay`), {
        kind: 'buy_result',
        from: this.user.uid,
        result,
        ts: Date.now(),
      }).catch(() => {});
    }
  }

  public broadcastAudioEvent(event: NetAudioEvent): void {
    if (!this.user || !this.isHost()) return;
    this.broadcastFromHost({ kind: 'audio_event', from: this.user.uid, event }, true, true);
  }

  // ==================== CLEANUP ====================

  public async leaveLobby(silent = false): Promise<void> {
    const prevCode = this.code;
    const prevUid = this.user?.uid ?? null;
    const prevLobby = this.lobby;

    this.code = null;
    this.lobby = null;
    this.lobbyInitialized = false;
    this.lobbyHostUid = '';
    this.lobbyPlayers = {};
    this.lastReportedHostUid = null;
    this.lastProcessedSeqByClient.clear();
    this.resetDeltaState();

    if (this.heartbeatTimer !== null) { window.clearInterval(this.heartbeatTimer); this.heartbeatTimer = null; }
    if (this.pingTimer !== null) { window.clearInterval(this.pingTimer); this.pingTimer = null; }
    if (this.countdownCheckTimer !== null) { window.clearInterval(this.countdownCheckTimer); this.countdownCheckTimer = null; }
    this.clearLoadingTimeout();

    for (const unsub of this.roleUnsubs) {
      try { unsub(); } catch {}
    }
    this.roleUnsubs.length = 0;
    this.roleUnsubMode = null;

    for (const unsub of this.unsubs) {
      try { unsub(); } catch {}
    }
    this.unsubs.length = 0;

    for (const link of this.peers.values()) this.closePeer(link);
    this.peers.clear();
    this.seenRelayIds.clear();

    if (prevCode && prevUid) {
      try {
        await onDisconnect(ref(rtdb, `lobbies/${prevCode}/players/${prevUid}`)).cancel().catch(() => {});
        await onDisconnect(ref(rtdb, `lobbies/${prevCode}/inputs/${prevUid}`)).cancel().catch(() => {});
        await remove(ref(rtdb, `lobbies/${prevCode}/players/${prevUid}`)).catch(() => {});
        await remove(ref(rtdb, `lobbies/${prevCode}/inputs/${prevUid}`)).catch(() => {});

        if (prevLobby && prevLobby.hostUid === prevUid) {
          const nextHost = selectNextHostUid(prevLobby.players, prevUid);
          if (nextHost) {
            await set(ref(rtdb, `lobbies/${prevCode}/hostUid`), nextHost).catch(() => {});
          } else {
            await remove(ref(rtdb, `lobbies/${prevCode}`)).catch(() => {});
          }
        }
      } catch {
        // ignore network errors on leave
      }
    }

    if (!silent) {
      this.callbacks.onLobbyChange(null);
      this.callbacks.onChatMessages([]);
    }
  }

  public dispose(): void {
    this.destroyed = true;
    void this.leaveLobby(true);
  }
}
