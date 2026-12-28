import {
  ClientFireAction,
  ClientGrenadeAction,
  ClientMeleeAction,
  NetAudioEvent,
  NetBotAuthState,
  NetBuyResultEvent,
  NetKillFeedEvent,
  NetShotEvent,
} from './onlineTypes';
import { RoundEndSummary, TeamId } from './types';

export type MatchAnimState = 'idle' | 'run' | 'crouch' | 'air' | 'dead';
export type MatchSyncPhase = 'idle' | 'waiting' | 'countdown' | 'live';
export type MatchTransportMode = 'rtdb' | 'webrtc';

/** Each client writes ONLY its own node: `lobbies/{code}/match/players/{uid}` at 10–15 Hz */
export interface MatchPlayerPose {
  uid: string;
  name: string;
  team: TeamId;
  characterId: string;
  skinId: string | null;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  vx: number;
  vz: number;
  weaponId: string;
  crouching: boolean;
  grounded: boolean;
  alive: boolean;
  anim: MatchAnimState;
  seq: number;
  ts: number;
}

/** Authoritative per-player vitals & inventory written ONLY by host inside `match/state` */
export interface MatchPlayerVitals {
  uid: string;
  name: string;
  team: TeamId;
  hp: number;
  armor: number;
  hasHelmet: boolean;
  hasDefuseKit: boolean;
  hasTaser: boolean;
  money: number;
  alive: boolean;
  primaryId: string | null;
  pistolId: string;
  grenadeCount: number;
  kills: number;
  deaths: number;
  headshots: number;
}

/** Authoritative match state written ONLY by host: `lobbies/{code}/match/state` */
export interface MatchStateSnapshot {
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
  playerVitals: Record<string, MatchPlayerVitals>;
  bots: NetBotAuthState[];
  ts: number;
}

/** Discrete reliable events pushed to `lobbies/{code}/match/events/{id}` */
export type MatchEventPayload =
  | { kind: 'fire'; from: string; action: ClientFireAction; ts: number }
  | { kind: 'melee'; from: string; action: ClientMeleeAction; ts: number }
  | { kind: 'grenade'; from: string; action: ClientGrenadeAction; ts: number }
  | { kind: 'buy_req'; from: string; itemId: string; ts: number }
  | { kind: 'skip_buy_req'; from: string; ts: number }
  | { kind: 'shot_fx'; from: string; event: NetShotEvent; ts: number }
  | { kind: 'kill_event'; from: string; event: NetKillFeedEvent; ts: number }
  | { kind: 'buy_result'; from: string; result: NetBuyResultEvent; ts: number }
  | { kind: 'audio_event'; from: string; event: NetAudioEvent; ts: number }
  | { kind: 'ping'; from: string; to: string; ts: number }
  | { kind: 'pong'; from: string; to: string; echoTs: number; ts: number };

export interface MatchDbError {
  code: string;
  path: string;
  message: string;
  ts: number;
}

export interface MatchDebugStats {
  transport: MatchTransportMode;
  playersSeen: number;
  totalPlayers: number;
  txPerSec: number;
  rxPerSec: number;
  pingMs: number;
  serverTimeOffsetMs: number;
  syncPhase: MatchSyncPhase;
  startCountdownSec: number;
  startAt: number | null;
  lastError: MatchDbError | null;
  fps: number;
  isHost: boolean;
  webrtcActive: boolean;
}

export type UnsubscribeFn = () => void;

/** Minimal database adapter so production uses Firebase RTDB and automated tests use a mock DB */
export interface MatchDbAdapter {
  set(path: string, value: unknown): Promise<void>;
  update(path: string, value: Record<string, unknown>): Promise<void>;
  push(path: string, value: unknown): Promise<string>;
  remove(path: string): Promise<void>;
  onValue(
    path: string,
    onData: (val: unknown) => void,
    onError: (err: unknown) => void,
  ): UnsubscribeFn;
  onChildAdded(
    path: string,
    limitLast: number,
    onChild: (id: string, val: unknown) => void,
    onError: (err: unknown) => void,
  ): UnsubscribeFn;
  onServerTimeOffset(
    onOffset: (offsetMs: number) => void,
    onError: (err: unknown) => void,
  ): UnsubscribeFn;
  onDisconnectRemove(path: string): void;
  cancelDisconnect(path: string): void;
  now(): number;
}

export interface MatchOptionalWebRtc {
  start(): void;
  stop(): void;
  sendFast(payload: { kind: 'pose'; pose: MatchPlayerPose } | { kind: 'state'; state: MatchStateSnapshot }): boolean;
}

export interface InMatchNetCallbacks {
  onError: (err: MatchDbError) => void;
  onPlayerPoses: (poses: Record<string, MatchPlayerPose>) => void;
  onMatchState: (state: MatchStateSnapshot) => void;
  onEvent: (event: MatchEventPayload) => void;
  onSyncChange: (phase: MatchSyncPhase, startAt: number | null, remainingMs: number) => void;
  onLoadedMapChange: (loadedCount: number, totalCount: number) => void;
}

export const MATCH_PLAYER_WRITE_INTERVAL_MS = 80; // ~12.5 Hz (within 10-15 Hz)
export const MATCH_STATE_WRITE_INTERVAL_MS = 90; // ~11 Hz (within 10-15 Hz)
export const MATCH_LOAD_TIMEOUT_MS = 15000;
export const MATCH_START_COUNTDOWN_MS = 3000;
export const WEBRTC_SILENCE_FALLBACK_MS = 2000;

export function normalizeDbError(err: unknown, path: string, nowMs = Date.now()): MatchDbError {
  if (err && typeof err === 'object') {
    const rec = err as { code?: unknown; message?: unknown };
    const rawCode = typeof rec.code === 'string' && rec.code ? rec.code : '';
    const msg = typeof rec.message === 'string' && rec.message ? rec.message : String(err);
    const inferredCode =
      rawCode ||
      (/permission_denied|PERMISSION_DENIED/i.test(msg)
        ? 'PERMISSION_DENIED'
        : /network|disconnected|offline/i.test(msg)
          ? 'NETWORK_ERROR'
          : 'DB_ERROR');
    return {
      code: inferredCode.toUpperCase().replace(/[^A-Z0-9_/-]/g, '_'),
      path,
      message: msg.slice(0, 180),
      ts: nowMs,
    };
  }
  return {
    code: 'DB_ERROR',
    path,
    message: String(err).slice(0, 180),
    ts: nowMs,
  };
}

export function round2(v: number): number {
  return Number.isFinite(v) ? Math.round(v * 100) / 100 : 0;
}

export function compactPlayerPose(pose: MatchPlayerPose): MatchPlayerPose {
  return {
    ...pose,
    x: round2(pose.x),
    y: round2(pose.y),
    z: round2(pose.z),
    yaw: round2(pose.yaw),
    pitch: round2(pose.pitch),
    vx: round2(pose.vx),
    vz: round2(pose.vz),
  };
}

export function compactMatchState(state: MatchStateSnapshot): MatchStateSnapshot {
  return {
    ...state,
    phaseTimer: round2(state.phaseTimer),
    bombTimer: round2(state.bombTimer),
    bombX: round2(state.bombX),
    bombY: round2(state.bombY),
    bombZ: round2(state.bombZ),
    plantProgress: round2(state.plantProgress),
    defuseProgress: round2(state.defuseProgress),
    bots: state.bots.map((b) => ({
      ...b,
      x: round2(b.x),
      y: round2(b.y),
      z: round2(b.z),
      yaw: round2(b.yaw),
      pitch: round2(b.pitch),
      hp: Math.round(b.hp),
      armor: Math.round(b.armor),
      money: Math.round(b.money),
    })),
  };
}

/**
 * Clean, RTDB-first authoritative in-match networking.
 *
 * Paths under `lobbies/{code}/match/`:
 *  - `match/players/{uid}` : each client writes ONLY its own pose at ~12.5 Hz
 *  - `match/state`         : host ONLY writes round, phase, timers, score, bots, vitals, money, bomb
 *  - `match/events/{id}`   : shots, hits, buys, plant/defuse, ping/pong
 *  - `match/startAt`       : host writes server-synced epoch ms once all loaded (or 15s timeout)
 *
 * Optional Step 3 WebRTC P2P upgrade switches ONLY after real packets arrive and falls back
 * automatically to RTDB if silent for 2000ms.
 */
export class InMatchNet {
  private readonly db: MatchDbAdapter;
  private readonly callbacks: InMatchNetCallbacks;
  private code: string | null = null;
  private myUid = '';
  private hostUid = '';
  private isHost = false;
  private expectedUids: string[] = [];
  private active = false;
  private startedAtLocalMs = 0;

  private unsubs: UnsubscribeFn[] = [];
  private seenEventIds = new Set<string>();
  private lastPoseByUid = new Map<string, MatchPlayerPose>();
  private lastPoseWriteMs = 0;
  private lastStateWriteMs = 0;
  private lastStateSeqSeen = -1;
  private lastStateSeqSent = 0;
  private lastPoseSeqSent = 0;

  // Synchronized start state (Step 2)
  private serverTimeOffsetMs = 0;
  private startAt: number | null = null;
  private syncPhase: MatchSyncPhase = 'idle';
  private loadedFlags = new Map<string, boolean>();
  private loadTimeoutAtMs = 0;
  private hostTriggeredStart = false;

  // Optional WebRTC P2P upgrade (Step 3 — disabled by default in Step 1)
  private webrtc: MatchOptionalWebRtc | null = null;
  private lastWebRtcPacketMs = 0;

  // Telemetry & error state
  private txTimestamps: number[] = [];
  private rxTimestamps: number[] = [];
  private pingMs = 0;
  private lastError: MatchDbError | null = null;

  constructor(db: MatchDbAdapter, callbacks: InMatchNetCallbacks) {
    this.db = db;
    this.callbacks = callbacks;
  }

  public getBasePath(): string {
    return this.code ? `lobbies/${this.code}/match` : '';
  }

  public getServerNow(): number {
    return this.db.now() + this.serverTimeOffsetMs;
  }

  public getSyncPhase(): MatchSyncPhase {
    return this.syncPhase;
  }

  public getStartAt(): number | null {
    return this.startAt;
  }

  public getRemainingStartMs(): number {
    if (this.startAt === null) return MATCH_START_COUNTDOWN_MS;
    return Math.max(0, this.startAt - this.getServerNow());
  }

  public getLastError(): MatchDbError | null {
    return this.lastError;
  }

  public isWebRtcActive(): boolean {
    if (!this.webrtc || this.lastWebRtcPacketMs === 0) return false;
    return this.db.now() - this.lastWebRtcPacketMs < WEBRTC_SILENCE_FALLBACK_MS;
  }

  public getTransportMode(): MatchTransportMode {
    return this.isWebRtcActive() ? 'webrtc' : 'rtdb';
  }

  public attachOptionalWebRtc(transport: MatchOptionalWebRtc | null): void {
    if (this.webrtc) {
      this.webrtc.stop();
      this.webrtc = null;
      this.lastWebRtcPacketMs = 0;
    }
    this.webrtc = transport;
    if (this.active && this.webrtc) {
      this.webrtc.start();
    }
  }

  /** Step 3 gate: ONLY switch to WebRTC after an actual packet is received */
  public handleIncomingWebRtcPacket(
    payload: { kind: 'pose'; pose: MatchPlayerPose } | { kind: 'state'; state: MatchStateSnapshot },
  ): void {
    if (!this.active) return;
    this.lastWebRtcPacketMs = this.db.now();
    this.recordRx();
    if (payload.kind === 'pose') {
      if (payload.pose.uid === this.myUid) return;
      const prev = this.lastPoseByUid.get(payload.pose.uid);
      if (prev && payload.pose.seq <= prev.seq) return;
      this.lastPoseByUid.set(payload.pose.uid, payload.pose);
      this.callbacks.onPlayerPoses(Object.fromEntries(this.lastPoseByUid.entries()));
    } else if (payload.kind === 'state' && !this.isHost) {
      if (payload.state.hostUid !== this.hostUid) return;
      if (payload.state.seq <= this.lastStateSeqSeen) return;
      this.lastStateSeqSeen = payload.state.seq;
      this.callbacks.onMatchState(payload.state);
    }
  }

  private reportError(err: unknown, path: string): void {
    const normalized = normalizeDbError(err, path, this.db.now());
    this.lastError = normalized;
    this.callbacks.onError(normalized);
  }

  private recordTx(): void {
    const now = this.db.now();
    this.txTimestamps.push(now);
    while (this.txTimestamps.length > 0 && now - this.txTimestamps[0] > 1000) {
      this.txTimestamps.shift();
    }
  }

  private recordRx(): void {
    const now = this.db.now();
    this.rxTimestamps.push(now);
    while (this.rxTimestamps.length > 0 && now - this.rxTimestamps[0] > 1000) {
      this.rxTimestamps.shift();
    }
  }

  public getDebugStats(fps: number): MatchDebugStats {
    const now = this.db.now();
    while (this.txTimestamps.length > 0 && now - this.txTimestamps[0] > 1000) {
      this.txTimestamps.shift();
    }
    while (this.rxTimestamps.length > 0 && now - this.rxTimestamps[0] > 1000) {
      this.rxTimestamps.shift();
    }
    const remoteSeen = Array.from(this.lastPoseByUid.keys()).filter((uid) => uid !== this.myUid).length;
    const mySeen = this.active ? 1 : 0;
    return {
      transport: this.getTransportMode(),
      playersSeen: Math.min(Math.max(1, this.expectedUids.length), remoteSeen + mySeen),
      totalPlayers: Math.max(1, this.expectedUids.length),
      txPerSec: this.txTimestamps.length,
      rxPerSec: this.rxTimestamps.length,
      pingMs: this.pingMs,
      serverTimeOffsetMs: Math.round(this.serverTimeOffsetMs),
      syncPhase: this.syncPhase,
      startCountdownSec: Math.ceil(this.getRemainingStartMs() / 1000),
      startAt: this.startAt,
      lastError: this.lastError,
      fps: Math.round(fps),
      isHost: this.isHost,
      webrtcActive: this.isWebRtcActive(),
    };
  }

  /** Starts the RTDB in-match session for Step 1 + Step 2 synchronized start */
  public async start(opts: {
    code: string;
    myUid: string;
    hostUid: string;
    playerUids: string[];
  }): Promise<void> {
    this.stop();
    this.code = opts.code;
    this.myUid = opts.myUid;
    this.hostUid = opts.hostUid;
    this.isHost = opts.myUid === opts.hostUid;
    this.expectedUids = Array.from(new Set(opts.playerUids));
    this.active = true;
    this.startedAtLocalMs = this.db.now();
    this.lastStateSeqSeen = -1;
    this.lastStateSeqSent = 0;
    this.lastPoseSeqSent = 0;
    this.lastPoseWriteMs = 0;
    this.lastStateWriteMs = 0;
    this.startAt = null;
    this.syncPhase = 'waiting';
    this.hostTriggeredStart = false;
    this.loadTimeoutAtMs = this.db.now() + MATCH_LOAD_TIMEOUT_MS;
    this.lastError = null;
    this.loadedFlags.clear();
    this.lastPoseByUid.clear();
    this.seenEventIds.clear();
    this.lastWebRtcPacketMs = 0;

    const base = this.getBasePath();
    const myPosePath = `${base}/players/${this.myUid}`;
    const playersListPath = `lobbies/${opts.code}/players`;
    const startAtPath = `${base}/startAt`;
    const statePath = `${base}/state`;
    const eventsPath = `${base}/events`;

    this.db.onDisconnectRemove(myPosePath);

    // 1. Server time offset (.info/serverTimeOffset) for exact synchronized countdown
    this.unsubs.push(
      this.db.onServerTimeOffset(
        (offset) => {
          this.serverTimeOffsetMs = Number.isFinite(offset) ? offset : 0;
        },
        (err) => this.reportError(err, '.info/serverTimeOffset'),
      ),
    );

    // 2. Host resets stale match data at the start of a fresh match
    if (this.isHost) {
      try {
        await this.db.set(base, {
          hostUid: this.hostUid,
          createdAt: this.getServerNow(),
          startAt: null,
        });
      } catch (err) {
        this.reportError(err, base);
      }
    }

    // 3. Watch loaded flags of all players so host knows when everyone is ready
    this.unsubs.push(
      this.db.onValue(
        playersListPath,
        (val) => {
          if (!this.active) return;
          const playersObj = (val as Record<string, { loaded?: boolean }> | null) ?? {};
          this.loadedFlags.clear();
          const uids = Object.keys(playersObj);
          if (uids.length > 0) this.expectedUids = uids;
          let loadedCount = 0;
          for (const uid of this.expectedUids) {
            const loaded = Boolean(playersObj[uid]?.loaded);
            this.loadedFlags.set(uid, loaded);
            if (loaded) loadedCount += 1;
          }
          this.callbacks.onLoadedMapChange(loadedCount, Math.max(1, this.expectedUids.length));
          this.tryHostWriteStartAt();
        },
        (err) => this.reportError(err, playersListPath),
      ),
    );

    // 4. Watch synchronized startAt timestamp
    this.unsubs.push(
      this.db.onValue(
        startAtPath,
        (val) => {
          if (!this.active) return;
          if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
            this.startAt = val;
            this.updateSyncPhase();
          } else {
            this.startAt = null;
            this.syncPhase = 'waiting';
            this.callbacks.onSyncChange('waiting', null, MATCH_START_COUNTDOWN_MS);
          }
        },
        (err) => this.reportError(err, startAtPath),
      ),
    );

    // 5. Watch ALL player poses (`match/players`) — guaranteed visibility across every device!
    this.unsubs.push(
      this.db.onValue(
        `${base}/players`,
        (val) => {
          if (!this.active) return;
          const map = (val as Record<string, MatchPlayerPose> | null) ?? {};
          const nextObj: Record<string, MatchPlayerPose> = {};
          let sawRemote = false;
          for (const [uid, pose] of Object.entries(map)) {
            if (!pose || typeof pose.x !== 'number' || typeof pose.z !== 'number') continue;
            if (uid === this.myUid) continue;
            const prev = this.lastPoseByUid.get(uid);
            if (prev && typeof pose.seq === 'number' && pose.seq < prev.seq) continue;
            this.lastPoseByUid.set(uid, pose);
            nextObj[uid] = pose;
            sawRemote = true;
          }
          // Prune players who removed their pose node
          for (const uid of Array.from(this.lastPoseByUid.keys())) {
            if (!map[uid]) this.lastPoseByUid.delete(uid);
          }
          if (sawRemote) this.recordRx();
          this.callbacks.onPlayerPoses(Object.fromEntries(this.lastPoseByUid.entries()));
        },
        (err) => this.reportError(err, `${base}/players`),
      ),
    );

    // 6. Watch authoritative host match state (`match/state`) — clients only
    if (!this.isHost) {
      this.unsubs.push(
        this.db.onValue(
          statePath,
          (val) => {
            if (!this.active) return;
            const st = val as MatchStateSnapshot | null;
            if (!st || st.hostUid !== this.hostUid) return;
            if (typeof st.seq === 'number' && st.seq <= this.lastStateSeqSeen) return;
            this.lastStateSeqSeen = st.seq;
            this.recordRx();
            this.callbacks.onMatchState(st);
          },
          (err) => this.reportError(err, statePath),
        ),
      );
    }

    // 7. Watch discrete reliable events (`match/events/{id}`)
    this.unsubs.push(
      this.db.onChildAdded(
        eventsPath,
        30,
        (id, val) => {
          if (!this.active || !id || this.seenEventIds.has(id)) return;
          this.seenEventIds.add(id);
          if (this.seenEventIds.size > 400) {
            const first = this.seenEventIds.values().next().value;
            if (first) this.seenEventIds.delete(first);
          }
          const ev = val as MatchEventPayload | null;
          if (!ev || !ev.kind || ev.from === this.myUid) return;
          if (typeof ev.ts === 'number' && ev.ts < this.startedAtLocalMs - 5000) return;
          this.recordRx();

          // Handle built-in ping/pong RTT telemetry over RTDB
          if (ev.kind === 'ping' && ev.to === this.myUid) {
            void this.pushEvent({
              kind: 'pong',
              from: this.myUid,
              to: ev.from,
              echoTs: ev.ts,
              ts: this.db.now(),
            });
            return;
          }
          if (ev.kind === 'pong' && ev.to === this.myUid) {
            this.pingMs = Math.max(1, Math.min(999, Math.round(this.db.now() - ev.echoTs)));
            return;
          }

          this.callbacks.onEvent(ev);
        },
        (err) => this.reportError(err, eventsPath),
      ),
    );

    if (this.webrtc) {
      this.webrtc.start();
    }

    // Signal ready to other players
    await this.markLoaded();
  }

  public async markLoaded(): Promise<void> {
    if (!this.active || !this.code || !this.myUid) return;
    const loadedPath = `lobbies/${this.code}/players/${this.myUid}`;
    try {
      await this.db.update(loadedPath, { loaded: true });
      this.loadedFlags.set(this.myUid, true);
      this.tryHostWriteStartAt();
    } catch (err) {
      this.reportError(err, loadedPath);
    }
  }

  public tickSync(): void {
    if (!this.active) return;
    if (this.isHost && !this.hostTriggeredStart) {
      this.tryHostWriteStartAt();
    }
    this.updateSyncPhase();
  }

  private tryHostWriteStartAt(): void {
    if (!this.active || !this.isHost || this.hostTriggeredStart || !this.code) return;
    const allLoaded =
      this.expectedUids.length > 0 &&
      this.expectedUids.every((uid) => this.loadedFlags.get(uid) === true);
    const timedOut = this.db.now() >= this.loadTimeoutAtMs;
    if (!allLoaded && !timedOut) return;

    this.hostTriggeredStart = true;
    const startAt = Math.round(this.getServerNow() + MATCH_START_COUNTDOWN_MS);
    const startAtPath = `${this.getBasePath()}/startAt`;
    const statusPath = `lobbies/${this.code}/status`;

    this.startAt = startAt;
    this.updateSyncPhase();
    void this.db.set(startAtPath, startAt).catch((err) => this.reportError(err, startAtPath));
    void this.db.set(statusPath, 'playing').catch((err) => this.reportError(err, statusPath));
  }

  private updateSyncPhase(): void {
    if (this.startAt === null) {
      if (this.syncPhase !== 'waiting') {
        this.syncPhase = 'waiting';
        this.callbacks.onSyncChange('waiting', null, MATCH_START_COUNTDOWN_MS);
      }
      return;
    }
    const remaining = Math.max(0, this.startAt - this.getServerNow());
    const nextPhase: MatchSyncPhase = remaining > 0 ? 'countdown' : 'live';
    if (nextPhase !== this.syncPhase || nextPhase === 'countdown') {
      this.syncPhase = nextPhase;
      this.callbacks.onSyncChange(nextPhase, this.startAt, remaining);
    }
  }

  public updateHostRole(newHostUid: string): void {
    this.hostUid = newHostUid;
    this.isHost = newHostUid === this.myUid;
  }

  public sendPing(): void {
    if (!this.active || !this.code || !this.hostUid) return;
    const target = this.isHost
      ? this.expectedUids.find((u) => u !== this.myUid)
      : this.hostUid;
    if (!target) return;
    void this.pushEvent({
      kind: 'ping',
      from: this.myUid,
      to: target,
      ts: this.db.now(),
    });
  }

  /** Step 1: Write ONLY this player's own pose to `match/players/{myUid}` at ~12.5 Hz */
  public publishMyPose(rawPose: Omit<MatchPlayerPose, 'uid' | 'seq' | 'ts'>): void {
    if (!this.active || !this.code) return;
    const now = this.db.now();
    if (now - this.lastPoseWriteMs < MATCH_PLAYER_WRITE_INTERVAL_MS - 4) return;
    this.lastPoseWriteMs = now;

    const pose = compactPlayerPose({
      ...rawPose,
      uid: this.myUid,
      seq: ++this.lastPoseSeqSent,
      ts: now,
    });
    this.recordTx();

    // Optional Step 3 WebRTC fast path (RTDB remains updated at low safety rate even when WebRTC is active)
    const sentP2p = this.webrtc?.sendFast({ kind: 'pose', pose }) ?? false;
    if (sentP2p && this.isWebRtcActive()) return;

    const path = `${this.getBasePath()}/players/${this.myUid}`;
    void this.db.set(path, pose).catch((err) => this.reportError(err, path));
  }

  /** Step 1: Host ONLY writes authoritative state to `match/state` at ~11 Hz */
  public publishHostState(rawState: Omit<MatchStateSnapshot, 'seq' | 'hostUid' | 'ts'>): void {
    if (!this.active || !this.code || !this.isHost) return;
    const now = this.db.now();
    if (now - this.lastStateWriteMs < MATCH_STATE_WRITE_INTERVAL_MS - 4) return;
    this.lastStateWriteMs = now;

    const state = compactMatchState({
      ...rawState,
      seq: ++this.lastStateSeqSent,
      hostUid: this.myUid,
      ts: now,
    });
    this.recordTx();

    const sentP2p = this.webrtc?.sendFast({ kind: 'state', state }) ?? false;
    if (sentP2p && this.isWebRtcActive()) return;

    const path = `${this.getBasePath()}/state`;
    void this.db.set(path, state).catch((err) => this.reportError(err, path));
  }

  /** Step 1: Push reliable discrete event to `match/events/{id}` */
  public async pushEvent(event: MatchEventPayload): Promise<void> {
    if (!this.active || !this.code) return;
    const path = `${this.getBasePath()}/events`;
    this.recordTx();
    try {
      await this.db.push(path, event);
    } catch (err) {
      this.reportError(err, path);
    }
  }

  public stop(): void {
    if (this.code && this.myUid) {
      const myPosePath = `lobbies/${this.code}/match/players/${this.myUid}`;
      this.db.cancelDisconnect(myPosePath);
      void this.db.remove(myPosePath).catch(() => {});
    }
    this.active = false;
    this.syncPhase = 'idle';
    this.startAt = null;
    this.hostTriggeredStart = false;
    for (const unsub of this.unsubs) {
      try {
        unsub();
      } catch {
        // ignore unsubscribe error
      }
    }
    this.unsubs.length = 0;
    if (this.webrtc) {
      this.webrtc.stop();
      this.webrtc = null;
    }
    this.lastWebRtcPacketMs = 0;
    this.lastPoseByUid.clear();
    this.seenEventIds.clear();
    this.loadedFlags.clear();
    this.txTimestamps.length = 0;
    this.rxTimestamps.length = 0;
    this.code = null;
  }
}
