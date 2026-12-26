import * as THREE from 'three';
import { FpsTextures } from './textures';

export const INK_COLOR = 0x1a1820;

export interface BotRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headGroup: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  armR: THREE.Group;
  gunFlash: THREE.Sprite;
  flashMeshes: THREE.Mesh[];
  hpBarBg: THREE.Mesh;
  hpBarFill: THREE.Mesh;
  shadow: THREE.Mesh;
  shieldDome: THREE.Mesh;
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
    thickness = 0.025,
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

  public createBotRig(bodyColor: number, trimColor: number): BotRig {
    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    root.add(bodyPivot);
    const flashMeshes: THREE.Mesh[] = [];

    const suitMat = this.toon(bodyColor).clone();
    const trimMat = this.toon(trimColor).clone();
    const skinMat = this.toon(0xffcfa3).clone();
    const bootMat = this.toon(0x2d3436).clone();
    const visorMat = this.toon(0x4ef2ff, undefined, 0x00e5ff, 0.45).clone();

    // Torso & armor plate
    const torso = this.addOutlined(bodyPivot, new THREE.BoxGeometry(0.62, 0.68, 0.4), suitMat, 0.036);
    torso.position.y = 0.96;
    flashMeshes.push(torso);

    const vest = this.addOutlined(bodyPivot, new THREE.BoxGeometry(0.66, 0.36, 0.44), trimMat, 0.025);
    vest.position.y = 1.06;
    flashMeshes.push(vest);

    const pack = this.addOutlined(bodyPivot, new THREE.BoxGeometry(0.4, 0.46, 0.24), bootMat, 0.025);
    pack.position.set(0, 0.98, 0.28);

    // Shoulder pads
    [-0.39, 0.39].forEach((sx) => {
      const pad = this.addOutlined(bodyPivot, new THREE.BoxGeometry(0.22, 0.22, 0.34), trimMat, 0.025);
      pad.position.set(sx, 1.2, 0);
      flashMeshes.push(pad);
    });

    // Head group (matches BOT_HEAD_CENTER_Y = 1.52!)
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.52, 0);
    bodyPivot.add(headGroup);

    const skull = this.addOutlined(headGroup, new THREE.BoxGeometry(0.48, 0.46, 0.44), skinMat, 0.034);
    flashMeshes.push(skull);

    const helm = this.addOutlined(headGroup, new THREE.BoxGeometry(0.54, 0.26, 0.5), suitMat, 0.034);
    helm.position.set(0, 0.16, 0.01);
    flashMeshes.push(helm);

    // Visor faces -Z (forward direction when yaw=0)
    const visor = this.addOutlined(headGroup, new THREE.BoxGeometry(0.42, 0.14, 0.14), visorMat, 0.02);
    visor.position.set(0, 0.04, -0.22);

    // Legs
    const legL = new THREE.Group();
    legL.position.set(-0.15, 0.62, 0);
    const legR = new THREE.Group();
    legR.position.set(0.15, 0.62, 0);
    bodyPivot.add(legL, legR);
    const shinGeo = new THREE.BoxGeometry(0.24, 0.44, 0.24);
    const bootGeo = new THREE.BoxGeometry(0.26, 0.2, 0.32);
    const lS = this.addOutlined(legL, shinGeo, suitMat, 0.026);
    lS.position.y = -0.22;
    const lB = this.addOutlined(legL, bootGeo, bootMat, 0.024);
    lB.position.set(0, -0.52, -0.04);
    const rS = this.addOutlined(legR, shinGeo, suitMat, 0.026);
    rS.position.y = -0.22;
    const rB = this.addOutlined(legR, bootGeo, bootMat, 0.024);
    rB.position.set(0, -0.52, -0.04);

    // Weapon arm facing -Z
    const armR = new THREE.Group();
    armR.position.set(0.36, 1.06, -0.08);
    bodyPivot.add(armR);
    const armMesh = this.addOutlined(armR, new THREE.BoxGeometry(0.18, 0.18, 0.44), suitMat, 0.024);
    armMesh.position.set(0, 0, -0.18);
    const gunGroup = new THREE.Group();
    gunGroup.position.set(-0.04, 0.02, -0.44);
    this.addOutlined(gunGroup, new THREE.BoxGeometry(0.11, 0.14, 0.56), bootMat, 0.02);
    const bBarrel = this.addOutlined(gunGroup, new THREE.CylinderGeometry(0.032, 0.036, 0.34, 6), bootMat, 0.016);
    bBarrel.rotation.x = Math.PI / 2;
    bBarrel.position.set(0, 0.03, -0.38);
    const bMag = this.addOutlined(gunGroup, new THREE.BoxGeometry(0.06, 0.18, 0.09), trimMat, 0.014);
    bMag.position.set(0, -0.11, -0.08);
    bMag.rotation.x = 0.2;
    armR.add(gunGroup);

    const flashMat = new THREE.SpriteMaterial({
      map: this.textures.muzzleFlashTex,
      transparent: true,
      depthWrite: false,
    });
    const gunFlash = new THREE.Sprite(flashMat);
    gunFlash.position.set(-0.04, 0.04, -1.04);
    gunFlash.scale.set(0.7, 0.7, 1);
    gunFlash.visible = false;
    armR.add(gunFlash);

    // Spawn shield bubble
    const shieldDome = new THREE.Mesh(
      new THREE.SphereGeometry(1.12, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0x4fc3f7, transparent: true, opacity: 0.28, wireframe: true }),
    );
    shieldDome.position.y = 0.95;
    shieldDome.visible = false;
    root.add(shieldDome);

    // Compact billboard HP bar shown when bot is damaged
    const hpBarBg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.06, 0.16),
      new THREE.MeshBasicMaterial({ color: INK_COLOR, side: THREE.DoubleSide }),
    );
    hpBarBg.position.set(0, 2.22, 0);
    const hpBarFill = new THREE.Mesh(
      new THREE.PlaneGeometry(0.98, 0.095),
      new THREE.MeshBasicMaterial({ color: 0xff4757, side: THREE.DoubleSide }),
    );
    hpBarFill.position.set(0, 0, 0.01);
    hpBarBg.add(hpBarFill);
    hpBarBg.visible = false;
    root.add(hpBarBg);

    // Contact shadow disc
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.2), this.shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.025;
    root.add(shadow);

    return {
      root,
      bodyPivot,
      headGroup,
      legL,
      legR,
      armR,
      gunFlash,
      flashMeshes,
      hpBarBg,
      hpBarFill,
      shadow,
      shieldDome,
    };
  }
}
