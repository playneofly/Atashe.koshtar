import * as THREE from 'three';
import { ArsenalItem } from './arsenal';
import { CharacterSkinDef, CosmeticSkinDef } from './cosmetics';
import { FpsTextures } from './textures';
import { extrudeSideProfile } from './weaponParts';

export interface WeaponMaterialPalette {
  /** Primary receiver / slide metal (carries skin artwork when a skin is equipped) */
  metalMat: THREE.MeshStandardMaterial;
  /** Blued gun steel for barrels, rails, receiver flats, and muzzle devices */
  bluedSteelMat: THREE.MeshStandardMaterial;
  /** Secondary body / chassis / handguard finish */
  secMat: THREE.MeshStandardMaterial;
  /** Stippled matte polymer for modern frames, stocks, and rail covers */
  polymerMat: THREE.MeshStandardMaterial;
  /** Oiled walnut / laminated wood for AK, Sawed-Off, R8, Berettas */
  woodMat: THREE.MeshStandardMaterial;
  /** Recessed dark steel for ports, pins, gas blocks, and sight housings */
  darkMetalMat: THREE.MeshStandardMaterial;
  /** Polished chrome / stainless for bolts, carriers, Deagle ribs, triggers */
  chromeMat: THREE.MeshStandardMaterial;
  /** Brushed brass for visible rounds, ammo belts, pins, and trim */
  brassMat: THREE.MeshStandardMaterial;
  /** Skin or weapon accent color metal */
  accentMat: THREE.MeshStandardMaterial;
  /** Rubberized textured grip / buttpad */
  rubberMat: THREE.MeshStandardMaterial;
  /** Translucent optic glass lens */
  glassMat: THREE.MeshPhysicalMaterial;
  /** Translucent polycarbonate magazine */
  translucentMagMat: THREE.MeshPhysicalMaterial;
  /** Glowing reflex dot / reticle */
  redDotMat: THREE.MeshBasicMaterial;
  /** High-visibility white / green tritium iron-sight dots */
  tritiumWhiteMat: THREE.MeshBasicMaterial;
  tritiumFrontMat: THREE.MeshBasicMaterial;
  /** Cloth tape / wick material */
  tapeMat: THREE.MeshStandardMaterial;
}

export function resolveSkinPatternMap(
  skin: CosmeticSkinDef | null | undefined,
  textures: FpsTextures | null,
): THREE.Texture | null {
  if (!skin || !textures) return textures?.gunMetalTex ?? null;
  return textures.skinTextures[skin.pattern] ?? textures.gunMetalTex;
}

export function resolveSkinRoughMap(
  skin: CosmeticSkinDef | null | undefined,
  textures: FpsTextures | null,
): THREE.Texture | null {
  if (!skin || !textures) return textures?.metalRoughTex ?? null;
  return textures.skinRoughTextures[skin.pattern] ?? textures.metalRoughTex;
}

export function createWeaponMaterialPalette(
  item: ArsenalItem,
  textures: FpsTextures | null,
  skin?: CosmeticSkinDef | null,
): WeaponMaterialPalette {
  const ms = item.model;
  const isSaturnAwp = item.id === 'awp' && skin?.id === 'awp_saturn';
  const skinPatternMap = isSaturnAwp
    ? textures?.saturnConstellationTex ?? resolveSkinPatternMap(skin, textures)
    : resolveSkinPatternMap(skin, textures);
  const skinRoughMap = resolveSkinRoughMap(skin, textures);
  const usePhysical = Boolean(skin && (skin.tier === 'mythic' || skin.tier === 'legendary'));

  // When a layered skin texture is active, keep base color light enough that the painted layer reads richly without washing out
  const primaryTint = skin
    ? skin.pattern === 'solid' || isSaturnAwp
      ? isSaturnAwp
        ? 0xffffff
        : skin.primaryColor
      : new THREE.Color(skin.primaryColor).lerp(new THREE.Color(0xffffff), 0.55).getHex()
    : ms.metalColor;

  const metalMat = usePhysical
    ? new THREE.MeshPhysicalMaterial({
        color: primaryTint,
        metalness: skin ? skin.metalness : ms.metalness,
        roughness: isSaturnAwp ? 0.16 : skin ? skin.roughness : ms.roughness,
        clearcoat: 1.0,
        clearcoatRoughness: 0.1,
        reflectivity: 1.0,
        map: skinPatternMap,
        roughnessMap: skinRoughMap,
        normalMap: textures?.gunMetalNormalTex ?? null,
        normalScale: new THREE.Vector2(0.35, 0.35),
        emissive: isSaturnAwp ? 0x3b0764 : skin?.emissiveColor ?? 0x000000,
        emissiveIntensity: isSaturnAwp ? 0.24 : skin?.emissiveIntensity ? skin.emissiveIntensity * 0.35 : 0,
      })
    : new THREE.MeshStandardMaterial({
        color: primaryTint,
        metalness: skin ? skin.metalness : ms.metalness,
        roughness: skin ? skin.roughness : ms.roughness,
        map: skinPatternMap,
        roughnessMap: skinRoughMap,
        normalMap: textures?.gunMetalNormalTex ?? null,
        normalScale: new THREE.Vector2(0.4, 0.4),
        emissive: skin?.emissiveColor ?? 0x000000,
        emissiveIntensity: skin?.emissiveIntensity ? skin.emissiveIntensity * 0.35 : 0,
      });

  const bluedSteelMat = new THREE.MeshStandardMaterial({
    color: skin && skin.tier === 'legendary' ? 0x262e3d : 0x222933,
    metalness: 0.9,
    roughness: 0.26,
    map: textures?.gunMetalTex ?? null,
    roughnessMap: textures?.metalRoughTex ?? null,
    normalMap: textures?.gunMetalNormalTex ?? null,
    normalScale: new THREE.Vector2(0.42, 0.42),
  });

  const secTint = skin
    ? skin.pattern === 'solid' || isSaturnAwp
      ? isSaturnAwp
        ? 0xffffff
        : skin.secondaryColor
      : new THREE.Color(skin.secondaryColor).lerp(new THREE.Color(0xffffff), 0.35).getHex()
    : ms.secondaryColor;

  const secMat = usePhysical
    ? new THREE.MeshPhysicalMaterial({
        color: secTint,
        metalness: 0.72,
        roughness: 0.24,
        clearcoat: 0.85,
        clearcoatRoughness: 0.14,
        map: isSaturnAwp ? textures?.saturnConstellationTex ?? skinPatternMap : skinPatternMap,
        roughnessMap: skinRoughMap,
        emissive: isSaturnAwp ? 0x240b36 : 0x000000,
        emissiveIntensity: isSaturnAwp ? 0.18 : 0,
      })
    : new THREE.MeshStandardMaterial({
        color: secTint,
        metalness: ms.woodColor && !skin ? 0.06 : Math.min(0.68, (skin ? skin.metalness : ms.metalness) * 0.65),
        roughness: ms.woodColor && !skin ? 0.56 : Math.max(0.28, (skin ? skin.roughness : ms.roughness) + 0.14),
        map: ms.woodColor && !skin ? textures?.woodGrainTex ?? null : skin ? skinPatternMap : textures?.polymerTex ?? null,
        roughnessMap: skin ? skinRoughMap : null,
        bumpMap: ms.woodColor || skin ? null : textures?.polymerBumpTex ?? null,
        bumpScale: ms.woodColor || skin ? 0 : 0.0045,
        normalMap: ms.woodColor && !skin ? textures?.woodNormalTex ?? null : null,
        normalScale: new THREE.Vector2(0.45, 0.45),
      });

  const woodMat = new THREE.MeshStandardMaterial({
    color: skin ? new THREE.Color(skin.secondaryColor).lerp(new THREE.Color(0x9a5b2e), 0.35) : ms.woodColor ?? 0x8f4e26,
    metalness: skin ? 0.32 : 0.04,
    roughness: skin ? 0.42 : 0.54,
    map: skin ? skinPatternMap : textures?.woodGrainTex ?? null,
    normalMap: textures?.woodNormalTex ?? null,
    normalScale: new THREE.Vector2(0.48, 0.48),
  });

  const polymerMat = new THREE.MeshStandardMaterial({
    color: skin ? new THREE.Color(skin.secondaryColor).lerp(new THREE.Color(0x1f252c), 0.55) : 0x20252b,
    metalness: 0.08,
    roughness: 0.78,
    map: textures?.polymerTex ?? null,
    bumpMap: textures?.polymerBumpTex ?? null,
    bumpScale: 0.0055,
  });

  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x171b21,
    metalness: 0.82,
    roughness: 0.34,
    map: textures?.gunMetalTex ?? null,
    roughnessMap: textures?.metalRoughTex ?? null,
    normalMap: textures?.gunMetalNormalTex ?? null,
    normalScale: new THREE.Vector2(0.32, 0.32),
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: skin ? skin.accentColor : ms.accentColor,
    metalness: 0.84,
    roughness: 0.22,
    emissive: skin?.emissiveColor ?? 0x000000,
    emissiveIntensity: skin?.emissiveIntensity ?? 0,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xe6bf55,
    metalness: 0.94,
    roughness: 0.2,
    map: textures?.brassTex ?? null,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: skin && skin.tier === 'legendary' ? 0xffe082 : 0xe3e8ee,
    metalness: 0.96,
    roughness: 0.14,
    map: textures?.chromeTex ?? null,
    roughnessMap: textures?.metalRoughTex ?? null,
  });

  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x181b1f,
    metalness: 0.02,
    roughness: 0.9,
    map: textures?.gripTapeTex ?? null,
    bumpMap: textures?.polymerBumpTex ?? null,
    bumpScale: 0.006,
  });

  const translucentMagMat = new THREE.MeshPhysicalMaterial({
    color: 0xb6d8e4,
    metalness: 0.05,
    roughness: 0.16,
    transparent: true,
    opacity: 0.46,
    depthWrite: false,
    clearcoat: 0.8,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: skin?.accentColor ?? 0x5fd0ff,
    metalness: 0.1,
    roughness: 0.05,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.42,
    reflectivity: 1.0,
  });

  const redDotMat = new THREE.MeshBasicMaterial({ color: skin?.emissiveColor ?? 0xff3b30 });
  const tritiumWhiteMat = new THREE.MeshBasicMaterial({ color: 0xfafaf2 });
  const tritiumFrontMat = new THREE.MeshBasicMaterial({
    color: item.id === 'glock18' || item.id === 'usps' ? 0x76ff03 : 0xff6d00,
  });
  const tapeMat = new THREE.MeshStandardMaterial({ color: 0xd9cfb8, roughness: 0.92, metalness: 0.02 });

  return {
    metalMat,
    bluedSteelMat,
    secMat,
    polymerMat,
    woodMat,
    darkMetalMat,
    chromeMat,
    brassMat,
    accentMat,
    rubberMat,
    glassMat,
    translucentMagMat,
    redDotMat,
    tritiumWhiteMat,
    tritiumFrontMat,
    tapeMat,
  };
}

export type HandGripPose = 'rifle_right' | 'rifle_left' | 'pistol_right' | 'pistol_left' | 'knife_right' | 'grenade_right';

/**
 * Adds a high-detail anatomical tactical gloved arm + cuffed palm + reinforced knuckle armor +
 * 3-phalanx articulated curled fingers & opposable thumb gripping the exact target pose.
 */
export function addArticulatedGlovedHand(
  parent: THREE.Object3D,
  textures: FpsTextures | null,
  charSkin: CharacterSkinDef | null | undefined,
  wristPos: [number, number, number],
  armStart: [number, number, number],
  pose: HandGripPose,
  handRot: [number, number, number] = [0, 0, 0],
  fingerCurl = 1.0,
): void {
  const isRight = pose.endsWith('_right');
  const sleeveMat = new THREE.MeshStandardMaterial({
    color: charSkin ? new THREE.Color(charSkin.sleeveColor).multiplyScalar(0.68) : 0x173c5c,
    roughness: 0.86,
    metalness: 0.04,
    map: textures?.gloveFabricTex ?? null,
    normalMap: textures?.gloveNormalTex ?? null,
    normalScale: new THREE.Vector2(0.35, 0.35),
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: charSkin ? charSkin.gloveColor : 0x24282f,
    roughness: 0.72,
    metalness: 0.1,
    map: textures?.gloveFabricTex ?? null,
    normalMap: textures?.gloveNormalTex ?? null,
    normalScale: new THREE.Vector2(0.5, 0.5),
  });
  const knuckleMat = new THREE.MeshStandardMaterial({
    color: 0x15181d,
    roughness: 0.38,
    metalness: 0.25,
    map: textures?.polymerTex ?? null,
  });
  const padMat = new THREE.MeshStandardMaterial({
    color: 0x2e343d,
    roughness: 0.86,
    metalness: 0.04,
    map: textures?.gripTapeTex ?? null,
  });

  // Forearm sleeve oriented smoothly from armStart toward wristPos
  const a = new THREE.Vector3(...armStart);
  const b = new THREE.Vector3(...wristPos);
  const dir = new THREE.Vector3().subVectors(b, a);
  const armLen = Math.max(0.15, dir.length());
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  const upVec = new THREE.Vector3(0, 1, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(upVec, dir.clone().normalize());

  const armGroup = new THREE.Group();
  armGroup.position.copy(mid);
  armGroup.quaternion.copy(q);

  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.041, armLen, 10), sleeveMat);
  armGroup.add(sleeve);
  // Rolled tactical cuff band + Velcro wrist cinch near wrist end (+Y in local arm space)
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.034, 0.026, 10), gloveMat);
  cuff.position.y = armLen * 0.5 - 0.013;
  armGroup.add(cuff);
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.014, 0.05), knuckleMat);
  strap.position.y = armLen * 0.5 - 0.007;
  armGroup.add(strap);
  parent.add(armGroup);

  // Articulated Hand Anchor at wristPos
  const hand = new THREE.Group();
  hand.position.set(...wristPos);
  if (pose === 'rifle_left') {
    hand.rotation.set(handRot[0] + 0.08, handRot[1] - 0.12, handRot[2] + 0.72);
  } else if (pose === 'pistol_left') {
    hand.rotation.set(handRot[0] - 0.08, handRot[1] + 0.12, handRot[2] + 0.15);
  } else {
    hand.rotation.set(...handRot);
  }

  // Contoured beveled palm block
  const palmGeo = extrudeSideProfile(
    [
      [-0.038, -0.02],
      [0.032, -0.018],
      [0.036, 0.012],
      [0.018, 0.022],
      [-0.036, 0.02],
    ],
    0.052,
    { bevelThickness: 0.006, bevelSize: 0.004, bevelSegments: 2, uvScale: 4 },
  );
  const palm = new THREE.Mesh(palmGeo, gloveMat);
  palm.position.set(0, 0, -0.01);
  hand.add(palm);

  // Carbon hard-shell knuckle guard across metacarpals
  const sideSign = isRight ? 1 : -1;
  const knuckleX = isRight ? 0.024 : -0.024;
  const knuckleGuard = new THREE.Mesh(
    extrudeSideProfile(
      [
        [-0.018, -0.011],
        [0.018, -0.011],
        [0.015, 0.013],
        [-0.015, 0.013],
      ],
      0.014,
      { bevelThickness: 0.003, bevelSize: 0.002, bevelSegments: 1 },
    ),
    knuckleMat,
  );
  knuckleGuard.position.set(knuckleX, 0.006, -0.024);
  hand.add(knuckleGuard);

  // 4 Articulated 3-Phalanx Fingers (Index -> Pinky)
  const curlSide = isRight ? -1 : 1;
  for (let i = 0; i < 4; i++) {
    const fz = -0.034 + i * 0.0145;
    const scale = i === 0 ? 0.94 : i === 1 ? 1.05 : i === 2 ? 0.98 : 0.82;
    const p1Len = 0.025 * scale;
    const p2Len = 0.02 * scale;
    const p3Len = 0.015 * scale;
    const r = 0.0068 * (i === 3 ? 0.88 : 1);

    const isTriggerIndex =
      i === 0 && (pose === 'rifle_right' || pose === 'pistol_right');

    // Knuckle joint pivot
    const knucklePivot = new THREE.Group();
    knucklePivot.position.set(curlSide * 0.025, 0.003 - i * 0.002, fz);
    knucklePivot.rotation.set(
      isTriggerIndex ? 0.08 : 0,
      isTriggerIndex ? curlSide * 0.14 : 0,
      curlSide * (isTriggerIndex ? -0.42 : -0.78 * fingerCurl),
    );
    hand.add(knucklePivot);

    // Proximal phalanx + armor pad
    const p1 = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.95, r * 1.05, p1Len, 7), gloveMat);
    p1.position.y = -p1Len * 0.5;
    knucklePivot.add(p1);

    // Middle phalanx pivot
    const midPivot = new THREE.Group();
    midPivot.position.y = -p1Len;
    midPivot.rotation.z = curlSide * (isTriggerIndex ? -0.58 : -0.88 * fingerCurl);
    knucklePivot.add(midPivot);

    const p2 = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.85, r * 0.95, p2Len, 7), padMat);
    p2.position.y = -p2Len * 0.5;
    midPivot.add(p2);

    // Distal fingertip pivot
    const tipPivot = new THREE.Group();
    tipPivot.position.y = -p2Len;
    tipPivot.rotation.z = curlSide * (isTriggerIndex ? -0.35 : -0.72 * fingerCurl);
    midPivot.add(tipPivot);

    const p3 = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.72, r * 0.84, p3Len, 7), padMat);
    p3.position.y = -p3Len * 0.5;
    tipPivot.add(p3);
  }

  // Articulated 2-Phalanx Opposable Thumb resting cleanly along lower frame without entering sightline
  const thumbBase = new THREE.Group();
  const isPistolPose = pose === 'pistol_right' || pose === 'pistol_left';
  thumbBase.position.set(curlSide * 0.013, isPistolPose ? 0.011 : 0.016, -0.018);
  thumbBase.rotation.set(
    isPistolPose ? 1.38 : 1.05,
    curlSide * (pose === 'pistol_left' ? -0.14 : 0.2),
    curlSide * 0.18,
  );
  hand.add(thumbBase);

  const th1 = new THREE.Mesh(new THREE.CylinderGeometry(0.0082, 0.0092, 0.024, 7), gloveMat);
  th1.position.y = 0.012;
  thumbBase.add(th1);

  const thumbTip = new THREE.Group();
  thumbTip.position.y = 0.023;
  thumbTip.rotation.z = curlSide * -0.35;
  thumbBase.add(thumbTip);

  const th2 = new THREE.Mesh(new THREE.CylinderGeometry(0.0068, 0.008, 0.018, 7), padMat);
  th2.position.y = 0.009;
  thumbTip.add(th2);

  // Subtle palm heel leather reinforcement facing weapon grip
  const palmHeel = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.036, 0.046), padMat);
  palmHeel.position.set(sideSign * -0.024, -0.004, -0.01);
  hand.add(palmHeel);

  parent.add(hand);
}
