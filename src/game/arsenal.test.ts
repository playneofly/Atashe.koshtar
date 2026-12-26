import test from 'node:test';
import assert from 'node:assert/strict';
import { ARSENAL, CATEGORY_META, getByCategory, getItem } from './arsenal';
import { WEAPON_SOUND_PROFILES } from './audio';

test('arsenal contains exactly 44 requested weapons and equipment items with unique IDs', () => {
  assert.equal(ARSENAL.length, 44);
  const ids = new Set(ARSENAL.map((i) => i.id));
  assert.equal(ids.size, 44);

  const pistols = getByCategory('pistol');
  const smgs = getByCategory('smg');
  const heavy = getByCategory('heavy');
  const rifles = getByCategory('rifle');
  const equip = getByCategory('equipment');

  assert.equal(pistols.length, 10);
  assert.equal(smgs.length, 7);
  assert.equal(heavy.length, 6);
  assert.equal(heavy.filter((w) => w.subType === 'shotgun').length, 4);
  assert.equal(heavy.filter((w) => w.subType === 'mg').length, 2);
  assert.equal(rifles.length, 11);
  assert.equal(rifles.filter((w) => w.subType === 'rifle').length, 7);
  assert.equal(rifles.filter((w) => w.subType === 'sniper').length, 4);
  assert.equal(equip.length, 10);

  // Verify category metadata counts match actual catalog
  for (const meta of CATEGORY_META) {
    assert.equal(getByCategory(meta.id).length, meta.count, `CATEGORY_META mismatch for ${meta.id}`);
  }
});

test('every requested iconic weapon exists with valid prices and realistic stats', () => {
  const required = [
    'glock18', 'usps', 'p2000', 'p250', 'dual_berettas', 'fiveseven', 'tec9', 'cz75', 'deagle', 'r8_revolver',
    'mac10', 'mp9', 'mp7', 'mp5sd', 'ump45', 'p90', 'pp_bizon',
    'nova', 'xm1014', 'mag7', 'sawed_off', 'm249', 'negev',
    'galil', 'famas', 'ak47', 'm4a4', 'm4a1s', 'sg553', 'aug',
    'ssg08', 'awp', 'g3sg1', 'scar20',
    'zeus_x27', 'he_grenade', 'flashbang', 'smoke', 'molotov', 'incendiary', 'decoy',
    'kevlar', 'helmet', 'defuse_kit',
  ];

  for (const id of required) {
    const item = getItem(id);
    assert.equal(item.id, id, `Missing arsenal item ${id}`);
    assert.ok(item.price > 0, `${id} price must be > 0`);
    assert.ok(item.nameFa.length > 0, `${id} Persian name missing`);
    if (item.subType !== 'gear' && item.subType !== 'grenade') {
      assert.ok(item.magSize > 0, `${id} magSize`);
      assert.ok(item.fireRate > 0, `${id} fireRate`);
      assert.ok(item.bodyDamage > 0, `${id} bodyDamage`);
      assert.ok(item.headDamage >= item.bodyDamage, `${id} headDamage >= bodyDamage`);
      assert.ok(item.reloadTime > 0, `${id} reloadTime`);
    }
  }

  // Iconic balance checks
  assert.ok(getItem('awp').bodyDamage >= 100);
  assert.equal(getItem('awp').hasScopeOverlay, true);
  assert.equal(getItem('awp').scopeLevels, 2);
  assert.equal(getItem('usps').silenced, true);
  assert.equal(getItem('m4a1s').silenced, true);
  assert.equal(getItem('mp5sd').silenced, true);
  assert.ok(getItem('ak47').headDamage >= 100);
  assert.ok(getItem('deagle').headDamage >= 100);
  assert.ok(getItem('negev').magSize >= 100);
  assert.ok(getItem('nova').pellets >= 6);
  assert.equal(getItem('dual_berettas').model.dualWield, true);
  assert.equal(getItem('r8_revolver').model.revolver, true);
});

test('all 34 firearms have dedicated sound profiles', () => {
  const firearms = ARSENAL.filter(
    (item) => item.subType !== 'gear' && item.subType !== 'grenade' && item.subType !== 'taser',
  );
  assert.equal(firearms.length, 34);
  for (const w of firearms) {
    assert.ok(WEAPON_SOUND_PROFILES[w.id], `Missing sound profile for ${w.id}`);
  }
  // Verify distinctness: silenced rifles/SMGs must be noticeably quieter than unsuppressed counterparts
  assert.ok(WEAPON_SOUND_PROFILES.usps.noiseVol < WEAPON_SOUND_PROFILES.p2000.noiseVol);
  assert.ok(WEAPON_SOUND_PROFILES.m4a1s.noiseVol < WEAPON_SOUND_PROFILES.m4a4.noiseVol);
  assert.ok(WEAPON_SOUND_PROFILES.mp5sd.noiseVol < WEAPON_SOUND_PROFILES.mp7.noiseVol);
  assert.ok(WEAPON_SOUND_PROFILES.awp.tailDur > WEAPON_SOUND_PROFILES.ak47.tailDur);
});
