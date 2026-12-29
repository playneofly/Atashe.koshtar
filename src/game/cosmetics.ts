export type SkinTier = 'default' | 'uncommon' | 'epic' | 'legendary' | 'mythic';
export type CosmeticTargetType = 'weapon' | 'knife' | 'grenade' | 'character';
export type SkinPatternKind =
  | 'solid'
  | 'saturn'
  | 'starlight'
  | 'galaxy'
  | 'nebula'
  | 'emerald'
  | 'crimson'
  | 'gold'
  | 'dragon'
  | 'phoenix'
  | 'magma'
  | 'lava'
  | 'ember';

export interface CosmeticSkinDef {
  id: string;
  targetType: CosmeticTargetType;
  targetId: string; // weaponId, knifeId, grenadeId, or characterId
  nameFa: string;
  codeName: string;
  tier: SkinTier;
  primaryColor: number;
  secondaryColor: number;
  accentColor: number;
  emissiveColor?: number;
  emissiveIntensity?: number;
  metalness: number;
  roughness: number;
  pattern: SkinPatternKind;
  tracerColor?: number;
  killEffect?: 'saturn' | 'starlight' | 'galaxy' | 'nebula' | 'emerald' | 'ember_dragon' | 'phoenix' | 'magma' | 'lava';
  saturnRings?: boolean;
  purpleAura?: boolean;
  emberDragon?: boolean;
  emberParticles?: boolean;
  dragonEyes?: boolean;
  drawPool?: 'galaxy' | 'ember_dragon';
  shopPriceCoins?: number; // optional direct unlock in Equipment
  drawOnly?: boolean;
}

export interface KnifeDef {
  id: string;
  nameFa: string;
  shortFa: string;
  codeName: string;
  style: 'tactical' | 'karambit' | 'butterfly' | 'bayonet' | 'katana';
  slashDamage: number;
  stabDamage: number;
  backstabDamage: number;
  range: number;
  slashCooldown: number;
  stabCooldown: number;
  moveSpeedMult: number;
  unlockCoins: number;
  defaultMetal: number;
  defaultHandle: number;
  defaultAccent: number;
}

export interface CharacterSkinDef {
  id: string;
  nameFa: string;
  descFa: string;
  tier: SkinTier;
  bodyColor: number;
  trimColor: number;
  vestColor: number;
  sleeveColor: number;
  gloveColor: number;
  visorColor: number;
  unlockCoins: number;
  drawOnly?: boolean;
  team?: 'blue' | 'red'; // undefined = usable on either team; locked skins fall back to default on the opposite team
}

export interface GalaxyDrawSlot {
  slotIndex: number;
  skinId: string;
  weight: number;
  tier: SkinTier;
}

export type MissionMetric = 'kills' | 'headshots' | 'rounds_won' | 'matches_won' | 'bomb_actions' | 'melee_pistol_kills';

export interface DailyMissionDef {
  id: string;
  titleFa: string;
  metric: MissionMetric;
  target: number;
  rewardCoins: number;
}

export interface DailyMissionProgress {
  progress: number;
  claimed: boolean;
}

export type CharacterTeamId = 'blue' | 'red';

export interface CosmeticSaveState {
  ownedKnifeIds: string[];
  ownedSkinIds: string[];
  ownedCharacterIds: string[];
  equippedKnifeId: string;
  equippedCharacterId: string;
  equippedCharacterIdBlue: string;
  equippedCharacterIdRed: string;
  lobbyCharacterTeam: CharacterTeamId;
  equippedSkins: Record<string, string>; // targetId (weaponId / knifeId / grenadeId) -> skinId
  luckyDrawWonIds: string[]; // skinIds already won from Galaxy Draw (max 10, no duplicates)
  luckyDraw2WonIds: string[]; // skinIds already won from Ember Dragon Draw (max 10, no duplicates)
  missionDayKey?: string; // YYYY-MM-DD in Asia/Tehran for automatic 00:00 rollover
  missions: Record<string, DailyMissionProgress>;
}

export const TIER_META: Record<
  SkinTier,
  { labelFa: string; bgHex: string; borderHex: string; textHex: string; badgeBg: string }
> = {
  default: {
    labelFa: 'کلاسیک',
    bgHex: '#ECEFF1',
    borderHex: '#78909C',
    textHex: '#2D3436',
    badgeBg: '#B0BEC5',
  },
  uncommon: {
    labelFa: 'کمیاب',
    bgHex: '#E8F5E9',
    borderHex: '#2ED573',
    textHex: '#1E8449',
    badgeBg: '#2ED573',
  },
  epic: {
    labelFa: 'حماسی',
    bgHex: '#F3E5F5',
    borderHex: '#9B59B6',
    textHex: '#6C3483',
    badgeBg: '#9B59B6',
  },
  legendary: {
    labelFa: 'طلایی',
    bgHex: '#FFF8E1',
    borderHex: '#FFD54F',
    textHex: '#B7791F',
    badgeBg: '#FFD54F',
  },
  mythic: {
    labelFa: 'میتیک',
    bgHex: '#FFEBEE',
    borderHex: '#FF3838',
    textHex: '#B71C1C',
    badgeBg: '#FF3838',
  },
};

export const KNIVES: KnifeDef[] = [
  {
    id: 'knife_tactical',
    nameFa: 'چاقوی تاکتیکی',
    shortFa: 'چاقو',
    codeName: 'Tactical Knife',
    style: 'tactical',
    slashDamage: 55,
    stabDamage: 90,
    backstabDamage: 165,
    range: 2.35,
    slashCooldown: 0.42,
    stabCooldown: 0.78,
    moveSpeedMult: 1.15,
    unlockCoins: 0,
    defaultMetal: 0xb0bec5,
    defaultHandle: 0x263238,
    defaultAccent: 0xff9f43,
  },
  {
    id: 'knife_karambit',
    nameFa: 'کارامبیت خمیده',
    shortFa: 'کارامبیت',
    codeName: 'Karambit',
    style: 'karambit',
    slashDamage: 58,
    stabDamage: 95,
    backstabDamage: 175,
    range: 2.3,
    slashCooldown: 0.39,
    stabCooldown: 0.74,
    moveSpeedMult: 1.16,
    unlockCoins: 900,
    defaultMetal: 0x37474f,
    defaultHandle: 0x1a1820,
    defaultAccent: 0x4fc3f7,
  },
  {
    id: 'knife_butterfly',
    nameFa: 'چاقوی پروانه‌ای',
    shortFa: 'پروانه‌ای',
    codeName: 'Butterfly Knife',
    style: 'butterfly',
    slashDamage: 56,
    stabDamage: 92,
    backstabDamage: 170,
    range: 2.35,
    slashCooldown: 0.4,
    stabCooldown: 0.75,
    moveSpeedMult: 1.16,
    unlockCoins: 1200,
    defaultMetal: 0xcfd8dc,
    defaultHandle: 0x2d3436,
    defaultAccent: 0x2ed573,
  },
  {
    id: 'knife_bayonet',
    nameFa: 'سرنیزه M9',
    shortFa: 'سرنیزه M9',
    codeName: 'M9 Bayonet',
    style: 'bayonet',
    slashDamage: 60,
    stabDamage: 98,
    backstabDamage: 180,
    range: 2.48,
    slashCooldown: 0.44,
    stabCooldown: 0.8,
    moveSpeedMult: 1.14,
    unlockCoins: 1000,
    defaultMetal: 0x455a64,
    defaultHandle: 0x3e4c3a,
    defaultAccent: 0xffd54f,
  },
  {
    id: 'knife_katana',
    nameFa: 'کاتانای سامورایی',
    shortFa: 'کاتانا',
    codeName: 'Katana',
    style: 'katana',
    slashDamage: 62,
    stabDamage: 105,
    backstabDamage: 190,
    range: 2.6,
    slashCooldown: 0.45,
    stabCooldown: 0.85,
    moveSpeedMult: 1.14,
    unlockCoins: 1500,
    defaultMetal: 0x2d3436,
    defaultHandle: 0x8b0000,
    defaultAccent: 0xff5252,
  },
];

export const CHARACTER_SKINS: CharacterSkinDef[] = [
  {
    id: 'char_ronin',
    nameFa: 'رونین آتشین',
    descFa: 'مدافع زره‌پوش اژدهای آتشین با شاخ، فلس اژدها و شکاف‌های گدازه‌ای (جایزه قرعه‌کشی اژدهای آتشین)',
    tier: 'mythic',
    bodyColor: 0x261214,
    trimColor: 0x38bdf8,
    vestColor: 0x1a0c0e,
    sleeveColor: 0x1f2b3d,
    gloveColor: 0x140606,
    visorColor: 0xff5722,
    unlockCoins: 0,
    drawOnly: true,
    team: 'blue',
  },
  {
    id: 'char_classic',
    nameFa: 'سرباز آبی کلاسیک',
    descFa: 'لباس تاکتیکی استاندارد یگان ویژه (مدافع: SWAT / مهاجم: Punk)',
    tier: 'default',
    bodyColor: 0x2980b9,
    trimColor: 0x74b9ff,
    vestColor: 0x243447,
    sleeveColor: 0x2471a3,
    gloveColor: 0x1b2631,
    visorColor: 0x4fc3f7,
    unlockCoins: 0,
  },
  {
    id: 'char_commando',
    nameFa: 'کماندوی جنگل',
    descFa: 'زره سبز زیتونی با عینک تاکتیکی طلایی',
    tier: 'uncommon',
    bodyColor: 0x27ae60,
    trimColor: 0xf1c40f,
    vestColor: 0x1e3f2b,
    sleeveColor: 0x229954,
    gloveColor: 0x2c3e50,
    visorColor: 0xffd54f,
    unlockCoins: 800,
  },
  {
    id: 'char_shadow',
    nameFa: 'شبح عملیات شب',
    descFa: 'زره مات ابسیدین با نوارهای سرخ',
    tier: 'epic',
    bodyColor: 0x212529,
    trimColor: 0xff4757,
    vestColor: 0x16181c,
    sleeveColor: 0x262a30,
    gloveColor: 0x111317,
    visorColor: 0xff3838,
    unlockCoins: 1400,
  },
  {
    id: 'char_cosmic',
    nameFa: 'فرمانده کهکشانی',
    descFa: 'مهاجم بنفش کیهانی با نقاب ستاره‌ای، شنل سحابی و ذرات چرخان (جایزه قرعه‌کشی کهکشانی)',
    tier: 'mythic',
    bodyColor: 0x4c1d95,
    trimColor: 0xff5a5f,
    vestColor: 0x1e1038,
    sleeveColor: 0x6b21a8,
    gloveColor: 0x140a24,
    visorColor: 0xc084fc,
    unlockCoins: 0,
    drawOnly: true,
    team: 'red',
  },
];

export const COSMETIC_SKINS: CosmeticSkinDef[] = [
  // ==================== GALAXY LUCKY DRAW (10 UNIQUE ITEMS) ====================
  {
    id: 'awp_saturn',
    targetType: 'weapon',
    targetId: 'awp',
    nameFa: 'زحل (Saturn)',
    codeName: 'AWP Saturn',
    tier: 'mythic',
    primaryColor: 0x6b1026,
    secondaryColor: 0x1b0d24,
    accentColor: 0xffd54f,
    emissiveColor: 0xff3838,
    emissiveIntensity: 0.45,
    metalness: 0.9,
    roughness: 0.18,
    pattern: 'saturn',
    tracerColor: 0xa855f7,
    killEffect: 'saturn',
    saturnRings: true,
    drawOnly: true,
  },
  {
    id: 'usps_starlight',
    targetType: 'weapon',
    targetId: 'usps',
    nameFa: 'نور ستاره (Starlight)',
    codeName: 'USP-S Starlight',
    tier: 'legendary',
    primaryColor: 0x1b2234,
    secondaryColor: 0xd4af37,
    accentColor: 0xfff176,
    emissiveColor: 0xffd54f,
    emissiveIntensity: 0.36,
    metalness: 0.94,
    roughness: 0.16,
    pattern: 'starlight',
    tracerColor: 0xffd54f,
    killEffect: 'starlight',
    purpleAura: true,
    drawOnly: true,
  },
  {
    id: 'knife_karambit_galaxy',
    targetType: 'knife',
    targetId: 'knife_karambit',
    nameFa: 'کهکشان (Galaxy)',
    codeName: 'Karambit Galaxy',
    tier: 'legendary',
    primaryColor: 0x3b1e6d,
    secondaryColor: 0xffd54f,
    accentColor: 0x00e5ff,
    emissiveColor: 0xffd54f,
    emissiveIntensity: 0.34,
    metalness: 0.94,
    roughness: 0.15,
    pattern: 'galaxy',
    killEffect: 'galaxy',
    purpleAura: true,
    drawOnly: true,
  },
  {
    id: 'skin_char_cosmic',
    targetType: 'character',
    targetId: 'char_cosmic',
    nameFa: 'فرمانده کهکشانی',
    codeName: 'Cosmic Commander',
    tier: 'mythic',
    primaryColor: 0x4c1d95,
    secondaryColor: 0x1e1038,
    accentColor: 0xff5a5f,
    emissiveColor: 0xa855f7,
    emissiveIntensity: 0.65,
    metalness: 0.72,
    roughness: 0.24,
    pattern: 'nebula',
    purpleAura: true,
    drawOnly: true,
  },
  {
    id: 'ak47_nebula',
    targetType: 'weapon',
    targetId: 'ak47',
    nameFa: 'سحابی بنفش (Nebula)',
    codeName: 'AK-47 Nebula',
    tier: 'epic',
    primaryColor: 0x4a1d7a,
    secondaryColor: 0x1c1230,
    accentColor: 0xc084fc,
    emissiveColor: 0x9b59b6,
    emissiveIntensity: 0.28,
    metalness: 0.85,
    roughness: 0.24,
    pattern: 'nebula',
    tracerColor: 0xc084fc,
    killEffect: 'nebula',
    drawOnly: true,
  },
  {
    id: 'm4a1s_meteor',
    targetType: 'weapon',
    targetId: 'm4a1s',
    nameFa: 'شهاب‌سنگ (Meteor)',
    codeName: 'M4A1-S Meteor',
    tier: 'epic',
    primaryColor: 0x25204d,
    secondaryColor: 0x12192c,
    accentColor: 0x38bdf8,
    emissiveColor: 0x38bdf8,
    emissiveIntensity: 0.26,
    metalness: 0.88,
    roughness: 0.22,
    pattern: 'galaxy',
    tracerColor: 0x38bdf8,
    killEffect: 'galaxy',
    drawOnly: true,
  },
  {
    id: 'deagle_eclipse',
    targetType: 'weapon',
    targetId: 'deagle',
    nameFa: 'کسوف طلایی (Eclipse)',
    codeName: 'Deagle Eclipse',
    tier: 'epic',
    primaryColor: 0x4c1d95,
    secondaryColor: 0x1f1235,
    accentColor: 0xfbbf24,
    emissiveColor: 0x7e22ce,
    emissiveIntensity: 0.22,
    metalness: 0.92,
    roughness: 0.19,
    pattern: 'starlight',
    tracerColor: 0xfbbf24,
    killEffect: 'nebula',
    drawOnly: true,
  },
  {
    id: 'glock18_emerald',
    targetType: 'weapon',
    targetId: 'glock18',
    nameFa: 'زمرد فضایی',
    codeName: 'Glock Emerald',
    tier: 'uncommon',
    primaryColor: 0x136f47,
    secondaryColor: 0x0f241c,
    accentColor: 0x2ed573,
    metalness: 0.72,
    roughness: 0.34,
    pattern: 'emerald',
    tracerColor: 0x2ed573,
    killEffect: 'emerald',
    drawOnly: true,
  },
  {
    id: 'mp7_aurora',
    targetType: 'weapon',
    targetId: 'mp7',
    nameFa: 'شفق سبز',
    codeName: 'MP7 Aurora',
    tier: 'uncommon',
    primaryColor: 0x145a4a,
    secondaryColor: 0x162228,
    accentColor: 0x55efc4,
    metalness: 0.74,
    roughness: 0.32,
    pattern: 'emerald',
    tracerColor: 0x55efc4,
    drawOnly: true,
  },
  {
    id: 'he_nova',
    targetType: 'grenade',
    targetId: 'he_grenade',
    nameFa: 'ستاره سبز (Nova)',
    codeName: 'HE Nova',
    tier: 'uncommon',
    primaryColor: 0x1b6b46,
    secondaryColor: 0x112a1e,
    accentColor: 0x2ed573,
    emissiveColor: 0x2ed573,
    emissiveIntensity: 0.25,
    metalness: 0.68,
    roughness: 0.36,
    pattern: 'emerald',
    drawOnly: true,
  },

  // ==================== DIRECT COIN-UNLOCKABLE SKINS IN EQUIPMENT ====================
  {
    id: 'm4a4_crimson',
    targetType: 'weapon',
    targetId: 'm4a4',
    nameFa: 'شعله سرخ',
    codeName: 'M4A4 Crimson',
    tier: 'epic',
    primaryColor: 0x8e1d24,
    secondaryColor: 0x202328,
    accentColor: 0xff6b6b,
    metalness: 0.84,
    roughness: 0.28,
    pattern: 'crimson',
    tracerColor: 0xff6b6b,
    shopPriceCoins: 900,
  },
  {
    id: 'awp_cobalt',
    targetType: 'weapon',
    targetId: 'awp',
    nameFa: 'کبالت برقی',
    codeName: 'AWP Cobalt',
    tier: 'uncommon',
    primaryColor: 0x1e4e79,
    secondaryColor: 0x1c2228,
    accentColor: 0x4fc3f7,
    metalness: 0.82,
    roughness: 0.28,
    pattern: 'solid',
    tracerColor: 0x4fc3f7,
    shopPriceCoins: 650,
  },
  {
    id: 'knife_tactical_cobalt',
    targetType: 'knife',
    targetId: 'knife_tactical',
    nameFa: 'فولاد آبی',
    codeName: 'Cobalt Edge',
    tier: 'uncommon',
    primaryColor: 0x2471a3,
    secondaryColor: 0x1a252f,
    accentColor: 0x74b9ff,
    metalness: 0.88,
    roughness: 0.24,
    pattern: 'solid',
    shopPriceCoins: 450,
  },
  {
    id: 'knife_butterfly_emerald',
    targetType: 'knife',
    targetId: 'knife_butterfly',
    nameFa: 'یشم درخشان',
    codeName: 'Jade Phase',
    tier: 'epic',
    primaryColor: 0x198754,
    secondaryColor: 0x14241b,
    accentColor: 0x55efc4,
    metalness: 0.9,
    roughness: 0.2,
    pattern: 'emerald',
    shopPriceCoins: 950,
  },
  {
    id: 'knife_bayonet_gold',
    targetType: 'knife',
    targetId: 'knife_bayonet',
    nameFa: 'طلای سلطنتی',
    codeName: 'Royal Gold',
    tier: 'legendary',
    primaryColor: 0xd4af37,
    secondaryColor: 0x2c2214,
    accentColor: 0xfff176,
    emissiveColor: 0xffd54f,
    emissiveIntensity: 0.2,
    metalness: 0.95,
    roughness: 0.16,
    pattern: 'gold',
    shopPriceCoins: 1400,
  },
  {
    id: 'smoke_emerald',
    targetType: 'grenade',
    targetId: 'smoke',
    nameFa: 'کپسول زمردی',
    codeName: 'Emerald Smoke',
    tier: 'uncommon',
    primaryColor: 0x1b7a58,
    secondaryColor: 0x1b2420,
    accentColor: 0x2ed573,
    metalness: 0.7,
    roughness: 0.35,
    pattern: 'emerald',
    shopPriceCoins: 350,
  },
  {
    id: 'flashbang_gold',
    targetType: 'grenade',
    targetId: 'flashbang',
    nameFa: 'فلش طلایی',
    codeName: 'Gold Flash',
    tier: 'epic',
    primaryColor: 0xd4af37,
    secondaryColor: 0x26231c,
    accentColor: 0xfff59d,
    metalness: 0.9,
    roughness: 0.22,
    pattern: 'gold',
    shopPriceCoins: 550,
  },
  {
    id: 'p90_neon',
    targetType: 'weapon',
    targetId: 'p90',
    nameFa: 'بنفش کیهانی',
    codeName: 'P90 Cosmic',
    tier: 'epic',
    primaryColor: 0x512da8,
    secondaryColor: 0x1c1828,
    accentColor: 0xe040fb,
    metalness: 0.65,
    roughness: 0.38,
    pattern: 'nebula',
    tracerColor: 0xe040fb,
    shopPriceCoins: 750,
  },

  // ==================== EMBER DRAGON LUCKY DRAW (10 UNIQUE ITEMS, NO AWP) ====================
  {
    id: 'm4a1s_ember_dragon',
    targetType: 'weapon',
    targetId: 'm4a1s',
    nameFa: 'اژدهای آتشین (Ember Dragon)',
    codeName: 'M4A1-S Ember Dragon',
    tier: 'mythic',
    primaryColor: 0x260906,
    secondaryColor: 0x160503,
    accentColor: 0xff6b2b,
    emissiveColor: 0xff4500,
    emissiveIntensity: 0.65,
    metalness: 0.88,
    roughness: 0.22,
    pattern: 'dragon',
    tracerColor: 0xff4500,
    killEffect: 'ember_dragon',
    emberDragon: true,
    emberParticles: true,
    dragonEyes: true,
    drawPool: 'ember_dragon',
    drawOnly: true,
  },
  {
    id: 'deagle_phoenix',
    targetType: 'weapon',
    targetId: 'deagle',
    nameFa: 'ققنوس (Phoenix)',
    codeName: 'Deagle Phoenix',
    tier: 'legendary',
    primaryColor: 0x8b1e0b,
    secondaryColor: 0x260b07,
    accentColor: 0xffd54f,
    emissiveColor: 0xff7b29,
    emissiveIntensity: 0.48,
    metalness: 0.94,
    roughness: 0.16,
    pattern: 'phoenix',
    tracerColor: 0xff7b29,
    killEffect: 'phoenix',
    emberParticles: true,
    drawPool: 'ember_dragon',
    drawOnly: true,
  },
  {
    id: 'knife_katana_magma',
    targetType: 'knife',
    targetId: 'knife_katana',
    nameFa: 'کاتانا ماگما (Magma)',
    codeName: 'Katana Magma',
    tier: 'legendary',
    primaryColor: 0x181414,
    secondaryColor: 0x4a0e0a,
    accentColor: 0xff6b2b,
    emissiveColor: 0xff4500,
    emissiveIntensity: 0.56,
    metalness: 0.92,
    roughness: 0.18,
    pattern: 'magma',
    killEffect: 'magma',
    emberParticles: true,
    drawPool: 'ember_dragon',
    drawOnly: true,
  },
  {
    id: 'ak47_lava',
    targetType: 'weapon',
    targetId: 'ak47',
    nameFa: 'گدازه (Lava)',
    codeName: 'AK-47 Lava',
    tier: 'epic',
    primaryColor: 0x3b0e0a,
    secondaryColor: 0x1a0705,
    accentColor: 0xff5252,
    emissiveColor: 0xff3d00,
    emissiveIntensity: 0.36,
    metalness: 0.84,
    roughness: 0.28,
    pattern: 'lava',
    tracerColor: 0xff5252,
    killEffect: 'lava',
    drawPool: 'ember_dragon',
    drawOnly: true,
  },
  {
    id: 'skin_char_ronin',
    targetType: 'character',
    targetId: 'char_ronin',
    nameFa: 'رونین آتشین',
    codeName: 'Ronin',
    tier: 'mythic',
    primaryColor: 0x261214,
    secondaryColor: 0x140a0c,
    accentColor: 0xff6b2b,
    emissiveColor: 0xff4500,
    emissiveIntensity: 0.7,
    metalness: 0.76,
    roughness: 0.24,
    pattern: 'dragon',
    emberDragon: true,
    emberParticles: true,
    drawPool: 'ember_dragon',
    drawOnly: true,
  },
  {
    id: 'smoke_fire',
    targetType: 'grenade',
    targetId: 'smoke',
    nameFa: 'دود آتشین (Fire Smoke)',
    codeName: 'Fire Smoke',
    tier: 'epic',
    primaryColor: 0x8e2408,
    secondaryColor: 0x260c05,
    accentColor: 0xff7043,
    emissiveColor: 0xff5722,
    emissiveIntensity: 0.35,
    metalness: 0.72,
    roughness: 0.34,
    pattern: 'lava',
    drawPool: 'ember_dragon',
    drawOnly: true,
  },
  {
    id: 'mp7_ember',
    targetType: 'weapon',
    targetId: 'mp7',
    nameFa: 'اخگر (Ember)',
    codeName: 'MP7 Ember',
    tier: 'uncommon',
    primaryColor: 0x4f1e10,
    secondaryColor: 0x1f1410,
    accentColor: 0xff9f43,
    emissiveColor: 0xff6b2b,
    emissiveIntensity: 0.16,
    metalness: 0.76,
    roughness: 0.34,
    pattern: 'ember',
    tracerColor: 0xff9f43,
    drawPool: 'ember_dragon',
    drawOnly: true,
  },
  {
    id: 'glock18_ember',
    targetType: 'weapon',
    targetId: 'glock18',
    nameFa: 'اخگر (Ember)',
    codeName: 'Glock-18 Ember',
    tier: 'uncommon',
    primaryColor: 0x4f1e10,
    secondaryColor: 0x1c1412,
    accentColor: 0xff9f43,
    emissiveColor: 0xff6b2b,
    emissiveIntensity: 0.16,
    metalness: 0.74,
    roughness: 0.36,
    pattern: 'ember',
    tracerColor: 0xff9f43,
    drawPool: 'ember_dragon',
    drawOnly: true,
  },
  {
    id: 'charm_dragon',
    targetType: 'grenade',
    targetId: 'flashbang',
    nameFa: 'آویز اژدها (Dragon Charm)',
    codeName: 'Dragon Charm',
    tier: 'uncommon',
    primaryColor: 0x5e190b,
    secondaryColor: 0x1f0b06,
    accentColor: 0xffd54f,
    emissiveColor: 0xff9f43,
    emissiveIntensity: 0.24,
    metalness: 0.82,
    roughness: 0.28,
    pattern: 'dragon',
    drawPool: 'ember_dragon',
    drawOnly: true,
  },
  {
    id: 'spray_flame',
    targetType: 'grenade',
    targetId: 'he_grenade',
    nameFa: 'اسپری شعله (Flame Spray)',
    codeName: 'Flame Spray',
    tier: 'uncommon',
    primaryColor: 0x6e1f0a,
    secondaryColor: 0x220a05,
    accentColor: 0xff7043,
    emissiveColor: 0xff5722,
    emissiveIntensity: 0.22,
    metalness: 0.72,
    roughness: 0.34,
    pattern: 'ember',
    drawPool: 'ember_dragon',
    drawOnly: true,
  },
];

export const SKIN_MAP: Record<string, CosmeticSkinDef> = Object.fromEntries(
  COSMETIC_SKINS.map((s) => [s.id, s]),
);

export const KNIFE_MAP: Record<string, KnifeDef> = Object.fromEntries(KNIVES.map((k) => [k.id, k]));
export const CHARACTER_MAP: Record<string, CharacterSkinDef> = Object.fromEntries(
  CHARACTER_SKINS.map((c) => [c.id, c]),
);

export const GALAXY_DRAW_PRICES = [500, 800, 1200, 1600, 2200, 3000, 4000, 5500, 7500, 10000] as const;

export const GALAXY_DRAW_POOL: GalaxyDrawSlot[] = [
  { slotIndex: 0, skinId: 'awp_saturn', weight: 1, tier: 'mythic' },
  { slotIndex: 1, skinId: 'usps_starlight', weight: 3, tier: 'legendary' },
  { slotIndex: 2, skinId: 'knife_karambit_galaxy', weight: 4, tier: 'legendary' },
  { slotIndex: 3, skinId: 'skin_char_cosmic', weight: 8, tier: 'mythic' },
  { slotIndex: 4, skinId: 'ak47_nebula', weight: 10, tier: 'epic' },
  { slotIndex: 5, skinId: 'm4a1s_meteor', weight: 12, tier: 'epic' },
  { slotIndex: 6, skinId: 'deagle_eclipse', weight: 14, tier: 'epic' },
  { slotIndex: 7, skinId: 'glock18_emerald', weight: 18, tier: 'uncommon' },
  { slotIndex: 8, skinId: 'mp7_aurora', weight: 20, tier: 'uncommon' },
  { slotIndex: 9, skinId: 'he_nova', weight: 20, tier: 'uncommon' },
];

export const EMBER_DRAGON_DRAW_PRICES = [500, 800, 1200, 1600, 2200, 3000, 4000, 5500, 7500, 10000] as const;

export const EMBER_DRAGON_DRAW_POOL: GalaxyDrawSlot[] = [
  { slotIndex: 0, skinId: 'm4a1s_ember_dragon', weight: 1, tier: 'mythic' },
  { slotIndex: 1, skinId: 'deagle_phoenix', weight: 3, tier: 'legendary' },
  { slotIndex: 2, skinId: 'knife_katana_magma', weight: 3, tier: 'legendary' },
  { slotIndex: 3, skinId: 'ak47_lava', weight: 9, tier: 'epic' },
  { slotIndex: 4, skinId: 'skin_char_ronin', weight: 9, tier: 'mythic' },
  { slotIndex: 5, skinId: 'smoke_fire', weight: 9, tier: 'epic' },
  { slotIndex: 6, skinId: 'mp7_ember', weight: 16.5, tier: 'uncommon' },
  { slotIndex: 7, skinId: 'glock18_ember', weight: 16.5, tier: 'uncommon' },
  { slotIndex: 8, skinId: 'charm_dragon', weight: 16.5, tier: 'uncommon' },
  { slotIndex: 9, skinId: 'spray_flame', weight: 16.5, tier: 'uncommon' },
];

export const DAILY_MISSION_SETS: DailyMissionDef[][] = [
  [
    { id: 'd0_kills', titleFa: '۱۰ دشمن را حذف کن', metric: 'kills', target: 10, rewardCoins: 300 },
    { id: 'd0_headshots', titleFa: '۳ هدشات دقیق بزن', metric: 'headshots', target: 3, rewardCoins: 350 },
    { id: 'd0_rounds', titleFa: '۳ راند برنده شو', metric: 'rounds_won', target: 3, rewardCoins: 300 },
    { id: 'd0_melee_pistol', titleFa: '۲ کشتار با چاقو یا کلت', metric: 'melee_pistol_kills', target: 2, rewardCoins: 400 },
    { id: 'd0_bomb', titleFa: '۱ بار بمب بکار یا خنثی کن', metric: 'bomb_actions', target: 1, rewardCoins: 450 },
    { id: 'd0_match', titleFa: '۱ مسابقه را با پیروزی تمام کن', metric: 'matches_won', target: 1, rewardCoins: 600 },
  ],
  [
    { id: 'd1_kills', titleFa: '۱۲ دشمن را حذف کن', metric: 'kills', target: 12, rewardCoins: 350 },
    { id: 'd1_headshots', titleFa: '۴ هدشات دقیق بزن', metric: 'headshots', target: 4, rewardCoins: 400 },
    { id: 'd1_rounds', titleFa: '۴ راند برنده شو', metric: 'rounds_won', target: 4, rewardCoins: 350 },
    { id: 'd1_melee_pistol', titleFa: '۳ کشتار با چاقو یا کلت', metric: 'melee_pistol_kills', target: 3, rewardCoins: 450 },
    { id: 'd1_bomb', titleFa: '۲ بار بمب بکار یا خنثی کن', metric: 'bomb_actions', target: 2, rewardCoins: 500 },
    { id: 'd1_match', titleFa: '۱ مسابقه را با پیروزی تمام کن', metric: 'matches_won', target: 1, rewardCoins: 600 },
  ],
  [
    { id: 'd2_kills', titleFa: '۸ دشمن را حذف کن', metric: 'kills', target: 8, rewardCoins: 280 },
    { id: 'd2_headshots', titleFa: '۵ هدشات دقیق بزن', metric: 'headshots', target: 5, rewardCoins: 450 },
    { id: 'd2_rounds', titleFa: '۵ راند برنده شو', metric: 'rounds_won', target: 5, rewardCoins: 400 },
    { id: 'd2_melee_pistol', titleFa: '۱ کشتار با چاقو یا کلت', metric: 'melee_pistol_kills', target: 1, rewardCoins: 300 },
    { id: 'd2_bomb', titleFa: '۱ بار بمب بکار یا خنثی کن', metric: 'bomb_actions', target: 1, rewardCoins: 450 },
    { id: 'd2_match', titleFa: '۲ مسابقه را با پیروزی تمام کن', metric: 'matches_won', target: 2, rewardCoins: 750 },
  ],
];

export const SUB_EXTRA_MISSIONS: DailyMissionDef[] = [
  { id: 'vip_kills_18', titleFa: 'ویژه: ۱۸ دشمن را حذف کن', metric: 'kills', target: 18, rewardCoins: 850 },
  { id: 'vip_headshots_6', titleFa: 'ویژه: ۶ هدشات دقیق بزن', metric: 'headshots', target: 6, rewardCoins: 950 },
  { id: 'vip_rounds_6', titleFa: 'ویژه: ۶ راند برنده شو', metric: 'rounds_won', target: 6, rewardCoins: 900 },
];

export const SUB_REPLACEMENT_MISSIONS: DailyMissionDef[] = [
  { id: 'rep_kills_6', titleFa: 'جایگزین: ۶ دشمن را حذف کن', metric: 'kills', target: 6, rewardCoins: 360 },
  { id: 'rep_headshots_2', titleFa: 'جایگزین: ۲ هدشات بزن', metric: 'headshots', target: 2, rewardCoins: 380 },
  { id: 'rep_rounds_3', titleFa: 'جایگزین: ۳ راند برنده شو', metric: 'rounds_won', target: 3, rewardCoins: 340 },
];

export const ALL_DAILY_MISSIONS: DailyMissionDef[] = [
  ...DAILY_MISSION_SETS.flat(),
  ...SUB_EXTRA_MISSIONS,
  ...SUB_REPLACEMENT_MISSIONS,
];
export const DAILY_MISSIONS: DailyMissionDef[] = DAILY_MISSION_SETS[0];

const TEHRAN_TZ = 'Asia/Tehran';
const PERSIAN_DIGIT_CHARS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

function getTehranDateParts(nowMs: number = Date.now()): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  try {
    const dtf = new Intl.DateTimeFormat('en-US', {
      timeZone: TEHRAN_TZ,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    const parts = dtf.formatToParts(new Date(nowMs));
    const num = (type: Intl.DateTimeFormatPartTypes) =>
      Number(parts.find((p) => p.type === type)?.value ?? 0);
    return {
      year: num('year'),
      month: num('month'),
      day: num('day'),
      hour: num('hour') % 24,
      minute: num('minute'),
      second: num('second'),
    };
  } catch {
    // Offline fallback: Iran standard time UTC+03:30
    const shifted = new Date(nowMs + 3.5 * 3600 * 1000);
    return {
      year: shifted.getUTCFullYear(),
      month: shifted.getUTCMonth() + 1,
      day: shifted.getUTCDate(),
      hour: shifted.getUTCHours(),
      minute: shifted.getUTCMinutes(),
      second: shifted.getUTCSeconds(),
    };
  }
}

export function getTehranDayKey(nowMs: number = Date.now()): string {
  const { year, month, day } = getTehranDateParts(nowMs);
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function getMsUntilNextTehranMidnight(nowMs: number = Date.now()): number {
  const parts = getTehranDateParts(nowMs);
  const secondsIntoDay = parts.hour * 3600 + parts.minute * 60 + parts.second;
  const approxMs = Math.max(1000, (86400 - secondsIntoDay) * 1000 - (nowMs % 1000));
  const currentKey = `${String(parts.year).padStart(4, '0')}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
  // Adjust for any hypothetical DST offset change around midnight
  let candidate = nowMs + approxMs;
  if (getTehranDayKey(candidate) === currentKey) {
    candidate += 3600 * 1000;
  } else if (getTehranDayKey(candidate - 3600 * 1000) !== currentKey) {
    candidate -= 3600 * 1000;
  }
  const cParts = getTehranDateParts(candidate);
  const overshootMs = (cParts.hour * 3600 + cParts.minute * 60 + cParts.second) * 1000 + (candidate % 1000);
  const exactMs = Math.max(0, candidate - overshootMs - nowMs);
  return exactMs;
}

export function formatCountdownFa(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const raw = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    out += ch >= '0' && ch <= '9' ? PERSIAN_DIGIT_CHARS[ch.charCodeAt(0) - 48] : ch;
  }
  return out;
}

function getDayIndexFromKey(dayKey: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayKey);
  if (!match) return 0;
  const utcDay = Math.floor(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / 86400000);
  return Math.max(0, utcDay);
}

export function getDailyMissionsForDay(dayKey: string): DailyMissionDef[] {
  const idx = getDayIndexFromKey(dayKey) % DAILY_MISSION_SETS.length;
  return DAILY_MISSION_SETS[idx];
}

export function getActiveDailyMissions(
  state: CosmeticSaveState,
  nowMs: number = Date.now(),
  opts?: { includeVipExtras?: boolean; replacedMap?: Record<string, string> },
): DailyMissionDef[] {
  const dayKey =
    typeof state.missionDayKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(state.missionDayKey)
      ? state.missionDayKey
      : getTehranDayKey(nowMs);
  const base = getDailyMissionsForDay(dayKey);
  const combined = opts?.includeVipExtras ? [...base, ...SUB_EXTRA_MISSIONS] : base;
  if (!opts?.replacedMap || Object.keys(opts.replacedMap).length === 0) {
    return combined;
  }
  return combined.map((m) => {
    const repId = opts.replacedMap?.[m.id];
    if (!repId) return m;
    return SUB_REPLACEMENT_MISSIONS.find((r) => r.id === repId) ?? m;
  });
}

export function pickReplacementMission(existingIds: Set<string>, seedId: string): DailyMissionDef {
  const available = SUB_REPLACEMENT_MISSIONS.filter((r) => !existingIds.has(r.id));
  const pool = available.length > 0 ? available : SUB_REPLACEMENT_MISSIONS;
  let hash = 0;
  for (let i = 0; i < seedId.length; i++) hash = (hash * 31 + seedId.charCodeAt(i)) >>> 0;
  return pool[hash % pool.length];
}

function buildFreshMissionsMap(dayKey: string): Record<string, DailyMissionProgress> {
  const missions: Record<string, DailyMissionProgress> = {};
  for (const m of getDailyMissionsForDay(dayKey)) {
    missions[m.id] = { progress: 0, claimed: false };
  }
  return missions;
}

export function ensureDailyMissionsCurrent(
  state: CosmeticSaveState,
  nowMs: number = Date.now(),
): { state: CosmeticSaveState; changed: boolean } {
  const currentDayKey = getTehranDayKey(nowMs);
  if (state.missionDayKey === currentDayKey) {
    const active = getDailyMissionsForDay(currentDayKey);
    const hasAllKeys = active.every((m) => state.missions && state.missions[m.id] !== undefined);
    if (hasAllKeys) {
      return { state, changed: false };
    }
    const nextMissions = { ...state.missions };
    for (const m of active) {
      if (!nextMissions[m.id]) nextMissions[m.id] = { progress: 0, claimed: false };
    }
    return {
      state: { ...state, missions: nextMissions },
      changed: true,
    };
  }
  return {
    state: {
      ...state,
      missionDayKey: currentDayKey,
      missions: buildFreshMissionsMap(currentDayKey),
    },
    changed: true,
  };
}

const COSMETICS_KEY = 'meydan_atash_cosmetics_v1';

export function getDefaultCosmeticState(nowMs: number = Date.now()): CosmeticSaveState {
  const missionDayKey = getTehranDayKey(nowMs);
  return {
    ownedKnifeIds: ['knife_tactical'],
    ownedSkinIds: [],
    ownedCharacterIds: ['char_classic'],
    equippedKnifeId: 'knife_tactical',
    equippedCharacterId: 'char_classic',
    equippedCharacterIdBlue: 'char_classic',
    equippedCharacterIdRed: 'char_classic',
    lobbyCharacterTeam: 'blue',
    equippedSkins: {},
    luckyDrawWonIds: [],
    luckyDraw2WonIds: [],
    missionDayKey,
    missions: buildFreshMissionsMap(missionDayKey),
  };
}

export function sanitizeCosmeticState(
  rawInput: Partial<CosmeticSaveState> | null | undefined,
  nowMs: number = Date.now(),
): CosmeticSaveState {
  const def = getDefaultCosmeticState(nowMs);
  if (!rawInput || typeof rawInput !== 'object') return def;
  const p = rawInput;
  const ownedKnifeIds = Array.isArray(p.ownedKnifeIds)
    ? Array.from(new Set(['knife_tactical', ...p.ownedKnifeIds.filter((id) => KNIFE_MAP[id])]))
    : def.ownedKnifeIds;
  const ownedCharacterIds = Array.isArray(p.ownedCharacterIds)
    ? Array.from(new Set(['char_classic', ...p.ownedCharacterIds.filter((id) => CHARACTER_MAP[id])]))
    : def.ownedCharacterIds;
  const ownedSkinIds = Array.isArray(p.ownedSkinIds)
    ? Array.from(new Set(p.ownedSkinIds.filter((id) => SKIN_MAP[id])))
    : [];
  const luckyDrawWonIds = Array.isArray(p.luckyDrawWonIds)
    ? Array.from(new Set(p.luckyDrawWonIds.filter((id) => GALAXY_DRAW_POOL.some((s) => s.skinId === id))))
    : [];
  const luckyDraw2WonIds = Array.isArray(p.luckyDraw2WonIds)
    ? Array.from(new Set(p.luckyDraw2WonIds.filter((id) => EMBER_DRAGON_DRAW_POOL.some((s) => s.skinId === id))))
    : [];
  const equippedKnifeId =
    typeof p.equippedKnifeId === 'string' && ownedKnifeIds.includes(p.equippedKnifeId)
      ? p.equippedKnifeId
      : 'knife_tactical';
  const legacyEquippedCharId =
    typeof p.equippedCharacterId === 'string' && ownedCharacterIds.includes(p.equippedCharacterId)
      ? p.equippedCharacterId
      : 'char_classic';
  const legacyDef = CHARACTER_MAP[legacyEquippedCharId];

  const candidateBlue =
    typeof p.equippedCharacterIdBlue === 'string'
      ? p.equippedCharacterIdBlue
      : !legacyDef?.team || legacyDef.team === 'blue'
        ? legacyEquippedCharId
        : 'char_classic';
  const equippedCharacterIdBlue =
    ownedCharacterIds.includes(candidateBlue) && isCharacterAllowedForTeam(candidateBlue, 'blue')
      ? candidateBlue
      : 'char_classic';

  const candidateRed =
    typeof p.equippedCharacterIdRed === 'string'
      ? p.equippedCharacterIdRed
      : !legacyDef?.team || legacyDef.team === 'red'
        ? legacyEquippedCharId
        : 'char_classic';
  const equippedCharacterIdRed =
    ownedCharacterIds.includes(candidateRed) && isCharacterAllowedForTeam(candidateRed, 'red')
      ? candidateRed
      : 'char_classic';

  const lobbyCharacterTeam: CharacterTeamId =
    p.lobbyCharacterTeam === 'red'
      ? 'red'
      : p.lobbyCharacterTeam === 'blue'
        ? 'blue'
        : legacyDef?.team === 'red'
          ? 'red'
          : 'blue';

  const equippedCharacterId =
    lobbyCharacterTeam === 'red' ? equippedCharacterIdRed : equippedCharacterIdBlue;
  const equippedSkins: Record<string, string> = {};
  if (p.equippedSkins && typeof p.equippedSkins === 'object') {
    for (const [k, v] of Object.entries(p.equippedSkins)) {
      if (typeof v === 'string' && ownedSkinIds.includes(v)) {
        equippedSkins[k] = v;
      }
    }
  }
  const currentDayKey = getTehranDayKey(nowMs);
  const storedDayKey =
    typeof p.missionDayKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.missionDayKey)
      ? p.missionDayKey
      : null;

  let missions: Record<string, DailyMissionProgress>;
  if (storedDayKey && storedDayKey !== currentDayKey) {
    // Past Tehran midnight -> automatically rotate to today's fresh set
    missions = buildFreshMissionsMap(currentDayKey);
  } else {
    const activeDefs = getDailyMissionsForDay(currentDayKey);
    missions = buildFreshMissionsMap(currentDayKey);
    if (p.missions && typeof p.missions === 'object') {
      for (const m of activeDefs) {
        const entry = p.missions[m.id];
        if (entry && typeof entry === 'object') {
          missions[m.id] = {
            progress: Math.max(0, Math.min(m.target, Math.floor(Number(entry.progress) || 0))),
            claimed: Boolean(entry.claimed),
          };
        }
      }
    }
  }

  return {
    ownedKnifeIds,
    ownedSkinIds,
    ownedCharacterIds,
    equippedKnifeId,
    equippedCharacterId,
    equippedCharacterIdBlue,
    equippedCharacterIdRed,
    lobbyCharacterTeam,
    equippedSkins,
    luckyDrawWonIds,
    luckyDraw2WonIds,
    missionDayKey: currentDayKey,
    missions,
  };
}

export function loadCosmeticState(): CosmeticSaveState {
  const def = getDefaultCosmeticState();
  try {
    const raw = localStorage.getItem(COSMETICS_KEY);
    if (!raw) return def;
    return sanitizeCosmeticState(JSON.parse(raw) as Partial<CosmeticSaveState>);
  } catch {
    return def;
  }
}

export function saveCosmeticState(state: CosmeticSaveState): void {
  try {
    localStorage.setItem(COSMETICS_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

export function getKnifeDef(knifeId: string): KnifeDef {
  return KNIFE_MAP[knifeId] ?? KNIFE_MAP.knife_tactical;
}

export function getCharacterDef(charId: string): CharacterSkinDef {
  return CHARACTER_MAP[charId] ?? CHARACTER_MAP.char_classic;
}

export function isCharacterAllowedForTeam(charId: string, team: CharacterTeamId): boolean {
  const def = CHARACTER_MAP[charId];
  if (!def) return false;
  return !def.team || def.team === team;
}

export function getCharacterSkinsForTeam(team: CharacterTeamId): CharacterSkinDef[] {
  return CHARACTER_SKINS.filter((c) => !c.team || c.team === team);
}

export function getEquippedCharacterIdForTeam(
  state: Pick<CosmeticSaveState, 'equippedCharacterId' | 'equippedCharacterIdBlue' | 'equippedCharacterIdRed'>,
  team: CharacterTeamId,
): string {
  const candidate =
    team === 'blue'
      ? state.equippedCharacterIdBlue || state.equippedCharacterId
      : state.equippedCharacterIdRed || state.equippedCharacterId;
  if (candidate && CHARACTER_MAP[candidate] && isCharacterAllowedForTeam(candidate, team)) {
    return candidate;
  }
  return 'char_classic';
}

export function equipCharacterForTeam(
  state: CosmeticSaveState,
  charId: string,
  team: CharacterTeamId,
): CosmeticSaveState {
  if (!state.ownedCharacterIds.includes(charId) || !isCharacterAllowedForTeam(charId, team)) {
    return state;
  }
  const nextBlue = team === 'blue' ? charId : getEquippedCharacterIdForTeam(state, 'blue');
  const nextRed = team === 'red' ? charId : getEquippedCharacterIdForTeam(state, 'red');
  const lobbyTeam: CharacterTeamId = state.lobbyCharacterTeam === 'red' ? 'red' : 'blue';
  return {
    ...state,
    equippedCharacterIdBlue: nextBlue,
    equippedCharacterIdRed: nextRed,
    equippedCharacterId: lobbyTeam === 'red' ? nextRed : nextBlue,
    lobbyCharacterTeam: lobbyTeam,
  };
}

export function setLobbyCharacterTeam(
  state: CosmeticSaveState,
  team: CharacterTeamId,
): CosmeticSaveState {
  const lobbyTeam: CharacterTeamId = team === 'red' ? 'red' : 'blue';
  const equippedCharacterId = getEquippedCharacterIdForTeam(state, lobbyTeam);
  return {
    ...state,
    lobbyCharacterTeam: lobbyTeam,
    equippedCharacterId,
  };
}

/**
 * Returns the character skin if allowed on the given team; otherwise falls back to the
 * default team character (`char_classic` -> Swat for blue/defender, Punk for red/attacker).
 */
export function getEffectiveCharacterSkinForTeam(
  charId: string,
  team: 'blue' | 'red',
): CharacterSkinDef {
  const def = getCharacterDef(charId);
  if (def.team && def.team !== team) {
    return CHARACTER_MAP.char_classic;
  }
  return def;
}

export function getSkinsForTarget(targetId: string): CosmeticSkinDef[] {
  return COSMETIC_SKINS.filter((s) => s.targetId === targetId);
}

export function getEquippedSkinForTarget(
  targetId: string,
  state: CosmeticSaveState,
): CosmeticSkinDef | null {
  const skinId = state.equippedSkins[targetId];
  if (!skinId) return null;
  if (!state.ownedSkinIds.includes(skinId)) return null;
  return SKIN_MAP[skinId] ?? null;
}

export function equipCosmeticSkin(
  state: CosmeticSaveState,
  targetId: string,
  skinId: string | null,
): CosmeticSaveState {
  const nextEquipped = { ...state.equippedSkins };
  if (!skinId) {
    delete nextEquipped[targetId];
  } else if (state.ownedSkinIds.includes(skinId) && SKIN_MAP[skinId]?.targetId === targetId) {
    nextEquipped[targetId] = skinId;
  }
  return { ...state, equippedSkins: nextEquipped };
}

export function getGalaxyDrawSpinPrice(wonCount: number): number | null {
  if (wonCount < 0 || wonCount >= GALAXY_DRAW_PRICES.length) return null;
  return GALAXY_DRAW_PRICES[wonCount];
}

export function getRemainingGalaxyPool(state: CosmeticSaveState): GalaxyDrawSlot[] {
  const won = new Set(state.luckyDrawWonIds);
  return GALAXY_DRAW_POOL.filter((slot) => !won.has(slot.skinId));
}

export function getGalaxySlotOddsPct(slot: GalaxyDrawSlot, remaining: GalaxyDrawSlot[]): number {
  if (!remaining.some((r) => r.skinId === slot.skinId)) return 0;
  const totalW = remaining.reduce((sum, s) => sum + s.weight, 0);
  if (totalW <= 0) return 0;
  return (slot.weight / totalW) * 100;
}

export function grantCosmeticUnlock(state: CosmeticSaveState, skinId: string): CosmeticSaveState {
  const skin = SKIN_MAP[skinId];
  if (!skin) return state;

  const ownedSkinIds = state.ownedSkinIds.includes(skinId)
    ? state.ownedSkinIds
    : [...state.ownedSkinIds, skinId];

  let ownedKnifeIds = state.ownedKnifeIds;
  let ownedCharacterIds = state.ownedCharacterIds;

  if (skin.targetType === 'knife' && KNIFE_MAP[skin.targetId] && !ownedKnifeIds.includes(skin.targetId)) {
    ownedKnifeIds = [...ownedKnifeIds, skin.targetId];
  }
  if (skin.targetType === 'character' && CHARACTER_MAP[skin.targetId] && !ownedCharacterIds.includes(skin.targetId)) {
    ownedCharacterIds = [...ownedCharacterIds, skin.targetId];
  }

  return {
    ...state,
    ownedSkinIds,
    ownedKnifeIds,
    ownedCharacterIds,
  };
}

export function performGalaxyDrawSpin(
  state: CosmeticSaveState,
  coins: number,
  rand = Math.random(),
  freeSpin = false,
): {
  ok: boolean;
  reasonFa?: string;
  wonSlot?: GalaxyDrawSlot;
  wonSkin?: CosmeticSkinDef;
  cost: number;
  nextCoins: number;
  nextState: CosmeticSaveState;
} {
  const remaining = getRemainingGalaxyPool(state);
  const rawPrice = getGalaxyDrawSpinPrice(state.luckyDrawWonIds.length);
  if (remaining.length === 0 || rawPrice === null) {
    return {
      ok: false,
      reasonFa: 'همه جوایز قرعه‌کشی کهکشانی دریافت شده‌اند!',
      cost: 0,
      nextCoins: coins,
      nextState: state,
    };
  }
  const price = freeSpin ? 0 : rawPrice;
  if (coins < price) {
    const missingFa = String(price - coins).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
    return {
      ok: false,
      reasonFa: `به ${missingFa} پوکه بیشتر نیاز داری!`,
      cost: price,
      nextCoins: coins,
      nextState: state,
    };
  }

  const totalWeight = remaining.reduce((acc, s) => acc + s.weight, 0);
  let pick = Math.max(0, Math.min(0.999999, rand)) * totalWeight;
  let chosen = remaining[remaining.length - 1];
  for (const item of remaining) {
    pick -= item.weight;
    if (pick <= 0) {
      chosen = item;
      break;
    }
  }

  let nextState = grantCosmeticUnlock(state, chosen.skinId);
  nextState = {
    ...nextState,
    luckyDrawWonIds: [...nextState.luckyDrawWonIds, chosen.skinId],
  };

  return {
    ok: true,
    wonSlot: chosen,
    wonSkin: SKIN_MAP[chosen.skinId],
    cost: price,
    nextCoins: coins - price,
    nextState,
  };
}

export function getEmberDragonDrawSpinPrice(wonCount: number): number | null {
  if (wonCount < 0 || wonCount >= EMBER_DRAGON_DRAW_PRICES.length) return null;
  return EMBER_DRAGON_DRAW_PRICES[wonCount];
}

export function getRemainingEmberDragonPool(state: CosmeticSaveState): GalaxyDrawSlot[] {
  const won = new Set(state.luckyDraw2WonIds);
  return EMBER_DRAGON_DRAW_POOL.filter((slot) => !won.has(slot.skinId));
}

export function getEmberDragonSlotOddsPct(slot: GalaxyDrawSlot, remaining: GalaxyDrawSlot[]): number {
  if (!remaining.some((r) => r.skinId === slot.skinId)) return 0;
  const totalW = remaining.reduce((sum, s) => sum + s.weight, 0);
  if (totalW <= 0) return 0;
  return (slot.weight / totalW) * 100;
}

export function performEmberDragonDrawSpin(
  state: CosmeticSaveState,
  coins: number,
  rand = Math.random(),
  freeSpin = false,
): {
  ok: boolean;
  reasonFa?: string;
  wonSlot?: GalaxyDrawSlot;
  wonSkin?: CosmeticSkinDef;
  cost: number;
  nextCoins: number;
  nextState: CosmeticSaveState;
} {
  const remaining = getRemainingEmberDragonPool(state);
  const rawPrice = getEmberDragonDrawSpinPrice(state.luckyDraw2WonIds.length);
  if (remaining.length === 0 || rawPrice === null) {
    return {
      ok: false,
      reasonFa: 'همه جوایز قرعه‌کشی اژدهای آتشین دریافت شده‌اند!',
      cost: 0,
      nextCoins: coins,
      nextState: state,
    };
  }
  const price = freeSpin ? 0 : rawPrice;
  if (coins < price) {
    const missingFa = String(price - coins).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
    return {
      ok: false,
      reasonFa: `به ${missingFa} پوکه بیشتر نیاز داری!`,
      cost: price,
      nextCoins: coins,
      nextState: state,
    };
  }

  const totalWeight = remaining.reduce((acc, s) => acc + s.weight, 0);
  let pick = Math.max(0, Math.min(0.999999, rand)) * totalWeight;
  let chosen = remaining[remaining.length - 1];
  for (const item of remaining) {
    pick -= item.weight;
    if (pick <= 0) {
      chosen = item;
      break;
    }
  }

  let nextState = grantCosmeticUnlock(state, chosen.skinId);
  nextState = {
    ...nextState,
    luckyDraw2WonIds: [...nextState.luckyDraw2WonIds, chosen.skinId],
  };

  return {
    ok: true,
    wonSlot: chosen,
    wonSkin: SKIN_MAP[chosen.skinId],
    cost: price,
    nextCoins: coins - price,
    nextState,
  };
}

export function recordMissionProgress(
  state: CosmeticSaveState,
  metric: MissionMetric,
  delta: number,
  nowMs: number = Date.now(),
): CosmeticSaveState {
  if (delta <= 0) return state;
  const { state: current, changed: rolledOver } = ensureDailyMissionsCurrent(state, nowMs);
  const activeDefs = [
    ...getActiveDailyMissions(current, nowMs, { includeVipExtras: true }),
    ...SUB_REPLACEMENT_MISSIONS,
  ];
  let changed = rolledOver;
  const missions = { ...current.missions };
  for (const m of activeDefs) {
    if (m.metric !== metric) continue;
    const prev = missions[m.id] ?? { progress: 0, claimed: false };
    const nextProgress = Math.min(m.target, prev.progress + delta);
    if (nextProgress !== prev.progress) {
      missions[m.id] = { ...prev, progress: nextProgress };
      changed = true;
    }
  }
  return changed ? { ...current, missions } : state;
}

export function claimMissionReward(
  state: CosmeticSaveState,
  missionId: string,
  coins: number,
  nowMs: number = Date.now(),
  opts?: { multiplier?: number; includeVipExtras?: boolean; replacedMap?: Record<string, string> },
): { ok: boolean; reward: number; nextCoins: number; nextState: CosmeticSaveState } {
  const activeDefs = getActiveDailyMissions(state, nowMs, {
    includeVipExtras: opts?.includeVipExtras,
    replacedMap: opts?.replacedMap,
  });
  const def = activeDefs.find((m) => m.id === missionId);
  const prog = state.missions[missionId];
  if (!def || !prog || prog.claimed || prog.progress < def.target) {
    return { ok: false, reward: 0, nextCoins: coins, nextState: state };
  }
  const mult = opts?.multiplier && opts.multiplier > 1 ? opts.multiplier : 1;
  const reward = Math.round(def.rewardCoins * mult);
  const nextState: CosmeticSaveState = {
    ...state,
    missions: {
      ...state.missions,
      [missionId]: { ...prog, claimed: true },
    },
  };
  return {
    ok: true,
    reward,
    nextCoins: coins + reward,
    nextState,
  };
}

export function resetDailyMissions(state: CosmeticSaveState, nowMs: number = Date.now()): CosmeticSaveState {
  const missionDayKey = getTehranDayKey(nowMs);
  return { ...state, missionDayKey, missions: buildFreshMissionsMap(missionDayKey) };
}

export const PROMO_CODE_REGEX = /^[A-Z0-9_-]{2,40}$/;

export function normalizePromoCode(rawCode: string): string | null {
  const normalized = rawCode.trim().toUpperCase();
  if (!normalized || !PROMO_CODE_REGEX.test(normalized)) {
    return null;
  }
  return normalized;
}

/** Resolves a mythic skin's tracer/impact color, falling back to emissive or accent theme color for future mythics. */
export function getMythicTracerColor(skin: CosmeticSkinDef): number {
  return skin.tracerColor ?? skin.emissiveColor ?? skin.accentColor;
}

