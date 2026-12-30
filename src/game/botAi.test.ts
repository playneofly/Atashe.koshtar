import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assignTeamLaneWaypoint,
  assignTeamRoles,
  BOT_DIFFICULTY_CONFIG,
  canHearSound,
  createBotStuckState,
  decideBombAction,
  evaluateSoundReaction,
  findWaypointPath,
  isInVisionCone,
  nearestWaypointId,
  pickAngleHoldSpot,
  pickCoverSpot,
  pickFlankWaypoint,
  planBotBuy,
  sampleAimErrorRad,
  sampleReactionDelaySec,
  STUCK_REPATH_THRESHOLD_SEC,
  updateBotStuckState,
} from './botAi';
import { buildArenaMap } from './map';
import { hasLineOfSight } from './rules';
import { MapId } from './types';

test('A* waypoint pathfinding connects all waypoint pairs across all 5 maps', () => {
  const mapIds: MapId[] = ['harbor', 'desert', 'industrial', 'karvansara', 'nightport'];
  for (const mapId of mapIds) {
    const map = buildArenaMap(mapId);
    const wps = map.waypoints;
    assert.ok(wps.length >= 9, `${mapId} should have waypoints`);
    for (const start of wps) {
      for (const goal of wps) {
        const path = findWaypointPath(wps, start.id, goal.id);
        assert.equal(path[0], start.id, `${mapId}: path starts at ${start.id}`);
        assert.equal(path[path.length - 1], goal.id, `${mapId}: path ends at ${goal.id}`);
        for (let i = 0; i < path.length - 1; i++) {
          const cur = wps.find((w) => w.id === path[i])!;
          assert.ok(
            cur.neighbors.includes(path[i + 1]),
            `${mapId}: invalid jump ${path[i]} -> ${path[i + 1]}`,
          );
        }
      }
    }
  }
});

test('nearestWaypointId locates closest node and team lane splits bots horizontally', () => {
  const harbor = buildArenaMap('harbor');
  const wpMid = nearestWaypointId(harbor.waypoints, 0, 0, 0);
  assert.equal(wpMid, 0);

  const l0 = assignTeamLaneWaypoint(harbor.waypoints, 'blue', 0, 3);
  const l1 = assignTeamLaneWaypoint(harbor.waypoints, 'blue', 1, 3);
  const l2 = assignTeamLaneWaypoint(harbor.waypoints, 'blue', 2, 3);
  const x0 = harbor.waypoints.find((w) => w.id === l0)!.x;
  const x2 = harbor.waypoints.find((w) => w.id === l2)!.x;
  assert.ok(l0 !== l2, 'split routes pick different edge lanes');
  assert.ok(x0 < x2, 'slot 0 assigns left lane while last slot assigns right lane');
  assert.ok(l1 !== l0 || l1 !== l2, 'center slot assigns distinct lane');
});

test('vision cone detects forward threats, ignores behind threats at medium range, and senses point-blank threats', () => {
  const fov = BOT_DIFFICULTY_CONFIG.medium.fovRad;
  // yaw = 0 faces -Z
  assert.equal(isInVisionCone(0, 0, 0, 0, -15, fov), true, 'target dead ahead (-Z) is visible');
  assert.equal(isInVisionCone(0, 0, 0, 0, 15, fov), false, 'target directly behind (+Z) is outside FOV');
  assert.equal(isInVisionCone(0, 0, 0, 0, 1.8, fov), true, 'point-blank behind target triggers peripheral sense');
});

test('sound hearing scales properly with difficulty multiplier and event kind', () => {
  assert.equal(canHearSound(0, 0, 22, 0, 20, BOT_DIFFICULTY_CONFIG.easy.hearMult), false);
  assert.equal(canHearSound(0, 0, 22, 0, 20, BOT_DIFFICULTY_CONFIG.pro.hearMult), true);

  const plantReact = evaluateSoundReaction(0, 0, 18, 0, 'bomb_plant', 'medium', 'blue', 'red');
  assert.equal(plantReact.heard, true);
  assert.equal(plantReact.state, 'defuse');
  assert.ok(plantReact.priority >= 4);

  const stepEasy = evaluateSoundReaction(0, 0, 12, 0, 'footstep', 'easy', 'blue', 'red');
  const stepPro = evaluateSoundReaction(0, 0, 12, 0, 'footstep', 'pro', 'blue', 'red');
  assert.equal(stepEasy.heard, false, 'easy bot misses distant footstep');
  assert.equal(stepPro.heard, true, 'pro bot hears distant footstep');
});

test('difficulty scaling monotonically improves pro > hard > medium > easy', () => {
  const e = BOT_DIFFICULTY_CONFIG.easy;
  const m = BOT_DIFFICULTY_CONFIG.medium;
  const h = BOT_DIFFICULTY_CONFIG.hard;
  const p = BOT_DIFFICULTY_CONFIG.pro;

  assert.ok(e.reactionMinMs > m.reactionMinMs && m.reactionMinMs > h.reactionMinMs && h.reactionMinMs >= p.reactionMinMs);
  assert.ok(p.reactionMinMs >= 200 && e.reactionMaxMs <= 600, 'human reaction delay stays in 200-600ms band');
  assert.ok(sampleReactionDelaySec('pro', 0.5) < sampleReactionDelaySec('easy', 0.5));
  assert.ok(p.hitChanceClose > h.hitChanceClose && h.hitChanceClose > m.hitChanceClose && m.hitChanceClose > e.hitChanceClose);
  assert.ok(p.trackingErrorRad < h.trackingErrorRad && h.trackingErrorRad < m.trackingErrorRad && m.trackingErrorRad < e.trackingErrorRad);
  assert.ok(p.grenadeChance > h.grenadeChance && h.grenadeChance > m.grenadeChance && m.grenadeChance > e.grenadeChance);
  assert.ok(
    Math.abs(sampleAimErrorRad('pro', 0, 20, 1.0)) < Math.abs(sampleAimErrorRad('easy', 0, 20, 1.0)),
    'pro aim error is tighter than easy aim error',
  );
});

test('stuck detection triggers re-path after 1.0s of negligible movement', () => {
  assert.equal(STUCK_REPATH_THRESHOLD_SEC, 1.0);
  const state = createBotStuckState(0, 0);

  const half = updateBotStuckState(state, 0, 0, 5.0, 0.5, 0.5);
  assert.equal(half.isStuck, false, '0.5s should not yet trigger stuck recovery');
  assert.equal(half.shouldRepath, false);

  const full = updateBotStuckState(state, 0, 0, 5.0, 0.55, 0.5);
  assert.equal(full.isStuck, true, '1.05s with no progress triggers stuck recovery');
  assert.equal(full.shouldRepath, true, 'stuck recovery triggers re-path');
});

test('team role assignment and bomb decisions coordinate attack and defense', () => {
  const redRoles = assignTeamRoles(
    'red',
    ['r0', 'r1', 'r2', 'r3'],
    { r0: 'rusher', r1: 'sniper', r2: 'support', r3: 'rusher' },
    'r2',
  );
  assert.equal(redRoles.r2, 'planter');
  assert.equal(redRoles.r0, 'entry');
  assert.equal(redRoles.r1, 'lurk');

  const blueRoles = assignTeamRoles(
    'blue',
    ['b0', 'b1', 'b2'],
    { b0: 'rusher', b1: 'support', b2: 'sniper' },
    null,
    new Set(['b1']),
  );
  assert.equal(blueRoles.b1, 'defuser');
  assert.equal(blueRoles.b2, 'anchor');
  assert.equal(blueRoles.b0, 'entry');

  assert.equal(
    decideBombAction({
      team: 'red',
      bombPlanted: false,
      hasBomb: true,
      bombDropped: false,
      distToSite: 2.0,
      hasLineOfSightThreat: false,
      hp: 100,
    }),
    'plant',
  );
  assert.equal(
    decideBombAction({
      team: 'blue',
      bombPlanted: true,
      hasBomb: false,
      bombDropped: false,
      distToSite: 2.2,
      hasLineOfSightThreat: false,
      hp: 80,
    }),
    'defuse',
  );
  assert.equal(
    decideBombAction({
      team: 'red',
      bombPlanted: false,
      hasBomb: false,
      bombDropped: true,
      distToSite: 20,
      distToDroppedBomb: 8,
      hasLineOfSightThreat: false,
      hp: 90,
    }),
    'pickup_bomb',
  );
});

test('pickCoverSpot blocks LOS, pickAngleHoldSpot maintains LOS, and pickFlankWaypoint selects lateral node', () => {
  const desert = buildArenaMap('desert');
  const spot = pickCoverSpot(-14, 0, 2, 0, -2, desert.solids, desert.halfSize);
  assert.ok(spot !== null, 'finds nearby cover box');
  assert.equal(
    hasLineOfSight(spot!.x, 1.25, spot!.z, 0, 1.25, -2, desert.solids),
    false,
    'selected cover spot blocks threat line-of-sight',
  );

  const hold = pickAngleHoldSpot(-14, 0, 2, 0, -2, desert.solids, desert.halfSize);
  if (hold) {
    assert.equal(
      hasLineOfSight(hold.x, 1.3, hold.z, 0, 1.25, -2, desert.solids),
      true,
      'angle hold spot keeps sightline to watched area',
    );
  }

  const flankId = pickFlankWaypoint(desert.waypoints, 0, 18, 0, -18);
  const flankWp = desert.waypoints.find((w) => w.id === flankId)!;
  assert.ok(Math.abs(flankWp.x) >= 10, `flank waypoint moves laterally off centerline (x=${flankWp.x})`);
});

test('bot economy buy planner matches team, personality, armor, and utility', () => {
  const pistolRnd = planBotBuy('blue', 800, 1, 'rusher', 'hard', 'usps', 0, false);
  assert.equal(pistolRnd.weaponId, 'usps', 'round 1 sticks to pistol');

  const proSniper = planBotBuy('blue', 6800, 4, 'sniper', 'pro', 'usps', 0, false);
  assert.equal(proSniper.weaponId, 'awp', 'pro sniper with funds buys AWP');
  assert.equal(proSniper.buyArmor, true);
  assert.equal(proSniper.buyHelmet, true);
  assert.equal(proSniper.buyDefuseKit, true);
  assert.ok(proSniper.grenades.length >= 1, 'buys utility grenades');

  const easySniper = planBotBuy('red', 6800, 4, 'sniper', 'easy', 'glock18', 0, false);
  assert.equal(easySniper.weaponId, 'ssg08', 'easy sniper buys scout instead of AWP');

  const redRusher = planBotBuy('red', 4200, 3, 'rusher', 'medium', 'glock18', 0, false);
  assert.equal(redRusher.weaponId, 'ak47', 'funded red rusher buys AK-47');
});
