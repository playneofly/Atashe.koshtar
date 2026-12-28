import assert from 'node:assert/strict';
import test from 'node:test';
import { buildArenaMap } from './map';
import {
  applyDeltaSnapshot,
  assignDeterministicSpawns,
  buildDeltaSnapshot,
  canMigrateFromSnapshot,
  clampInputFrame,
  compactSnapshot,
  getBotSpawnIndex,
  PoseInterpBuffer,
  PredictionEntry,
  reconcilePrediction,
  stepPlayerPhysics,
} from './netSim';
import { ClientInputFrame, INTERP_DELAY_MS, OnlineAuthoritativeSnapshot } from './onlineTypes';

const makeInput = (overrides: Partial<ClientInputFrame> = {}): ClientInputFrame => ({
  seq: 1,
  dt: 0.05,
  moveX: 0,
  moveY: 0,
  yaw: 0,
  pitch: 0,
  jump: false,
  crouch: false,
  sprint: false,
  defuse: false,
  slot: 2,
  reloading: false,
  shooting: false,
  ts: Date.now(),
  ...overrides,
});

const makeSampleSnapshot = (seq: number, overrides: Partial<OnlineAuthoritativeSnapshot> = {}): OnlineAuthoritativeSnapshot => ({
  seq,
  hostUid: 'host-1',
  roundNumber: 4,
  phase: 'live',
  phaseTimer: 63.45678,
  blueRounds: 2,
  redRounds: 1,
  blueLossStreak: 0,
  redLossStreak: 1,
  bomberTeam: 'blue',
  bombPlanted: true,
  plantedSiteId: 'A',
  bombTimer: 28.9123,
  bombDropped: false,
  bombX: 1.23456,
  bombY: 0.1234,
  bombZ: -4.9876,
  bombCarrierId: null,
  plantProgress: 0,
  defuseProgress: 0.3333,
  bannerText: null,
  bannerWin: null,
  players: [
    {
      uid: 'host-1',
      name: 'Host',
      team: 'blue',
      characterId: 'default',
      skinId: null,
      x: 0,
      y: 0,
      z: 10,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: 0,
      pitch: 0,
      hp: 100,
      armor: 100,
      hasHelmet: true,
      hasDefuseKit: true,
      hasTaser: false,
      money: 4000,
      alive: true,
      crouching: false,
      grounded: true,
      shooting: false,
      activeSlot: 1,
      primaryId: 'm4a4',
      pistolId: 'usps',
      weaponId: 'm4a4',
      grenadeCount: 0,
      kills: 2,
      deaths: 1,
      headshots: 1,
      ackSeq: 0,
    },
    {
      uid: 'u2',
      name: 'Ali',
      team: 'red',
      characterId: 'default',
      skinId: null,
      x: 3.14159,
      y: 0.004,
      z: -7.7777,
      vx: 1.111,
      vy: 0,
      vz: -2.222,
      yaw: 1.23456,
      pitch: -0.12345,
      hp: 76.4,
      armor: 89.6,
      hasHelmet: true,
      hasDefuseKit: false,
      hasTaser: false,
      money: 4350,
      alive: true,
      crouching: false,
      grounded: true,
      shooting: false,
      activeSlot: 1,
      primaryId: 'ak47',
      pistolId: 'glock18',
      weaponId: 'ak47',
      grenadeCount: 1,
      kills: 5,
      deaths: 2,
      headshots: 3,
      ackSeq: 120,
    },
  ],
  bots: [
    {
      id: 'b1',
      nameFa: 'ربات',
      team: 'blue',
      x: -2.3456,
      y: 0,
      z: 5.6789,
      yaw: 0.9876,
      pitch: 0,
      hp: 99.8,
      armor: 100,
      hasHelmet: true,
      hasDefuseKit: true,
      money: 3100,
      alive: true,
      crouching: false,
      weaponId: 'm4a4',
      shooting: false,
      carryingBomb: false,
      kills: 2,
      deaths: 1,
      headshots: 1,
    },
  ],
  ts: 1000 + seq * 50,
  ...overrides,
});

test('clampInputFrame sanitizes NaN, diagonal overshoot, pitch, dt, and slot', () => {
  const dirty = clampInputFrame({
    seq: -5.4,
    dt: 9.0,
    moveX: 3,
    moveY: 4,
    yaw: Number.NaN,
    pitch: 99,
    jump: true,
    crouch: false,
    sprint: true,
    defuse: false,
    slot: 99,
    reloading: false,
    shooting: false,
    ts: 123,
  });

  assert.equal(dirty.seq, 0);
  assert.equal(dirty.dt, 0.12);
  assert.ok(Math.abs(Math.hypot(dirty.moveX, dirty.moveY) - 1) < 1e-6);
  assert.equal(dirty.yaw, 0);
  assert.equal(dirty.pitch, 1.52);
  assert.equal(dirty.slot, 5);
});

test('assignDeterministicSpawns yields identical coordinates regardless of player array order', () => {
  const map = buildArenaMap('harbor');
  const orderA = [
    { uid: 'z-user', team: 'blue' as const },
    { uid: 'a-user', team: 'blue' as const },
    { uid: 'm-red', team: 'red' as const },
    { uid: 'b-red', team: 'red' as const },
  ];
  const orderB = [...orderA].reverse();

  const spawnsA = assignDeterministicSpawns(orderA, map);
  const spawnsB = assignDeterministicSpawns(orderB, map);

  for (const p of orderA) {
    assert.deepEqual(spawnsA.get(p.uid), spawnsB.get(p.uid));
  }
  assert.equal(spawnsA.get('a-user')?.spawnIndex, 0);
  assert.equal(spawnsA.get('z-user')?.spawnIndex, 1);
  assert.equal(getBotSpawnIndex('blue', 2, 0), 2);
});

test('stepPlayerPhysics moves forward, jumps, and stays inside arena bounds', () => {
  const map = buildArenaMap('harbor');
  const spawn = map.blueSpawns[0];
  const initial = {
    x: spawn.x,
    y: spawn.y,
    z: spawn.z,
    vx: 0,
    vy: 0,
    vz: 0,
    grounded: true,
    crouching: false,
  };

  const moved = stepPlayerPhysics(initial, makeInput({ moveY: 1, yaw: spawn.yaw }), 0.05, map, 1.0, false);
  const dist = Math.hypot(moved.x - initial.x, moved.z - initial.z);
  assert.ok(dist > 0.01, 'expected player to move forward');

  const jumped = stepPlayerPhysics(initial, makeInput({ jump: true }), 0.02, map, 1.0, false);
  assert.ok(jumped.vy > 0, 'expected upward velocity on jump');
  assert.equal(jumped.grounded, false);

  const clamped = stepPlayerPhysics(
    { ...initial, x: map.halfSize + 10, z: map.halfSize + 10 },
    makeInput(),
    0.05,
    map,
    1.0,
    false,
  );
  assert.ok(clamped.x <= map.halfSize - 0.64);
  assert.ok(clamped.z <= map.halfSize - 0.64);
});

test('reconcilePrediction returns smooth visual offsets on small error and snaps only on large teleport', () => {
  const map = buildArenaMap('harbor');
  const spawn = map.blueSpawns[0];

  const buffer: PredictionEntry[] = [
    {
      seq: 10,
      input: makeInput({ seq: 10, dt: 0.05, moveY: 1, yaw: 0 }),
      x: spawn.x,
      y: spawn.y,
      z: spawn.z,
      vx: 0,
      vy: 0,
      vz: 0,
      grounded: true,
    },
    {
      seq: 11,
      input: makeInput({ seq: 11, dt: 0.05, moveY: 1, yaw: 0 }),
      x: spawn.x,
      y: spawn.y,
      z: spawn.z - 0.1,
      vx: 0,
      vy: 0,
      vz: -2,
      grounded: true,
    },
  ];

  // Small error -> no snap, replays seq 11 and produces smooth visual offset
  const mild = reconcilePrediction(
    buffer,
    {
      x: spawn.x + 0.15,
      y: spawn.y,
      z: spawn.z,
      vx: 0,
      vy: 0,
      vz: 0,
      grounded: true,
      crouching: false,
      ackSeq: 10,
    },
    spawn.x,
    spawn.y,
    spawn.z - 0.1,
    map,
    1.0,
    4.5,
  );
  assert.equal(mild.snapped, false);
  assert.equal(mild.remainingBuffer.length, 1);
  assert.equal(mild.remainingBuffer[0].seq, 11);
  assert.ok(mild.errorDist > 0.1);
  assert.ok(Math.abs(mild.offsetX) > 0.05, 'expected non-zero smooth offsetX');

  // Huge divergence (respawn/teleport) -> snaps and clears buffer and offsets
  const big = reconcilePrediction(
    buffer,
    {
      x: spawn.x + 8,
      y: spawn.y,
      z: spawn.z + 8,
      vx: 0,
      vy: 0,
      vz: 0,
      grounded: true,
      crouching: false,
      ackSeq: 10,
    },
    spawn.x,
    spawn.y,
    spawn.z,
    map,
    1.0,
    4.5,
  );
  assert.equal(big.snapped, true);
  assert.equal(big.remainingBuffer.length, 0);
  assert.equal(big.state.x, spawn.x + 8);
  assert.equal(big.offsetX, 0);
});

test('PoseInterpBuffer interpolates smoothly with shortest yaw angle and drops out-of-order packets', () => {
  const buf = new PoseInterpBuffer();
  buf.push({ ts: 1000, x: 0, y: 0, z: 0, yaw: Math.PI - 0.1, pitch: 0 });
  buf.push({ ts: 1100, x: 10, y: 0, z: 0, yaw: -Math.PI + 0.1, pitch: 0.4 });
  // Out-of-order sample MUST be dropped
  buf.push({ ts: 1050, x: 999, y: 0, z: 0, yaw: 0, pitch: 0 });

  const mid = buf.sampleAt(1050);
  assert.ok(mid);
  assert.ok(Math.abs(mid.x - 5) < 1e-4);
  assert.ok(Math.abs(mid.pitch - 0.2) < 1e-4);
  // Crossing +PI -> -PI should pass through PI, NOT 0
  assert.ok(Math.abs(Math.abs(mid.yaw) - Math.PI) < 0.05, `expected yaw near +/-PI, got ${mid.yaw}`);

  // Bounded extrapolation <= 60ms
  const ext = buf.sampleAt(1500);
  assert.ok(ext);
  assert.ok(ext.x <= 16.01 && ext.x > 10);
});

test('buildDeltaSnapshot and applyDeltaSnapshot shrink payload, drop stale seq, and request keyframe if missing base', () => {
  const snap1 = compactSnapshot(makeSampleSnapshot(1));
  const full = buildDeltaSnapshot(null, snap1, true);
  assert.equal(full.full, true);

  // Move only one player slightly on seq 2
  const snap2Raw = makeSampleSnapshot(2);
  snap2Raw.players[1].x += 0.25;
  snap2Raw.phaseTimer -= 0.05;
  const snap2 = compactSnapshot(snap2Raw);

  const delta = buildDeltaSnapshot(snap1, snap2, false);
  assert.equal(delta.full, false);
  assert.ok(JSON.stringify(delta).length < JSON.stringify(full).length * 0.45, 'expected delta < 45% of full keyframe');

  // Client missing base asks for keyframe
  const noBase = applyDeltaSnapshot(null, delta);
  assert.equal(noBase.dropped, true);
  assert.equal(noBase.needsKeyframe, true);

  // Normal apply merges cleanly
  const appliedFull = applyDeltaSnapshot(null, full);
  assert.ok(appliedFull.snapshot);
  const appliedDelta = applyDeltaSnapshot(appliedFull.snapshot, delta);
  assert.ok(appliedDelta.snapshot);
  assert.equal(appliedDelta.dropped, false);
  assert.equal(appliedDelta.snapshot.players.find((p) => p.uid === 'u2')?.x, snap2.players[1].x);
  assert.equal(appliedDelta.snapshot.players.find((p) => p.uid === 'u2')?.money, 4350);

  // Out-of-order replay dropped
  const stale = applyDeltaSnapshot(appliedDelta.snapshot, delta);
  assert.equal(stale.dropped, true);
  assert.equal(stale.needsKeyframe, false);

  // Round-end summary propagates over incremental delta and clears cleanly
  const snap3Raw = makeSampleSnapshot(3);
  snap3Raw.phase = 'round_end';
  snap3Raw.phaseTimer = 5.0;
  snap3Raw.roundEndSummary = {
    winner: 'blue',
    playerWon: true,
    reasonFa: 'بمب خنثی شد',
    reasonKind: 'bomb_defused',
    blueRounds: 3,
    redRounds: 1,
    blueBonus: 3250,
    redBonus: 1900,
    mvpNameFa: 'کاپیتان',
    mvpTeam: 'blue',
    mvpKills: 3,
    mvpDamage: 280,
    mvpReasonFa: 'خنثی‌سازی بمب و ۳ کیل',
    moneyEarned: 3250,
  };
  const snap3 = compactSnapshot(snap3Raw);
  const deltaEnd = buildDeltaSnapshot(appliedDelta.snapshot, snap3, false);
  const appliedEnd = applyDeltaSnapshot(appliedDelta.snapshot, deltaEnd);
  assert.ok(appliedEnd.snapshot?.roundEndSummary);
  assert.equal(appliedEnd.snapshot?.roundEndSummary?.reasonKind, 'bomb_defused');
  assert.equal(appliedEnd.snapshot?.roundEndSummary?.mvpNameFa, 'کاپیتان');

  const snap4Raw = makeSampleSnapshot(4);
  snap4Raw.roundNumber = 4;
  snap4Raw.phase = 'buy';
  snap4Raw.roundEndSummary = null;
  const deltaNext = buildDeltaSnapshot(appliedEnd.snapshot!, compactSnapshot(snap4Raw), false);
  const appliedNext = applyDeltaSnapshot(appliedEnd.snapshot!, deltaNext);
  assert.equal(appliedNext.snapshot?.roundEndSummary, null);
});

test('compactSnapshot quantizes floats and canMigrateFromSnapshot preserves match state', () => {
  const c = compactSnapshot(makeSampleSnapshot(42));
  assert.equal(c.phaseTimer, 63.46);
  assert.equal(c.bombTimer, 28.91);
  assert.equal(c.players[1].x, 3.14);
  assert.equal(c.players[1].hp, 76);
  assert.equal(c.players[1].armor, 90);
  assert.equal(c.players[1].money, 4350);

  const migrated = canMigrateFromSnapshot(c, 'u2');
  assert.ok(migrated);
  assert.equal(migrated.hostUid, 'u2');
  assert.equal(migrated.seq, 43);
  assert.equal(migrated.blueRounds, 2);
  assert.equal(migrated.redRounds, 1);
  assert.equal(migrated.players[1].money, 4350);
  assert.equal(migrated.players[1].primaryId, 'ak47');
  assert.equal(migrated.bombPlanted, true);
  assert.equal(migrated.plantedSiteId, 'A');

  assert.equal(canMigrateFromSnapshot(null, 'u2'), null);
});

test('1v1 simulated 200ms RTT: deterministic spawns, smooth reconciliation (0 snaps), 100ms interpolation, compact deltas', () => {
  const map = buildArenaMap('harbor');
  const roster = [
    { uid: 'host', team: 'blue' as const },
    { uid: 'client', team: 'red' as const },
  ];
  const hostSpawns = assignDeterministicSpawns(roster, map);
  const clientSpawns = assignDeterministicSpawns([...roster].reverse(), map);
  assert.deepEqual(hostSpawns.get('client'), clientSpawns.get('client'));

  const cSp = hostSpawns.get('client')!;
  const hSp = hostSpawns.get('host')!;

  let hostRemote = { x: cSp.x, y: cSp.y, z: cSp.z, vx: 0, vy: 0, vz: 0, grounded: true, crouching: false, ackSeq: 0 };
  let clientLocal = { x: cSp.x, y: cSp.y, z: cSp.z, vx: 0, vy: 0, vz: 0, grounded: true, crouching: false };
  let predBuf: PredictionEntry[] = [];
  let lastHostSnap: OnlineAuthoritativeSnapshot | null = null;
  let clientBaseSnap: OnlineAuthoritativeSnapshot | null = null;
  const hostInterpOnClient = new PoseInterpBuffer();

  const uplinkQueue: Array<{ deliverAt: number; input: ClientInputFrame }> = [];
  const downlinkQueue: Array<{ deliverAt: number; delta: ReturnType<typeof buildDeltaSnapshot> }> = [];

  const dtMs = 50; // 20 Hz
  const oneWayMs = 100; // 200ms RTT
  let snapCount = 0;
  let totalDeltaBytes = 0;
  let totalFullBytes = 0;
  let hardSnaps = 0;
  let seq = 0;
  let snapSeq = 0;

  for (let tMs = 0; tMs <= 2000; tMs += dtMs) {
    // 1. Client steps local prediction and queues input with 100ms uplink latency
    seq += 1;
    const input = makeInput({ seq, dt: 0.05, moveY: tMs < 1500 ? 1 : 0, yaw: cSp.yaw, ts: tMs });
    clientLocal = stepPlayerPhysics(clientLocal, input, 0.05, map, 1.0, false);
    predBuf.push({
      seq,
      input,
      x: clientLocal.x,
      y: clientLocal.y,
      z: clientLocal.z,
      vx: clientLocal.vx,
      vy: clientLocal.vy,
      vz: clientLocal.vz,
      grounded: clientLocal.grounded,
    });
    uplinkQueue.push({ deliverAt: tMs + oneWayMs, input });

    // 2. Host receives due client inputs & steps authoritative state
    while (uplinkQueue.length > 0 && uplinkQueue[0].deliverAt <= tMs) {
      const pkt = uplinkQueue.shift()!;
      const stepped = stepPlayerPhysics(hostRemote, pkt.input, pkt.input.dt, map, 1.0, false);
      hostRemote = { ...stepped, ackSeq: pkt.input.seq };
    }

    // 3. Host moves too & sends compact delta snapshot at 20Hz with 100ms downlink
    const hostWalkX = hSp.x + (tMs / 1000) * 3.0;
    const nextAuth = makeSampleSnapshot(++snapSeq, {
      hostUid: 'host',
      ts: tMs,
      players: [
        { ...makeSampleSnapshot(1).players[0], uid: 'host', team: 'blue', x: hostWalkX, y: hSp.y, z: hSp.z, ackSeq: 0 },
        {
          ...makeSampleSnapshot(1).players[1],
          uid: 'client',
          team: 'red',
          x: hostRemote.x,
          y: hostRemote.y,
          z: hostRemote.z,
          vx: hostRemote.vx,
          vy: hostRemote.vy,
          vz: hostRemote.vz,
          ackSeq: hostRemote.ackSeq,
        },
      ],
    });
    const isFull = snapSeq === 1 || snapSeq % 20 === 0;
    const delta = buildDeltaSnapshot(lastHostSnap, nextAuth, isFull);
    totalDeltaBytes += JSON.stringify(delta).length;
    totalFullBytes += JSON.stringify(compactSnapshot(nextAuth)).length;
    lastHostSnap = compactSnapshot(nextAuth);
    downlinkQueue.push({ deliverAt: tMs + oneWayMs, delta });

    // 4. Client receives due deltas, reconciles smoothly, feeds 100ms interp buffer
    while (downlinkQueue.length > 0 && downlinkQueue[0].deliverAt <= tMs) {
      const pkt = downlinkQueue.shift()!;
      const applied = applyDeltaSnapshot(clientBaseSnap, pkt.delta);
      if (applied.snapshot) {
        clientBaseSnap = applied.snapshot;
        snapCount += 1;
        const myAuth = applied.snapshot.players.find((p) => p.uid === 'client')!;
        const rec = reconcilePrediction(predBuf, myAuth, clientLocal.x, clientLocal.y, clientLocal.z, map, 1.0, 4.5);
        predBuf = rec.remainingBuffer;
        if (rec.snapped) hardSnaps += 1;
        clientLocal = rec.state;

        const hostAuth = applied.snapshot.players.find((p) => p.uid === 'host')!;
        hostInterpOnClient.push({ ts: tMs, x: hostAuth.x, y: hostAuth.y, z: hostAuth.z, yaw: hostAuth.yaw, pitch: hostAuth.pitch });
      }
    }
  }

  assert.equal(hardSnaps, 0, 'expected ZERO hard snaps under 200ms RTT');
  assert.ok(snapCount >= 35, `expected continuous snapshots, got ${snapCount}`);
  assert.ok(totalDeltaBytes < totalFullBytes * 0.65, `expected delta compression savings (${totalDeltaBytes} vs ${totalFullBytes})`);
  const distAfterStop = Math.hypot(clientLocal.x - hostRemote.x, clientLocal.z - hostRemote.z);
  assert.ok(distAfterStop < 0.05, `expected client to converge tightly with host after stopping, error=${distAfterStop}`);

  const interpPose = hostInterpOnClient.sampleAt(2000 - INTERP_DELAY_MS);
  assert.ok(interpPose && interpPose.x > hSp.x + 2, 'expected smooth interpolated host pose');
});
