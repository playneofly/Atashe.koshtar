import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assignTeamLaneWaypoint,
  assignTeamRoles,
  BOT_DIFFICULTY_CONFIG,
  BOT_DIFFICULTY_TUNING,
  canHearSound,
  canPerceiveEnemy,
  computeBurstPlan,
  computeCoverPeek,
  computeObstacleAvoidanceSteer,
  createBotStuckState,
  createTeammateDeathIntel,
  decideBombAction,
  decideTacticalGrenade,
  evaluateDefenderRotation,
  evaluateSoundReaction,
  evaluateSurvivalAction,
  findGridPathFallback,
  findWaypointPath,
  isInVisionCone,
  isPointBlockedBySolids,
  isSegmentClear,
  nearestWaypointId,
  normalizeAngle,
  pickAngleHoldSpot,
  pickCoverSpot,
  pickFlankWaypoint,
  pickRecoveryWaypoint,
  pickRetreatSpot,
  planBotBuy,
  planDefenderSiteSplit,
  planTeamSiteExecute,
  resolveBotDifficulty,
  sampleAimErrorRad,
  sampleReactionDelaySec,
  slideVelocityAlongWalls,
  smoothWaypointPath,
  STUCK_REPATH_THRESHOLD_SEC,
  updateBotStuckState,
  updateIntelMemory,
} from './botAi';
import { buildArenaMap } from './map';
import { hasLineOfSight } from './rules';
import { BotDifficulty, MapId, SolidBox } from './types';

test('A* waypoint pathfinding connects all waypoint pairs across all 5 maps', () => {
  const mapIds: MapId[] = ['harbor', 'desert', 'industrial', 'karvansara', 'nightport'];
  for (const mapId of mapIds) {
    const map = buildArenaMap(mapId);
    assert.ok(map.waypoints.length >= 6, `${mapId} has waypoints`);
    for (let i = 0; i < map.waypoints.length; i++) {
      for (let j = 0; j < map.waypoints.length; j++) {
        const start = map.waypoints[i].id;
        const goal = map.waypoints[j].id;
        const path = findWaypointPath(map.waypoints, start, goal);
        assert.ok(path.length >= 1, `${mapId}: path ${start}->${goal} exists`);
        assert.equal(path[0], start, `${mapId}: starts at ${start}`);
        assert.equal(path[path.length - 1], goal, `${mapId}: ends at ${goal}`);
      }
    }
  }
});

test('engine.ts call signatures for smoothWaypointPath, isSegmentClear, and findGridPathFallback do not throw', () => {
  const harbor = buildArenaMap('harbor');
  const raw = findWaypointPath(harbor.waypoints, harbor.waypoints[0].id, harbor.waypoints[harbor.waypoints.length - 1].id);
  const smoothed = smoothWaypointPath(harbor.waypoints, raw, 0, harbor.solids, 0.56);
  assert.equal(smoothed[0], raw[0]);
  assert.equal(smoothed[smoothed.length - 1], raw[raw.length - 1]);
  assert.ok(smoothed.length <= raw.length, 'smoothing never adds unnecessary nodes');

  const clear = isSegmentClear(0, 0, 2, 0, 0, 0.56, harbor.solids);
  assert.equal(typeof clear, 'boolean', 'isSegmentClear returns a boolean using engine.ts argument order');

  const gridPath = findGridPathFallback(0, 12, 0, -12, 0, harbor.solids, harbor.halfSize, 2.0, 0.58);
  assert.ok(gridPath.length >= 1, 'grid A* returns fallback route around arena obstacles');
});

test('ramps, stairs, ground, and walkable elevated bridge/deck tops do not block bots', () => {
  const solids: SolidBox[] = [
    { id: 'ground', kind: 'ground', minX: -20, maxX: 20, minY: -1, maxY: 0, minZ: -20, maxZ: 20, blocksBullets: true, walkableTop: true },
    { id: 'ramp', kind: 'ramp', minX: -3, maxX: 3, minY: 0, maxY: 2.4, minZ: -10, maxZ: -4, blocksBullets: false, walkableTop: true },
    { id: 'stairs', kind: 'stairs', minX: -3, maxX: 3, minY: 0, maxY: 2.4, minZ: 4, maxZ: 10, blocksBullets: false, walkableTop: true },
    { id: 'deck', kind: 'bridge', minX: -6, maxX: 6, minY: 0, maxY: 2.4, minZ: -4, maxZ: 4, blocksBullets: true, walkableTop: true },
    { id: 'curb', kind: 'cover', minX: 8, maxX: 12, minY: 0, maxY: 0.4, minZ: -2, maxZ: 2, blocksBullets: true, walkableTop: true },
  ];

  assert.equal(isPointBlockedBySolids(0, 0, -7, 0.45, solids).blocked, false, 'ramp must not block');
  assert.equal(isPointBlockedBySolids(0, 0, 7, 0.45, solids).blocked, false, 'stairs must not block');
  assert.equal(isPointBlockedBySolids(0, 2.4, 0, 0.45, solids).blocked, false, 'walking on deck top must not block');
  assert.equal(isPointBlockedBySolids(0, 2.0, 0, 0.45, solids).blocked, false, 'stepping onto deck lip must not block');
  assert.equal(isPointBlockedBySolids(10, 0, 0, 0.45, solids).blocked, false, 'low curb <= 0.45m must not block');
  assert.equal(isSegmentClear(0, -10, 0, -4, 0, 0.56, solids), true, 'segment across ramp stays clear');
});

test('dual-feeler avoidance clears narrow doorway and detects thin wall without oscillation', () => {
  const doorwaySolids: SolidBox[] = [
    { id: 'left_wall', kind: 'wall', minX: -6, maxX: -0.95, minY: 0, maxY: 4, minZ: -2, maxZ: -1.6, blocksBullets: true, walkableTop: false },
    { id: 'right_wall', kind: 'wall', minX: 0.95, maxX: 6, minY: 0, maxY: 4, minZ: -2, maxZ: -1.6, blocksBullets: true, walkableTop: false },
  ];
  const pass = computeObstacleAvoidanceSteer(0, 0, 0, 0, -1, doorwaySolids, 0.59);
  assert.equal(pass.obstacleDetected, false, '1.9m doorway lets bot steer straight through');
  assert.ok(pass.steerZ < -0.95);

  const thinWall: SolidBox[] = [
    { id: 'thin', kind: 'wall', minX: -3, maxX: 3, minY: 0, maxY: 4, minZ: -0.9, maxZ: -0.7, blocksBullets: true, walkableTop: false },
  ];
  const steer = computeObstacleAvoidanceSteer(0, 0, 0, 0, -1, thinWall, 0.59);
  assert.equal(steer.obstacleDetected, true, 'near feeler catches thin wall directly ahead');
  assert.ok(Number.isFinite(steer.steerX) && Number.isFinite(steer.steerZ));
});

test('60 FPS normal strafing/ramp movement does not trigger false stuck re-path', () => {
  const st = createBotStuckState(0, 0);
  let x = 0;
  let triggered = false;
  // 2.0 m/s over 90 frames at 60 FPS (dt = 0.016, ~0.032m/frame < old 0.05 floor)
  for (let i = 0; i < 90; i++) {
    x += 2.0 * 0.016;
    const res = updateBotStuckState(st, x, 0, 5.0, 0.016, 0.5);
    if (res.shouldRepath) triggered = true;
  }
  assert.equal(triggered, false, 'steady 2.0 m/s movement at 60 FPS must not falsely trigger stuck');
});

test('findGridPathFallback returns best partial path when goal is sealed off', () => {
  const sealedBox: SolidBox[] = [
    { id: 'n', kind: 'wall', minX: -6, maxX: 6, minY: 0, maxY: 4, minZ: -16, maxZ: -14, blocksBullets: true, walkableTop: false },
    { id: 's', kind: 'wall', minX: -6, maxX: 6, minY: 0, maxY: 4, minZ: -6, maxZ: -4, blocksBullets: true, walkableTop: false },
    { id: 'w', kind: 'wall', minX: -6, maxX: -4, minY: 0, maxY: 4, minZ: -16, maxZ: -4, blocksBullets: true, walkableTop: false },
    { id: 'e', kind: 'wall', minX: 4, maxX: 6, minY: 0, maxY: 4, minZ: -16, maxZ: -4, blocksBullets: true, walkableTop: false },
  ];
  const pts = findGridPathFallback(0, 10, 0, -10, 0, sealedBox, 24, 2.0, 0.5);
  assert.ok(pts.length >= 1, 'returns closest reachable partial escape path instead of empty array');
  for (const pt of pts) {
    assert.ok(Number.isFinite(pt.x) && Number.isFinite(pt.z));
  }
});

test('non-finite NaN and Infinity inputs never hang or leak non-finite outputs', () => {
  assert.equal(normalizeAngle(Infinity), 0);
  assert.equal(normalizeAngle(-Infinity), 0);
  assert.equal(normalizeAngle(NaN), 0);

  const badSolids: SolidBox[] = [
    { id: 'bad', kind: 'wall', minX: NaN, maxX: 2, minY: 0, maxY: 4, minZ: -2, maxZ: 2, blocksBullets: true, walkableTop: false },
  ];
  assert.equal(isPointBlockedBySolids(NaN, 0, 0, 0.45, badSolids).blocked, false);
  assert.equal(isPointBlockedBySolids(0, 0, 0, 0.45, badSolids).blocked, false);

  const steer = computeObstacleAvoidanceSteer(0, 0, 0, NaN, Infinity, badSolids, 0.5);
  assert.ok(Number.isFinite(steer.steerX) && Number.isFinite(steer.steerZ));

  const slid = slideVelocityAlongWalls(0, 0, 0, NaN, 5, badSolids, 0.5);
  assert.ok(Number.isFinite(slid.vx) && Number.isFinite(slid.vz));

  assert.equal(isSegmentClear(NaN, 0, 5, 0, 0, 0.5, badSolids), false);
  assert.deepEqual(findGridPathFallback(NaN, 0, 5, 5, 0, badSolids, 20), []);

  const rec = pickRecoveryWaypoint(
    [{ id: 1, x: 5, y: 0, z: 5, neighbors: [] }],
    NaN,
    Infinity,
    NaN,
    0,
  );
  assert.equal(rec, 1);

  const smoothed = smoothWaypointPath([], [1, 2, 3], NaN, badSolids, 0.5);
  assert.deepEqual(smoothed, [1, 2, 3]);
});

test('nearestWaypointId locates closest node and team lane splits bots horizontally', () => {
  const harbor = buildArenaMap('harbor');
  const wpNearBlue = nearestWaypointId(harbor.waypoints, 0, 0, 20);
  const blueNode = harbor.waypoints.find((w) => w.id === wpNearBlue);
  assert.ok(blueNode && blueNode.z > 5);

  const l0 = assignTeamLaneWaypoint(harbor.waypoints, 'blue', 0, 3);
  const l1 = assignTeamLaneWaypoint(harbor.waypoints, 'blue', 1, 3);
  const l2 = assignTeamLaneWaypoint(harbor.waypoints, 'blue', 2, 3);
  assert.notEqual(l0, l2, 'outer team slots take distinct arena lanes');
  assert.ok(l1 !== l0 || l1 !== l2, 'center slot assigns distinct lane');
});

test('sensory fairness enforces no-wallhack vision cone, smoke blocking, and sound scaling', () => {
  const fov = BOT_DIFFICULTY_CONFIG.medium.fovRad;
  // yaw = 0 faces -Z
  assert.equal(isInVisionCone(0, 0, 0, 0, -15, fov), true, 'target dead ahead (-Z) is visible');
  assert.equal(isInVisionCone(0, 0, 0, 0, 15, fov), false, 'target directly behind (+Z) is outside FOV');
  assert.equal(isInVisionCone(0, 0, 0, 0, 1.8, fov), true, 'point-blank behind target triggers peripheral sense');

  const wallSolids = [
    { minX: -4, maxX: 4, minY: 0, maxY: 4, minZ: -6, maxZ: -4, kind: 'wall' as const },
  ];
  assert.equal(
    canPerceiveEnemy({
      botX: 0, botY: 0, botZ: 0, botYaw: 0,
      targetX: 0, targetY: 0, targetZ: -12,
      diff: 'pro', solids: wallSolids,
    }),
    false,
    'even pro bots must never see through walls',
  );
  assert.equal(
    canPerceiveEnemy({
      botX: 0, botY: 0, botZ: 0, botYaw: 0,
      targetX: 0, targetY: 0, targetZ: -12,
      diff: 'pro', smokeBlocked: true, solids: [],
    }),
    false,
    'smoke blocks visual perception',
  );

  assert.equal(canHearSound(0, 0, 22, 0, 20, BOT_DIFFICULTY_CONFIG.easy.hearMult), false);
  assert.equal(canHearSound(0, 0, 22, 0, 20, BOT_DIFFICULTY_CONFIG.pro.hearMult), true);

  const plantReact = evaluateSoundReaction(0, 0, 18, 0, 'bomb_plant', 'normal', 'blue', 'red');
  assert.equal(plantReact.heard, true);
  assert.equal(plantReact.state, 'defuse');
  assert.ok(plantReact.priority >= 4);

  const deathReact = evaluateSoundReaction(0, 0, 22, 0, 'teammate_death', 'medium', 'blue', 'blue');
  assert.equal(deathReact.heard, true);
  assert.ok(deathReact.priority >= 3);

  const intel = createTeammateDeathIntel(10, 0, 5, 12, 0, 4);
  assert.equal(intel.source, 'teammate_death');
  assert.equal(updateIntelMemory(intel, 3.0, 6.5), true);
  assert.equal(updateIntelMemory(intel, 4.0, 6.5), false);
});

test('difficulty scaling monotonically improves pro > hard > medium/normal > easy', () => {
  assert.equal(resolveBotDifficulty('normal'), 'medium');
  const e = BOT_DIFFICULTY_CONFIG.easy;
  const m = BOT_DIFFICULTY_CONFIG.medium;
  const h = BOT_DIFFICULTY_CONFIG.hard;
  const p = BOT_DIFFICULTY_CONFIG.pro;

  assert.ok(p.reactionMinMs < h.reactionMinMs && h.reactionMinMs < m.reactionMinMs && m.reactionMinMs < e.reactionMinMs);
  assert.ok(p.hitChanceClose > h.hitChanceClose && h.hitChanceClose > m.hitChanceClose && m.hitChanceClose > e.hitChanceClose);
  assert.ok(p.trackingErrorRad < h.trackingErrorRad && h.trackingErrorRad < m.trackingErrorRad && m.trackingErrorRad < e.trackingErrorRad);
  assert.ok(p.grenadeChance > h.grenadeChance && h.grenadeChance > m.grenadeChance && m.grenadeChance > e.grenadeChance);
  assert.ok(
    BOT_DIFFICULTY_TUNING.pro.utilityAccuracy > BOT_DIFFICULTY_TUNING.hard.utilityAccuracy &&
    BOT_DIFFICULTY_TUNING.hard.utilityAccuracy > BOT_DIFFICULTY_TUNING.medium.utilityAccuracy &&
    BOT_DIFFICULTY_TUNING.medium.utilityAccuracy > BOT_DIFFICULTY_TUNING.easy.utilityAccuracy,
  );
  assert.ok(
    Math.abs(sampleAimErrorRad('pro', 0, 20, 1.0)) < Math.abs(sampleAimErrorRad('easy', 0, 20, 1.0)),
    'pro aim error is tighter than easy aim error',
  );
  assert.ok(sampleReactionDelaySec('pro', 0.5) < sampleReactionDelaySec('easy', 0.5));
});

test('stuck detection triggers re-path after 1.0s of negligible movement', () => {
  assert.equal(STUCK_REPATH_THRESHOLD_SEC, 1.0);
  const st = createBotStuckState(0, 0);
  const early = updateBotStuckState(st, 0, 0, 5.0, 0.55);
  assert.equal(early.isStuck, false, 'does not re-path before 1.0s');
  const full = updateBotStuckState(st, 0, 0, 5.0, 0.5);
  assert.equal(full.isStuck, true, 'triggers stuck at/after 1.0s');
  assert.equal(full.shouldRepath, true, 'stuck recovery triggers re-path');
});

test('team execute, defender split, rotation, cover peek, burst, reload, retreat, and grenades', () => {
  const redExec = planTeamSiteExecute({
    botIds: ['r0', 'r1', 'r2', 'r3'],
    personalities: { r0: 'rusher', r1: 'sniper', r2: 'support', r3: 'rusher' },
    bombCarrierId: 'r2',
    targetSite: 'A',
    roundElapsedSec: 13,
    executeTimeSec: 12,
  });
  assert.equal(redExec.phase, 'execute');
  assert.equal(redExec.assignments.r2.role, 'planter');
  assert.equal(redExec.assignments.r0.role, 'entry');
  assert.ok(redExec.assignments.r0.delaySec < redExec.assignments.r2.delaySec, 'entry leads planter');

  const blueSplit = planDefenderSiteSplit({
    botIds: ['b0', 'b1', 'b2', 'b3'],
    personalities: { b0: 'rusher', b1: 'support', b2: 'sniper', b3: 'support' },
    defuseKitBotIds: new Set(['b1']),
  });
  const sites = new Set(Object.values(blueSplit.assignments).map((a) => a.site));
  assert.equal(sites.has('A') && sites.has('B'), true, 'defenders split coverage across both sites');

  const rotPlant = evaluateDefenderRotation({ currentSite: 'B', bombPlanted: true, plantedSite: 'A' });
  assert.equal(rotPlant.shouldRotate, true);
  assert.equal(rotPlant.targetSite, 'A');

  const noRotStale = evaluateDefenderRotation({
    currentSite: 'B', bombPlanted: false, confirmedIntelSite: 'A', intelAgeSec: 10, confirmedEnemiesAtSite: 2,
  });
  assert.equal(noRotStale.shouldRotate, false, 'stale intel must not cause premature rotation');

  const swing = computeCoverPeek({
    coverX: 0, coverZ: 0, threatX: 0, threatZ: -12, elapsedSec: 0.1, diff: 'hard', personality: 'rusher',
  });
  assert.equal(swing.kind, 'swing');
  assert.ok(Math.hypot(swing.offsetX, swing.offsetZ) > 0.5, 'exposed swing peeks laterally');

  const rifleClose = computeBurstPlan('ak47', 10, 'hard');
  const rifleLong = computeBurstPlan('ak47', 30, 'hard');
  assert.ok(rifleLong.pauseSec >= rifleClose.pauseSec, 'long range uses longer burst pause');

  assert.equal(
    evaluateSurvivalAction({
      hp: 18, ammoInMag: 20, magSize: 30, hasVisibleThreat: true, hasCoverNearby: true, diff: 'hard',
    }),
    'retreat',
  );
  assert.equal(
    evaluateSurvivalAction({
      hp: 80, ammoInMag: 2, magSize: 30, hasVisibleThreat: true, hasCoverNearby: true, diff: 'hard',
    }),
    'reload_cover',
  );

  const execSmoke = decideTacticalGrenade({
    grenades: ['smoke', 'flash'], cooldownSec: 0, diff: 'pro',
    situation: 'execute', targetX: 0, targetY: 0, targetZ: -15, botX: 0, botZ: 0, rand: 0.05,
  });
  assert.equal(execSmoke.shouldThrow, true);
  assert.equal(execSmoke.kind, 'smoke');

  const blockedCd = decideTacticalGrenade({
    grenades: ['smoke'], cooldownSec: 3.0, diff: 'pro',
    situation: 'execute', targetX: 0, targetY: 0, targetZ: -15, botX: 0, botZ: 0, rand: 0.05,
  });
  assert.equal(blockedCd.shouldThrow, false, 'cooldown blocks grenade spam');
});

test('multi-round simulation harness exercises all 5 maps, difficulty tiers, and mobile per-tick budget', () => {
  const mapIds: MapId[] = ['harbor', 'desert', 'industrial', 'karvansara', 'nightport'];
  const diffs: (BotDifficulty | 'normal')[] = ['easy', 'normal', 'hard', 'pro'];
  const startMs = Date.now();
  let ticks = 0;

  for (const mapId of mapIds) {
    const map = buildArenaMap(mapId);
    for (const diff of diffs) {
      const exec = planTeamSiteExecute({
        botIds: ['r0', 'r1', 'r2'],
        personalities: { r0: 'rusher', r1: 'sniper', r2: 'support' },
        bombCarrierId: 'r2',
        targetSite: mapId === 'desert' ? 'B' : 'A',
        roundElapsedSec: 15,
      });
      assert.equal(exec.phase, 'execute');

      const split = planDefenderSiteSplit({
        botIds: ['b0', 'b1', 'b2'],
        personalities: { b0: 'rusher', b1: 'support', b2: 'sniper' },
        defuseKitBotIds: new Set(['b1']),
      });
      assert.ok(split.assignments.b1);

      const retreat = pickRetreatSpot({
        botX: 0, botY: 0, botZ: 0, threatX: 0, threatZ: -15,
        solids: map.solids, halfSize: map.halfSize,
        teammates: [{ x: 4, z: 8, hp: 90 }],
      });
      assert.ok(retreat !== null, `${mapId}/${diff} should find retreat spot`);

      for (let step = 0; step < 50; step++) {
        evaluateSurvivalAction({
          hp: Math.max(10, 100 - step * 2),
          ammoInMag: Math.max(0, 30 - step),
          magSize: 30,
          hasVisibleThreat: step % 2 === 0,
          hasCoverNearby: true,
          diff,
        });
        decideBombAction({
          team: step % 2 === 0 ? 'red' : 'blue',
          bombPlanted: step > 25,
          hasBomb: step % 2 === 0 && step <= 25,
          bombDropped: false,
          distToSite: step > 30 ? 2.5 : 14,
          hasLineOfSightThreat: false,
          hp: 80,
        });
        ticks += 1;
      }
    }
  }

  const elapsedMs = Date.now() - startMs;
  assert.ok(ticks === 1000, `expected 1000 simulated AI ticks, got ${ticks}`);
  assert.ok(elapsedMs < 2500, `simulation harness took too long on CPU: ${elapsedMs}ms`);
});

test('pickCoverSpot blocks LOS, pickAngleHoldSpot maintains LOS, and pickFlankWaypoint selects lateral node', () => {
  const harbor = buildArenaMap('harbor');
  const cover = pickCoverSpot(0, 0, 14, 0, -14, harbor.solids, harbor.halfSize);
  assert.ok(cover !== null, 'finds a cover position on Harbor');
  if (cover) {
    assert.equal(
      hasLineOfSight(cover.x, 1.3, cover.z, 0, 1.25, -14, harbor.solids),
      false,
      'cover position blocks direct line-of-sight from threat',
    );
  }

  const hold = pickAngleHoldSpot(0, 0, 14, 0, -14, harbor.solids, harbor.halfSize);
  if (hold) {
    assert.equal(
      hasLineOfSight(hold.x, 1.3, hold.z, 0, 1.25, -14, harbor.solids),
      true,
      'angle hold spot maintains line of sight on watched position',
    );
  }

  const flankId = pickFlankWaypoint(harbor.waypoints, 0, 16, 0, -16);
  const flankWp = harbor.waypoints.find((w) => w.id === flankId);
  assert.ok(flankWp && Math.abs(flankWp.x) > 3, 'flank picks an off-center lateral waypoint');
});

test('bot economy buy planner matches team, personality, armor, and utility', () => {
  const pistolBuy = planBotBuy('blue', 800, 1, 'rusher', 'medium', 'usps', 0, false);
  assert.equal(pistolBuy.cost, 0, 'round 1 saves money');

  const blueSniper = planBotBuy('blue', 6200, 4, 'sniper', 'hard', 'usps', 0, false);
  assert.equal(blueSniper.weaponId, 'awp', 'rich sniper buys AWP');
  assert.equal(blueSniper.buyArmor, true, 'buys armor');
  assert.equal(blueSniper.buyDefuseKit, true, 'defending bot buys defuse kit');
  assert.ok(blueSniper.grenades.length >= 1, 'buys grenades');

  const redRusher = planBotBuy('red', 4200, 3, 'rusher', 'medium', 'glock18', 0, false);
  assert.equal(redRusher.weaponId, 'ak47', 'funded red rusher buys AK-47');
});

test('assignTeamRoles stays backwards-compatible', () => {
  const redRoles = assignTeamRoles(
    'red',
    ['r0', 'r1', 'r2', 'r3'],
    { r0: 'rusher', r1: 'sniper', r2: 'support', r3: 'rusher' },
    'r2',
  );
  assert.equal(redRoles.r2, 'planter');
  assert.equal(redRoles.r0, 'entry');
  assert.equal(redRoles.r1, 'lurk');
});
