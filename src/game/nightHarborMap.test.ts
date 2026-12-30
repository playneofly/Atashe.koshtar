import assert from 'node:assert/strict';
import test from 'node:test';
import { findWaypointPath, isPointBlockedBySolids } from './botAi';
import {
  buildNightHarborMapData,
  buildNightHarborScene,
  NIGHT_HARBOR_ASSETS,
  NIGHT_HARBOR_DECK_HEIGHT,
  NIGHT_HARBOR_HALF_SIZE,
  sampleNightHarborFloorHeight,
} from './nightHarborMap';

test('Night Harbor defines 88x88 5v5 arena with 2 bomb sites, 5v5 spawns, and 4 ramps', () => {
  const map = buildNightHarborMapData();
  assert.equal(map.id, 'night_harbor');
  assert.equal(map.halfSize, NIGHT_HARBOR_HALF_SIZE);
  assert.equal(map.sites.length, 2);
  assert.deepEqual(
    map.sites.map((s) => s.id),
    ['A', 'B'],
  );
  assert.equal(map.spawns.red.length, 5);
  assert.equal(map.spawns.blue.length, 5);
  assert.equal(map.ramps.length, 4);
  assert.ok(map.lamps.length >= 2 && map.lamps.length <= 4, 'bounded lamp count for mobile');
});

test('sampleNightHarborFloorHeight handles ground, central elevated deck, and all 4 sloped ramps', () => {
  assert.equal(sampleNightHarborFloorHeight(0, -34), 0, 'red spawn is at ground height');
  assert.equal(sampleNightHarborFloorHeight(0, 34), 0, 'blue spawn is at ground height');
  assert.equal(sampleNightHarborFloorHeight(0, 0), NIGHT_HARBOR_DECK_HEIGHT, 'central deck is elevated');

  const northMid = sampleNightHarborFloorHeight(0, -11.75);
  assert.ok(northMid > 0.2 && northMid < NIGHT_HARBOR_DECK_HEIGHT, 'north ramp slopes smoothly');

  const southMid = sampleNightHarborFloorHeight(0, 11.75);
  assert.ok(southMid > 0.2 && southMid < NIGHT_HARBOR_DECK_HEIGHT, 'south ramp slopes smoothly');

  const westMid = sampleNightHarborFloorHeight(-12.75, 0);
  assert.ok(westMid > 0.2 && westMid < NIGHT_HARBOR_DECK_HEIGHT, 'west ramp slopes smoothly');

  const eastMid = sampleNightHarborFloorHeight(12.75, 0);
  assert.ok(eastMid > 0.2 && eastMid < NIGHT_HARBOR_DECK_HEIGHT, 'east ramp slopes smoothly');
});

test('collision solids never block ground or walkable ramps in bot AI', () => {
  const map = buildNightHarborMapData();
  const groundSolid = map.solids.find((s) => s.kind === 'ground');
  assert.ok(groundSolid, 'has ground slab solid');

  const rampSolids = map.solids.filter((s) => s.kind === 'ramp');
  assert.equal(rampSolids.length, 4, 'has 4 ramp solids');

  // Verify spawns are clear
  for (const sp of [...map.spawns.red, ...map.spawns.blue]) {
    const blocked = isPointBlockedBySolids(sp.x, sp.y, sp.z, 0.45, map.solids).blocked;
    assert.equal(blocked, false, `spawn (${sp.x}, ${sp.z}) must not be blocked`);
  }

  // Verify north/south/west/east ramps are not falsely flagged as walls
  for (const r of map.ramps) {
    const mx = (r.minX + r.maxX) * 0.5;
    const mz = (r.minZ + r.maxZ) * 0.5;
    const blocked = isPointBlockedBySolids(mx, 0, mz, 0.45, map.solids).blocked;
    assert.equal(blocked, false, `ramp ${r.id} center must not block bots`);
  }
});

test('Night Harbor A* waypoint graph is fully connected across spawns, sites, deck, and flanks', () => {
  const map = buildNightHarborMapData();
  assert.equal(map.waypoints.length, 27);
  for (let i = 0; i < map.waypoints.length; i++) {
    for (let j = 0; j < map.waypoints.length; j++) {
      const start = map.waypoints[i].id;
      const goal = map.waypoints[j].id;
      const path = findWaypointPath(map.waypoints, start, goal);
      assert.ok(path.length >= 1, `path ${start}->${goal} exists`);
      assert.equal(path[0], start);
      assert.equal(path[path.length - 1], goal);
    }
  }
});

test('minimap metadata normalizes world coordinates cleanly into [0, 1]', () => {
  const map = buildNightHarborMapData();
  const center = map.minimap.worldToMinimap(0, 0);
  assert.equal(center.u, 0.5);
  assert.equal(center.v, 0.5);
  const nw = map.minimap.worldToMinimap(-map.halfSize, -map.halfSize);
  assert.equal(nw.u, 0);
  assert.equal(nw.v, 0);
  const se = map.minimap.worldToMinimap(map.halfSize, map.halfSize);
  assert.equal(se.u, 1);
  assert.equal(se.v, 1);
  assert.ok(map.minimap.footprints.length > 20);
});

test('buildNightHarborScene constructs instanced fallback geometry with verified asset paths', async () => {
  const map = buildNightHarborMapData();
  const built = buildNightHarborScene({ loadTextures: false, loadGlb: false });
  assert.equal(built.containerInstanced.count, map.containers.length);
  assert.equal(built.barrierInstanced.count, map.barriers.length);
  assert.equal(built.crateInstanced.count, map.crates.length);
  assert.equal(built.lamps.length, map.lamps.length);

  const glbStatus = await built.glbLoaded;
  assert.deepEqual(glbStatus, { containers: false, barriers: false, crates: false });
  assert.equal(NIGHT_HARBOR_ASSETS.models.container, '/models/harbor/shipping_container.glb');
  assert.equal(NIGHT_HARBOR_ASSETS.textures.asphalt, '/models/harbor/asphalt.jpg');
  built.dispose();
});
