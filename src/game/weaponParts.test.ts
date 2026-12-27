import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ARSENAL, getItem } from './arsenal';
import { CHARACTER_SKINS, COSMETIC_SKINS, KNIVES, getKnifeDef } from './cosmetics';
import { buildKnifeRig, buildWeaponRig, updateWeaponRigEffects } from './weaponBuilder';
import {
  beveledBoxGeo,
  extrudeSideProfile,
  flutedRevolverCylinderGeo,
  hollowBarrelGeometry,
  mergeStaticByMaterial,
  picatinnyRailGeometry,
  steppedBarrelGeometry,
  wrapStaticWithLOD,
} from './weaponParts';

function assertFiniteGeometry(geo: THREE.BufferGeometry, label: string): void {
  const pos = geo.attributes.position as THREE.BufferAttribute | undefined;
  assert.ok(pos && pos.count > 0, `${label}: expected non-empty position attribute`);
  for (let i = 0; i < pos.count; i++) {
    assert.ok(Number.isFinite(pos.getX(i)), `${label}: NaN/Inf x at vertex ${i}`);
    assert.ok(Number.isFinite(pos.getY(i)), `${label}: NaN/Inf y at vertex ${i}`);
    assert.ok(Number.isFinite(pos.getZ(i)), `${label}: NaN/Inf z at vertex ${i}`);
  }
  const norm = geo.attributes.normal as THREE.BufferAttribute | undefined;
  assert.ok(norm && norm.count === pos.count, `${label}: expected matching vertex normals`);
}

test('weaponParts: beveled profiles, hollow barrels, fluted cylinder, and rails have valid finite geometry', () => {
  const profile = extrudeSideProfile(
    [
      [-0.1, -0.02],
      [0.1, -0.02],
      [0.1, 0.03],
      [-0.08, 0.03],
    ],
    0.032,
    {
      holes: [
        [
          [-0.04, -0.008],
          [0.04, -0.008],
          [0.04, 0.012],
          [-0.04, 0.012],
        ],
      ],
    },
  );
  assertFiniteGeometry(profile, 'extrudeSideProfile');
  profile.computeBoundingBox();
  assert.ok(profile.boundingBox && profile.boundingBox.max.x - profile.boundingBox.min.x > 0.025);

  const bBox = beveledBoxGeo(0.04, 0.06, 0.14);
  assertFiniteGeometry(bBox, 'beveledBoxGeo');

  const hollow = hollowBarrelGeometry(0.011, 0.005, 0.32);
  assertFiniteGeometry(hollow, 'hollowBarrelGeometry');

  const stepped = steppedBarrelGeometry(0.014, 0.01, 0.0045, 0.56);
  assertFiniteGeometry(stepped, 'steppedBarrelGeometry');

  const cyl = flutedRevolverCylinderGeo(0.022, 0.044, 8);
  assertFiniteGeometry(cyl, 'flutedRevolverCylinderGeo');

  const rail = picatinnyRailGeometry(0.18, 0.021);
  assertFiniteGeometry(rail, 'picatinnyRailGeometry');

  profile.dispose();
  bBox.dispose();
  hollow.dispose();
  stepped.dispose();
  cyl.dispose();
  rail.dispose();
});

test('mergeStaticByMaterial merges matching materials while preserving animated parts', () => {
  const root = new THREE.Group();
  const staticGroup = new THREE.Group();
  const animatedSet = new Set<THREE.Object3D>();
  const matA = new THREE.MeshStandardMaterial({ color: 0x333333 });
  const matB = new THREE.MeshStandardMaterial({ color: 0x884422 });

  const m1 = new THREE.Mesh(beveledBoxGeo(0.02, 0.02, 0.08), matA);
  m1.position.set(0, 0, -0.1);
  const m2 = new THREE.Mesh(beveledBoxGeo(0.02, 0.02, 0.06), matA);
  m2.position.set(0, 0.03, -0.1);
  const m3 = new THREE.Mesh(beveledBoxGeo(0.03, 0.04, 0.05), matB);
  const movingBolt = new THREE.Mesh(beveledBoxGeo(0.015, 0.015, 0.05), matA);
  movingBolt.userData.animated = true;
  animatedSet.add(movingBolt);

  root.add(m1, m2, m3, movingBolt);
  mergeStaticByMaterial(root, animatedSet, staticGroup);

  assert.equal(staticGroup.children.length, 2, 'should merge into 1 mesh per unique static material');
  assert.equal(root.children.length, 1, 'animated bolt should remain untouched on root');
  assert.equal(root.children[0], movingBolt);

  const lod = wrapStaticWithLOD(staticGroup, matA, matB);
  assert.equal(lod.levels.length, 3);
  assert.deepEqual(
    lod.levels.map((l) => l.distance),
    [0, 7, 18],
  );
  assert.equal(lod.levels[0].object.visible, true);
  assert.equal(lod.levels[1].object.visible, false);
  assert.equal(lod.levels[2].object.visible, false);

  matA.dispose();
  matB.dispose();
});

test('all 44 ARSENAL items and 4 KNIVES build cleanly with LOD, valid bounds, and zero NaNs', () => {
  const charSkin = CHARACTER_SKINS[0] ?? null;

  for (const item of ARSENAL) {
    for (const includeHands of [false, true]) {
      const rig = buildWeaponRig(item, null, includeHands, null, charSkin);
      assert.ok(Number.isFinite(rig.adsLocalPos.x) && Number.isFinite(rig.adsLocalPos.y) && Number.isFinite(rig.adsLocalPos.z));
      assert.ok(Number.isFinite(rig.hipLocalPos.x) && Number.isFinite(rig.hipLocalPos.y) && Number.isFinite(rig.hipLocalPos.z));
      assert.ok(Number.isFinite(rig.sightHeightY));

      let lodCount = 0;
      let meshCount = 0;
      rig.root.traverse((obj) => {
        if (obj instanceof THREE.LOD) lodCount++;
        if (obj instanceof THREE.Mesh) {
          meshCount++;
          assertFiniteGeometry(obj.geometry, `${item.id}(hands=${includeHands})`);
        }
      });
      assert.ok(meshCount > 0, `${item.id}: expected at least 1 mesh`);
      if (item.subType !== 'grenade' && item.subType !== 'gear') {
        assert.ok(lodCount >= 1, `${item.id}: expected THREE.LOD static mesh wrapper`);
      }
      if (includeHands && item.subType !== 'gear') {
        assert.ok(rig.handsGroup.children.length > 0, `${item.id}: expected gloved hands when includeHands=true`);
      }
      updateWeaponRigEffects(rig, 1.25, 0.016);
    }
  }

  for (const knife of KNIVES) {
    const rig = buildKnifeRig(knife, null, true, null, charSkin);
    let lodCount = 0;
    rig.root.traverse((obj) => {
      if (obj instanceof THREE.LOD) lodCount++;
      if (obj instanceof THREE.Mesh) {
        assertFiniteGeometry(obj.geometry, knife.id);
      }
    });
    assert.ok(lodCount >= 1, `${knife.id}: expected THREE.LOD wrapper`);
    assert.ok(rig.handsGroup.children.length > 0, `${knife.id}: expected knife grip hand`);
    updateWeaponRigEffects(rig, 0.5, 0.016);
  }
});

test('all weapon, knife, and grenade COSMETIC_SKINS build without error', () => {
  const charSkin = CHARACTER_SKINS[1] ?? null;
  for (const skin of COSMETIC_SKINS) {
    if (skin.targetType === 'character') continue;
    if (skin.targetType === 'knife') {
      const rig = buildKnifeRig(getKnifeDef(skin.targetId), null, true, skin, charSkin);
      updateWeaponRigEffects(rig, 2.0, 0.016);
      assert.ok(rig.weaponPivot.children.length > 0, `${skin.id}: knife skin rig should have meshes`);
    } else {
      const rig = buildWeaponRig(getItem(skin.targetId), null, true, skin, charSkin);
      updateWeaponRigEffects(rig, 2.0, 0.016);
      assert.ok(rig.weaponPivot.children.length > 0, `${skin.id}: weapon/grenade skin rig should have meshes`);
    }
  }
});
