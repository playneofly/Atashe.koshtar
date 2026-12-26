import * as THREE from 'three';
import { ArsenalItem } from './arsenal';
import { FpsTextures } from './textures';

export interface WeaponRig {
  root: THREE.Group;
  weaponPivot: THREE.Group; // Pure gun model (used cleanly in 3D preview without hands)
  handsGroup: THREE.Group; // First-person gloved arms + hands
  muzzlePoint: THREE.Object3D;
  muzzleFlash: THREE.Sprite;
  ejectPoint: THREE.Object3D;
  magMesh: THREE.Object3D;
  magRestY: number;
  boltMesh: THREE.Object3D | null;
  boltRestZ: number;
  pumpMesh: THREE.Object3D | null;
  pumpRestZ: number;
  adsLocalPos: THREE.Vector3; // Exact camera-local anchor position placing sight apex on (0,0) optical axis!
  hipLocalPos: THREE.Vector3;
  sightHeightY: number;
}

function addPart(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

export function buildWeaponRig(
  item: ArsenalItem,
  textures: FpsTextures | null,
  includeHands: boolean,
): WeaponRig {
  const root = new THREE.Group();
  const weaponPivot = new THREE.Group();
  const handsGroup = new THREE.Group();
  root.add(weaponPivot);
  if (includeHands) root.add(handsGroup);

  const ms = item.model;
  const metalMat = new THREE.MeshStandardMaterial({
    color: ms.metalColor,
    metalness: ms.metalness,
    roughness: ms.roughness,
    map: textures?.gunMetalTex ?? null,
  });
  const secMat = new THREE.MeshStandardMaterial({
    color: ms.secondaryColor,
    metalness: ms.woodColor ? 0.08 : Math.min(0.65, ms.metalness * 0.6),
    roughness: ms.woodColor ? 0.66 : Math.max(0.35, ms.roughness + 0.16),
    map: ms.woodColor ? textures?.woodGrainTex ?? null : null,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: ms.woodColor ?? 0x7b4a26,
    metalness: 0.05,
    roughness: 0.64,
    map: textures?.woodGrainTex ?? null,
  });
  const polymerMat = new THREE.MeshStandardMaterial({
    color: 0x1e2328,
    metalness: 0.08,
    roughness: 0.78,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: ms.accentColor,
    metalness: 0.55,
    roughness: 0.35,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd8dee4,
    metalness: 0.94,
    roughness: 0.16,
  });
  const glassMat = new THREE.MeshBasicMaterial({ color: 0x4fc3f7, transparent: true, opacity: 0.55 });
  const redDotMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });

  const muzzlePoint = new THREE.Object3D();
  const ejectPoint = new THREE.Object3D();
  const flashMat = new THREE.SpriteMaterial({
    map: textures?.muzzleFlashTex ?? null,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    color: item.subType === 'taser' ? 0x00e5ff : 0xffffff,
  });
  const muzzleFlash = new THREE.Sprite(flashMat);
  muzzleFlash.visible = false;
  muzzleFlash.renderOrder = 12;

  let magMesh: THREE.Object3D = new THREE.Group();
  let magRestY = -0.09;
  let boltMesh: THREE.Object3D | null = null;
  let boltRestZ = -0.08;
  let pumpMesh: THREE.Object3D | null = null;
  let pumpRestZ = -0.28;
  let sightHeightY = ms.bodyH * 0.5 + 0.03;

  // Special Equipment: Grenades & Gear & Taser
  if (ms.grenadeKind) {
    buildGrenadeMesh(weaponPivot, ms.grenadeKind, metalMat, secMat, accentMat);
    muzzlePoint.position.set(0, 0.08, -0.2);
    ejectPoint.position.set(0.05, 0.05, -0.08);
    sightHeightY = 0.04;
  } else if (ms.gearKind) {
    buildGearMesh(weaponPivot, ms.gearKind, metalMat, secMat, accentMat);
    muzzlePoint.position.set(0, 0, -0.2);
    sightHeightY = 0.04;
  } else if (ms.taser) {
    // Zeus x27 compact electric taser
    addPart(weaponPivot, new THREE.BoxGeometry(ms.bodyW, ms.bodyH, ms.bodyLen), metalMat, 0, 0, -0.1);
    addPart(weaponPivot, new THREE.BoxGeometry(ms.bodyW * 1.06, ms.bodyH * 0.45, ms.bodyLen * 0.72), secMat, 0, 0.015, -0.1);
    addPart(weaponPivot, new THREE.BoxGeometry(0.044, 0.1, 0.05), polymerMat, 0, -0.075, -0.02, -0.25);
    // Electric prongs
    addPart(weaponPivot, new THREE.CylinderGeometry(0.006, 0.006, 0.055, 6), accentMat, -0.016, 0.01, -0.22, Math.PI / 2);
    addPart(weaponPivot, new THREE.CylinderGeometry(0.006, 0.006, 0.055, 6), accentMat, 0.016, 0.01, -0.22, Math.PI / 2);
    addPart(weaponPivot, new THREE.BoxGeometry(0.02, 0.01, 0.04), new THREE.MeshBasicMaterial({ color: 0x00e5ff }), 0, 0.042, -0.1);
    muzzlePoint.position.set(0, 0.01, -0.26);
    muzzleFlash.scale.set(0.32, 0.32, 1);
    sightHeightY = 0.052;
  } else if (ms.dualWield) {
    // Dual Berettas — symmetric pair!
    const buildSingle = (ox: number) => {
      const g = new THREE.Group();
      g.position.set(ox, 0, 0);
      addPart(g, new THREE.BoxGeometry(0.036, 0.044, 0.22), metalMat, 0, 0.012, -0.11);
      addPart(g, new THREE.CylinderGeometry(0.009, 0.009, 0.12, 8), chromeMat, 0, 0.014, -0.26, Math.PI / 2);
      addPart(g, new THREE.BoxGeometry(0.032, 0.1, 0.046), woodMat, 0, -0.055, -0.02, -0.28);
      addPart(g, new THREE.BoxGeometry(0.01, 0.016, 0.012), accentMat, 0, 0.04, -0.2);
      weaponPivot.add(g);
    };
    buildSingle(-0.11);
    buildSingle(0.11);
    magMesh = addPart(weaponPivot, new THREE.BoxGeometry(0.022, 0.08, 0.034), chromeMat, 0.11, -0.06, -0.02, -0.28);
    magRestY = -0.06;
    muzzlePoint.position.set(0.11, 0.014, -0.34);
    ejectPoint.position.set(0.14, 0.035, -0.08);
    muzzleFlash.scale.set(0.28, 0.28, 1);
    sightHeightY = 0.042;
  } else {
    // Standard multi-part firearms (Pistols, SMGs, Shotguns, MGs, Rifles, Snipers)
    const isPistol = item.subType === 'pistol';
    const bLen = ms.bodyLen;
    const bH = ms.bodyH;
    const bW = ms.bodyW;
    const bodyCenterZ = -bLen * 0.5;

    // 1. Lower Receiver / Frame
    addPart(weaponPivot, new THREE.BoxGeometry(bW, bH * 0.58, bLen), isPistol ? polymerMat : metalMat, 0, -bH * 0.16, bodyCenterZ);

    // 2. Upper Receiver / Slide (animated blowback on pistols/rifles!)
    const slide = addPart(
      weaponPivot,
      new THREE.BoxGeometry(bW * 0.96, bH * 0.54, bLen * (isPistol ? 1.02 : 0.94)),
      metalMat,
      0,
      bH * 0.22,
      bodyCenterZ,
    );
    if (isPistol) {
      boltMesh = slide;
      boltRestZ = bodyCenterZ;
    }

    // 3. Top Picatinny Rail detail (on non-wood rifles/SMGs/MGs/snipers)
    if (!isPistol && !ms.woodColor) {
      addPart(weaponPivot, new THREE.BoxGeometry(bW * 0.5, 0.014, bLen * 0.72), polymerMat, 0, bH * 0.52, bodyCenterZ - 0.02);
    }

    // 4. Handguard / Forend (wood on AK/Sawed-off, ventilated polymer/metal otherwise)
    if (!isPistol) {
      const hgLen = bLen * 0.44;
      const hgMat = ms.woodColor ? woodMat : secMat;
      addPart(weaponPivot, new THREE.BoxGeometry(bW * 1.04, bH * 0.74, hgLen), hgMat, 0, 0.0, -bLen - hgLen * 0.35 + 0.04);
    }

    // 5. Pistol Grip & Trigger Guard
    const gripMat = ms.woodColor && isPistol ? woodMat : ms.woodColor ? woodMat : polymerMat;
    addPart(
      weaponPivot,
      new THREE.BoxGeometry(bW * 0.72, isPistol ? 0.115 : 0.125, isPistol ? 0.05 : 0.054),
      gripMat,
      0,
      isPistol ? -0.072 : -0.088,
      isPistol ? -0.028 : -0.05,
      -0.28,
    );
    addPart(weaponPivot, new THREE.BoxGeometry(bW * 0.32, 0.01, 0.065), polymerMat, 0, -bH * 0.48, isPistol ? -0.085 : -0.11);

    // 6. R8 Revolver Cylinder
    if (ms.revolver) {
      const cyl = addPart(weaponPivot, new THREE.CylinderGeometry(0.032, 0.032, 0.062, 10), chromeMat, 0, 0.016, -0.13, Math.PI / 2);
      addPart(cyl, new THREE.CylinderGeometry(0.01, 0.01, 0.068, 6), polymerMat, 0, 0, 0);
    }

    // 7. Barrel + Gas Tube / Mag Tube
    const barrelStartZ = -bLen;
    addPart(
      weaponPivot,
      new THREE.CylinderGeometry(ms.barrelR, ms.barrelR * 1.06, ms.barrelLen, 10),
      chromeMat,
      0,
      bH * 0.18,
      barrelStartZ - ms.barrelLen * 0.5,
      Math.PI / 2,
    );

    if (item.subType === 'shotgun') {
      // Lower magazine tube
      addPart(
        weaponPivot,
        new THREE.CylinderGeometry(ms.barrelR * 0.82, ms.barrelR * 0.82, ms.barrelLen * 0.88, 10),
        metalMat,
        0,
        -bH * 0.16,
        barrelStartZ - ms.barrelLen * 0.42,
        Math.PI / 2,
      );
      // Shell brass side saddle
      [-0.08, -0.13, -0.18].forEach((sz) => {
        addPart(weaponPivot, new THREE.CylinderGeometry(0.01, 0.01, 0.048, 6), accentMat, -bW * 0.58, 0.01, sz);
      });
    } else if (item.subType === 'rifle' || item.subType === 'mg') {
      // Subtle gas block
      addPart(weaponPivot, new THREE.BoxGeometry(bW * 0.48, bH * 0.45, 0.045), polymerMat, 0, bH * 0.28, barrelStartZ - ms.barrelLen * 0.58);
    }

    // 8. Suppressor or Muzzle Brake
    let muzzleZ = barrelStartZ - ms.barrelLen;
    if (ms.silencerLen && ms.silencerR) {
      addPart(
        weaponPivot,
        new THREE.CylinderGeometry(ms.silencerR, ms.silencerR, ms.silencerLen, 12),
        polymerMat,
        0,
        bH * 0.18,
        muzzleZ - ms.silencerLen * 0.5 + 0.015,
        Math.PI / 2,
      );
      muzzleZ -= ms.silencerLen - 0.015;
    } else {
      addPart(
        weaponPivot,
        new THREE.CylinderGeometry(ms.barrelR * 1.45, ms.barrelR * 1.35, 0.048, 8),
        accentMat,
        0,
        bH * 0.18,
        muzzleZ - 0.02,
        Math.PI / 2,
      );
      muzzleZ -= 0.045;
    }

    // 9. Magazine (distinct silhouette per weapon type!)
    if (ms.mag !== 'none') {
      if (ms.mag === 'pistol') {
        magMesh = addPart(weaponPivot, new THREE.BoxGeometry(bW * 0.52, 0.115, 0.042), secMat, 0, -0.075, -0.028, -0.28);
        magRestY = -0.075;
      } else if (ms.mag === 'curved') {
        const g = new THREE.Group();
        addPart(g, new THREE.BoxGeometry(bW * 0.54, 0.11, 0.055), ms.woodColor ? accentMat : secMat, 0, 0, 0, 0.14);
        addPart(g, new THREE.BoxGeometry(bW * 0.54, 0.1, 0.052), ms.woodColor ? accentMat : secMat, 0, -0.088, -0.024, 0.36);
        g.position.set(0, -0.095, -bLen * 0.52);
        weaponPivot.add(g);
        magMesh = g;
        magRestY = -0.095;
      } else if (ms.mag === 'straight') {
        magMesh = addPart(weaponPivot, new THREE.BoxGeometry(bW * 0.52, 0.17, 0.058), secMat, 0, -0.105, -bLen * 0.48, 0.05);
        magRestY = -0.105;
      } else if (ms.mag === 'box') {
        // M249 heavy ammo box
        magMesh = addPart(weaponPivot, new THREE.BoxGeometry(0.11, 0.135, 0.115), secMat, 0, -0.105, -bLen * 0.46);
        magRestY = -0.105;
      } else if (ms.mag === 'drum') {
        // Negev circular drum
        magMesh = addPart(weaponPivot, new THREE.CylinderGeometry(0.072, 0.072, 0.075, 14), secMat, 0, -0.105, -bLen * 0.46, Math.PI / 2);
        magRestY = -0.105;
      } else if (ms.mag === 'helix') {
        // PP-Bizon iconic under-barrel helical cylinder mag
        magMesh = addPart(weaponPivot, new THREE.CylinderGeometry(0.029, 0.029, 0.28, 12), secMat, 0, -0.052, -bLen * 0.85, Math.PI / 2);
        magRestY = -0.052;
      } else if (ms.mag === 'p90') {
        // P90 top horizontal transparent magazine
        magMesh = addPart(weaponPivot, new THREE.BoxGeometry(0.058, 0.032, 0.28), glassMat, 0, bH * 0.58, -bLen * 0.48);
        magRestY = bH * 0.58;
      } else if (ms.mag === 'tube') {
        magMesh = new THREE.Group();
        magRestY = 0;
      }
    }

    // 10. Stock (wood, solid, skeleton, folding, wire, bullpup)
    if (ms.stock === 'wood') {
      addPart(weaponPivot, new THREE.BoxGeometry(bW * 0.72, bH * 0.88, 0.23), woodMat, 0, -0.022, 0.115, 0.14);
      addPart(weaponPivot, new THREE.BoxGeometry(bW * 0.76, bH * 0.96, 0.02), polymerMat, 0, -0.038, 0.23);
    } else if (ms.stock === 'solid') {
      addPart(weaponPivot, new THREE.BoxGeometry(bW * 0.74, bH * 0.92, 0.22), polymerMat, 0, -0.015, 0.11);
      addPart(weaponPivot, new THREE.BoxGeometry(bW * 0.76, bH * 0.98, 0.02), secMat, 0, -0.015, 0.225);
    } else if (ms.stock === 'skeleton') {
      addPart(weaponPivot, new THREE.BoxGeometry(0.022, 0.018, 0.2), metalMat, 0, 0.02, 0.1);
      addPart(weaponPivot, new THREE.BoxGeometry(0.022, 0.018, 0.2), metalMat, 0, -0.032, 0.1);
      addPart(weaponPivot, new THREE.BoxGeometry(0.044, 0.088, 0.025), polymerMat, 0, -0.008, 0.2);
    } else if (ms.stock === 'folding' || ms.stock === 'wire') {
      addPart(weaponPivot, new THREE.BoxGeometry(0.014, 0.014, 0.19), metalMat, -0.018, 0.01, 0.095);
      addPart(weaponPivot, new THREE.BoxGeometry(0.014, 0.014, 0.19), metalMat, 0.018, 0.01, 0.095);
      addPart(weaponPivot, new THREE.BoxGeometry(0.052, 0.078, 0.02), polymerMat, 0, -0.01, 0.19);
    } else if (ms.stock === 'bullpup') {
      addPart(weaponPivot, new THREE.BoxGeometry(bW * 0.88, bH * 0.98, 0.18), secMat, 0, -0.005, 0.09);
    }

    // 11. Pump-Action Foregrip & Bolt Handle
    if (ms.pumpAction) {
      pumpRestZ = barrelStartZ - 0.14;
      pumpMesh = addPart(
        weaponPivot,
        new THREE.BoxGeometry(bW * 1.15, bH * 0.72, 0.16),
        ms.woodColor ? woodMat : polymerMat,
        0,
        -bH * 0.22,
        pumpRestZ,
      );
    }
    if (ms.boltAction) {
      boltRestZ = -0.14;
      const bg = new THREE.Group();
      addPart(bg, new THREE.CylinderGeometry(0.008, 0.008, 0.06, 6), chromeMat, 0.032, 0, 0, 0, 0, Math.PI / 2);
      addPart(bg, new THREE.SphereGeometry(0.016, 8, 6), polymerMat, 0.064, 0, 0);
      bg.position.set(bW * 0.45, bH * 0.24, boltRestZ);
      weaponPivot.add(bg);
      boltMesh = bg;
    } else if (!isPistol) {
      // Side charging handle on rifles/SMGs
      boltRestZ = -bLen * 0.36;
      boltMesh = addPart(weaponPivot, new THREE.BoxGeometry(0.035, 0.018, 0.022), chromeMat, bW * 0.56, bH * 0.24, boltRestZ);
    }

    // 12. Optional Foregrip & Bipod
    if (ms.foregrip) {
      addPart(weaponPivot, new THREE.CylinderGeometry(0.015, 0.017, 0.095, 8), polymerMat, 0, -bH * 0.78, -bLen * 0.82);
    }
    if (ms.bipod) {
      addPart(weaponPivot, new THREE.CylinderGeometry(0.007, 0.007, 0.18, 6), polymerMat, -0.026, -bH * 0.3, barrelStartZ - 0.14, 0.18, 0, 0.2);
      addPart(weaponPivot, new THREE.CylinderGeometry(0.007, 0.007, 0.18, 6), polymerMat, 0.026, -bH * 0.3, barrelStartZ - 0.14, 0.18, 0, -0.2);
    }

    // 13. Optics / Iron Sights — EXACT sightHeightY recorded for pixel-accurate ADS!
    const topY = bH * 0.52;
    if (ms.optic === 'scope') {
      sightHeightY = topY + 0.056;
      addPart(weaponPivot, new THREE.BoxGeometry(0.032, 0.03, 0.04), polymerMat, 0, topY + 0.015, -0.18);
      addPart(weaponPivot, new THREE.BoxGeometry(0.032, 0.03, 0.04), polymerMat, 0, topY + 0.015, -0.34);
      addPart(weaponPivot, new THREE.CylinderGeometry(0.026, 0.022, 0.32, 12), polymerMat, 0, sightHeightY, -0.28, Math.PI / 2);
      addPart(weaponPivot, new THREE.CylinderGeometry(0.036, 0.028, 0.095, 12), polymerMat, 0, sightHeightY, -0.45, Math.PI / 2);
      addPart(weaponPivot, new THREE.CircleGeometry(0.023, 12), glassMat, 0, sightHeightY, -0.118);
    } else if (ms.optic === 'acog') {
      sightHeightY = topY + 0.048;
      addPart(weaponPivot, new THREE.BoxGeometry(0.046, 0.042, 0.14), polymerMat, 0, sightHeightY - 0.01, -0.19);
      addPart(weaponPivot, new THREE.CylinderGeometry(0.022, 0.022, 0.15, 10), polymerMat, 0, sightHeightY + 0.008, -0.19, Math.PI / 2);
      addPart(weaponPivot, new THREE.CircleGeometry(0.015, 10), glassMat, 0, sightHeightY + 0.008, -0.114);
      addPart(weaponPivot, new THREE.SphereGeometry(0.0035, 6, 6), redDotMat, 0, sightHeightY + 0.008, -0.16);
    } else if (ms.optic === 'holo' || ms.optic === 'reflex') {
      sightHeightY = topY + 0.045;
      addPart(weaponPivot, new THREE.BoxGeometry(0.048, 0.014, 0.075), polymerMat, 0, topY + 0.012, -0.18);
      // Hollow frame walls so player literally looks through the optic during ADS!
      addPart(weaponPivot, new THREE.BoxGeometry(0.006, 0.044, 0.03), polymerMat, -0.023, sightHeightY - 0.002, -0.18);
      addPart(weaponPivot, new THREE.BoxGeometry(0.006, 0.044, 0.03), polymerMat, 0.023, sightHeightY - 0.002, -0.18);
      addPart(weaponPivot, new THREE.BoxGeometry(0.052, 0.006, 0.03), polymerMat, 0, sightHeightY + 0.02, -0.18);
      addPart(weaponPivot, new THREE.PlaneGeometry(0.04, 0.036), glassMat, 0, sightHeightY, -0.18);
      addPart(weaponPivot, new THREE.SphereGeometry(0.0028, 6, 6), redDotMat, 0, sightHeightY, -0.18);
    } else {
      // Crisp rear notch + front sight post aligned precisely at sightHeightY
      sightHeightY = topY + 0.022;
      addPart(weaponPivot, new THREE.BoxGeometry(0.012, 0.02, 0.016), metalMat, -0.014, sightHeightY - 0.01, -0.06);
      addPart(weaponPivot, new THREE.BoxGeometry(0.012, 0.02, 0.016), metalMat, 0.014, sightHeightY - 0.01, -0.06);
      addPart(weaponPivot, new THREE.BoxGeometry(0.005, 0.024, 0.012), accentMat, 0, sightHeightY - 0.012, -bLen - Math.min(ms.barrelLen * 0.6, 0.18) + 0.02);
    }

    muzzlePoint.position.set(0, bH * 0.18, muzzleZ - 0.03);
    ejectPoint.position.set(bW * 0.65, bH * 0.28, -bLen * 0.34);
    const fSize = item.silenced ? 0.16 : item.subType === 'sniper' || item.subType === 'shotgun' ? 0.56 : isPistol ? 0.24 : 0.36;
    muzzleFlash.scale.set(fSize, fSize, 1);
  }

  muzzlePoint.add(muzzleFlash);
  weaponPivot.add(muzzlePoint);
  weaponPivot.add(ejectPoint);

  // First-person gloved forearms + skin hands
  if (includeHands) {
    const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x1e6091, roughness: 0.85, metalness: 0.05 });
    const gloveMat = new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.72, metalness: 0.12 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf0be96, roughness: 0.72, metalness: 0.02 });

    // Right arm holding grip
    addPart(handsGroup, new THREE.BoxGeometry(0.078, 0.078, 0.28), sleeveMat, 0.082, -0.145, 0.15, 0.22, -0.22, 0);
    addPart(handsGroup, new THREE.BoxGeometry(0.062, 0.064, 0.075), gloveMat, 0.015, -0.09, 0.01, -0.12, -0.1, 0);
    addPart(handsGroup, new THREE.BoxGeometry(0.054, 0.042, 0.042), skinMat, 0.006, -0.068, -0.03);

    // Left support arm reaching forward under handguard (or left pistol for Dual Berettas)
    if (ms.dualWield) {
      addPart(handsGroup, new THREE.BoxGeometry(0.076, 0.076, 0.28), sleeveMat, -0.14, -0.135, 0.12, 0.2, 0.18, 0);
      addPart(handsGroup, new THREE.BoxGeometry(0.06, 0.062, 0.072), gloveMat, -0.11, -0.075, 0.0);
    } else if (!ms.grenadeKind && !ms.gearKind) {
      const reachZ = item.subType === 'pistol' || ms.taser ? -0.05 : -Math.min(0.42, ms.bodyLen * 0.72);
      addPart(handsGroup, new THREE.BoxGeometry(0.072, 0.072, 0.34), sleeveMat, -0.125, -0.135, reachZ + 0.15, 0.12, -0.34, 0);
      addPart(handsGroup, new THREE.BoxGeometry(0.06, 0.056, 0.075), gloveMat, -0.025, -0.062, reachZ, 0, -0.2, 0);
      addPart(handsGroup, new THREE.BoxGeometry(0.052, 0.036, 0.05), skinMat, 0.002, -0.052, reachZ - 0.012);
    }
  }

  // Exact ADS offset places weapon sight directly on (x=0, y=0) camera optical axis!
  const hipLocalPos = new THREE.Vector3(
    ms.dualWield ? 0.0 : item.subType === 'pistol' ? 0.19 : 0.21,
    item.subType === 'pistol' ? -0.16 : -0.19,
    item.subType === 'pistol' ? -0.28 : -0.26,
  );
  const adsLocalPos = new THREE.Vector3(
    0.0,
    -sightHeightY,
    item.subType === 'pistol' ? -0.21 : -0.15,
  );

  return {
    root,
    weaponPivot,
    handsGroup,
    muzzlePoint,
    muzzleFlash,
    ejectPoint,
    magMesh,
    magRestY,
    boltMesh,
    boltRestZ,
    pumpMesh,
    pumpRestZ,
    adsLocalPos,
    hipLocalPos,
    sightHeightY,
  };
}

function buildGrenadeMesh(
  parent: THREE.Object3D,
  kind: NonNullable<ArsenalItem['grenadeKind']>,
  metalMat: THREE.Material,
  secMat: THREE.Material,
  accentMat: THREE.Material,
): void {
  if (kind === 'he') {
    addPart(parent, new THREE.SphereGeometry(0.058, 12, 10), metalMat, 0, 0, -0.1);
    addPart(parent, new THREE.TorusGeometry(0.055, 0.007, 6, 12), accentMat, 0, 0.01, -0.1, Math.PI / 2);
  } else if (kind === 'molotov') {
    addPart(parent, new THREE.CylinderGeometry(0.036, 0.044, 0.14, 10), metalMat, 0, 0, -0.1);
    addPart(parent, new THREE.CylinderGeometry(0.018, 0.032, 0.055, 10), metalMat, 0, 0.09, -0.1);
    addPart(parent, new THREE.BoxGeometry(0.025, 0.06, 0.016), accentMat, 0, 0.125, -0.1, 0.25);
  } else {
    addPart(parent, new THREE.CylinderGeometry(0.038, 0.038, 0.14, 12), metalMat, 0, 0, -0.1);
    addPart(parent, new THREE.CylinderGeometry(0.04, 0.04, 0.025, 12), accentMat, 0, 0.02, -0.1);
  }
  // Spoon & pull ring
  addPart(parent, new THREE.BoxGeometry(0.018, 0.036, 0.028), secMat, 0, 0.072, -0.1);
  addPart(parent, new THREE.TorusGeometry(0.018, 0.0035, 6, 10), accentMat, 0.022, 0.072, -0.1);
}

function buildGearMesh(
  parent: THREE.Object3D,
  kind: NonNullable<ArsenalItem['gearKind']>,
  metalMat: THREE.Material,
  secMat: THREE.Material,
  accentMat: THREE.Material,
): void {
  if (kind === 'kevlar') {
    addPart(parent, new THREE.BoxGeometry(0.24, 0.3, 0.1), metalMat, 0, 0, 0);
    addPart(parent, new THREE.BoxGeometry(0.18, 0.2, 0.125), secMat, 0, 0.01, 0);
    addPart(parent, new THREE.BoxGeometry(0.08, 0.06, 0.132), accentMat, 0, 0.06, 0);
    addPart(parent, new THREE.BoxGeometry(0.045, 0.08, 0.08), metalMat, -0.085, 0.17, 0);
    addPart(parent, new THREE.BoxGeometry(0.045, 0.08, 0.08), metalMat, 0.085, 0.17, 0);
  } else if (kind === 'helmet') {
    addPart(parent, new THREE.SphereGeometry(0.135, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), metalMat, 0, 0.02, 0);
    addPart(parent, new THREE.BoxGeometry(0.24, 0.03, 0.14), secMat, 0, 0.02, -0.06);
    addPart(parent, new THREE.BoxGeometry(0.14, 0.05, 0.03), accentMat, 0, 0.05, -0.125);
  } else {
    // Defuse kit pouch + wire cutters + LCD
    addPart(parent, new THREE.BoxGeometry(0.22, 0.12, 0.14), metalMat, 0, 0, 0);
    addPart(parent, new THREE.BoxGeometry(0.16, 0.03, 0.09), secMat, 0, 0.072, 0);
    addPart(parent, new THREE.BoxGeometry(0.09, 0.045, 0.015), accentMat, 0, 0.01, -0.076);
  }
}
