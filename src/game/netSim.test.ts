import assert from 'node:assert/strict';
import test from 'node:test';
import { buildArenaMap } from './map';
import {
  canMigrateFromSnapshot,
  clampInputFrame,
  compactSnapshot,
  PredictionEntry,
  reconcilePrediction,
  stepPlayerPhysics,
} from './netSim';
import { ClientInputFrame, OnlineAuthoritativeSnapshot } from './onlineTypes';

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

test('reconcilePrediction replays unacked inputs on small error and snaps on large divergence', () => {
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

  // Small error -> no snap, replays seq 11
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
    map,
    1.0,
    2.6,
  );
  assert.equal(mild.snapped, false);
  assert.equal(mild.remainingBuffer.length, 1);
  assert.equal(mild.remainingBuffer[0].seq, 11);
  assert.ok(mild.errorDist > 0.1);

  // Huge divergence (respawn/teleport) -> snaps and clears buffer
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
    map,
    1.0,
    2.6,
  );
  assert.equal(big.snapped, true);
  assert.equal(big.remainingBuffer.length, 0);
  assert.equal(big.state.x, spawn.x + 8);
});

test('compactSnapshot quantizes floats and canMigrateFromSnapshot preserves match state', () => {
  const snap: OnlineAuthoritativeSnapshot = {
    seq: 42,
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
    ts: 1000,
  };

  const c = compactSnapshot(snap);
  assert.equal(c.phaseTimer, 63.46);
  assert.equal(c.bombTimer, 28.91);
  assert.equal(c.players[0].x, 3.14);
  assert.equal(c.players[0].hp, 76);
  assert.equal(c.players[0].armor, 90);
  assert.equal(c.players[0].money, 4350);

  const migrated = canMigrateFromSnapshot(c, 'u2');
  assert.ok(migrated);
  assert.equal(migrated.hostUid, 'u2');
  assert.equal(migrated.seq, 43);
  assert.equal(migrated.blueRounds, 2);
  assert.equal(migrated.redRounds, 1);
  assert.equal(migrated.players[0].money, 4350);
  assert.equal(migrated.players[0].primaryId, 'ak47');
  assert.equal(migrated.bombPlanted, true);
  assert.equal(migrated.plantedSiteId, 'A');

  assert.equal(canMigrateFromSnapshot(null, 'u2'), null);
});
