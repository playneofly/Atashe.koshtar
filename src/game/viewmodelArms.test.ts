import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clampHandToGripBounds,
  computeViewmodelArmPose,
  getWeaponGripProfile,
  TEAM_SLEEVE_PALETTES,
  WEAPON_GRIP_PROFILES,
} from './viewmodelArms';

test('all weapon grip profiles have finite coordinates and valid special flags', () => {
  for (const [id, p] of Object.entries(WEAPON_GRIP_PROFILES)) {
    const allCoords = [...p.rightGripPos, ...p.rightGripRot, ...p.leftGripPos, ...p.leftGripRot, ...p.magWellPos, ...p.boltPos];
    for (const v of allCoords) {
      assert.ok(Number.isFinite(v), `${id} contains non-finite coordinate`);
    }
    assert.ok(p.triggerFingerCurl >= 0 && p.triggerFingerCurl <= 1.4, `${id} triggerFingerCurl out of range`);
  }

  const dual = getWeaponGripProfile('dualberettas', 'pistol', true);
  assert.equal(dual.dualWield, true);
  assert.ok(Math.abs(dual.rightGripPos[0] + dual.leftGripPos[0]) < 0.001, 'dual berettas hold left/right symmetrically');

  const knife = getWeaponGripProfile('knife', 'melee');
  assert.equal(knife.oneHanded, true);

  const fallbackSmg = getWeaponGripProfile('unknown_smg_xyz', 'smg');
  assert.equal(fallbackSmg.dualWield, false);
  assert.equal(fallbackSmg.oneHanded, false);
});

test('team sleeve palettes distinguish blue and red teams cleanly', () => {
  assert.notEqual(TEAM_SLEEVE_PALETTES.blue.sleeve, TEAM_SLEEVE_PALETTES.red.sleeve);
  assert.notEqual(TEAM_SLEEVE_PALETTES.blue.cuff, TEAM_SLEEVE_PALETTES.red.cuff);
  assert.notEqual(TEAM_SLEEVE_PALETTES.blue.knuckle, TEAM_SLEEVE_PALETTES.red.knuckle);
});

test('computeViewmodelArmPose moves left hand cleanly through reload stages and keeps bounds safe', () => {
  const ak = getWeaponGripProfile('ak47', 'rifle');
  const idle = computeViewmodelArmPose({ profile: ak, reloadProgress: 0, inspectProgress: 0, switchProgress: 0 });
  const magPull = computeViewmodelArmPose({ profile: ak, reloadProgress: 0.25, inspectProgress: 0, switchProgress: 0 });
  const pouch = computeViewmodelArmPose({ profile: ak, reloadProgress: 0.5, inspectProgress: 0, switchProgress: 0 });
  const boltRack = computeViewmodelArmPose({ profile: ak, reloadProgress: 0.92, inspectProgress: 0, switchProgress: 0 });

  assert.ok(pouch.left.pos[1] < magPull.left.pos[1], 'left hand drops to pouch during mid-reload');
  assert.ok(boltRack.left.pos[1] > magPull.left.pos[1], 'left hand rises to bolt/charging handle near end of reload');
  assert.ok(idle.right.indexCurl > 0.5, 'right index finger curls on trigger at rest');

  const clamped = clampHandToGripBounds([10, -10, 10]);
  assert.equal(clamped[0], 0.34);
  assert.equal(clamped[1], -0.32);
  assert.equal(clamped[2], 0.3);
});

test('inspect tilts hands subtly and switch lowers both hands cleanly', () => {
  const m4 = getWeaponGripProfile('m4a4', 'rifle');
  const idle = computeViewmodelArmPose({ profile: m4, reloadProgress: 0, inspectProgress: 0, switchProgress: 0 });
  const inspectMid = computeViewmodelArmPose({ profile: m4, reloadProgress: 0, inspectProgress: 0.5, switchProgress: 0 });
  const switchStart = computeViewmodelArmPose({ profile: m4, reloadProgress: 0, inspectProgress: 0, switchProgress: 1 });

  assert.notEqual(inspectMid.right.rot[2], idle.right.rot[2], 'inspect tilts weapon wrist');
  assert.ok(switchStart.right.pos[1] < idle.right.pos[1], 'switch lowers right hand');
  assert.ok(switchStart.left.pos[1] < idle.left.pos[1], 'switch lowers left hand');
});
