import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assignTeamLaneWaypoint,
  BOT_DIFFICULTY_CONFIG,
  canHearSound,
  createBotStuckState,
  findGridPathFallback,
  findWaypointPath,
  isInVisionCone,
  nearestWaypointId,
  pickCoverSpot,
  pickFlankWaypoint,
  planBotBuy,
  sampleReactionDelaySec,
  smoothWaypointPath,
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

test('sound hearing scales properly with difficulty multiplier', () => {
  assert.equal(canHearSound(0, 0, 22, 0, 20, BOT_DIFFICULTY_CONFIG.easy.hearMult), false);
  assert.equal(canHearSound(0, 0, 22, 0, 20, BOT_DIFFICULTY_CONFIG.pro.hearMult), true);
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
});

test('pickCoverSpot chooses position blocked from threat line-of-sight and pickFlankWaypoint selects lateral node', () => {
  const desert = buildArenaMap('desert');
  // Place bot near mid-west crate/pillar while threat is across east/north
  const spot = pickCoverSpot(-14, 0, 2, 0, -2, desert.solids, desert.halfSize);
  assert.ok(spot !== null, 'finds nearby cover box');
  assert.equal(
    hasLineOfSight(spot!.x, 1.25, spot!.z, 0, 1.25, -2, desert.solids),
    false,
    'selected cover spot blocks threat line-of-sight',
  );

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

  const redRusher = planBotBuy('red', 4200, 3, 'rusher', 'medium', 'glock18', 0, false, false);
  assert.equal(redRusher.weaponId, 'ak47', 'funded red rusher buys AK-47');
  assert.equal(redRusher.buyDefuseKit, false, 'bomber role does not buy defuse kit');

  const redDefuser = planBotBuy('red', 5200, 3, 'support', 'hard', 'glock18', 0, false, true);
  assert.equal(redDefuser.buyDefuseKit, true, 'swapped red defuser buys defuse kit');
});

test('smoothWaypointPath, findGridPathFallback, and 1.0s stuck threshold work properly', () => {
  const harbor = buildArenaMap('harbor');
  const raw = findWaypointPath(harbor.waypoints, harbor.waypoints[0].id, harbor.waypoints[harbor.waypoints.length - 1].id);
  const smoothed = smoothWaypointPath(harbor.waypoints, raw, 0, harbor.solids, 0.56);
  assert.equal(smoothed[0], raw[0]);
  assert.equal(smoothed[smoothed.length - 1], raw[raw.length - 1]);
  assert.ok(smoothed.length <= raw.length, 'smoothing never adds unnecessary nodes');

  const gridPath = findGridPathFallback(0, 12, 0, -12, 0, harbor.solids, harbor.halfSize, 2.0, 0.58);
  assert.ok(gridPath.length >= 1, 'grid A* returns fallback route around arena obstacles');

  const st = createBotStuckState(0, 0);
  const early = updateBotStuckState(st, 0, 0, 5.0, 0.6);
  assert.equal(early.isStuck, false, 'should not trigger stuck before 1.0s');
  const late = updateBotStuckState(st, 0, 0, 5.0, 0.5);
  assert.equal(late.isStuck, true, 'should trigger stuck at/after 1.0s');
  assert.equal(late.shouldRepath, true);
});
