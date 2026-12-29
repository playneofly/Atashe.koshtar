import * as THREE from 'three';
import { ARSENAL_MAP } from './arsenal';
import { BotAnimInput, computeBotAnimPose } from './characterAnim';
import {
  getCachedCharacterGltf,
  instantiateCharacterGltf,
  isCharacterGltfLoadFailed,
  loadCharacterGltf,
} from './characterGltfLoader';
import { applyCharacterSkinEffects } from './characterSkinEffects';
import { CHARACTER_MAP, CharacterSkinDef, KNIFE_MAP, SKIN_MAP } from './cosmetics';
import { FpsTextures } from './textures';
import { buildKnifeRig, buildWeaponRig } from './weaponBuilder';
import { beveledBoxGeo, extrudeSideProfile, hollowBarrelGeometry } from './weaponParts';

export const INK_COLOR = 0x1a1820;

export type BotWeaponVisualKind = 'pistol' | 'smg' | 'rifle' | 'sniper' | 'shotgun' | 'mg' | 'knife' | 'grenade' | 'bomb';

interface CachedTpWeaponTemplate {
  group: THREE.Group;
  muzzlePos: THREE.Vector3;
  kind: BotWeaponVisualKind;
}

const TP_WEAPON_CACHE_LIMIT = 40;
const tpWeaponTemplateCache = new Map<string, CachedTpWeaponTemplate>();
let tpWeaponCacheVersion = 0;

/** Evicts cached third-person weapon templates for a weapon (or all) so newly loaded FBX models replace procedural fallbacks. */
export function invalidateTpWeaponCache(weaponId?: string): void {
  tpWeaponCacheVersion++;
  if (!weaponId) {
    tpWeaponTemplateCache.clear();
    return;
  }
  const prefix = `${weaponId}|`;
  for (const key of Array.from(tpWeaponTemplateCache.keys())) {
    if (key.startsWith(prefix)) {
      tpWeaponTemplateCache.delete(key);
    }
  }
}

function inferVisualKindFromWeaponId(weaponId: string): BotWeaponVisualKind {
  if (weaponId === 'c4_bomb' || weaponId === 'bomb') return 'bomb';
  if (weaponId.startsWith('knife_') || KNIFE_MAP[weaponId]) return 'knife';
  const item = ARSENAL_MAP[weaponId];
  if (!item) return 'rifle';
  if (item.subType === 'grenade') return 'grenade';
  if (item.subType === 'sniper') return 'sniper';
  if (item.subType === 'smg') return 'smg';
  if (item.subType === 'shotgun') return 'shotgun';
  if (item.subType === 'mg') return 'mg';
  if (item.subType === 'pistol' || item.subType === 'taser') return 'pistol';
  return 'rifle';
}

function getOrBuildTpWeaponTemplate(
  weaponId: string,
  skinId: string | null | undefined,
  textures: FpsTextures,
): CachedTpWeaponTemplate | null {
  const kind = inferVisualKindFromWeaponId(weaponId);
  if (kind === 'bomb') return null;

  const skin = skinId ? SKIN_MAP[skinId] ?? null : null;
  const effectiveSkin =
    skin && (skin.targetId === weaponId || (kind === 'knife' && skin.targetType === 'knife'))
      ? skin
      : null;
  const key = `${weaponId}|${effectiveSkin?.id ?? ''}`;
  const cached = tpWeaponTemplateCache.get(key);
  if (cached) {
    tpWeaponTemplateCache.delete(key);
    tpWeaponTemplateCache.set(key, cached);
    return cached;
  }

  let pivot: THREE.Group | null = null;
  const muzzlePos = new THREE.Vector3(0, 0.04, -0.68);
  let scale = 1.12;
  let offsetY = 0.02;
  let offsetZ = -0.02;

  if (kind === 'knife') {
    const knifeDef = KNIFE_MAP[weaponId] ?? KNIFE_MAP.knife_tactical;
    const knifeSkin = effectiveSkin?.targetType === 'knife' ? effectiveSkin : skin?.targetType === 'knife' ? skin : null;
    const rig = buildKnifeRig(knifeDef, textures, false, knifeSkin);
    rig.muzzleFlash.visible = false;
    rig.muzzleFlash.removeFromParent();
    pivot = rig.weaponPivot;
    scale = 1.08;
    offsetY = 0.015;
    offsetZ = -0.04;
    muzzlePos.set(0, 0.02, -0.32);
  } else {
    const item = ARSENAL_MAP[weaponId];
    if (!item) return null;
    const rig = buildWeaponRig(item, textures, false, effectiveSkin);
    rig.muzzleFlash.visible = false;
    rig.muzzleFlash.removeFromParent();
    pivot = rig.weaponPivot;
    if (kind === 'grenade') {
      scale = 1.18;
      offsetY = 0.03;
      offsetZ = -0.08;
      muzzlePos.set(0, 0.06, -0.18);
    } else if (kind === 'pistol') {
      scale = 1.08;
      offsetY = 0.02;
      offsetZ = -0.04;
      muzzlePos.set(
        rig.muzzlePoint.position.x * scale,
        rig.muzzlePoint.position.y * scale + offsetY,
        Math.min(-0.24, rig.muzzlePoint.position.z * scale + offsetZ),
      );
    } else if (kind === 'sniper') {
      scale = 1.12;
      offsetY = 0.02;
      offsetZ = -0.02;
      muzzlePos.set(
        rig.muzzlePoint.position.x * scale,
        rig.muzzlePoint.position.y * scale + offsetY,
        rig.muzzlePoint.position.z * scale + offsetZ,
      );
    } else {
      scale = 1.12;
      offsetY = 0.02;
      offsetZ = -0.02;
      muzzlePos.set(
        rig.muzzlePoint.position.x * scale,
        rig.muzzlePoint.position.y * scale + offsetY,
        rig.muzzlePoint.position.z * scale + offsetZ,
      );
    }
  }

  // Strip excessive shadows on tiny 3P sub-meshes to keep 60 FPS across 10 characters
  pivot.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = false;
      obj.receiveShadow = false;
    }
  });

  const wrapper = new THREE.Group();
  wrapper.scale.setScalar(scale);
  wrapper.position.set(0, offsetY, offsetZ);
  wrapper.add(pivot);

  const entry: CachedTpWeaponTemplate = { group: wrapper, muzzlePos, kind };
  tpWeaponTemplateCache.set(key, entry);
  if (tpWeaponTemplateCache.size > TP_WEAPON_CACHE_LIMIT) {
    const oldestKey = tpWeaponTemplateCache.keys().next().value;
    if (oldestKey) tpWeaponTemplateCache.delete(oldestKey);
  }
  return entry;
}

export interface BotRigOptions {
  bodyColor: number;
  trimColor: number;
  team: 'blue' | 'red';
  variant: number; // 0..3 distinct outfits/helmets/caps/masks/packs
  charSkin?: CharacterSkinDef | null;
}

export interface BotRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  hipsPivot: THREE.Group;
  spinePivot: THREE.Group;
  headGroup: THREE.Group;
  legL: THREE.Group;
  kneeL: THREE.Group;
  ankleL: THREE.Group;
  legR: THREE.Group;
  kneeR: THREE.Group;
  ankleR: THREE.Group;
  armR: THREE.Group;
  elbowR: THREE.Group;
  armL: THREE.Group;
  elbowL: THREE.Group;
  gunGroup: THREE.Group;
  gunFlash: THREE.Sprite;
  flashMeshes: THREE.Mesh[];
  highDetailNodes: THREE.Object3D[];
  weaponMeshes: Record<BotWeaponVisualKind, THREE.Group>;
  hpBarBg: THREE.Mesh;
  hpBarFill: THREE.Mesh;
  shadow: THREE.Mesh;
  shieldDome: THREE.Mesh;
  carrierBombGroup: THREE.Group;
  customWeaponMount: THREE.Group;
  setLod: (lowDetail: boolean) => void;
  setWeaponKind: (kind: BotWeaponVisualKind) => void;
  setEquippedWeapon: (weaponId: string, skinId?: string | null) => void;
  setCarryingBomb: (carrying: boolean) => void;
  updateCarrierBombBlink: (timeSec: number) => void;
  applyAnim: (input: BotAnimInput) => void;
  isGltf?: boolean;
  setHitFlash?: (on: boolean) => void;
  updateEffects?: (timeSec: number, dt: number) => void;
  disposeGltf?: () => void;
}

export function buildSmoothOutlineGeometry(source: THREE.BufferGeometry, thickness: number): THREE.BufferGeometry {
  const geom = source.clone();
  const pos = geom.attributes.position as THREE.BufferAttribute;
  if (!geom.attributes.normal) geom.computeVertexNormals();
  const norm = geom.attributes.normal as THREE.BufferAttribute;

  const acc = new Map<string, [number, number, number]>();
  for (let i = 0; i < pos.count; i++) {
    const k = `${Math.round(pos.getX(i) * 1000)},${Math.round(pos.getY(i) * 1000)},${Math.round(pos.getZ(i) * 1000)}`;
    const prev = acc.get(k) ?? [0, 0, 0];
    prev[0] += norm.getX(i);
    prev[1] += norm.getY(i);
    prev[2] += norm.getZ(i);
    acc.set(k, prev);
  }

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const k = `${Math.round(x * 1000)},${Math.round(y * 1000)},${Math.round(z * 1000)}`;
    const avg = acc.get(k)!;
    const len = Math.hypot(avg[0], avg[1], avg[2]) || 1;
    pos.setXYZ(i, x + (avg[0] / len) * thickness, y + (avg[1] / len) * thickness, z + (avg[2] / len) * thickness);
  }
  pos.needsUpdate = true;
  geom.deleteAttribute('uv');
  return geom;
}

const SKIN_TONES = [0xf2c29b, 0xd9a074, 0xe8b589, 0xbc8258];

export class FpsModelFactory {
  public readonly outlineMat: THREE.MeshBasicMaterial;
  private readonly shadowMat: THREE.MeshBasicMaterial;
  private readonly textures: FpsTextures;
  private readonly toonCache = new Map<number, THREE.MeshToonMaterial>();

  constructor(textures: FpsTextures) {
    this.textures = textures;
    this.outlineMat = new THREE.MeshBasicMaterial({ color: INK_COLOR, side: THREE.BackSide });
    this.shadowMat = new THREE.MeshBasicMaterial({
      map: textures.contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    });
  }

  public toon(color: number, map?: THREE.Texture, emissive = 0x000000, emissiveIntensity = 0): THREE.MeshToonMaterial {
    if (!map && emissive === 0) {
      const hit = this.toonCache.get(color);
      if (hit) return hit;
      const m = new THREE.MeshToonMaterial({ color, gradientMap: this.textures.toonGradient });
      this.toonCache.set(color, m);
      return m;
    }
    return new THREE.MeshToonMaterial({
      color,
      map: map ?? null,
      gradientMap: this.textures.toonGradient,
      emissive,
      emissiveIntensity,
    });
  }

  public addOutlined(
    parent: THREE.Object3D,
    geom: THREE.BufferGeometry,
    mat: THREE.Material,
    thickness = 0.022,
    castShadow = true,
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(geom, mat);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    if (thickness > 0) {
      const out = new THREE.Mesh(buildSmoothOutlineGeometry(geom, thickness), this.outlineMat);
      out.castShadow = false;
      out.receiveShadow = false;
      mesh.add(out);
    }
    return mesh;
  }

  private addHandWithFingers(
    parent: THREE.Object3D,
    gloveMat: THREE.Material,
    highDetailNodes: THREE.Object3D[],
    isRight: boolean,
  ): THREE.Group {
    const hand = new THREE.Group();
    const palm = this.addOutlined(hand, new THREE.BoxGeometry(0.088, 0.095, 0.072), gloveMat, 0.012, false);
    palm.position.set(0, -0.045, 0);

    // 4 articulated curled fingers + thumb inside LOD high-detail group
    const fingersGroup = new THREE.Group();
    const sideSign = isRight ? 1 : -1;
    for (let i = 0; i < 4; i++) {
      const fx = -0.032 + i * 0.021;
      const fLen = i === 1 || i === 2 ? 0.064 : 0.054;
      const finger = new THREE.Mesh(new THREE.BoxGeometry(0.017, fLen, 0.02), gloveMat);
      finger.position.set(fx, -0.095, -0.018);
      finger.rotation.x = 0.55;
      fingersGroup.add(finger);
    }
    const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.052, 0.022), gloveMat);
    thumb.position.set(sideSign * -0.052, -0.058, -0.02);
    thumb.rotation.set(0.35, 0, sideSign * -0.55);
    fingersGroup.add(thumb);
    hand.add(fingersGroup);
    highDetailNodes.push(fingersGroup);

    parent.add(hand);
    return hand;
  }

  private buildBotWeaponMeshes(gunMat: THREE.Material, woodMat: THREE.Material, accentMat: THREE.Material): Record<BotWeaponVisualKind, THREE.Group> {
    const mk = () => new THREE.Group();

    // Rifle (AK / M4 composite beveled silhouette with hollow barrel & curved mag)
    const rifle = mk();
    const rBody = this.addOutlined(rifle, beveledBoxGeo(0.064, 0.088, 0.42, 0.005), gunMat, 0.012, false);
    rBody.position.set(0, 0.022, -0.14);
    const rHandguard = this.addOutlined(rifle, beveledBoxGeo(0.062, 0.072, 0.2, 0.004), woodMat, 0.01, false);
    rHandguard.position.set(0, 0.024, -0.35);
    const rBarrel = this.addOutlined(rifle, hollowBarrelGeometry(0.016, 0.009, 0.3, 8), gunMat, 0.006, false);
    rBarrel.position.set(0, 0.036, -0.5);
    const rSight = this.addOutlined(rifle, beveledBoxGeo(0.016, 0.038, 0.026, 0.002), gunMat, 0.005, false);
    rSight.position.set(0, 0.062, -0.44);
    const rMagPts: [number, number][] = [[-0.022, 0.05], [0.024, 0.05], [0.044, -0.055], [0.022, -0.135], [-0.018, -0.125], [0.0, -0.05]];
    const rMag = this.addOutlined(rifle, extrudeSideProfile(rMagPts, 0.036, { bevelThickness: 0.0025, bevelSize: 0.002, bevelSegments: 1 }), accentMat, 0.008, false);
    rMag.position.set(0, -0.05, -0.18);
    const rGrip = this.addOutlined(rifle, beveledBoxGeo(0.038, 0.095, 0.04, 0.003), woodMat, 0.008, false);
    rGrip.position.set(0, -0.045, -0.02);
    rGrip.rotation.x = -0.26;
    const rStock = this.addOutlined(rifle, beveledBoxGeo(0.048, 0.082, 0.2, 0.004), woodMat, 0.01, false);
    rStock.position.set(0, 0.004, 0.14);

    // Sniper (long heavy hollow barrel, muzzle brake, cheek-riser stock & optic)
    const sniper = mk();
    const sBody = this.addOutlined(sniper, beveledBoxGeo(0.062, 0.088, 0.54, 0.005), accentMat, 0.011, false);
    sBody.position.set(0, 0.015, -0.11);
    const sStock = this.addOutlined(sniper, beveledBoxGeo(0.05, 0.082, 0.22, 0.004), accentMat, 0.01, false);
    sStock.position.set(0, 0.004, 0.15);
    const sBarrel = this.addOutlined(sniper, hollowBarrelGeometry(0.018, 0.01, 0.52, 8), gunMat, 0.006, false);
    sBarrel.position.set(0, 0.038, -0.62);
    const sBrake = this.addOutlined(sniper, beveledBoxGeo(0.034, 0.03, 0.058, 0.003), gunMat, 0.005, false);
    sBrake.position.set(0, 0.038, -0.89);
    const sScope = this.addOutlined(sniper, hollowBarrelGeometry(0.028, 0.018, 0.26, 8), gunMat, 0.006, false);
    sScope.position.set(0, 0.1, -0.16);
    const sMag = this.addOutlined(sniper, beveledBoxGeo(0.036, 0.12, 0.058, 0.003), gunMat, 0.008, false);
    sMag.position.set(0, -0.065, -0.16);

    // SMG (compact beveled frame + reflex optic + slim mag)
    const smg = mk();
    const mBody = this.addOutlined(smg, beveledBoxGeo(0.062, 0.086, 0.3, 0.005), gunMat, 0.011, false);
    mBody.position.set(0, 0.02, -0.1);
    const mBar = this.addOutlined(smg, hollowBarrelGeometry(0.016, 0.009, 0.16, 8), gunMat, 0.006, false);
    mBar.position.set(0, 0.03, -0.31);
    const mMag = this.addOutlined(smg, beveledBoxGeo(0.032, 0.125, 0.042, 0.003), accentMat, 0.006, false);
    mMag.position.set(0, -0.072, -0.11);
    mMag.rotation.x = 0.14;
    const mOptic = this.addOutlined(smg, beveledBoxGeo(0.038, 0.034, 0.055, 0.003), gunMat, 0.005, false);
    mOptic.position.set(0, 0.08, -0.1);

    // Shotgun (pump forend + dual tubes + hollow barrel)
    const shotgun = mk();
    const shBody = this.addOutlined(shotgun, beveledBoxGeo(0.066, 0.082, 0.42, 0.005), woodMat, 0.011, false);
    shBody.position.set(0, 0.015, -0.14);
    const shBar = this.addOutlined(shotgun, hollowBarrelGeometry(0.021, 0.013, 0.4, 8), gunMat, 0.007, false);
    shBar.position.set(0, 0.042, -0.45);
    const shTube = this.addOutlined(shotgun, new THREE.CylinderGeometry(0.016, 0.016, 0.34, 7), gunMat, 0.006, false);
    shTube.rotation.x = Math.PI / 2;
    shTube.position.set(0, 0.014, -0.42);
    const shPump = this.addOutlined(shotgun, beveledBoxGeo(0.058, 0.044, 0.15, 0.004), woodMat, 0.007, false);
    shPump.position.set(0, 0.008, -0.38);

    // MG (heavy vented shroud + box ammo drum)
    const mg = mk();
    const mgBody = this.addOutlined(mg, beveledBoxGeo(0.086, 0.106, 0.52, 0.006), gunMat, 0.012, false);
    mgBody.position.set(0, 0.025, -0.18);
    const mgBox = this.addOutlined(mg, beveledBoxGeo(0.11, 0.11, 0.118, 0.005), accentMat, 0.009, false);
    mgBox.position.set(0, -0.085, -0.18);
    const mgBar = this.addOutlined(mg, hollowBarrelGeometry(0.02, 0.011, 0.36, 8), gunMat, 0.007, false);
    mgBar.position.set(0, 0.04, -0.56);

    // Pistol (beveled frame, slide, hollow barrel)
    const pistol = mk();
    const pSlide = this.addOutlined(pistol, beveledBoxGeo(0.044, 0.052, 0.185, 0.004), gunMat, 0.008, false);
    pSlide.position.set(0, 0.03, -0.08);
    const pGrip = this.addOutlined(pistol, beveledBoxGeo(0.038, 0.088, 0.042, 0.004), accentMat, 0.007, false);
    pGrip.position.set(0, -0.025, -0.02);
    pGrip.rotation.x = -0.25;

    // Knife (beveled clip-point blade + guard + handle)
    const knife = mk();
    const kHandle = this.addOutlined(knife, beveledBoxGeo(0.03, 0.038, 0.12, 0.003), accentMat, 0.005, false);
    kHandle.position.set(0, 0.01, -0.02);
    const kGuard = this.addOutlined(knife, beveledBoxGeo(0.054, 0.052, 0.018, 0.002), gunMat, 0.005, false);
    kGuard.position.set(0, 0.015, -0.085);
    const kBladePts: [number, number][] = [[0, -0.016], [0.15, -0.014], [0.2, 0.004], [0.145, 0.018], [0, 0.02]];
    const kBlade = this.addOutlined(knife, extrudeSideProfile(kBladePts, 0.012, { bevelThickness: 0.002, bevelSize: 0.0015, bevelSegments: 1 }), this.toon(0xcfd8dc), 0.005, false);
    kBlade.position.set(0, 0.018, -0.092);

    // Grenade (compact olive body + spoon lever + safety pin ring)
    const grenade = mk();
    const gBody = this.addOutlined(grenade, new THREE.SphereGeometry(0.058, 10, 8), this.toon(0x556b2f), 0.006, false);
    gBody.scale.set(0.95, 1.18, 0.95);
    gBody.position.set(0, 0.03, -0.06);
    const gCap = this.addOutlined(grenade, new THREE.CylinderGeometry(0.022, 0.024, 0.036, 8), gunMat, 0.004, false);
    gCap.position.set(0, 0.095, -0.06);
    const gRing = this.addOutlined(grenade, new THREE.TorusGeometry(0.016, 0.004, 6, 10), this.toon(0xffd54f), 0.002, false);
    gRing.position.set(0.026, 0.1, -0.06);

    // C4 Bomb held in hands when planting / equipping slot 6
    const bomb = mk();
    const bBody = this.addOutlined(bomb, beveledBoxGeo(0.22, 0.09, 0.16, 0.008), this.toon(0x3a4738), 0.008, false);
    bBody.position.set(0, 0.02, -0.1);
    const bPad = this.addOutlined(bomb, new THREE.BoxGeometry(0.095, 0.022, 0.075), gunMat, 0.004, false);
    bPad.position.set(0, 0.072, -0.1);
    const bLed = new THREE.Mesh(
      new THREE.SphereGeometry(0.022, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xff2b2b }),
    );
    bLed.position.set(0.065, 0.075, -0.14);
    bomb.add(bLed);

    return { rifle, sniper, smg, shotgun, mg, pistol, knife, grenade, bomb };
  }

  /**
   * Builds a realistic-cartoon articulated human soldier (~1.82m tall, head at y=1.52m,
   * boots flush at y=0.0) with full skeletal hierarchy, detailed gear, face, team variants,
   * and distance LOD toggle.
   */
  public createBotRig(optsOrBodyColor: BotRigOptions | number, maybeTrimColor?: number): BotRig {
    const opts: BotRigOptions =
      typeof optsOrBodyColor === 'number'
        ? {
            bodyColor: optsOrBodyColor,
            trimColor: maybeTrimColor ?? 0x4fc3f7,
            team: 'blue',
            variant: 0,
          }
        : optsOrBodyColor;

    const { team, variant } = opts;
    const isBlue = team === 'blue';
    // Enforce team restriction: locked skins fall back to default team character
    const cs =
      opts.charSkin && (!opts.charSkin.team || opts.charSkin.team === team)
        ? opts.charSkin
        : opts.charSkin?.team
          ? CHARACTER_MAP.char_classic
          : opts.charSkin ?? null;

    // Prefer lazy-loaded GLTF character model (Swat for blue/defender, Punk for red/attacker)
    const gltfKind = isBlue ? 'swat' : 'punk';
    const cachedGltf = getCachedCharacterGltf(gltfKind);
    if (cachedGltf) {
      return this.buildGltfBotRig(cachedGltf, team, cs);
    }
    // Trigger background load; engine & previews hot-swap once ready
    void loadCharacterGltf(gltfKind);

    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    // Never flash the old blocky fallback while Swat/Punk GLTF is loading; only reveal if load actually fails
    bodyPivot.visible = isCharacterGltfLoadFailed(gltfKind);
    root.add(bodyPivot);
    const flashMeshes: THREE.Mesh[] = [];
    const highDetailNodes: THREE.Object3D[] = [];

    // Distinct cohesive two-team outfits + skin tone variation (procedural fallback while GLTF loads)
    const uniformColor = cs
      ? cs.bodyColor
      : isBlue
        ? [0x244c78, 0x1d5b6e, 0x2a4d80][variant % 3]
        : [0x6e2a24, 0x4a2f2b, 0x7d3420, 0x562833][variant % 4];
    const vestColor = cs
      ? cs.vestColor
      : isBlue
        ? [0x1c2836, 0x2b3e50, 0x243447][variant % 3]
        : [0x3d332a, 0x2e2a2a, 0x4d3625, 0x362b2d][variant % 4];
    const pantsColor = cs ? cs.vestColor : isBlue ? 0x1e334d : 0x3b2c26;
    const accentColor = cs ? cs.trimColor : opts.trimColor;
    const skinColor = SKIN_TONES[variant % SKIN_TONES.length];

    const suitMat = this.toon(uniformColor).clone();
    const pantsMat = this.toon(pantsColor).clone();
    const vestMat = this.toon(vestColor).clone();
    const accentMat = this.toon(accentColor).clone();
    const gearDarkMat = this.toon(0x22262c).clone();
    const gloveMat = this.toon(cs ? cs.gloveColor : 0x25282e).clone();
    const bootMat = this.toon(isBlue ? 0x1d2228 : 0x38281d).clone();
    const skinMat = this.toon(skinColor).clone();
    const visorColor = cs ? cs.visorColor : isBlue ? 0x4ef2ff : 0xff9f43;
    const visorMat = this.toon(visorColor, undefined, visorColor, 0.35).clone();
    const whiteMat = this.toon(0xf8f9fa).clone();
    const eyeMat = this.toon(0x16191f).clone();
    const gunMat = this.toon(0x2b303a).clone();
    const woodMat = this.toon(0x7c4824).clone();
    const maskMat = this.toon(cs ? cs.sleeveColor : isBlue ? 0x22303c : 0x3f2424).clone();

    // ==================== HIPS / PELVIS (y = 0.90) ====================
    const hipsPivot = new THREE.Group();
    hipsPivot.position.set(0, 0.9, 0);
    bodyPivot.add(hipsPivot);

    const pelvis = this.addOutlined(hipsPivot, new THREE.CylinderGeometry(0.165, 0.155, 0.16, 8), pantsMat, 0.018);
    pelvis.scale.set(1.18, 1, 0.78);
    flashMeshes.push(pelvis);

    // Tactical belt + buckle + side utility pouches
    const beltGroup = new THREE.Group();
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.055, 8), gearDarkMat);
    belt.scale.set(1.18, 1, 0.8);
    belt.position.y = 0.04;
    beltGroup.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.06, 0.025), accentMat);
    buckle.position.set(0, 0.04, -0.145);
    beltGroup.add(buckle);
    const sidePouchL = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.1, 0.1), vestMat);
    sidePouchL.position.set(-0.21, 0.0, 0.01);
    beltGroup.add(sidePouchL);
    hipsPivot.add(beltGroup);
    highDetailNodes.push(beltGroup);

    // ==================== SPINE / TORSO ====================
    const spinePivot = new THREE.Group();
    spinePivot.position.set(0, 0.08, 0);
    hipsPivot.add(spinePivot);

    // Sculpted tapered torso (athletic shoulders narrower waist)
    const torso = this.addOutlined(spinePivot, new THREE.CylinderGeometry(0.215, 0.162, 0.44, 10), suitMat, 0.02);
    torso.scale.set(1.15, 1, 0.72);
    torso.position.y = 0.22;
    flashMeshes.push(torso);

    // Tactical Plate Carrier Vest
    const vest = this.addOutlined(spinePivot, new THREE.BoxGeometry(0.39, 0.31, 0.265), vestMat, 0.018);
    vest.position.y = 0.25;
    flashMeshes.push(vest);

    // Team shoulder straps & ID patches
    [-0.14, 0.14].forEach((sx) => {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.075, 0.29), gearDarkMat);
      strap.position.set(sx, 0.42, 0);
      spinePivot.add(strap);
      highDetailNodes.push(strap);
    });
    const frontPatch = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.055, 0.018), accentMat);
    frontPatch.position.set(0, 0.35, -0.14);
    spinePivot.add(frontPatch);

    // High-detail chest pouches + radio + grenades on vest
    const pouchesGroup = new THREE.Group();
    [-0.11, 0, 0.11].forEach((px) => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.11, 0.062), isBlue ? vestMat : gearDarkMat);
      p.position.set(px, 0.175, -0.15);
      pouchesGroup.add(p);
      const flap = new THREE.Mesh(new THREE.BoxGeometry(0.084, 0.028, 0.068), accentMat);
      flap.position.set(px, 0.22, -0.152);
      pouchesGroup.add(flap);
    });
    // Comms radio + antenna on shoulder
    const radio = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.1, 0.045), gearDarkMat);
    radio.position.set(-0.15, 0.33, 0.14);
    pouchesGroup.add(radio);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.24, 5), gearDarkMat);
    ant.position.set(-0.16, 0.49, 0.145);
    pouchesGroup.add(ant);
    spinePivot.add(pouchesGroup);
    highDetailNodes.push(pouchesGroup);

    // Backpack (distinct per outfit variant!)
    const packGroup = new THREE.Group();
    const packH = variant % 3 === 0 ? 0.36 : variant % 3 === 1 ? 0.28 : 0.32;
    const packW = variant % 3 === 0 ? 0.29 : 0.24;
    const pack = this.addOutlined(packGroup, new THREE.BoxGeometry(packW, packH, 0.16), vestMat, 0.016);
    pack.position.set(0, 0.24, 0.195);
    const packTrim = new THREE.Mesh(new THREE.BoxGeometry(packW + 0.01, 0.06, 0.168), accentMat);
    packTrim.position.set(0, 0.24 + packH * 0.28, 0.195);
    packGroup.add(packTrim);
    spinePivot.add(packGroup);
    highDetailNodes.push(packGroup);

    // Carrier C4 Bomb Pack mounted high on right shoulder/back with a blinking red LED
    const carrierBombGroup = new THREE.Group();
    carrierBombGroup.position.set(0.14, 0.42, 0.22);
    carrierBombGroup.rotation.set(0.12, -0.2, -0.24);
    const c4Case = this.addOutlined(
      carrierBombGroup,
      new THREE.BoxGeometry(0.22, 0.16, 0.1),
      this.toon(0x3a4738),
      0.012,
      false,
    );
    c4Case.position.set(0, 0, 0);
    const c4Pad = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.025), gearDarkMat);
    c4Pad.position.set(0, 0, 0.052);
    carrierBombGroup.add(c4Pad);
    const c4Strap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.12), this.toon(0xd68910));
    c4Strap.position.set(0, -0.02, 0);
    carrierBombGroup.add(c4Strap);
    const c4LedMat = new THREE.MeshBasicMaterial({ color: 0xff2b2b });
    const c4Led = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), c4LedMat);
    c4Led.position.set(0.06, 0.085, 0.02);
    carrierBombGroup.add(c4Led);
    const c4LedGlow = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xff3838, transparent: true, opacity: 0.45 }),
    );
    c4LedGlow.position.copy(c4Led.position);
    carrierBombGroup.add(c4LedGlow);
    carrierBombGroup.visible = false;
    spinePivot.add(carrierBombGroup);

    // Rounded shoulders
    [-0.25, 0.25].forEach((sx) => {
      const sh = this.addOutlined(spinePivot, new THREE.SphereGeometry(0.095, 8, 6), suitMat, 0.015);
      sh.position.set(sx, 0.38, 0);
      const patch = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.075, 0.085), accentMat);
      patch.position.set(sx + (sx > 0 ? 0.088 : -0.088), 0.38, 0);
      spinePivot.add(patch);
      highDetailNodes.push(patch);
    });

    // ==================== NECK + HEAD (BOT_HEAD_CENTER_Y = 1.52!) ====================
    const neck = this.addOutlined(spinePivot, new THREE.CylinderGeometry(0.074, 0.088, 0.12, 8), skinMat, 0.012);
    neck.position.set(0, 0.46, 0);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.54, 0); // 0.90 + 0.08 + 0.54 = 1.52m exact hitbox match!
    spinePivot.add(headGroup);

    const hasMask = variant === 1 || variant === 3 || (!isBlue && variant === 2);
    const hasCap = variant === 1 || (!isBlue && variant === 0);

    // Sculpted cartoon-realistic head + chin + ears
    const skull = this.addOutlined(headGroup, new THREE.SphereGeometry(0.175, 12, 10), skinMat, 0.018);
    skull.scale.set(0.92, 1.05, 0.96);
    flashMeshes.push(skull);

    // Face features (eyes, brows, nose, mouth/mask) inside highDetailNodes!
    const faceGroup = new THREE.Group();
    // Eyes facing -Z (pushed cleanly outside skull front surface at z = -0.168)
    [-0.056, 0.056].forEach((ex) => {
      const sclera = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.032, 0.022), whiteMat);
      sclera.position.set(ex, 0.014, -0.164);
      faceGroup.add(sclera);
      const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.024, 0.026), eyeMat);
      pupil.position.set(ex, 0.013, -0.169);
      faceGroup.add(pupil);
      // Determined angled eyebrow
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.016, 0.022), gearDarkMat);
      brow.position.set(ex, 0.044, -0.166);
      brow.rotation.z = ex < 0 ? -0.18 : 0.18;
      faceGroup.add(brow);
    });
    // Sculpted nose
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.044, 0.042), skinMat);
    nose.position.set(0, -0.022, -0.178);
    faceGroup.add(nose);
    // Mouth or tactical half-mask
    if (hasMask) {
      const mask = this.addOutlined(faceGroup, new THREE.CylinderGeometry(0.168, 0.145, 0.125, 10), maskMat, 0.012, false);
      mask.scale.set(0.94, 1, 0.98);
      mask.position.set(0, -0.082, -0.018);
      // Breath vent accent on mask
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.03, 0.025), gearDarkMat);
      vent.position.set(0, -0.082, -0.166);
      faceGroup.add(vent);
    } else {
      const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.014, 0.018), gearDarkMat);
      mouth.position.set(0, -0.076, -0.162);
      faceGroup.add(mouth);
    }
    headGroup.add(faceGroup);
    highDetailNodes.push(faceGroup);

    // Headgear variant: Tactical Cap vs Ballistic Helmet (+ goggles/visor/headset!)
    if (hasCap) {
      const capCrown = this.addOutlined(headGroup, new THREE.SphereGeometry(0.184, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.46), suitMat, 0.015);
      capCrown.scale.set(0.95, 0.95, 1.0);
      capCrown.position.y = 0.056;
      const brim = this.addOutlined(headGroup, new THREE.BoxGeometry(0.22, 0.02, 0.15), accentMat, 0.011, false);
      brim.position.set(0, 0.095, -0.188);
      brim.rotation.x = 0.1;
      // Comms headset & mic
      const headset = new THREE.Group();
      [-0.17, 0.17].forEach((hx) => {
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.032, 8), gearDarkMat);
        cup.rotation.z = Math.PI / 2;
        cup.position.set(hx, 0.01, 0);
        headset.add(cup);
      });
      const mic = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.016, 0.12), gearDarkMat);
      mic.position.set(-0.14, -0.045, -0.12);
      headset.add(mic);
      headGroup.add(headset);
      highDetailNodes.push(headset);
    } else {
      // Tactical ballistic helmet dome sitting cleanly above eyebrows
      const helm = this.addOutlined(headGroup, new THREE.SphereGeometry(0.202, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.49), isBlue ? vestMat : suitMat, 0.017);
      helm.scale.set(0.96, 0.96, 1.04);
      helm.position.set(0, 0.068, 0.014);
      flashMeshes.push(helm);

      // NVG mount + side rails
      const nvg = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.052, 0.04), gearDarkMat);
      nvg.position.set(0, 0.158, -0.18);
      headGroup.add(nvg);
      highDetailNodes.push(nvg);

      // Glowing/tinted tactical visor (over eyes) or raised goggles on helmet brow
      const isVisorDown = variant % 3 === 2;
      const visorY = isVisorDown ? 0.022 : 0.132;
      const visorZ = isVisorDown ? -0.176 : -0.166;
      const visor = this.addOutlined(headGroup, new THREE.BoxGeometry(0.24, isVisorDown ? 0.068 : 0.056, 0.065), visorMat, 0.01, false);
      visor.position.set(0, visorY, visorZ);
    }

    // ==================== RIGHT ARM + ELBOW + HAND + WEAPON ====================
    const armR = new THREE.Group();
    armR.rotation.order = 'YXZ';
    armR.position.set(0.27, 0.37, -0.02);
    spinePivot.add(armR);

    const upperArmR = this.addOutlined(armR, new THREE.CylinderGeometry(0.068, 0.058, 0.27, 8), suitMat, 0.014);
    upperArmR.position.set(0, -0.12, 0);

    const elbowR = new THREE.Group();
    elbowR.position.set(0, -0.25, 0);
    armR.add(elbowR);
    const ePadR = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, 0.055), gearDarkMat);
    ePadR.position.set(0, 0, 0.048);
    elbowR.add(ePadR);
    highDetailNodes.push(ePadR);

    const forearmR = this.addOutlined(elbowR, new THREE.CylinderGeometry(0.055, 0.048, 0.25, 8), suitMat, 0.013);
    forearmR.position.set(0, -0.125, 0);
    const handR = this.addHandWithFingers(elbowR, gloveMat, highDetailNodes, true);
    handR.position.set(0, -0.25, 0);

    // Weapon pivot mounted to right hand pointing straight along -Z when arm+elbow = +PI/2
    const gunGroup = new THREE.Group();
    gunGroup.position.set(-0.02, -0.06, -0.03);
    gunGroup.rotation.x = -Math.PI / 2;
    handR.add(gunGroup);
    const weaponMeshes = this.buildBotWeaponMeshes(gunMat, woodMat, accentMat);
    (Object.keys(weaponMeshes) as BotWeaponVisualKind[]).forEach((k) => {
      weaponMeshes[k].visible = k === 'rifle';
      gunGroup.add(weaponMeshes[k]);
    });
    const customWeaponMount = new THREE.Group();
    customWeaponMount.visible = false;
    gunGroup.add(customWeaponMount);

    const flashMat = new THREE.SpriteMaterial({
      map: this.textures.muzzleFlashTex,
      transparent: true,
      depthWrite: false,
    });
    const gunFlash = new THREE.Sprite(flashMat);
    gunFlash.position.set(0, 0.04, -0.78);
    gunFlash.scale.set(0.68, 0.68, 1);
    gunFlash.visible = false;
    gunGroup.add(gunFlash);

    // ==================== LEFT ARM + ELBOW + GLOVED HAND ====================
    const armL = new THREE.Group();
    armL.rotation.order = 'YXZ';
    armL.position.set(-0.27, 0.37, -0.02);
    spinePivot.add(armL);

    const upperArmL = this.addOutlined(armL, new THREE.CylinderGeometry(0.068, 0.058, 0.27, 8), suitMat, 0.014);
    upperArmL.position.set(0, -0.12, 0);

    const elbowL = new THREE.Group();
    elbowL.position.set(0, -0.25, 0);
    armL.add(elbowL);
    const ePadL = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, 0.055), gearDarkMat);
    ePadL.position.set(0, 0, 0.048);
    elbowL.add(ePadL);
    highDetailNodes.push(ePadL);

    const forearmL = this.addOutlined(elbowL, new THREE.CylinderGeometry(0.055, 0.048, 0.25, 8), suitMat, 0.013);
    forearmL.position.set(0, -0.125, 0);
    const handL = this.addHandWithFingers(elbowL, gloveMat, highDetailNodes, false);
    handL.position.set(0, -0.25, 0);

    // ==================== ARTICULATED LEGS (thigh + knee + pad + shin + ankle + boot!) ====================
    const buildLeg = (side: -1 | 1) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.118, 0, 0);
      hipsPivot.add(hip);

      const thigh = this.addOutlined(hip, new THREE.CylinderGeometry(0.095, 0.08, 0.4, 8), pantsMat, 0.016);
      thigh.position.y = -0.2;
      flashMeshes.push(thigh);

      // Tactical drop-leg holster on right thigh / pouch on left
      const holster = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.15, 0.11), gearDarkMat);
      holster.position.set(side * 0.098, -0.18, 0);
      hip.add(holster);
      highDetailNodes.push(holster);

      const knee = new THREE.Group();
      knee.position.set(0, -0.4, 0);
      hip.add(knee);

      // Hard-shell tactical knee pad facing forward (-Z)
      const kPad = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.052), gearDarkMat);
      kPad.position.set(0, 0, -0.072);
      knee.add(kPad);
      const kCap = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.072, 0.025), accentMat);
      kCap.position.set(0, 0, -0.092);
      knee.add(kCap);
      highDetailNodes.push(kPad, kCap);

      const shin = this.addOutlined(knee, new THREE.CylinderGeometry(0.076, 0.064, 0.39, 8), pantsMat, 0.014);
      shin.position.y = -0.195;

      const ankle = new THREE.Group();
      ankle.position.set(0, -0.39, 0); // 0.90 - 0.40 - 0.39 = 0.11m above ground!
      knee.add(ankle);

      // Sculpted combat boot (bottom flush at y = -0.11 -> world y = 0.00!)
      const bootAnkle = this.addOutlined(ankle, new THREE.CylinderGeometry(0.066, 0.072, 0.08, 8), bootMat, 0.012);
      bootAnkle.position.set(0, -0.025, 0);
      const bootFoot = this.addOutlined(ankle, new THREE.BoxGeometry(0.125, 0.075, 0.23), bootMat, 0.012);
      bootFoot.position.set(0, -0.072, -0.052);
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.132, 0.026, 0.242), gearDarkMat);
      sole.position.set(0, -0.097, -0.052);
      ankle.add(sole);
      highDetailNodes.push(sole);

      return { hip, knee, ankle };
    };

    const leftLeg = buildLeg(-1);
    const rightLeg = buildLeg(1);

    // Spawn shield bubble
    const shieldDome = new THREE.Mesh(
      new THREE.SphereGeometry(1.12, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0x4fc3f7, transparent: true, opacity: 0.28, wireframe: true }),
    );
    shieldDome.position.y = 0.95;
    shieldDome.visible = false;
    root.add(shieldDome);

    // Compact billboard HP bar
    const hpBarBg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.02, 0.15),
      new THREE.MeshBasicMaterial({ color: INK_COLOR, side: THREE.DoubleSide }),
    );
    hpBarBg.position.set(0, 2.18, 0);
    const hpBarFill = new THREE.Mesh(
      new THREE.PlaneGeometry(0.94, 0.09),
      new THREE.MeshBasicMaterial({ color: isBlue ? 0x2ed573 : 0xff4757, side: THREE.DoubleSide }),
    );
    hpBarFill.position.set(0, 0, 0.01);
    hpBarBg.add(hpBarFill);
    hpBarBg.visible = false;
    root.add(hpBarBg);

    // Grounded contact shadow disc
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), this.shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.022;
    root.add(shadow);

    let lastLodLow = false;
    let activeWeapon: BotWeaponVisualKind = 'rifle';

    let activeWeaponKey = '';
    let usingCustomWeapon = false;

    const setLod = (lowDetail: boolean) => {
      if (lowDetail === lastLodLow) return;
      lastLodLow = lowDetail;
      for (const n of highDetailNodes) n.visible = !lowDetail;
    };

    const setWeaponKind = (kind: BotWeaponVisualKind) => {
      if (!usingCustomWeapon && kind === activeWeapon) return;
      usingCustomWeapon = false;
      customWeaponMount.visible = false;
      weaponMeshes[activeWeapon].visible = false;
      activeWeapon = kind;
      weaponMeshes[kind].visible = true;
      gunFlash.position.z =
        kind === 'sniper' ? -0.94 : kind === 'pistol' ? -0.34 : kind === 'knife' ? -0.3 : kind === 'grenade' || kind === 'bomb' ? -0.18 : -0.74;
    };

    const setEquippedWeapon = (weaponId: string, skinId?: string | null) => {
      const nextKey = `${weaponId}|${skinId ?? ''}|v${tpWeaponCacheVersion}`;
      if (nextKey === activeWeaponKey) return;
      activeWeaponKey = nextKey;

      const tpl = getOrBuildTpWeaponTemplate(weaponId, skinId, this.textures);
      if (!tpl) {
        const fallbackKind = inferVisualKindFromWeaponId(weaponId);
        usingCustomWeapon = false;
        customWeaponMount.visible = false;
        weaponMeshes[activeWeapon].visible = false;
        activeWeapon = fallbackKind;
        weaponMeshes[fallbackKind].visible = true;
        gunFlash.position.z = fallbackKind === 'bomb' || fallbackKind === 'grenade' ? -0.18 : -0.68;
        return;
      }

      // Clear previous cloned child (geometries/materials remain shared with cache template)
      while (customWeaponMount.children.length > 0) {
        customWeaponMount.remove(customWeaponMount.children[0]);
      }
      customWeaponMount.add(tpl.group.clone(true));
      weaponMeshes[activeWeapon].visible = false;
      activeWeapon = tpl.kind;
      usingCustomWeapon = true;
      customWeaponMount.visible = true;
      gunFlash.position.copy(tpl.muzzlePos);
    };

    const setCarryingBomb = (carrying: boolean) => {
      carrierBombGroup.visible = carrying;
    };

    const updateCarrierBombBlink = (timeSec: number) => {
      if (!carrierBombGroup.visible) return;
      const on = Math.sin(timeSec * 8.5) > 0;
      c4LedMat.color.setHex(on ? 0xff2b2b : 0x551111);
      c4LedGlow.visible = on;
    };

    const applyAnim = (input: BotAnimInput) => {
      const pose = computeBotAnimPose(input);
      hipsPivot.position.y = 0.9 + pose.hipsY;
      hipsPivot.rotation.y = pose.hipsRotY;
      bodyPivot.position.y = pose.dropY;
      bodyPivot.rotation.x = pose.bodyRotX;
      bodyPivot.rotation.z = pose.bodyRotZ;

      spinePivot.rotation.set(pose.spineRotX, pose.spineRotY, pose.spineRotZ);
      headGroup.rotation.set(pose.headRotX, pose.headRotY, pose.headRotZ);

      leftLeg.hip.rotation.set(pose.legLRotX, 0, pose.legLRotZ);
      leftLeg.knee.rotation.x = pose.kneeLRotX;
      leftLeg.ankle.rotation.x = pose.ankleLRotX;

      rightLeg.hip.rotation.set(pose.legRRotX, 0, pose.legRRotZ);
      rightLeg.knee.rotation.x = pose.kneeRRotX;
      rightLeg.ankle.rotation.x = pose.ankleRRotX;

      armR.rotation.set(pose.armRRotX, pose.armRRotY, pose.armRRotZ, 'YXZ');
      elbowR.rotation.x = pose.elbowRRotX;
      armL.rotation.set(pose.armLRotX, pose.armLRotY, pose.armLRotZ, 'YXZ');
      elbowL.rotation.x = pose.elbowLRotX;
    };

    return {
      root,
      bodyPivot,
      hipsPivot,
      spinePivot,
      headGroup,
      legL: leftLeg.hip,
      kneeL: leftLeg.knee,
      ankleL: leftLeg.ankle,
      legR: rightLeg.hip,
      kneeR: rightLeg.knee,
      ankleR: rightLeg.ankle,
      armR,
      elbowR,
      armL,
      elbowL,
      gunGroup,
      gunFlash,
      flashMeshes,
      highDetailNodes,
      weaponMeshes,
      hpBarBg,
      hpBarFill,
      shadow,
      shieldDome,
      carrierBombGroup,
      customWeaponMount,
      setLod,
      setWeaponKind,
      setEquippedWeapon,
      setCarryingBomb,
      updateCarrierBombBlink,
      applyAnim,
    };
  }

  private buildGltfBotRig(
    cached: NonNullable<ReturnType<typeof getCachedCharacterGltf>>,
    team: 'blue' | 'red',
    charSkin: CharacterSkinDef | null,
  ): BotRig {
    const isBlue = team === 'blue';
    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    root.add(bodyPivot);

    const inst = instantiateCharacterGltf(cached);
    bodyPivot.add(inst.wrapper);

    const skinRuntime = applyCharacterSkinEffects(inst, team, charSkin);

    // Weapon mount attached directly to the calibrated Wrist.R bone anchor
    const gunGroup = new THREE.Group();
    inst.weaponAnchor.add(gunGroup);
    const customWeaponMount = new THREE.Group();
    customWeaponMount.visible = false;
    gunGroup.add(customWeaponMount);

    const gunMat = this.toon(0x2b303a).clone();
    const woodMat = this.toon(0x7c4824).clone();
    const accentMat = this.toon(charSkin?.trimColor ?? (isBlue ? 0x4fc3f7 : 0xff7043)).clone();
    const weaponMeshes = this.buildBotWeaponMeshes(gunMat, woodMat, accentMat);
    Object.values(weaponMeshes).forEach((w) => {
      w.visible = false;
      gunGroup.add(w);
    });
    weaponMeshes.rifle.visible = true;

    const flashMat = new THREE.SpriteMaterial({
      map: this.textures.muzzleFlashTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: 0xffe48f,
    });
    const gunFlash = new THREE.Sprite(flashMat);
    gunFlash.scale.set(0.68, 0.68, 1);
    gunFlash.position.set(0, 0.04, -0.74);
    gunFlash.visible = false;
    gunGroup.add(gunFlash);

    // Bomb carrier backpack attached to Chest bone when available
    const carrierBombGroup = new THREE.Group();
    carrierBombGroup.position.set(0, 0.02, -0.17);
    const c4Body = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.16, 0.1),
      new THREE.MeshStandardMaterial({ color: 0x3a4a30, roughness: 0.7 }),
    );
    const c4LedMat = new THREE.MeshBasicMaterial({ color: 0xff2b2b });
    const c4Led = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), c4LedMat);
    c4Led.position.set(0, 0.04, -0.055);
    const c4LedGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.textures.muzzleFlashTex,
        color: 0xff2b2b,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    c4LedGlow.scale.set(0.18, 0.18, 1);
    c4LedGlow.position.set(0, 0.04, -0.065);
    carrierBombGroup.add(c4Body, c4Led, c4LedGlow);
    carrierBombGroup.visible = false;
    (inst.bones.chest ?? bodyPivot).add(carrierBombGroup);

    // Spawn shield bubble
    const shieldDome = new THREE.Mesh(
      new THREE.SphereGeometry(1.12, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0x4fc3f7, transparent: true, opacity: 0.28, wireframe: true }),
    );
    shieldDome.position.y = 0.95;
    shieldDome.visible = false;
    root.add(shieldDome);

    // Compact billboard HP bar
    const hpBarBg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.02, 0.15),
      new THREE.MeshBasicMaterial({ color: INK_COLOR, side: THREE.DoubleSide }),
    );
    hpBarBg.position.set(0, 2.18, 0);
    const hpBarFill = new THREE.Mesh(
      new THREE.PlaneGeometry(0.94, 0.09),
      new THREE.MeshBasicMaterial({ color: isBlue ? 0x2ed573 : 0xff4757, side: THREE.DoubleSide }),
    );
    hpBarFill.position.set(0, 0, 0.01);
    hpBarBg.add(hpBarFill);
    hpBarBg.visible = false;
    root.add(hpBarBg);

    // Grounded contact shadow disc
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), this.shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.022;
    root.add(shadow);

    const dummyPivot = new THREE.Group();
    const dummyHead = (inst.bones.head as THREE.Group) ?? dummyPivot;
    let lastLodLow = false;
    let activeWeapon: BotWeaponVisualKind = 'rifle';
    let activeWeaponKey = '';
    let usingCustomWeapon = false;
    let lastAnimTime = 0;

    const setLod = (lowDetail: boolean) => {
      if (lowDetail === lastLodLow) return;
      lastLodLow = lowDetail;
      skinRuntime.setHighDetail(!lowDetail);
    };

    const setWeaponKind = (kind: BotWeaponVisualKind) => {
      if (!usingCustomWeapon && kind === activeWeapon) return;
      usingCustomWeapon = false;
      customWeaponMount.visible = false;
      weaponMeshes[activeWeapon].visible = false;
      activeWeapon = kind;
      weaponMeshes[kind].visible = true;
      gunFlash.position.z =
        kind === 'sniper' ? -0.94 : kind === 'pistol' ? -0.34 : kind === 'knife' ? -0.3 : kind === 'grenade' || kind === 'bomb' ? -0.18 : -0.74;
    };

    const setEquippedWeapon = (weaponId: string, skinId?: string | null) => {
      const nextKey = `${weaponId}|${skinId ?? ''}|v${tpWeaponCacheVersion}`;
      if (nextKey === activeWeaponKey) return;
      activeWeaponKey = nextKey;

      const tpl = getOrBuildTpWeaponTemplate(weaponId, skinId, this.textures);
      if (!tpl) {
        const fallbackKind = inferVisualKindFromWeaponId(weaponId);
        usingCustomWeapon = false;
        customWeaponMount.visible = false;
        weaponMeshes[activeWeapon].visible = false;
        activeWeapon = fallbackKind;
        weaponMeshes[fallbackKind].visible = true;
        gunFlash.position.z = fallbackKind === 'bomb' || fallbackKind === 'grenade' ? -0.18 : -0.68;
        return;
      }

      while (customWeaponMount.children.length > 0) {
        customWeaponMount.remove(customWeaponMount.children[0]);
      }
      customWeaponMount.add(tpl.group.clone(true));
      weaponMeshes[activeWeapon].visible = false;
      activeWeapon = tpl.kind;
      usingCustomWeapon = true;
      customWeaponMount.visible = true;
      gunFlash.position.copy(tpl.muzzlePos);
    };

    const setCarryingBomb = (carrying: boolean) => {
      carrierBombGroup.visible = carrying;
    };

    const updateCarrierBombBlink = (timeSec: number) => {
      if (!carrierBombGroup.visible) return;
      const on = Math.sin(timeSec * 8.5) > 0;
      c4LedMat.color.setHex(on ? 0xff2b2b : 0x551111);
      c4LedGlow.visible = on;
    };

    const applyAnim = (input: BotAnimInput) => {
      const dt =
        typeof input.dt === 'number' && Number.isFinite(input.dt)
          ? input.dt
          : Math.min(0.08, Math.max(0, input.time - lastAnimTime));
      lastAnimTime = input.time;
      inst.applyAnim(input);
      skinRuntime.update(input.time, dt);
    };

    return {
      root,
      bodyPivot,
      hipsPivot: (inst.bones.hips as THREE.Group) ?? dummyPivot,
      spinePivot: (inst.bones.chest as THREE.Group) ?? dummyPivot,
      headGroup: dummyHead,
      legL: (inst.bones.upperLegL as THREE.Group) ?? dummyPivot,
      kneeL: (inst.bones.lowerLegL as THREE.Group) ?? dummyPivot,
      ankleL: (inst.bones.footL as THREE.Group) ?? dummyPivot,
      legR: (inst.bones.upperLegR as THREE.Group) ?? dummyPivot,
      kneeR: (inst.bones.lowerLegR as THREE.Group) ?? dummyPivot,
      ankleR: (inst.bones.footR as THREE.Group) ?? dummyPivot,
      armR: (inst.bones.upperArmR as THREE.Group) ?? dummyPivot,
      elbowR: (inst.bones.lowerArmR as THREE.Group) ?? dummyPivot,
      armL: (inst.bones.upperArmL as THREE.Group) ?? dummyPivot,
      elbowL: (inst.bones.lowerArmL as THREE.Group) ?? dummyPivot,
      gunGroup,
      gunFlash,
      flashMeshes: [],
      highDetailNodes: [],
      weaponMeshes,
      hpBarBg,
      hpBarFill,
      shadow,
      shieldDome,
      carrierBombGroup,
      customWeaponMount,
      setLod,
      setWeaponKind,
      setEquippedWeapon,
      setCarryingBomb,
      updateCarrierBombBlink,
      applyAnim,
      isGltf: true,
      setHitFlash: (on: boolean) => inst.setFlash(on),
      updateEffects: (timeSec: number, dt: number) => skinRuntime.update(timeSec, dt),
      disposeGltf: () => {
        skinRuntime.dispose();
        inst.dispose();
      },
    };
  }
}
