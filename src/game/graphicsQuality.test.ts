import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildArenaMap, MAP_LIST } from './map';
import { computeMapShadowFrustum, computeQualityProfile } from './graphicsQuality';

test('computeQualityProfile distinctly separates low, medium, and high tiers', () => {
  const desktopInput = {
    isSoftwareGl: false,
    isCompactDevice: false,
    devicePixelRatio: 2.5,
    maxTextureSize: 4096,
  };

  const low = computeQualityProfile('low', desktopInput);
  const med = computeQualityProfile('medium', desktopInput);
  const high = computeQualityProfile('high', desktopInput);

  assert.equal(low.shadowsEnabled, false);
  assert.equal(low.pixelRatio, 1);
  assert.equal(low.enableShellCasings, false);
  assert.equal(low.enableTitleParticles, false);
  assert.equal(low.allowDesktopPostProcess, false);

  assert.equal(med.shadowsEnabled, true);
  assert.equal(med.shadowMapSize, 1024);
  assert.equal(med.pixelRatio, 1.5);
  assert.equal(med.allowDesktopPostProcess, false);

  assert.equal(high.shadowsEnabled, true);
  assert.equal(high.shadowMapSize, 2048);
  assert.equal(high.pixelRatio, 2);
  assert.equal(high.allowDesktopPostProcess, true);
  assert.ok(high.botLodDistance > med.botLodDistance);
  assert.ok(med.botLodDistance > low.botLodDistance);
  assert.ok(high.particleMultiplier > med.particleMultiplier);
  assert.ok(med.particleMultiplier > low.particleMultiplier);
});

test('computeQualityProfile keeps mobile high bounded and disables desktop-only post-process', () => {
  const mobileInput = {
    isSoftwareGl: false,
    isCompactDevice: true,
    devicePixelRatio: 3,
    maxTextureSize: 4096,
  };
  const med = computeQualityProfile('medium', mobileInput);
  const high = computeQualityProfile('high', mobileInput);

  assert.equal(med.pixelRatio, 1.5);
  assert.equal(med.shadowMapSize, 1024);
  assert.equal(high.pixelRatio, 1.75);
  assert.equal(high.shadowMapSize, 1536);
  assert.equal(high.allowDesktopPostProcess, false);

  const softGl = computeQualityProfile('high', { ...mobileInput, isSoftwareGl: true });
  assert.equal(softGl.effectiveLevel, 'low');
  assert.equal(softGl.shadowsEnabled, false);
  assert.equal(softGl.pixelRatio, 1);
});

test('computeMapShadowFrustum covers 100% of nightport and all other maps in light space', () => {
  const sunPositions: Record<string, { x: number; y: number; z: number }> = {
    nightport: { x: 42, y: 48, z: -32 },
    karvansara: { x: -46, y: 22, z: 18 },
    harbor: { x: 28, y: 42, z: 22 },
    desert: { x: 28, y: 42, z: 22 },
    industrial: { x: 28, y: 42, z: 22 },
  };

  for (const m of MAP_LIST) {
    const mapData = buildArenaMap(m.id);
    const sunPos = sunPositions[m.id];
    const bounds = computeMapShadowFrustum(mapData, sunPos);

    const cam = new THREE.OrthographicCamera(
      bounds.left,
      bounds.right,
      bounds.top,
      bounds.bottom,
      bounds.near,
      bounds.far,
    );
    cam.position.set(sunPos.x, sunPos.y, sunPos.z);
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld(true);
    cam.updateProjectionMatrix();

    const frustum = new THREE.Frustum().setFromProjectionMatrix(
      new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse),
    );

    for (const site of mapData.bombSites) {
      assert.equal(
        frustum.containsPoint(new THREE.Vector3(site.x, site.y, site.z)),
        true,
        `${m.id} bomb site ${site.id} must be inside shadow frustum`,
      );
    }

    const S = mapData.halfSize;
    for (const sx of [-S, S]) {
      for (const sz of [-S, S]) {
        assert.equal(
          frustum.containsPoint(new THREE.Vector3(sx, 0, sz)),
          true,
          `${m.id} corner (${sx}, ${sz}) must be inside shadow frustum`,
        );
      }
    }

    if (m.id === 'nightport') {
      assert.ok(bounds.right - bounds.left > 110 && bounds.right - bounds.left < 185);
      assert.ok(bounds.far > 110, 'nightport far plane must exceed old 110m limit');
    }
  }
});
