import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  applyGunDetailPass,
  disposeGunDetailPassMaterials,
  mergeSimpleGeometries,
} from './gunDetailPass';

test('applyGunDetailPass merges all micro-details into at most 2 draw calls and preserves magazines', () => {
  const root = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.52), new THREE.MeshBasicMaterial());
  body.name = 'Receiver';
  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.06), new THREE.MeshBasicMaterial());
  mag.name = 'Magazine';
  mag.userData = { isMagazine: true };
  mag.position.set(0, -0.11, 0.02);
  root.add(body, mag);

  const magPosBefore = mag.position.toArray();
  const magGeoBefore = mag.geometry;

  const res = applyGunDetailPass(root, { weaponId: 'ak47', subType: 'rifle' });
  assert.equal(res.skipped, false);
  assert.ok(res.drawCalls >= 1 && res.drawCalls <= 2, `expected 1-2 draw calls, got ${res.drawCalls}`);
  assert.ok(res.partCount >= 18, `expected rich micro-detail parts, got ${res.partCount}`);
  assert.equal(res.group.userData.isDetailPass, true);

  assert.equal(mag.geometry, magGeoBefore, 'magazine geometry must stay untouched');
  assert.deepEqual(mag.position.toArray(), magPosBefore, 'magazine position must stay untouched');
  assert.equal(mag.userData.isMagazine, true);

  // Idempotent on second call without force
  const second = applyGunDetailPass(root, { weaponId: 'ak47', subType: 'rifle' });
  assert.equal(second.skipped, true);
  assert.equal(root.children.filter((c) => c.userData?.isDetailPass).length, 1);

  disposeGunDetailPassMaterials();
});

test('applyGunDetailPass skips firearm micro-details on melee weapons', () => {
  const knifeRoot = new THREE.Group();
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.04, 0.24), new THREE.MeshBasicMaterial());
  knifeRoot.add(blade);

  const res = applyGunDetailPass(knifeRoot, { weaponId: 'knife', subType: 'melee' });
  assert.equal(res.skipped, true);
  assert.equal(res.drawCalls, 0);
  assert.equal(res.partCount, 0);
});

test('mergeSimpleGeometries combines indexed and non-indexed geometries cleanly', () => {
  const indexed = new THREE.BoxGeometry(1, 1, 1);
  const nonIndexed = new THREE.CylinderGeometry(0.5, 0.5, 1, 6).toNonIndexed();
  const merged = mergeSimpleGeometries([indexed, nonIndexed]);
  assert.ok(merged !== null);
  const pos = merged!.getAttribute('position');
  const nrm = merged!.getAttribute('normal');
  assert.equal(pos.count, nrm.count);
  assert.ok(pos.count > 0);
  indexed.dispose();
  nonIndexed.dispose();
  merged!.dispose();
});
