import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { ARSENAL } from './arsenal';
import { isMythicAudioSkin, resolveWeaponSoundCategory, WEAPON_MP3_URLS } from './audio';
import { COSMETIC_SKINS } from './cosmetics';
import { WEAPON_FBX_MAP } from './gunFbxLoader';
import {
  classifyMythicReloadTheme,
  classifyReloadArchetype,
  computeReloadPose,
  createReloadPoseOut,
  getReloadTimings,
  getShotgunShellSchedule,
  ReloadRigAnchors,
} from './reloadAnim';

const FIREARMS = ARSENAL.filter((w) =>
  ['pistol', 'smg', 'rifle', 'sniper', 'shotgun', 'mg'].includes(w.subType),
);

function makeSampleAnchors(isTopMag = false): ReloadRigAnchors {
  return {
    magRestX: 0,
    magRestY: isTopMag ? 0.06 : -0.09,
    magRestZ: -0.18,
    magBaseRotX: 0,
    leftRestX: -0.016,
    leftRestY: -0.01,
    leftRestZ: -0.28,
    boltRestZ: -0.1,
    pumpRestZ: -0.32,
    handleX: 0.028,
    handleY: 0.022,
    handleZ: -0.12,
    portX: 0,
    portY: -0.022,
    portZ: -0.16,
    cylRestX: 0,
    cylRestY: 0.01,
    cylRestZ: -0.09,
    isTopMag,
  };
}

function assertFinitePose(pose: ReturnType<typeof createReloadPoseOut>, label: string): void {
  for (const [k, v] of Object.entries(pose)) {
    if (typeof v === 'number') {
      assert.ok(Number.isFinite(v), `${label}: ${k} must be finite, got ${v}`);
    }
  }
}

test('all 5 weapon MP3 files exist on disk', () => {
  for (const [key, url] of Object.entries(WEAPON_MP3_URLS)) {
    const filePath = path.join(process.cwd(), 'public', url.replace(/^\//, ''));
    assert.ok(fs.existsSync(filePath), `Missing MP3 for ${key}: ${filePath}`);
    const stat = fs.statSync(filePath);
    assert.ok(stat.size > 1000, `MP3 too small for ${key}: ${stat.size} bytes`);
  }
});

test('all 34 firearms resolve to a valid MP3 sound category and reload archetype', () => {
  assert.equal(FIREARMS.length, 34, `Expected 34 firearms, found ${FIREARMS.length}`);
  for (const gun of FIREARMS) {
    const mp3 = resolveWeaponSoundCategory(gun);
    assert.ok(mp3 && mp3 in WEAPON_MP3_URLS, `${gun.id} missing MP3 category`);
    const arch = classifyReloadArchetype(gun);
    assert.ok(arch.length > 0, `${gun.id} missing reload archetype`);
    assert.ok(gun.reloadTime > 0.5, `${gun.id} has invalid reloadTime ${gun.reloadTime}`);

    if (gun.model.dualWield) assert.equal(arch, 'dual');
    else if (gun.model.revolver) assert.equal(arch, 'revolver');
    else if (gun.subType === 'shotgun') assert.equal(arch, 'shotgun');
    else if (gun.subType === 'sniper') assert.equal(arch, 'sniper');
    else if (gun.subType === 'mg') assert.equal(arch, 'mg');
    else assert.equal(arch, gun.subType);
  }
});

test('mythic skins (and karambit galaxy) bypass MP3 sounds and get unique mythic reload themes', () => {
  const mustBypass = ['awp_saturn', 'm4a1s_ember_dragon', 'knife_karambit_galaxy'];
  for (const id of mustBypass) {
    const skin = COSMETIC_SKINS.find((s) => s.id === id);
    assert.ok(skin, `Missing skin ${id}`);
    assert.equal(isMythicAudioSkin(skin), true, `${id} MUST bypass MP3 files`);
  }

  for (const skin of COSMETIC_SKINS) {
    if (skin.tier === 'mythic') {
      assert.equal(isMythicAudioSkin(skin), true, `Mythic skin ${skin.id} MUST bypass MP3 files`);
      if (skin.targetType === 'weapon') {
        assert.notEqual(
          classifyMythicReloadTheme(skin),
          'none',
          `Mythic weapon skin ${skin.id} MUST have a mythic reload theme`,
        );
      }
    }
  }

  // Normal, epic, and non-galaxy legendary skins must stay eligible for MP3 sounds
  const normalSkin = COSMETIC_SKINS.find((s) => s.tier === 'default' || s.tier === 'uncommon');
  if (normalSkin) {
    assert.equal(isMythicAudioSkin(normalSkin), false);
  }
  assert.equal(isMythicAudioSkin(null), false);
  assert.equal(isMythicAudioSkin(undefined), false);
  assert.equal(classifyMythicReloadTheme(COSMETIC_SKINS.find((s) => s.id === 'awp_saturn')), 'saturn');
  assert.equal(classifyMythicReloadTheme(COSMETIC_SKINS.find((s) => s.id === 'm4a1s_ember_dragon')), 'ember_dragon');
  assert.equal(classifyMythicReloadTheme(COSMETIC_SKINS.find((s) => s.id === 'knife_karambit_galaxy')), 'galaxy');
});

test('every firearm reload timeline is finite, keeps left hand attached to mag, and returns to rest', () => {
  const pose = createReloadPoseOut();
  for (const gun of FIREARMS) {
    const arch = classifyReloadArchetype(gun);
    const anchors = makeSampleAnchors(gun.id === 'p90');
    const timings = getReloadTimings(arch, 'none');
    assert.ok(timings.magInAt > 0.3 && timings.magInAt < 0.9, `${gun.id} magInAt out of range: ${timings.magInAt}`);

    for (let i = 0; i <= 100; i++) {
      const p = i / 100;
      computeReloadPose(arch, 'none', p, anchors, gun.magSize, pose);
      assertFinitePose(pose, `${gun.id}@${p.toFixed(2)}`);

      // During mag pull-out & insert beats for mag-fed guns, hand stays close to the mag!
      if (
        (arch === 'pistol' || arch === 'smg' || arch === 'rifle' || arch === 'mg' || arch === 'sniper') &&
        ((p >= 0.18 && p <= 0.32) || (p >= 0.46 && p <= 0.6))
      ) {
        assert.equal(pose.handFollowsMag, true, `${gun.id}@${p.toFixed(2)} hand must follow mag`);
        const dist = Math.hypot(pose.handX - pose.magX, pose.handY - pose.magY, pose.handZ - pose.magZ);
        assert.ok(dist < 0.06, `${gun.id}@${p.toFixed(2)} hand drifted ${dist.toFixed(3)}m from mag`);
      }
    }

    // Must settle back to exact rest pose at p = 1.0
    computeReloadPose(arch, 'none', 1.0, anchors, gun.magSize, pose);
    assert.ok(Math.abs(pose.handX - anchors.leftRestX) < 1e-4, `${gun.id} left hand X did not return to rest`);
    assert.ok(Math.abs(pose.handY - anchors.leftRestY) < 1e-4, `${gun.id} left hand Y did not return to rest`);
    assert.ok(Math.abs(pose.handZ - anchors.leftRestZ) < 1e-4, `${gun.id} left hand Z did not return to rest`);
    assert.ok(Math.abs(pose.gunRoll) < 1e-4, `${gun.id} gunRoll did not return to 0`);
    assert.ok(Math.abs(pose.boltOffsetZ) < 1e-4, `${gun.id} boltOffsetZ did not return to 0`);
    assert.ok(Math.abs(pose.pumpOffsetZ) < 1e-4, `${gun.id} pumpOffsetZ did not return to 0`);
    assert.equal(pose.magVisible, true, `${gun.id} mag must be visible at end`);
    assert.equal(pose.dropMagActive, false, `${gun.id} dropped mag must hide at end`);
    assert.equal(pose.shellVisible, false, `${gun.id} shell must hide at end`);
  }
});

test('mythic reload themes animate distinct cinematic effects and return cleanly to rest', () => {
  const pose = createReloadPoseOut();
  const anchors = makeSampleAnchors(false);
  for (const theme of ['saturn', 'ember_dragon', 'galaxy'] as const) {
    let peakFx = 0;
    let peakRing = 0;
    let peakJaw = 0;
    for (let i = 0; i <= 100; i++) {
      const p = i / 100;
      computeReloadPose('rifle', theme, p, anchors, 20, pose);
      assertFinitePose(pose, `mythic:${theme}@${p.toFixed(2)}`);
      peakFx = Math.max(peakFx, pose.fxIntensity);
      peakRing = Math.max(peakRing, pose.saturnRingBoost);
      peakJaw = Math.max(peakJaw, pose.dragonJawOpen);
    }
    assert.ok(peakFx > 0.8, `${theme} must drive mythic FX intensity`);
    if (theme === 'saturn') assert.ok(peakRing > 0.8, 'saturn must expand/orbit rings');
    if (theme === 'ember_dragon') assert.ok(peakJaw > 0.5, 'ember_dragon must open dragon jaw');

    computeReloadPose('rifle', theme, 1.0, anchors, 20, pose);
    assert.equal(pose.magVisible, true);
    assert.ok(Math.abs(pose.magScale - 1) < 1e-4);
    assert.ok(Math.abs(pose.gunRoll) < 1e-4);
  }
});

test('shotgun shell-by-shell schedule inserts each shell sequentially before the pump rack', () => {
  for (const n of [1, 4, 5, 7, 8]) {
    const sched = getShotgunShellSchedule(n);
    assert.ok(sched.pumpStart >= 0.7 && sched.pumpStart <= 0.85);
    let prev = -1;
    for (let i = 0; i < n; i++) {
      const t = sched.shellInsertAt(i);
      assert.ok(t > prev && t < sched.pumpStart, `Shell ${i}/${n} time ${t} invalid`);
      prev = t;
    }
  }
});

test('all 32 FBX weapon mappings define valid reload mag kinds and existing model files', () => {
  const entries = Object.values(WEAPON_FBX_MAP);
  assert.equal(entries.length, 32);
  for (const spec of entries) {
    const modelPath = path.join(process.cwd(), 'public', 'models', 'guns', spec.file);
    assert.ok(fs.existsSync(modelPath), `Missing FBX model for ${spec.weaponId}: ${spec.file}`);
    if (spec.bakedMagCut) {
      const [z0, z1, yMax] = spec.bakedMagCut;
      assert.ok(z0 >= 0 && z0 < z1 && z1 <= 1 && yMax > 0.2 && yMax < 0.8, `Invalid bakedMagCut for ${spec.weaponId}`);
    }
  }
});
