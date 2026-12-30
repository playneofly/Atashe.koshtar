import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  applyGunPbrMaterials,
  classifyGunPart,
  disposeGunPbrCache,
  GUN_PBR_PRESETS,
} from './gunPbrMaterials';

test('PBR presets separate metals, matte polymers, and wood furniture physically', () => {
  assert.ok(GUN_PBR_PRESETS.blued_steel.metalness >= 0.8);
  assert.ok(GUN_PBR_PRESETS.chrome_steel.metalness >= 0.9);
  assert.ok(GUN_PBR_PRESETS.brass_accent.metalness >= 0.85);
  assert.ok(GUN_PBR_PRESETS.anodized_aluminum.metalness >= 0.7);

  assert.ok(GUN_PBR_PRESETS.polymer_matte.metalness <= 0.1);
  assert.ok(GUN_PBR_PRESETS.polymer_matte.roughness >= 0.7);
  assert.ok(GUN_PBR_PRESETS.polymer_grip.roughness >= 0.8);

  assert.equal(GUN_PBR_PRESETS.wood_walnut.metalness, 0);
  assert.equal(GUN_PBR_PRESETS.wood_birch.metalness, 0);
});

test('classifyGunPart assigns distinct PBR materials across weapon parts', () => {
  assert.equal(classifyGunPart('Receiver_Body', 'm4a4').kind, 'blued_steel');
  assert.equal(classifyGunPart('ChargingBolt', 'ak47').kind, 'chrome_steel');
  assert.equal(classifyGunPart('Handguard', 'm4a4').kind, 'anodized_aluminum');
  assert.equal(classifyGunPart('WoodStock', 'ak47').kind, 'wood_walnut');
  assert.equal(classifyGunPart('PistolGrip', 'ak47').kind, 'polymer_grip');
  assert.equal(classifyGunPart('OpticScope', 'awp').kind, 'anodized_aluminum');
  assert.equal(classifyGunPart('BrassPin', 'ak47').kind, 'brass_accent');
  assert.equal(classifyGunPart('SlideTop', 'deagle').kind, 'chrome_steel');
  assert.equal(classifyGunPart('DetachedMag', 'ak47', true).kind, 'blued_steel');
  assert.equal(classifyGunPart('DetachedMag', 'm4a4', true).kind, 'polymer_matte');
});

test('applyGunPbrMaterials preserves geometry, transforms, and magazine flags verbatim', () => {
  const root = new THREE.Group();
  const bodyGeo = new THREE.BoxGeometry(0.1, 0.1, 0.5);
  const magGeo = new THREE.BoxGeometry(0.05, 0.18, 0.08);

  const body = new THREE.Mesh(bodyGeo, new THREE.MeshBasicMaterial());
  body.name = 'Receiver';
  body.position.set(0.1, 0.2, 0.3);

  const mag = new THREE.Mesh(magGeo, new THREE.MeshBasicMaterial());
  mag.name = 'MagazineMesh';
  mag.userData = { isMagazine: true };
  mag.position.set(0, -0.1, 0.05);

  root.add(body, mag);

  const count = applyGunPbrMaterials(root, { weaponId: 'ak47' });
  assert.equal(count, 2);

  assert.equal(body.geometry, bodyGeo, 'receiver geometry reference must not change');
  assert.equal(mag.geometry, magGeo, 'magazine geometry reference must not change');
  assert.deepEqual(body.position.toArray(), [0.1, 0.2, 0.3]);
  assert.deepEqual(mag.position.toArray(), [0, -0.1, 0.05]);
  assert.equal(mag.userData.isMagazine, true);
  assert.equal(mag.userData.pbrRole, 'magazine');
  assert.equal(body.userData.pbrRole, 'receiver');

  disposeGunPbrCache();
});
