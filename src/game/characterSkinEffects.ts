import * as THREE from 'three';
import type { CharacterSkinDef } from './cosmetics';
import type { ClonedCharacterInstance } from './characterGltfLoader';

export interface CharacterSkinRuntime {
  update: (timeSec: number, dt: number) => void;
  setHighDetail: (high: boolean) => void;
  dispose: () => void;
}

const isMobileDevice = (): boolean => {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
};

// ==================== SHARED PROCEDURAL CANVAS TEXTURES ====================

let cachedNebulaTex: THREE.CanvasTexture | null = null;
let cachedStarVisorTex: THREE.CanvasTexture | null = null;
let cachedDragonScaleTex: THREE.CanvasTexture | null = null;
let cachedLavaCrackTex: THREE.CanvasTexture | null = null;
let cachedGlowParticleTex: THREE.CanvasTexture | null = null;
let cachedCapeTex: THREE.CanvasTexture | null = null;

function tagShared<T extends THREE.Texture | THREE.BufferGeometry | THREE.Material>(obj: T): T {
  obj.userData = { ...(obj.userData || {}), sharedGltf: true, sharedSkin: true };
  return obj;
}

function getNebulaTexture(): THREE.CanvasTexture {
  if (cachedNebulaTex) return cachedNebulaTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#140826');
  grad.addColorStop(0.35, '#4c1d95');
  grad.addColorStop(0.68, '#7e22ce');
  grad.addColorStop(1, '#1e1038');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Cosmic nebula clouds
  for (let i = 0; i < 18; i++) {
    const x = (i * 73) % 256;
    const y = (i * 119) % 256;
    const r = 30 + (i % 4) * 18;
    const rg = ctx.createRadialGradient(x, y, 2, x, y, r);
    rg.addColorStop(0, i % 3 === 0 ? 'rgba(232,121,249,0.52)' : i % 3 === 1 ? 'rgba(96,165,250,0.4)' : 'rgba(244,63,94,0.28)');
    rg.addColorStop(1, 'rgba(20,8,38,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Twinkling stars
  for (let i = 0; i < 95; i++) {
    const x = (i * 97 + 13) % 256;
    const y = (i * 53 + 29) % 256;
    const s = i % 9 === 0 ? 2.2 : i % 3 === 0 ? 1.4 : 0.9;
    ctx.fillStyle = i % 7 === 0 ? '#fde68a' : i % 5 === 0 ? '#e879f9' : '#f8fafc';
    ctx.fillRect(x, y, s, s);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  cachedNebulaTex = tagShared(tex);
  return tex;
}

function getStarVisorTexture(): THREE.CanvasTexture {
  if (cachedStarVisorTex) return cachedStarVisorTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, '#581c87');
  grad.addColorStop(0.25, '#c084fc');
  grad.addColorStop(0.5, '#f0abfc');
  grad.addColorStop(0.75, '#60a5fa');
  grad.addColorStop(1, '#581c87');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 96);
  // Crisp starlight flecks
  for (let i = 0; i < 36; i++) {
    const x = (i * 43 + 11) % 256;
    const y = (i * 29 + 7) % 96;
    ctx.fillStyle = i % 4 === 0 ? '#fef08a' : '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, i % 6 === 0 ? 2.8 : 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedStarVisorTex = tagShared(tex);
  return tex;
}

function getCapeTexture(): THREE.CanvasTexture {
  if (cachedCapeTex) return cachedCapeTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 384;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 384);
  grad.addColorStop(0, 'rgba(30,10,56,0.96)');
  grad.addColorStop(0.45, 'rgba(107,33,168,0.92)');
  grad.addColorStop(0.78, 'rgba(217,70,239,0.72)');
  grad.addColorStop(1, 'rgba(244,63,94,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 384);

  // Glowing galactic ribbon down center
  const ribbon = ctx.createRadialGradient(128, 170, 12, 128, 180, 130);
  ribbon.addColorStop(0, 'rgba(240,171,252,0.78)');
  ribbon.addColorStop(0.4, 'rgba(96,165,250,0.42)');
  ribbon.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = ribbon;
  ctx.fillRect(0, 0, 256, 384);

  // Starfield dots
  for (let i = 0; i < 80; i++) {
    const x = (i * 61 + 17) % 256;
    const y = (i * 83 + 11) % 330;
    const a = 1 - y / 384;
    ctx.fillStyle = `rgba(255,255,255,${(0.35 + a * 0.65).toFixed(2)})`;
    ctx.fillRect(x, y, i % 6 === 0 ? 2.6 : 1.4, i % 6 === 0 ? 2.6 : 1.4);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedCapeTex = tagShared(tex);
  return tex;
}

function getDragonScaleTexture(): THREE.CanvasTexture {
  if (cachedDragonScaleTex) return cachedDragonScaleTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1d0d0d';
  ctx.fillRect(0, 0, 256, 256);

  const rowH = 26;
  const colW = 32;
  for (let row = -1; row < 12; row++) {
    const offsetX = row % 2 === 0 ? 0 : colW / 2;
    for (let col = -1; col < 10; col++) {
      const cx = col * colW + offsetX;
      const cy = row * rowH;
      const rg = ctx.createRadialGradient(cx, cy - 4, 2, cx, cy, 18);
      rg.addColorStop(0, '#451a17');
      rg.addColorStop(0.68, '#200c0b');
      rg.addColorStop(1, '#ff5722');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(cx, cy, 16, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,120,40,0.45)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  cachedDragonScaleTex = tagShared(tex);
  return tex;
}

function getLavaCrackTexture(): THREE.CanvasTexture {
  if (cachedLavaCrackTex) return cachedLavaCrackTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 256, 256);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const paths = [
    [[12, 24], [64, 58], [108, 42], [164, 96], [240, 80]],
    [[24, 180], [82, 134], [128, 152], [190, 118], [238, 198]],
    [[88, 6], [102, 74], [140, 112], [122, 188], [156, 250]],
    [[188, 8], [176, 62], [212, 116], [196, 178]],
    [[8, 110], [52, 94], [96, 128]],
  ];
  // Outer orange glow
  ctx.strokeStyle = '#ff4500';
  ctx.lineWidth = 8;
  for (const p of paths) {
    ctx.beginPath();
    ctx.moveTo(p[0][0], p[0][1]);
    for (let i = 1; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]);
    ctx.stroke();
  }
  // Hot yellow core
  ctx.strokeStyle = '#ffd54f';
  ctx.lineWidth = 2.6;
  for (const p of paths) {
    ctx.beginPath();
    ctx.moveTo(p[0][0], p[0][1]);
    for (let i = 1; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  cachedLavaCrackTex = tagShared(tex);
  return tex;
}

function getGlowParticleTexture(): THREE.CanvasTexture {
  if (cachedGlowParticleTex) return cachedGlowParticleTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const rg = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  rg.addColorStop(0, 'rgba(255,255,255,1)');
  rg.addColorStop(0.35, 'rgba(255,255,255,0.65)');
  rg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  cachedGlowParticleTex = tagShared(tex);
  return tex;
}

// ==================== BASE TEAM MATERIAL CALIBRATION ====================

function applyTeamReadabilityTint(inst: ClonedCharacterInstance, team: 'blue' | 'red', charSkin?: CharacterSkinDef | null): void {
  const skinId = charSkin?.id ?? 'char_classic';
  const isClassic = !charSkin || skinId === 'char_classic';

  for (const mesh of inst.meshes) {
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      const std = m as THREE.MeshStandardMaterial;
      if (!std || !std.color) continue;
      const name = (m.name || '').toLowerCase();
      // Preserve natural skin/eyes/eyebrows on non-mythic skins
      const isFaceFeature = name.includes('skin') || name.includes('eye') || name.includes('eyebrow');

      if (isClassic) {
        if (team === 'blue') {
          if (name === 'swat') {
            std.color.setHex(0x1f4e8c);
            std.roughness = 0.62;
            std.metalness = 0.18;
          } else if (name === 'swat_black') {
            std.color.setHex(0x101c2d);
            std.roughness = 0.55;
            std.metalness = 0.28;
          } else if (name === 'visor') {
            std.color.setHex(0x0ea5e9);
            std.emissive?.setHex(0x0284c7);
            std.emissiveIntensity = 0.35;
            std.roughness = 0.15;
            std.metalness = 0.85;
          }
        } else {
          if (name === 'red' || name === 'red_dark') {
            std.color.setHex(name === 'red' ? 0xc0392b : 0x7a1c17);
            std.roughness = 0.58;
            std.metalness = 0.14;
          } else if (name === 'lightblue') {
            std.color.setHex(0xd63031);
          }
        }
        continue;
      }

      if (skinId === 'char_commando') {
        if (!isFaceFeature) {
          if (name.includes('visor')) {
            std.color.setHex(0xf1c40f);
            std.emissive?.setHex(0xb45309);
            std.emissiveIntensity = 0.28;
          } else if (name.includes('swat') || name.includes('red') || name.includes('lightblue') || name.includes('white')) {
            std.color.setHex(name.includes('black') || name.includes('dark') ? 0x1d3524 : 0x2f6f41);
            std.roughness = 0.58;
            std.metalness = 0.2;
          }
        }
        continue;
      }

      if (skinId === 'char_shadow') {
        if (!isFaceFeature) {
          if (name.includes('visor')) {
            std.color.setHex(0xff3838);
            std.emissive?.setHex(0xff1744);
            std.emissiveIntensity = 0.72;
            std.roughness = 0.16;
            std.metalness = 0.85;
          } else {
            std.color.setHex(name.includes('white') || name.includes('red') ? 0x262930 : 0x14171c);
            std.roughness = 0.42;
            std.metalness = 0.5;
          }
        }
        continue;
      }

      if (skinId === 'char_cosmic') {
        const neb = getNebulaTexture();
        if (!isFaceFeature) {
          if (name.includes('earrings') || name.includes('lightblue')) {
            // Subtle warm coral/red attacker trim for team readability
            std.color.setHex(0xf43f5e);
            std.emissive?.setHex(0xe11d48);
            std.emissiveIntensity = 0.65;
            std.roughness = 0.2;
            std.metalness = 0.85;
          } else if (name.includes('red') || name.includes('white')) {
            std.color.setHex(0x8b5cf6);
            std.map = neb;
            std.emissive?.setHex(0x9333ea);
            std.emissiveIntensity = 0.42;
            std.roughness = 0.28;
            std.metalness = 0.72;
            std.needsUpdate = true;
          } else {
            std.color.setHex(0x271248);
            std.emissive?.setHex(0x4c1d95);
            std.emissiveIntensity = 0.18;
            std.roughness = 0.34;
            std.metalness = 0.64;
          }
        } else if (name.includes('eye')) {
          std.emissive?.setHex(0xe879f9);
          std.emissiveIntensity = 0.9;
        }
        continue;
      }

      if (skinId === 'char_ronin') {
        const scales = getDragonScaleTexture();
        const lava = getLavaCrackTexture();
        if (!isFaceFeature) {
          if (name.includes('visor')) {
            std.color.setHex(0xff9f43);
            std.emissive?.setHex(0xff4500);
            std.emissiveIntensity = 1.15;
            std.roughness = 0.14;
            std.metalness = 0.9;
          } else if (name.includes('swat') && !name.includes('black')) {
            std.color.setHex(0xffffff);
            std.map = scales;
            std.emissive?.setHex(0xff5722);
            std.emissiveMap = lava;
            std.emissiveIntensity = 0.92;
            std.roughness = 0.3;
            std.metalness = 0.68;
            std.needsUpdate = true;
          } else if (name.includes('swat_black') || name.includes('black') || name.includes('grey')) {
            std.color.setHex(0x1f1414);
            std.emissive?.setHex(0xff3d00);
            std.emissiveMap = lava;
            std.emissiveIntensity = 0.55;
            std.roughness = 0.38;
            std.metalness = 0.72;
            std.needsUpdate = true;
          }
        }
        continue;
      }
    }
  }
}

// ==================== BONE-ATTACHED 3D ARMOUR & EFFECTS ====================

/**
 * Applies materials, bone-attached 3D armour, visors, capes, horns, and animated particles
 * onto a cloned GLTF character rig. All attachments ride skeleton bones so animations stay seamless
 * and hitboxes remain untouched.
 */
export function applyCharacterSkinEffects(
  inst: ClonedCharacterInstance,
  team: 'blue' | 'red',
  charSkin?: CharacterSkinDef | null,
): CharacterSkinRuntime {
  applyTeamReadabilityTint(inst, team, charSkin);

  const attachedNodes: THREE.Object3D[] = [];
  const ownedGeos: THREE.BufferGeometry[] = [];
  const ownedMats: THREE.Material[] = [];
  const glowMats: Array<{ mat: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial; base: number; amp: number; speed: number; phase: number }> = [];
  const updaters: Array<(timeSec: number, dt: number) => void> = [];
  const detailNodes: THREE.Object3D[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownedMats.push(m);
    return m;
  };
  const attach = (bone: THREE.Object3D | null, obj: THREE.Object3D, isDetail = false) => {
    if (!bone) return;
    bone.add(obj);
    attachedNodes.push(obj);
    if (isDetail) detailNodes.push(obj);
  };

  const skinId = charSkin?.id ?? 'char_classic';
  const mobile = isMobileDevice();

  // ---- Subtle team-color shoulder beacon for instant readability on all skins ----
  const beaconColor = team === 'blue' ? 0x38bdf8 : 0xff4d4f;
  const beaconMat = trackMat(
    new THREE.MeshBasicMaterial({ color: beaconColor }),
  );
  const beaconGeo = trackGeo(new THREE.BoxGeometry(0.055, 0.018, 0.085));
  if (inst.bones.shoulderL) {
    const bL = new THREE.Mesh(beaconGeo, beaconMat);
    bL.position.set(0.03, 0.055, 0);
    attach(inst.bones.shoulderL, bL);
  }
  if (inst.bones.shoulderR) {
    const bR = new THREE.Mesh(beaconGeo, beaconMat);
    bR.position.set(-0.03, 0.055, 0);
    attach(inst.bones.shoulderR, bR);
  }

  // ==================== EPIC: SHADOW STEALTH ====================
  if (skinId === 'char_shadow') {
    const armorMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x15181e, metalness: 0.78, roughness: 0.28 }),
    );
    const trimMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xff3838,
        emissive: 0xff1744,
        emissiveIntensity: 0.95,
        metalness: 0.5,
        roughness: 0.2,
      }),
    );
    glowMats.push({ mat: trimMat, base: 0.85, amp: 0.25, speed: 3.1, phase: 0 });

    if (inst.bones.head) {
      const visor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.21, 0.055, 0.14)), trimMat);
      visor.position.set(0, 0.12, 0.095);
      attach(inst.bones.head, visor);
    }
    if (inst.bones.chest) {
      const plate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.16, 0.22)), armorMat);
      plate.position.set(0, 0.04, 0.02);
      attach(inst.bones.chest, plate, true);
      const bar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.018, 0.02)), trimMat);
      bar.position.set(0, 0.04, 0.135);
      attach(inst.bones.chest, bar);
    }
  }

  // ==================== MYTHIC: COSMIC COMMANDER (GALAXY DRAW — ATTACKER / PUNK.GLTF) ====================
  if (skinId === 'char_cosmic') {
    const plateMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b1270,
        map: getNebulaTexture(),
        emissive: 0x7e22ce,
        emissiveIntensity: 0.45,
        metalness: 0.82,
        roughness: 0.22,
      }),
    );
    const goldEdgeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xc084fc,
        emissive: 0xa855f7,
        emissiveIntensity: 1.05,
        metalness: 0.9,
        roughness: 0.16,
      }),
    );
    const attackerTrimMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xff5a5f,
        emissive: 0xf43f5e,
        emissiveIntensity: 0.9,
        metalness: 0.72,
        roughness: 0.22,
      }),
    );
    const visorMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: getStarVisorTexture(),
        emissive: 0xd946ef,
        emissiveMap: getStarVisorTexture(),
        emissiveIntensity: 1.25,
        metalness: 0.95,
        roughness: 0.1,
      }),
    );
    glowMats.push(
      { mat: goldEdgeMat, base: 0.95, amp: 0.4, speed: 2.6, phase: 0 },
      { mat: visorMat, base: 1.2, amp: 0.35, speed: 3.4, phase: 1.2 },
      { mat: attackerTrimMat, base: 0.85, amp: 0.3, speed: 2.1, phase: 0.6 },
    );

    // 1) Glowing Star Visor + Halo Ring on Head
    if (inst.bones.head) {
      const headGroup = new THREE.Group();
      headGroup.position.set(0, 0.11, 0.02);

      const visor = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.145, 0.142, 0.075, 16, 1, true, -Math.PI * 0.42, Math.PI * 0.84)),
        visorMat,
      );
      visor.position.set(0, 0.015, 0.012);
      visor.material.side = THREE.DoubleSide;
      headGroup.add(visor);

      const frameTop = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.148, 0.012, 8, 24, Math.PI * 0.9)),
        goldEdgeMat,
      );
      frameTop.rotation.set(Math.PI / 2, 0, -Math.PI * 0.95);
      frameTop.position.set(0, 0.055, 0.01);
      headGroup.add(frameTop);

      // Floating tilted cosmic crown ring above head
      const crown = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.21, 0.009, 8, 32)), goldEdgeMat);
      crown.position.set(0, 0.25, -0.02);
      crown.rotation.set(Math.PI / 2 - 0.18, 0, 0.12);
      headGroup.add(crown);
      updaters.push((t) => {
        crown.rotation.z = t * 1.1;
        crown.position.y = 0.25 + Math.sin(t * 2.2) * 0.018;
      });

      attach(inst.bones.head, headGroup);
    }

    // 2) Sculpted Glowing Chest Core & Shoulder Pauldrons
    if (inst.bones.chest) {
      const chestPlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.19, 0.24)), plateMat);
      chestPlate.position.set(0, 0.035, 0.025);
      attach(inst.bones.chest, chestPlate);

      const coreGem = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.055, 0)), attackerTrimMat);
      coreGem.position.set(0, 0.045, 0.155);
      coreGem.scale.set(0.85, 1.15, 0.5);
      attach(inst.bones.chest, coreGem);
      updaters.push((t) => {
        coreGem.rotation.y = t * 1.8;
      });

      // Nebula Cape attached to Chest so it flows behind the attacker
      const capePivot = new THREE.Group();
      capePivot.position.set(0, 0.09, -0.145);
      const capeGeo = trackGeo(new THREE.PlaneGeometry(0.46, 0.92, 6, 10));
      capeGeo.translate(0, -0.46, 0);
      const capeMat = trackMat(
        new THREE.MeshBasicMaterial({
          map: getCapeTexture(),
          transparent: true,
          opacity: 0.92,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      const capeMesh = new THREE.Mesh(capeGeo, capeMat);
      capeMesh.rotation.x = 0.18;
      capePivot.add(capeMesh);
      attach(inst.bones.chest, capePivot);
      updaters.push((t) => {
        capePivot.rotation.x = 0.14 + Math.sin(t * 2.4) * 0.08;
        capePivot.rotation.z = Math.sin(t * 1.5) * 0.04;
        capeMesh.scale.x = 1 + Math.sin(t * 2.9) * 0.03;
      });
    }

    // Pauldrons on Shoulders (left/right)
    const pauldronGeo = trackGeo(new THREE.SphereGeometry(0.115, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62));
    const rimGeo = trackGeo(new THREE.TorusGeometry(0.11, 0.012, 8, 18));
    if (inst.bones.shoulderL) {
      const pL = new THREE.Mesh(pauldronGeo, plateMat);
      pL.position.set(0.06, 0.04, 0);
      pL.rotation.z = -0.35;
      const rL = new THREE.Mesh(rimGeo, goldEdgeMat);
      rL.rotation.x = Math.PI / 2;
      rL.position.y = -0.02;
      pL.add(rL);
      attach(inst.bones.shoulderL, pL);
    }
    if (inst.bones.shoulderR) {
      const pR = new THREE.Mesh(pauldronGeo, plateMat);
      pR.position.set(-0.06, 0.04, 0);
      pR.rotation.z = 0.35;
      const rR = new THREE.Mesh(rimGeo, goldEdgeMat);
      rR.rotation.x = Math.PI / 2;
      rR.position.y = -0.02;
      pR.add(rR);
      attach(inst.bones.shoulderR, pR);
    }

    // Forearm & Shin Cosmic Bracers
    const bracerGeo = trackGeo(new THREE.CylinderGeometry(0.068, 0.056, 0.17, 8));
    const shinGeo = trackGeo(new THREE.CylinderGeometry(0.088, 0.072, 0.24, 8));
    if (inst.bones.lowerArmL) {
      const bl = new THREE.Mesh(bracerGeo, plateMat);
      bl.position.set(0, 0.11, 0);
      attach(inst.bones.lowerArmL, bl, true);
    }
    if (inst.bones.lowerArmR) {
      const br = new THREE.Mesh(bracerGeo, plateMat);
      br.position.set(0, 0.11, 0);
      attach(inst.bones.lowerArmR, br, true);
    }
    if (inst.bones.lowerLegL) {
      const sl = new THREE.Mesh(shinGeo, plateMat);
      sl.position.set(0, 0.18, 0.015);
      attach(inst.bones.lowerLegL, sl, true);
    }
    if (inst.bones.lowerLegR) {
      const sr = new THREE.Mesh(shinGeo, plateMat);
      sr.position.set(0, 0.18, 0.015);
      attach(inst.bones.lowerLegR, sr, true);
    }

    // 3) Orbiting Cosmic Particles + Tiny Star Ring attached to Torso (mobile-capped!)
    if (inst.bones.torso) {
      const orbitGroup = new THREE.Group();
      orbitGroup.position.set(0, 0.15, 0);
      const orbCount = mobile ? 3 : 5;
      const orbGeo = trackGeo(new THREE.SphereGeometry(0.032, 8, 8));
      const orbs: Array<{ mesh: THREE.Mesh; radius: number; speed: number; phase: number; yAmp: number }> = [];
      for (let i = 0; i < orbCount; i++) {
        const m = new THREE.Mesh(orbGeo, i % 2 === 0 ? goldEdgeMat : attackerTrimMat);
        orbitGroup.add(m);
        orbs.push({
          mesh: m,
          radius: 0.48 + (i % 2) * 0.14,
          speed: 1.4 + i * 0.28,
          phase: (i / orbCount) * Math.PI * 2,
          yAmp: 0.14 + (i % 3) * 0.06,
        });
      }

      const ptCount = mobile ? 14 : 28;
      const ptPos = new Float32Array(ptCount * 3);
      for (let i = 0; i < ptCount; i++) {
        const a = (i / ptCount) * Math.PI * 2;
        const r = 0.44 + (i % 4) * 0.11;
        ptPos[i * 3] = Math.cos(a) * r;
        ptPos[i * 3 + 1] = ((i % 5) - 2) * 0.14;
        ptPos[i * 3 + 2] = Math.sin(a) * r;
      }
      const ptGeo = trackGeo(new THREE.BufferGeometry());
      ptGeo.setAttribute('position', new THREE.BufferAttribute(ptPos, 3));
      const ptMat = trackMat(
        new THREE.PointsMaterial({
          size: 0.065,
          map: getGlowParticleTexture(),
          color: 0xe879f9,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      const stars = new THREE.Points(ptGeo, ptMat);
      orbitGroup.add(stars);
      attach(inst.bones.torso, orbitGroup, true);

      updaters.push((t) => {
        stars.rotation.y = t * 0.55;
        for (const o of orbs) {
          const ang = t * o.speed + o.phase;
          o.mesh.position.set(
            Math.cos(ang) * o.radius,
            Math.sin(t * 2.1 + o.phase) * o.yAmp,
            Math.sin(ang) * o.radius,
          );
        }
      });
    }
  }

  // ==================== MYTHIC: EMBER DRAGON RONIN (EMBER DRAGON DRAW — DEFENDER / SWAT.GLTF) ====================
  if (skinId === 'char_ronin') {
    const scaleMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: getDragonScaleTexture(),
        emissive: 0xff4500,
        emissiveMap: getLavaCrackTexture(),
        emissiveIntensity: 0.85,
        metalness: 0.72,
        roughness: 0.3,
      }),
    );
    const lavaMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xff9f43,
        emissive: 0xff4500,
        emissiveIntensity: 1.35,
        metalness: 0.4,
        roughness: 0.18,
      }),
    );
    const hornMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x2a1412,
        emissive: 0x7c1d00,
        emissiveIntensity: 0.35,
        metalness: 0.65,
        roughness: 0.32,
      }),
    );
    const defenderAccentMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.9,
        metalness: 0.75,
        roughness: 0.2,
      }),
    );
    glowMats.push(
      { mat: scaleMat, base: 0.78, amp: 0.35, speed: 2.3, phase: 0 },
      { mat: lavaMat, base: 1.25, amp: 0.45, speed: 3.6, phase: 0.8 },
      { mat: defenderAccentMat, base: 0.85, amp: 0.25, speed: 2.0, phase: 1.4 },
    );

    // 1) Horned Dragon Helmet attached to Head
    if (inst.bones.head) {
      const helm = new THREE.Group();
      helm.position.set(0, 0.14, 0.01);

      const crest = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.036, 0.13, 0.24)), hornMat);
      crest.position.set(0, 0.13, -0.01);
      helm.add(crest);

      const crestGlow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.018, 0.09, 0.08)), lavaMat);
      crestGlow.position.set(0, 0.13, 0.11);
      helm.add(crestGlow);

      // Swept-back curved dragon horns (L/R)
      const hornGeo = trackGeo(new THREE.ConeGeometry(0.034, 0.24, 7));
      const hornL = new THREE.Mesh(hornGeo, hornMat);
      hornL.position.set(0.115, 0.14, -0.01);
      hornL.rotation.set(-0.55, 0.25, -0.58);
      helm.add(hornL);

      const hornR = new THREE.Mesh(hornGeo, hornMat);
      hornR.position.set(-0.115, 0.14, -0.01);
      hornR.rotation.set(-0.55, -0.25, 0.58);
      helm.add(hornR);

      // Glowing magma visor slit
      const visor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.21, 0.038, 0.06)), lavaMat);
      visor.position.set(0, -0.01, 0.135);
      helm.add(visor);

      attach(inst.bones.head, helm);
    }

    // 2) Dragon-Scale Chest Plate + Defender Cyan Reactor Core
    if (inst.bones.chest) {
      const chest = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.34, 0.21, 0.25)), scaleMat);
      chest.position.set(0, 0.035, 0.025);
      attach(inst.bones.chest, chest);

      // Dorsal spine fins along back
      const spineGeo = trackGeo(new THREE.ConeGeometry(0.032, 0.13, 5));
      for (let i = 0; i < 3; i++) {
        const fin = new THREE.Mesh(spineGeo, i === 1 ? lavaMat : hornMat);
        fin.position.set(0, 0.09 - i * 0.075, -0.145);
        fin.rotation.x = -Math.PI * 0.62;
        attach(inst.bones.chest, fin, true);
      }

      // Cool blue defender badge strip on front sternum for clear team readability
      const badge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 0.032, 0.02)), defenderAccentMat);
      badge.position.set(0, 0.05, 0.156);
      attach(inst.bones.chest, badge);
    }

    // 3) Dragon-Scale Spiked Shoulder Pauldrons
    const pGeo = trackGeo(new THREE.BoxGeometry(0.17, 0.1, 0.19));
    const spikeGeo = trackGeo(new THREE.ConeGeometry(0.026, 0.11, 6));
    if (inst.bones.shoulderL) {
      const pL = new THREE.Mesh(pGeo, scaleMat);
      pL.position.set(0.06, 0.045, 0);
      pL.rotation.z = -0.32;
      const sp = new THREE.Mesh(spikeGeo, lavaMat);
      sp.position.set(0.05, 0.085, 0);
      sp.rotation.z = -0.45;
      pL.add(sp);
      attach(inst.bones.shoulderL, pL);
    }
    if (inst.bones.shoulderR) {
      const pR = new THREE.Mesh(pGeo, scaleMat);
      pR.position.set(-0.06, 0.045, 0);
      pR.rotation.z = 0.32;
      const sp = new THREE.Mesh(spikeGeo, lavaMat);
      sp.position.set(-0.05, 0.085, 0);
      sp.rotation.z = 0.45;
      pR.add(sp);
      attach(inst.bones.shoulderR, pR);
    }

    // Forearm & Shin Dragon-Scale Armour
    const gaunGeo = trackGeo(new THREE.CylinderGeometry(0.072, 0.058, 0.18, 8));
    const shinGeo = trackGeo(new THREE.CylinderGeometry(0.092, 0.074, 0.25, 8));
    if (inst.bones.lowerArmL) {
      const gl = new THREE.Mesh(gaunGeo, scaleMat);
      gl.position.set(0, 0.11, 0);
      attach(inst.bones.lowerArmL, gl, true);
    }
    if (inst.bones.lowerArmR) {
      const gr = new THREE.Mesh(gaunGeo, scaleMat);
      gr.position.set(0, 0.11, 0);
      attach(inst.bones.lowerArmR, gr, true);
    }
    if (inst.bones.lowerLegL) {
      const sl = new THREE.Mesh(shinGeo, scaleMat);
      sl.position.set(0, 0.18, 0.015);
      attach(inst.bones.lowerLegL, sl, true);
    }
    if (inst.bones.lowerLegR) {
      const sr = new THREE.Mesh(shinGeo, scaleMat);
      sr.position.set(0, 0.18, 0.015);
      attach(inst.bones.lowerLegR, sr, true);
    }

    // 4) Rising Ember Particles attached to Torso (mobile-capped!)
    if (inst.bones.torso) {
      const emberCount = mobile ? 14 : 26;
      const posArr = new Float32Array(emberCount * 3);
      const seeds: Array<{ x: number; z: number; phase: number; speed: number }> = [];
      for (let i = 0; i < emberCount; i++) {
        const a = (i / emberCount) * Math.PI * 2;
        const r = 0.24 + (i % 4) * 0.1;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        seeds.push({ x, z, phase: (i * 0.37) % 1, speed: 0.42 + (i % 3) * 0.14 });
        posArr[i * 3] = x;
        posArr[i * 3 + 1] = seeds[i].phase * 1.1;
        posArr[i * 3 + 2] = z;
      }
      const emberGeo = trackGeo(new THREE.BufferGeometry());
      const posAttr = new THREE.BufferAttribute(posArr, 3);
      emberGeo.setAttribute('position', posAttr);
      const emberMat = trackMat(
        new THREE.PointsMaterial({
          size: 0.072,
          map: getGlowParticleTexture(),
          color: 0xff7b29,
          transparent: true,
          opacity: 0.92,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      const embers = new THREE.Points(emberGeo, emberMat);
      embers.position.set(0, -0.1, 0);
      attach(inst.bones.torso, embers, true);

      updaters.push((t) => {
        for (let i = 0; i < emberCount; i++) {
          const s = seeds[i];
          const life = (t * s.speed + s.phase) % 1;
          posArr[i * 3] = s.x + Math.sin(t * 2.8 + i) * 0.05;
          posArr[i * 3 + 1] = life * 1.18;
          posArr[i * 3 + 2] = s.z + Math.cos(t * 2.3 + i) * 0.05;
        }
        posAttr.needsUpdate = true;
      });
    }
  }

  return {
    update(timeSec: number, dt: number) {
      for (const g of glowMats) {
        const std = g.mat as THREE.MeshStandardMaterial;
        if ('emissiveIntensity' in std) {
          std.emissiveIntensity = g.base + Math.sin(timeSec * g.speed + g.phase) * g.amp;
        }
      }
      for (const fn of updaters) fn(timeSec, dt);
    },
    setHighDetail(high: boolean) {
      for (const n of detailNodes) n.visible = high;
    },
    dispose() {
      for (const n of attachedNodes) n.removeFromParent();
      for (const g of ownedGeos) g.dispose();
      for (const m of ownedMats) m.dispose();
    },
  };
}
