import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  applyGunSkinTier,
  disposeGunSkinTextureCache,
  KNOWN_SKIN_VISUALS,
  MAX_MYTHIC_PARTICLES,
  resolveSkinVisualSpec,
  SKIN_TIER_DEFAULTS,
} from './gunSkinTiers';

test('tier specs differentiate metalness, roughness, emissive, and mythic animation', () => {
  assert.ok(SKIN_TIER_DEFAULTS.legendary.metalness >= 0.85, 'legendary must be rich metallic');
  assert.ok(SKIN_TIER_DEFAULTS.legendary.emissiveIntensity > 0, 'legendary must have emissive accents');
  assert.equal(SKIN_TIER_DEFAULTS.uncommon.animated, false);
  assert.equal(SKIN_TIER_DEFAULTS.rare.animated, false);
  assert.equal(SKIN_TIER_DEFAULTS.epic.animated, false);
  assert.equal(SKIN_TIER_DEFAULTS.legendary.animated, false);
  assert.equal(SKIN_TIER_DEFAULTS.mythic.animated, true);
  assert.ok((SKIN_TIER_DEFAULTS.mythic.particleCount ?? 0) <= MAX_MYTHIC_PARTICLES);
});

test('known mythic skin IDs are preserved with distinct particle styles', () => {
  const saturn = resolveSkinVisualSpec('awp_saturn', 'uncommon');
  const ember = resolveSkinVisualSpec('m4a1s_ember_dragon', 'uncommon');
  const galaxy = resolveSkinVisualSpec('knife_karambit_galaxy', 'uncommon');

  assert.equal(saturn.tier, 'mythic');
  assert.equal(saturn.particleStyle, 'stardust');
  assert.equal(ember.tier, 'mythic');
  assert.equal(ember.particleStyle, 'embers');
  assert.equal(galaxy.tier, 'mythic');
  assert.equal(galaxy.particleStyle, 'plasma');

  for (const id of Object.keys(KNOWN_SKIN_VISUALS)) {
    assert.ok((KNOWN_SKIN_VISUALS[id].particleCount ?? 0) <= MAX_MYTHIC_PARTICLES);
  }
});

test('applyGunSkinTier preserves geometry, magazines, detail pass, and animates mythic skins cleanly', () => {
  const root = new THREE.Group();
  const bodyGeo = new THREE.BoxGeometry(0.06, 0.1, 0.5);
  const body = new THREE.Mesh(bodyGeo, new THREE.MeshBasicMaterial());
  body.name = 'Receiver';

  const magGeo = new THREE.BoxGeometry(0.04, 0.15, 0.06);
  const mag = new THREE.Mesh(magGeo, new THREE.MeshBasicMaterial());
  mag.name = 'Magazine';
  mag.userData = { isMagazine: true };

  const detailMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
  const detail = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), detailMat);
  detail.name = 'gun-detail-metal';
  detail.userData = { isDetailPass: true };

  root.add(body, mag, detail);

  const handle = applyGunSkinTier(root, 'm4a1s_ember_dragon', 'mythic');
  assert.equal(handle.tier, 'mythic');
  assert.equal(handle.animated, true);
  assert.ok(handle.particleCount > 0 && handle.particleCount <= MAX_MYTHIC_PARTICLES);

  assert.equal(body.geometry, bodyGeo);
  assert.equal(mag.geometry, magGeo);
  assert.equal(mag.userData.isMagazine, true);
  assert.equal(body.userData.hasCustomSkin, true);
  assert.equal(detail.material, detailMat, 'micro-detail pass material must remain untouched');

  handle.update(0.016, 1.2);
  handle.update(0.016, 2.4);
  handle.dispose();
  disposeGunSkinTextureCache();
});
