import * as THREE from 'three';
import { FpsTextures } from './textures';
import { ArenaMapData } from './types';
import { mergeStaticByMaterial } from './weaponParts';

export interface NightPortBuildResult {
  group: THREE.Group;
  update: (dt: number) => void;
  dispose: () => void;
}

function makeWorldScaledBox(w: number, h: number, d: number, tileScale = 0.24): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const norm = geo.attributes.normal as THREE.BufferAttribute;
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const x = pos.getX(i) + w * 0.5;
    const y = pos.getY(i) + h * 0.5;
    const z = pos.getZ(i) + d * 0.5;
    if (ny > 0.7) {
      uv.setXY(i, x * tileScale, z * tileScale);
    } else if (nx > 0.7) {
      uv.setXY(i, z * tileScale, y * tileScale);
    } else {
      uv.setXY(i, x * tileScale, y * tileScale);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

function makeAsphaltTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  // Dark damp slate-blue asphalt base (bright enough for crisp enemy contrast)
  ctx.fillStyle = '#253142';
  ctx.fillRect(0, 0, size, size);

  // Subtle concrete/asphalt aggregate speckle
  for (let i = 0; i < 3200; i++) {
    const x = (i * 73) % size;
    const y = (i * 137 + Math.floor(i / 4)) % size;
    const shade = (i % 3 === 0) ? 58 : (i % 3 === 1 ? 44 : 32);
    ctx.fillStyle = `rgba(${shade}, ${shade + 12}, ${shade + 26}, 0.42)`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Expansion joint grid
  ctx.strokeStyle = 'rgba(14, 22, 34, 0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 0, size, size);
  ctx.beginPath();
  ctx.moveTo(size * 0.5, 0);
  ctx.lineTo(size * 0.5, size);
  ctx.moveTo(0, size * 0.5);
  ctx.lineTo(size, size * 0.5);
  ctx.stroke();

  // Damp sheen patches
  const g1 = ctx.createRadialGradient(72, 92, 6, 72, 92, 64);
  g1.addColorStop(0, 'rgba(96, 148, 204, 0.22)');
  g1.addColorStop(1, 'rgba(96, 148, 204, 0)');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, size, size);

  const g2 = ctx.createRadialGradient(192, 180, 4, 192, 180, 56);
  g2.addColorStop(0, 'rgba(120, 165, 210, 0.16)');
  g2.addColorStop(1, 'rgba(120, 165, 210, 0)');
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 16);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeLightPoolTexture(r: number, g: number, b: number, peakAlpha = 0.48): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(size * 0.5, size * 0.5, 2, size * 0.5, size * 0.5, size * 0.5);
  grad.addColorStop(0, `rgba(${r},${g},${b},${peakAlpha})`);
  grad.addColorStop(0.38, `rgba(${r},${g},${b},${peakAlpha * 0.45})`);
  grad.addColorStop(0.75, `rgba(${r},${g},${b},${peakAlpha * 0.12})`);
  grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeNeonSignTexture(text: string, borderHex: string, glowHex: string, w = 512, h = 144): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = 'rgba(7, 16, 30, 0.94)';
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal scanlines
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  for (let y = 0; y < h; y += 6) ctx.fillRect(0, y, w, 2);

  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 8;
  ctx.shadowColor = glowHex;
  ctx.shadowBlur = 18;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  ctx.font = 'bold 58px system-ui, -apple-system, Tahoma, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f8fafc';
  ctx.shadowColor = glowHex;
  ctx.shadowBlur = 22;
  ctx.fillText(text, w * 0.5, h * 0.52);

  ctx.shadowBlur = 0;
  ctx.fillStyle = borderHex;
  ctx.globalAlpha = 0.25;
  ctx.fillText(text, w * 0.5, h * 0.52);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeHazardStripeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 128, 32);
  ctx.fillStyle = '#f59e0b';
  for (let x = -32; x < 160; x += 28) {
    ctx.beginPath();
    ctx.moveTo(x, 32);
    ctx.lineTo(x + 14, 32);
    ctx.lineTo(x + 28, 0);
    ctx.lineTo(x + 14, 0);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWaterGlintTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 256);
  for (let y = 10; y < 246; y += 12) {
    const spread = 14 + Math.sin(y * 0.08) * 18 + (y / 256) * 26;
    const alpha = 0.14 + 0.16 * (1 - Math.abs((y - 120) / 130));
    const grad = ctx.createLinearGradient(64 - spread, y, 64 + spread, y);
    grad.addColorStop(0, 'rgba(186,230,253,0)');
    grad.addColorStop(0.5, `rgba(219,234,254,${alpha.toFixed(3)})`);
    grad.addColorStop(1, 'rgba(186,230,253,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y, 128, 4);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePuddleTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 58);
  g.addColorStop(0, 'rgba(125, 195, 245, 0.24)');
  g.addColorStop(0.55, 'rgba(72, 132, 192, 0.14)');
  g.addColorStop(1, 'rgba(30, 60, 100, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(64, 64, 58, 38, 0.2, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildNightPortVisuals(
  map: ArenaMapData,
  textures: FpsTextures,
  isSoftwareGl: boolean,
): NightPortBuildResult {
  const group = new THREE.Group();
  const staticGroup = new THREE.Group();
  group.add(staticGroup);
  const skipMerge = new Set<THREE.Object3D>();
  const shadowCasterMats = new Set<THREE.Material>();

  const ownedGeos: THREE.BufferGeometry[] = [];
  const ownedMats: THREE.Material[] = [];
  const ownedTexs: THREE.Texture[] = [];

  const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeos.push(g);
    return g;
  };
  const regMat = <T extends THREE.Material>(m: T, castsShadow = true): T => {
    ownedMats.push(m);
    if (castsShadow) shadowCasterMats.add(m);
    return m;
  };
  const regTex = <T extends THREE.Texture>(t: T): T => {
    ownedTexs.push(t);
    return t;
  };

  const asphaltTex = regTex(makeAsphaltTexture());
  const hazardTex = regTex(makeHazardStripeTexture());
  const warmPoolTex = regTex(makeLightPoolTexture(255, 190, 95, 0.44));
  const cyanPoolTex = regTex(makeLightPoolTexture(56, 189, 248, 0.34));
  const orangePoolTex = regTex(makeLightPoolTexture(249, 115, 22, 0.34));
  const glintTex = regTex(makeWaterGlintTexture());
  const puddleTex = regTex(makePuddleTexture());

  // 1) Wet harbor asphalt slab (X in [-53, 39], Z in [-53, 53], top surface y = 0.0)
  const dockMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: asphaltTex,
      normalMap: textures.envConcreteNormalTex,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.42,
      metalness: 0.18,
    }),
    false,
  );
  const dockFloor = new THREE.Mesh(regGeo(new THREE.BoxGeometry(92.4, 1.8, 106.4)), dockMat);
  dockFloor.position.set(-7.2, -0.9, 0);
  dockFloor.receiveShadow = true;
  skipMerge.add(dockFloor);
  group.add(dockFloor);

  // Quay wall face dropping into the dark sea at X = 39
  const quayWallMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      map: textures.wallTex,
      normalMap: textures.envConcreteNormalTex,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughness: 0.85,
    }),
    false,
  );
  const quayFace = new THREE.Mesh(regGeo(makeWorldScaledBox(1.2, 2.8, 106.4, 0.2)), quayWallMat);
  quayFace.position.set(38.9, -1.4, 0);
  staticGroup.add(quayFace);

  // Yellow hazard stripe running along quay edge
  const hazardMat = regMat(
    new THREE.MeshBasicMaterial({
      map: hazardTex,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const quayStripe = new THREE.Mesh(regGeo(new THREE.PlaneGeometry(0.65, 104)), hazardMat);
  quayStripe.rotation.x = -Math.PI / 2;
  quayStripe.position.set(38.35, 0.015, 0);
  group.add(quayStripe);

  // Painted central road lane dashes & warehouse concrete floor pad
  const dashGeo = regGeo(new THREE.PlaneGeometry(0.32, 3.2));
  const dashMat = regMat(new THREE.MeshBasicMaterial({ color: 0xfacc15, opacity: 0.55, transparent: true, depthWrite: false }));
  const dashCount = 12;
  const dashInst = new THREE.InstancedMesh(dashGeo, dashMat, dashCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < dashCount; i++) {
    dummy.position.set(0, 0.014, -30 + i * 5.4);
    dummy.rotation.set(-Math.PI / 2, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    dashInst.setMatrixAt(i, dummy.matrix);
  }
  dashInst.instanceMatrix.needsUpdate = true;
  group.add(dashInst);

  // Warehouse bright concrete floor bay under Site B
  const whFloor = new THREE.Mesh(
    regGeo(new THREE.PlaneGeometry(23.2, 36.2)),
    regMat(new THREE.MeshStandardMaterial({ color: 0x3b4a5e, roughness: 0.55, metalness: 0.12 })),
  );
  whFloor.rotation.x = -Math.PI / 2;
  whFloor.position.set(-38.0, 0.012, 0);
  group.add(whFloor);

  // Wet ground puddle reflections (instanced, zero GPU cost)
  const puddleSpots: [number, number, number, number][] = [
    [-4.5, -18, 5.5, 4.0], [5.2, -10, 4.8, 3.6], [-5.0, 12, 5.2, 4.2], [4.5, 22, 6.2, 4.4],
    [22, -6, 6.4, 4.6], [24, 12, 5.0, 3.8], [32, 0, 5.8, 4.2], [32, -30, 4.6, 3.8],
    [-18, -14, 3.8, 2.8], [-18, 16, 4.2, 3.2], [-34, 0, 5.6, 4.2], [0, 39, 7.2, 4.8], [0, -39, 7.2, 4.8],
  ];
  const puddleMat = regMat(
    new THREE.MeshBasicMaterial({
      map: puddleTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  const puddleInst = new THREE.InstancedMesh(regGeo(new THREE.PlaneGeometry(1, 1)), puddleMat, puddleSpots.length);
  puddleSpots.forEach(([x, z, sx, sz], i) => {
    dummy.position.set(x, 0.018, z);
    dummy.rotation.set(-Math.PI / 2, 0, i * 0.7);
    dummy.scale.set(sx, sz, 1);
    dummy.updateMatrix();
    puddleInst.setMatrixAt(i, dummy.matrix);
  });
  puddleInst.instanceMatrix.needsUpdate = true;
  group.add(puddleInst);

  // 2) Night Sea Plane + animated moonlight glint streak
  const seaMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x0b223d,
      roughness: 0.25,
      metalness: 0.55,
      emissive: 0x061528,
      emissiveIntensity: 0.65,
    }),
  );
  const seaMesh = new THREE.Mesh(regGeo(new THREE.PlaneGeometry(240, 420)), seaMat);
  seaMesh.rotation.x = -Math.PI / 2;
  seaMesh.position.set(159, -1.05, 0);
  group.add(seaMesh);

  const glintMat = regMat(
    new THREE.MeshBasicMaterial({
      map: glintTex,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const moonGlint = new THREE.Mesh(regGeo(new THREE.PlaneGeometry(46, 130)), glintMat);
  moonGlint.rotation.x = -Math.PI / 2;
  moonGlint.position.set(92, -0.96, -24);
  group.add(moonGlint);

  // 3) Full Moon, Halo & Subtle Night Starfield
  const moonGroup = new THREE.Group();
  moonGroup.position.set(118, 66, -78);
  const moonDisc = new THREE.Mesh(
    regGeo(new THREE.SphereGeometry(8.5, 16, 12)),
    regMat(new THREE.MeshBasicMaterial({ color: 0xf1f5ff })),
  );
  moonGroup.add(moonDisc);
  const moonHalo = new THREE.Mesh(
    regGeo(new THREE.PlaneGeometry(48, 48)),
    regMat(
      new THREE.MeshBasicMaterial({
        map: regTex(makeLightPoolTexture(191, 219, 254, 0.52)),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    ),
  );
  moonGroup.updateMatrixWorld(true);
  moonHalo.lookAt(0, 0, 0);
  moonGroup.add(moonHalo);
  group.add(moonGroup);

  const starCount = 180;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = (i * 2.39996) % (Math.PI * 2);
    const phi = 0.22 + ((i * 0.61803) % 1) * 1.1;
    const r = 175 + (i % 5) * 8;
    starPos[i * 3] = Math.cos(theta) * Math.cos(phi) * r;
    starPos[i * 3 + 1] = Math.sin(phi) * r;
    starPos[i * 3 + 2] = Math.sin(theta) * Math.cos(phi) * r;
  }
  const starGeo = regGeo(new THREE.BufferGeometry());
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const stars = new THREE.Points(
    starGeo,
    regMat(new THREE.PointsMaterial({ color: 0xe2e8f0, size: 1.45, sizeAttenuation: true, transparent: true, opacity: 0.8 })),
  );
  group.add(stars);

  // 4) Moored Cargo Ship (Site A playable deck X=39..51.2 + outer superstructure out to X=68)
  const shipHullMat = regMat(new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.68, metalness: 0.25 }));
  const shipDarkMat = regMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, metalness: 0.35 }));
  const shipDeckMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      map: textures.bridgeTex,
      normalMap: textures.envConcreteNormalTex,
      normalScale: new THREE.Vector2(0.4, 0.4),
      roughness: 0.52,
      metalness: 0.32,
    }),
    false,
  );
  const shipCabinMat = regMat(new THREE.MeshStandardMaterial({ color: 0xcbd8e6, roughness: 0.6 }));
  const warmWinMat = regMat(new THREE.MeshBasicMaterial({ color: 0xfde68a }), false);

  // Lower hull extending from quay X=39 out into sea X=67
  const shipHull = new THREE.Mesh(regGeo(new THREE.BoxGeometry(28.5, 3.0, 40.5)), shipHullMat);
  shipHull.position.set(53.4, -0.3, 0);
  staticGroup.add(shipHull);

  // Upper playable + outer cargo deck slab
  const shipDeck = new THREE.Mesh(regGeo(makeWorldScaledBox(29.0, 0.5, 38.0, 0.35)), shipDeckMat);
  shipDeck.position.set(53.5, 1.35, 0);
  shipDeck.receiveShadow = true;
  skipMerge.add(shipDeck);
  group.add(shipDeck);

  // Ship bow (north) & stern (south) tapers
  const bowGeo = regGeo(new THREE.ConeGeometry(13.5, 12.0, 4));
  bowGeo.rotateY(Math.PI / 4);
  bowGeo.rotateX(-Math.PI / 2);
  bowGeo.scale(1.15, 0.26, 1.0);
  const shipBow = new THREE.Mesh(bowGeo, shipDarkMat);
  shipBow.position.set(53.5, 0.2, -24.5);
  staticGroup.add(shipBow);

  // Glowing wheelhouse bridge superstructure perched out on the sea side (X = 56..66, non-playable scenic centerpiece)
  const bridgeBase = new THREE.Mesh(regGeo(new THREE.BoxGeometry(9.6, 10.5, 18.0)), shipCabinMat);
  bridgeBase.position.set(61.5, 6.8, -1.5);
  staticGroup.add(bridgeBase);

  const bridgeTop = new THREE.Mesh(regGeo(new THREE.BoxGeometry(11.4, 2.8, 20.5)), shipCabinMat);
  bridgeTop.position.set(61.2, 12.6, -1.5);
  staticGroup.add(bridgeTop);

  // Bridge glowing window strip (facing arena)
  const winStrip = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.25, 1.15, 18.4)), warmWinMat);
  winStrip.position.set(55.48, 12.7, -1.5);
  staticGroup.add(winStrip);

  const cabinWinRow = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.25, 0.75, 14.0)), warmWinMat);
  cabinWinRow.position.set(56.68, 8.6, -1.5);
  staticGroup.add(cabinWinRow);

  // Smokestack funnel with orange band
  const funnel = new THREE.Mesh(regGeo(new THREE.BoxGeometry(4.2, 5.2, 5.0)), shipDarkMat);
  funnel.position.set(62.2, 16.4, 2.5);
  staticGroup.add(funnel);
  const funnelBand = new THREE.Mesh(regGeo(new THREE.BoxGeometry(4.4, 1.2, 5.2)), regMat(new THREE.MeshBasicMaterial({ color: 0xea580c }), false));
  funnelBand.position.set(62.2, 17.6, 2.5);
  staticGroup.add(funnelBand);

  // 5) Towering Harbor Gantry Cranes (central road crane + dock cargo crane over ship)
  const craneOrange = regMat(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.55, metalness: 0.35 }));
  const craneSteel = regMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.5 }));
  const beaconMat = regMat(new THREE.MeshBasicMaterial({ color: 0xff3b30 }), false);
  const beacons: THREE.Mesh[] = [];

  const addBeacon = (x: number, y: number, z: number) => {
    const b = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.32, 8, 6)), beaconMat);
    b.position.set(x, y, z);
    group.add(b);
    beacons.push(b);
  };

  // Central Gantry Crane straddling the Central Road (aligned with playable np-crane-bridge!)
  for (const sx of [-12.2, 12.2]) {
    for (const sz of [-4.2, 4.2]) {
      const leg = new THREE.Mesh(regGeo(new THREE.BoxGeometry(1.1, 14.5, 1.1)), craneOrange);
      leg.position.set(sx, 7.25, sz);
      staticGroup.add(leg);
    }
    const sideBeam = new THREE.Mesh(regGeo(new THREE.BoxGeometry(1.2, 1.2, 9.6)), craneOrange);
    sideBeam.position.set(sx, 14.4, 0);
    staticGroup.add(sideBeam);
  }
  const cCrossN = new THREE.Mesh(regGeo(new THREE.BoxGeometry(26.4, 1.4, 1.2)), craneOrange);
  cCrossN.position.set(0, 14.6, -4.2);
  staticGroup.add(cCrossN);
  const cCrossS = new THREE.Mesh(regGeo(new THREE.BoxGeometry(26.4, 1.4, 1.2)), craneOrange);
  cCrossS.position.set(0, 14.6, 4.2);
  staticGroup.add(cCrossS);
  const trolley = new THREE.Mesh(regGeo(new THREE.BoxGeometry(3.4, 2.0, 7.2)), craneSteel);
  trolley.position.set(0, 15.6, 0);
  staticGroup.add(trolley);
  addBeacon(-12.2, 15.6, -4.2);
  addBeacon(12.2, 15.6, 4.2);

  // Towering Dock Ship-to-Shore Container Crane over Site A & moored cargo ship
  for (const sz of [-15.2, 15.2]) {
    const landLeg = new THREE.Mesh(regGeo(new THREE.BoxGeometry(1.25, 22.0, 1.25)), craneOrange);
    landLeg.position.set(36.2, 11.0, sz);
    staticGroup.add(landLeg);
    const seaLeg = new THREE.Mesh(regGeo(new THREE.BoxGeometry(1.25, 22.0, 1.25)), craneOrange);
    seaLeg.position.set(49.5, 11.0, sz);
    staticGroup.add(seaLeg);
    const boom = new THREE.Mesh(regGeo(new THREE.BoxGeometry(38.0, 1.4, 1.35)), craneOrange);
    boom.position.set(49.5, 19.6, sz);
    staticGroup.add(boom);
    addBeacon(68.2, 20.6, sz);
    addBeacon(36.2, 22.4, sz);
  }
  const topTie = new THREE.Mesh(regGeo(new THREE.BoxGeometry(1.3, 1.3, 31.8)), craneOrange);
  topTie.position.set(49.5, 22.0, 0);
  staticGroup.add(topTie);

  // 6) Playable Elevated Decks & Remaining Nightport PBR Structures (Walls, Tunnel, Warehouse, Crates, Ramps)
  const deckSteelMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x3f4e63,
      map: textures.bridgeTex,
      normalMap: textures.envConcreteNormalTex,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.48,
      metalness: 0.46,
    }),
  );
  const npConcreteWallMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x2c3a4c,
      map: textures.wallTex,
      normalMap: textures.envConcreteNormalTex,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughness: 0.86,
      metalness: 0.06,
    }),
  );
  const npBuildingCladdingMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x38495e,
      map: textures.containerTex,
      normalMap: textures.envCorrugatedNormalTex,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: 0.62,
      metalness: 0.36,
    }),
  );
  const npScreenWallMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x47596e,
      map: textures.stuccoTex,
      normalMap: textures.envStuccoNormalTex,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.82,
      metalness: 0.08,
    }),
  );
  const npWoodCrateMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xb67b42,
      map: textures.crateTex,
      normalMap: textures.woodNormalTex,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.78,
      metalness: 0.04,
    }),
  );
  const npBarrierMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x64748b,
      map: textures.wallTex,
      normalMap: textures.envConcreteNormalTex,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughness: 0.84,
      metalness: 0.1,
    }),
  );
  const npOrangeRailMat = regMat(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.5, metalness: 0.38 }));
  const npCyanRailMat = regMat(new THREE.MeshStandardMaterial({ color: 0x2689b8, roughness: 0.48, metalness: 0.42 }));
  const npRampMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x9aa6b4,
      map: textures.rampTex,
      normalMap: textures.envConcreteNormalTex,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughness: 0.72,
      metalness: 0.28,
    }),
  );

  const deckAndSpecialIds = new Set([
    'np-crane-bridge', 'np-overlook-a', 'np-catwalk-b',
    'np-ship-cont-1', 'np-ship-cont-2',
    'np-cont-se-1', 'np-cont-se-2', 'np-cont-se-3', 'np-cont-upper',
    'np-cont-ne-1', 'np-cont-ne-2',
    'np-shelf-nw', 'np-shelf-sw', 'np-shelf-ne', 'np-shelf-se',
  ]);

  for (const id of ['np-crane-bridge', 'np-overlook-a', 'np-catwalk-b']) {
    const s = map.solids.find((b) => b.id === id);
    if (!s) continue;
    const w = s.maxX - s.minX;
    const h = s.maxY - s.minY;
    const d = s.maxZ - s.minZ;
    const deck = new THREE.Mesh(regGeo(makeWorldScaledBox(w, h, d, 0.35)), deckSteelMat);
    deck.position.set((s.minX + s.maxX) * 0.5, (s.minY + s.maxY) * 0.5, (s.minZ + s.maxZ) * 0.5);
    staticGroup.add(deck);
  }

  for (const s of map.solids) {
    if (s.hiddenVisual || deckAndSpecialIds.has(s.id)) continue;
    const w = s.maxX - s.minX;
    const h = s.maxY - s.minY;
    const d = s.maxZ - s.minZ;
    const cx = (s.minX + s.maxX) * 0.5;
    const cy = (s.minY + s.maxY) * 0.5;
    const cz = (s.minZ + s.maxZ) * 0.5;

    let mat: THREE.Material = npConcreteWallMat;
    let tileScale = 0.24;
    if (s.kind === 'bridge') {
      mat = deckSteelMat;
      tileScale = 0.35;
    } else if (s.kind === 'building') {
      mat = s.id.includes('screen') ? npScreenWallMat : npBuildingCladdingMat;
      tileScale = 0.22;
    } else if (s.kind === 'crate') {
      if (s.id.includes('par')) {
        mat = s.id.includes('cw-par') ? npCyanRailMat : npOrangeRailMat;
      } else if (s.id.includes('mid-bar')) {
        mat = npBarrierMat;
      } else {
        mat = npWoodCrateMat;
        tileScale = 1 / Math.max(1.2, Math.min(w, d));
      }
    } else if (s.id.includes('rail')) {
      mat = craneSteel;
    }

    const m = new THREE.Mesh(regGeo(makeWorldScaledBox(w, h, d, tileScale)), mat);
    m.position.set(cx, cy, cz);
    staticGroup.add(m);
  }

  for (const r of map.ramps) {
    if (r.hiddenVisual) continue;
    const w = r.maxX - r.minX;
    const d = r.maxZ - r.minZ;
    const rise = r.yHigh - r.yLow;
    const cx = (r.minX + r.maxX) * 0.5;
    const cy = (r.yLow + r.yHigh) * 0.5 - 0.08;
    const cz = (r.minZ + r.maxZ) * 0.5;
    if (r.axis === 'z') {
      const len = Math.hypot(d, rise);
      const deck = new THREE.Mesh(regGeo(makeWorldScaledBox(w, 0.24, len, 0.3)), npRampMat);
      const angle = Math.atan2(rise, d);
      deck.position.set(cx, cy, cz);
      deck.rotation.x = r.lowSide === 'min' ? -angle : angle;
      staticGroup.add(deck);
    } else {
      const len = Math.hypot(w, rise);
      const deck = new THREE.Mesh(regGeo(makeWorldScaledBox(len, 0.24, d, 0.3)), npRampMat);
      const angle = Math.atan2(rise, w);
      deck.position.set(cx, cy, cz);
      deck.rotation.z = r.lowSide === 'min' ? angle : -angle;
      staticGroup.add(deck);
    }
  }

  // 7) Instanced Corrugated Shipping Containers (matches exact collision boxes + scenic background stacks!)
  const contIds = [
    'np-ship-cont-1', 'np-ship-cont-2',
    'np-cont-se-1', 'np-cont-se-2', 'np-cont-se-3', 'np-cont-upper',
    'np-cont-ne-1', 'np-cont-ne-2',
  ];
  const contBoxes = contIds
    .map((id) => map.solids.find((s) => s.id === id))
    .filter((s): s is NonNullable<typeof s> => Boolean(s));

  const scenicConts: { x: number; y: number; z: number; sx: number; sy: number; sz: number; color: number }[] = [
    // Far ship cargo stacks (outside playable zone)
    { x: 53.5, y: 3.0, z: -12.0, sx: 3.2, sy: 2.8, sz: 7.4, color: 0xc2410c },
    { x: 53.5, y: 5.8, z: -12.0, sx: 3.2, sy: 2.8, sz: 7.4, color: 0x0369a1 },
    { x: 53.5, y: 3.0, z: 10.0, sx: 3.2, sy: 2.8, sz: 7.4, color: 0x0f766e },
    { x: 53.5, y: 5.8, z: 10.0, sx: 3.2, sy: 2.8, sz: 7.4, color: 0xd97706 },
    // Distant backdrop stacks behind perimeter walls
    { x: -38.0, y: 2.8, z: -56.5, sx: 9.0, sy: 5.6, sz: 3.6, color: 0xb91c1c },
    { x: -24.0, y: 2.8, z: -56.5, sx: 9.0, sy: 5.6, sz: 3.6, color: 0x1d4ed8 },
    { x: 24.0, y: 2.8, z: 56.5, sx: 9.0, sy: 5.6, sz: 3.6, color: 0x0f766e },
    { x: 36.0, y: 2.8, z: 56.5, sx: 9.0, sy: 5.6, sz: 3.6, color: 0xd97706 },
  ];

  const totalCont = contBoxes.length + scenicConts.length;
  const contMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.containerTex,
      normalMap: textures.envCorrugatedNormalTex,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughness: 0.56,
      metalness: 0.34,
    }),
  );
  const contInst = new THREE.InstancedMesh(regGeo(new THREE.BoxGeometry(1, 1, 1)), contMat, totalCont);
  contInst.castShadow = !isSoftwareGl;
  contInst.receiveShadow = true;
  const tmpColor = new THREE.Color();
  contBoxes.forEach((b, i) => {
    dummy.position.set((b.minX + b.maxX) * 0.5, (b.minY + b.maxY) * 0.5, (b.minZ + b.maxZ) * 0.5);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(b.maxX - b.minX, b.maxY - b.minY, b.maxZ - b.minZ);
    dummy.updateMatrix();
    contInst.setMatrixAt(i, dummy.matrix);
    tmpColor.setHex(b.color ?? 0x3b82f6);
    contInst.setColorAt(i, tmpColor);
  });
  scenicConts.forEach((sc, idx) => {
    const i = contBoxes.length + idx;
    dummy.position.set(sc.x, sc.y, sc.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(sc.sx, sc.sy, sc.sz);
    dummy.updateMatrix();
    contInst.setMatrixAt(i, dummy.matrix);
    tmpColor.setHex(sc.color);
    contInst.setColorAt(i, tmpColor);
  });
  contInst.instanceMatrix.needsUpdate = true;
  if (contInst.instanceColor) contInst.instanceColor.needsUpdate = true;
  contInst.computeBoundingSphere();
  group.add(contInst);

  // 8) Warehouse Storage Shelves (multi-tier steel racks loaded with cargo boxes) + open roof girders
  const shelfIds = ['np-shelf-nw', 'np-shelf-sw', 'np-shelf-ne', 'np-shelf-se'];
  const shelfFrameMat = regMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.48, metalness: 0.55 }));
  const shelfCrateMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xb45309,
      map: textures.crateTex,
      normalMap: textures.woodNormalTex,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughness: 0.74,
    }),
  );
  const shelfBlueCrateMat = regMat(new THREE.MeshStandardMaterial({ color: 0x166494, roughness: 0.62, metalness: 0.14 }));

  shelfIds.forEach((id, idx) => {
    const s = map.solids.find((b) => b.id === id);
    if (!s) return;
    const cx = (s.minX + s.maxX) * 0.5;
    const cz = (s.minZ + s.maxZ) * 0.5;
    const w = s.maxX - s.minX;
    const d = s.maxZ - s.minZ;
    const h = s.maxY - s.minY;

    // 4 upright corner posts
    for (const px of [-0.45, 0.45]) {
      for (const pz of [-0.46, 0.46]) {
        const post = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.16, h, 0.16)), shelfFrameMat);
        post.position.set(cx + px * w, h * 0.5, cz + pz * d);
        staticGroup.add(post);
      }
    }
    // 3 rack plank levels + cargo boxes sitting on shelves
    [0.12, 1.35, 2.55].forEach((ly, tier) => {
      if (ly > h - 0.1) return;
      const deck = new THREE.Mesh(regGeo(new THREE.BoxGeometry(w, 0.12, d)), shelfFrameMat);
      deck.position.set(cx, ly, cz);
      staticGroup.add(deck);
      if (tier < 2) {
        const box1 = new THREE.Mesh(
          regGeo(new THREE.BoxGeometry(w * 0.78, 0.88, d * 0.36)),
          (tier + idx) % 2 === 0 ? shelfCrateMat : shelfBlueCrateMat,
        );
        box1.position.set(cx, ly + 0.5, cz - d * 0.22);
        staticGroup.add(box1);
        const box2 = new THREE.Mesh(
          regGeo(new THREE.BoxGeometry(w * 0.78, 0.88, d * 0.36)),
          (tier + idx) % 2 === 0 ? shelfBlueCrateMat : shelfCrateMat,
        );
        box2.position.set(cx, ly + 0.5, cz + d * 0.22);
        staticGroup.add(box2);
      }
    });
  });

  // Warehouse overhead steel roof trusses (open between beams so moonlight & aerial overview stay crisp)
  for (let z = -15; z <= 15; z += 7.5) {
    const truss = new THREE.Mesh(regGeo(new THREE.BoxGeometry(23.5, 0.48, 0.55)), shelfFrameMat);
    truss.position.set(-38.2, 6.35, z);
    staticGroup.add(truss);
  }

  // 9) Instanced Harbor Lamp Poles + Warm Emissive Heads + Baked Additive Ground Light Pools (0 PointLights!)
  const lampCoords: [number, number, number, 'warm' | 'cyan' | 'orange'][] = [
    // Central road & crane
    [-8.5, 0, -24, 'warm'], [8.5, 0, -24, 'warm'],
    [-8.5, 0, 24, 'warm'], [8.5, 0, 24, 'warm'],
    [0, 3.8, 0, 'orange'],
    // Spawns
    [0, 0, -43, 'cyan'], [-13, 0, -41, 'warm'], [13, 0, -41, 'warm'],
    [0, 0, 43, 'orange'], [-13, 0, 41, 'warm'], [13, 0, 41, 'warm'],
    // Dock & Ship Site A
    [32, 0, -14, 'warm'], [32, 0, 14, 'warm'],
    [43, 1.6, -5, 'warm'], [43, 1.6, 5, 'orange'],
    [32, 3.4, -22, 'cyan'],
    // Container Yard
    [22, 0, 22, 'warm'], [22, 0, -22, 'warm'],
    // Side Tunnel interior & mouths
    [-18, 0, -18, 'cyan'], [-18, 0, 0, 'cyan'], [-18, 0, 18, 'cyan'],
    // Warehouse Site B interior
    [-36.5, 0, 0, 'warm'], [-38, 0, -14, 'cyan'], [-38, 0, 14, 'cyan'],
  ];

  const poleGeo = regGeo(new THREE.CylinderGeometry(0.11, 0.14, 5.4, 6));
  const poleMat = regMat(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.55, metalness: 0.5 }));
  const lampHeadGeo = regGeo(new THREE.BoxGeometry(0.75, 0.2, 0.45));
  const lampHeadMat = regMat(new THREE.MeshBasicMaterial({ color: 0xfff3c4 }));

  const outdoorLamps = lampCoords.filter(([, y, , t]) => y === 0 && t !== 'cyan');
  const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, outdoorLamps.length);
  const headInst = new THREE.InstancedMesh(lampHeadGeo, lampHeadMat, outdoorLamps.length);
  outdoorLamps.forEach(([x, y, z], i) => {
    dummy.position.set(x, y + 2.7, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poleInst.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, y + 5.45, z);
    dummy.updateMatrix();
    headInst.setMatrixAt(i, dummy.matrix);
  });
  poleInst.instanceMatrix.needsUpdate = true;
  headInst.instanceMatrix.needsUpdate = true;
  group.add(poleInst, headInst);

  // Baked additive light pools on ground/decks for rich night lighting with zero shader light cost
  const poolGeo = regGeo(new THREE.PlaneGeometry(1, 1));
  const makePoolMesh = (x: number, y: number, z: number, radius: number, kind: 'warm' | 'cyan' | 'orange') => {
    const tex = kind === 'cyan' ? cyanPoolTex : kind === 'orange' ? orangePoolTex : warmPoolTex;
    const mat = regMat(
      new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    );
    const mesh = new THREE.Mesh(poolGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y + 0.035, z);
    mesh.scale.set(radius * 2, radius * 2, 1);
    group.add(mesh);
  };
  lampCoords.forEach(([x, y, z, kind]) => makePoolMesh(x, y, z, kind === 'warm' ? 8.5 : 7.0, kind));

  // 10) Glowing Persian Neon Signs
  const addSign = (
    text: string,
    border: string,
    glow: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    rotY: number,
  ) => {
    const tex = regTex(makeNeonSignTexture(text, border, glow));
    const mat = regMat(new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
    const sign = new THREE.Mesh(regGeo(new THREE.PlaneGeometry(w, h)), mat);
    sign.position.set(x, y, z);
    sign.rotation.y = rotY;
    group.add(sign);
  };

  addSign('بندر شبانه', '#38bdf8', '#0ea5e9', 0, 14.5, 4.95, 11.2, 3.0, 0);
  addSign('بندر شبانه', '#38bdf8', '#0ea5e9', 0, 14.5, -4.95, 11.2, 3.0, Math.PI);
  addSign('اسکله A', '#fb923c', '#f97316', 39.2, 6.2, 0, 6.4, 1.9, -Math.PI / 2);
  addSign('انبار B', '#38bdf8', '#0284c7', -26.35, 5.2, 0, 6.0, 1.8, Math.PI / 2);
  addSign('تونل', '#2dd4bf', '#14b8a6', -18.0, 4.5, 24.1, 3.8, 1.15, 0);
  addSign('تونل', '#2dd4bf', '#14b8a6', -18.0, 4.5, -24.1, 3.8, 1.15, Math.PI);
  addSign('گمرک شمال', '#60a5fa', '#2563eb', 0, 5.5, -33.1, 6.2, 1.75, 0);

  mergeStaticByMaterial(staticGroup, skipMerge, group);
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj !== dockFloor && obj !== seaMesh) {
      obj.receiveShadow = true;
      if (shadowCasterMats.has(obj.material as THREE.Material)) {
        obj.castShadow = !isSoftwareGl;
      }
    }
  });

  let animTime = 0;
  const update = (dt: number) => {
    animTime += dt;
    // Gentle moon shimmer across dark harbor water
    moonGlint.position.x = 92 + Math.sin(animTime * 0.55) * 3.5;
    glintMat.opacity = 0.65 + Math.sin(animTime * 1.4) * 0.14;
    // Slow aviation hazard beacon pulse on gantry cranes
    const pulse = (Math.sin(animTime * 3.2) * 0.5 + 0.5) > 0.45 ? 1.0 : 0.25;
    beaconMat.color.setRGB(pulse, pulse * 0.18, pulse * 0.14);
    for (let i = 0; i < beacons.length; i++) {
      beacons[i].scale.setScalar(0.85 + pulse * 0.4);
    }
  };

  const dispose = () => {
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh || obj instanceof THREE.Points) {
        obj.geometry?.dispose();
      }
    });
    ownedGeos.forEach((g) => g.dispose());
    ownedMats.forEach((m) => m.dispose());
    ownedTexs.forEach((t) => t.dispose());
  };

  return { group, update, dispose };
}
