import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import type { BotAnimInput } from './characterAnim';

export type CharacterModelKind = 'swat' | 'punk';

const MODEL_PATHS: Record<CharacterModelKind, string> = {
  swat: '/models/characters/Swat.gltf',
  punk: '/models/characters/Punk.gltf',
};

/** Calibrated heights so boots rest at y=0 and head hitbox stays ~1.52m (total ~1.82m body). */
const TARGET_MODEL_SCALE: Record<CharacterModelKind, number> = {
  swat: 0.985,
  punk: 0.96, // Punk has tall mohawk hair; head bone lines up identically with Swat
};

/** Exact GLTF node names expected on both Swat.gltf and Punk.gltf (before GLTFLoader strips dots). */
export const REQUIRED_CHARACTER_BONES = {
  head: 'Head',
  neck: 'Neck',
  chest: 'Chest',
  torso: 'Torso',
  hips: 'Hips',
  shoulderL: 'Shoulder.L',
  shoulderR: 'Shoulder.R',
  upperArmL: 'UpperArm.L',
  upperArmR: 'UpperArm.R',
  lowerArmL: 'LowerArm.L',
  lowerArmR: 'LowerArm.R',
  wristR: 'Wrist.R',
  wristL: 'Wrist.L',
  upperLegL: 'UpperLeg.L',
  upperLegR: 'UpperLeg.R',
  lowerLegL: 'LowerLeg.L',
  lowerLegR: 'LowerLeg.R',
  footL: 'Foot.L',
  footR: 'Foot.R',
} as const;

export interface CachedCharacterGltf {
  kind: CharacterModelKind;
  gltf: GLTF;
  scale: number;
  footOffsetY: number;
  clipMap: Map<string, THREE.AnimationClip>;
}

export interface CharacterBoneRefs {
  head: THREE.Object3D | null;
  neck: THREE.Object3D | null;
  chest: THREE.Object3D | null;
  torso: THREE.Object3D | null;
  hips: THREE.Object3D | null;
  shoulderL: THREE.Object3D | null;
  shoulderR: THREE.Object3D | null;
  upperArmL: THREE.Object3D | null;
  upperArmR: THREE.Object3D | null;
  lowerArmL: THREE.Object3D | null;
  lowerArmR: THREE.Object3D | null;
  wristR: THREE.Object3D | null;
  wristL: THREE.Object3D | null;
  upperLegL: THREE.Object3D | null;
  upperLegR: THREE.Object3D | null;
  lowerLegL: THREE.Object3D | null;
  lowerLegR: THREE.Object3D | null;
  footL: THREE.Object3D | null;
  footR: THREE.Object3D | null;
}

export interface ClonedCharacterInstance {
  kind: CharacterModelKind;
  wrapper: THREE.Group;
  modelRoot: THREE.Object3D;
  bones: CharacterBoneRefs;
  meshes: THREE.SkinnedMesh[];
  weaponAnchor: THREE.Group;
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
  applyAnim: (input: BotAnimInput) => void;
  setFlash: (on: boolean) => void;
  dispose: () => void;
}

const loader = new GLTFLoader();
const cache = new Map<CharacterModelKind, CachedCharacterGltf>();
const inflight = new Map<CharacterModelKind, Promise<CachedCharacterGltf | null>>();
const failedLoads = new Set<CharacterModelKind>();
const listeners = new Set<(kind: CharacterModelKind) => void>();

export function isCharacterGltfLoadFailed(kind: CharacterModelKind): boolean {
  return failedLoads.has(kind);
}

export function onAnyCharacterGltfLoaded(cb: (kind: CharacterModelKind) => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function tagSharedResources(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj.geometry) {
        obj.geometry.userData = { ...(obj.geometry.userData || {}), sharedGltf: true };
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m) continue;
        m.userData = { ...(m.userData || {}), sharedGltf: true };
        const std = m as THREE.MeshStandardMaterial;
        if (std.map) std.map.userData = { ...(std.map.userData || {}), sharedGltf: true };
        if (std.normalMap) std.normalMap.userData = { ...(std.normalMap.userData || {}), sharedGltf: true };
        if (std.roughnessMap) std.roughnessMap.userData = { ...(std.roughnessMap.userData || {}), sharedGltf: true };
        if (std.metalnessMap) std.metalnessMap.userData = { ...(std.metalnessMap.userData || {}), sharedGltf: true };
        if (std.emissiveMap) std.emissiveMap.userData = { ...(std.emissiveMap.userData || {}), sharedGltf: true };
      }
    }
  });
}

export function getCachedCharacterGltf(kind: CharacterModelKind): CachedCharacterGltf | null {
  return cache.get(kind) ?? null;
}

export function loadCharacterGltf(kind: CharacterModelKind): Promise<CachedCharacterGltf | null> {
  const hit = cache.get(kind);
  if (hit) return Promise.resolve(hit);
  const existing = inflight.get(kind);
  if (existing) return existing;

  const p = new Promise<CachedCharacterGltf | null>((resolve) => {
    loader.load(
      MODEL_PATHS[kind],
      (gltf) => {
        try {
          tagSharedResources(gltf.scene);
          // Hide built-in pistol mesh on Swat so only our equipped weapon appears
          gltf.scene.traverse((obj) => {
            if (obj.name === 'Pistol' || obj.name.toLowerCase().includes('pistol')) {
              obj.visible = false;
            }
          });
          gltf.scene.updateMatrixWorld(true);
          const clipMap = new Map<string, THREE.AnimationClip>();
          for (const clip of gltf.animations) {
            clipMap.set(clip.name, clip);
          }
          const entry: CachedCharacterGltf = {
            kind,
            gltf,
            scale: TARGET_MODEL_SCALE[kind],
            footOffsetY: 0,
            clipMap,
          };
          cache.set(kind, entry);
          inflight.delete(kind);
          listeners.forEach((fn) => {
            try {
              fn(kind);
            } catch {
              // ignore listener errors
            }
          });
          resolve(entry);
        } catch (err) {
          console.error(`Character GLTF init failed (${kind}):`, err);
          failedLoads.add(kind);
          inflight.delete(kind);
          resolve(null);
        }
      },
      undefined,
      (err) => {
        console.error(`Character GLTF load failed (${kind}):`, err);
        failedLoads.add(kind);
        inflight.delete(kind);
        resolve(null);
      },
    );
  });

  inflight.set(kind, p);
  return p;
}

export function prefetchCharacters(): void {
  void loadCharacterGltf('swat');
  void loadCharacterGltf('punk');
}

/**
 * Awaits both Swat and Punk character GLTFs up to `timeoutMs` so a match starts
 * with real attacker/defender rigs ready without ever hanging if offline.
 */
export async function preloadBothCharacters(timeoutMs = 2500): Promise<void> {
  const both = Promise.all([loadCharacterGltf('swat'), loadCharacterGltf('punk')]).then(() => undefined);
  let timer: ReturnType<typeof setTimeout> | null = null;
  const cap = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, Math.max(100, timeoutMs));
  });
  await Promise.race([both, cap]);
  if (timer) clearTimeout(timer);
}

/**
 * Resolves a GLTF bone by raw name or THREE.PropertyBinding.sanitizeNodeName
 * because THREE.GLTFLoader strips dots from node names (e.g. Wrist.R -> WristR).
 */
export function findCharacterBone(root: THREE.Object3D, name: string): THREE.Object3D | null {
  const sanitized = THREE.PropertyBinding.sanitizeNodeName(name);
  return root.getObjectByName(sanitized) ?? root.getObjectByName(name) ?? null;
}

export function collectCharacterBoneRefs(root: THREE.Object3D): CharacterBoneRefs {
  return {
    head: findCharacterBone(root, REQUIRED_CHARACTER_BONES.head),
    neck: findCharacterBone(root, REQUIRED_CHARACTER_BONES.neck),
    chest: findCharacterBone(root, REQUIRED_CHARACTER_BONES.chest),
    torso: findCharacterBone(root, REQUIRED_CHARACTER_BONES.torso),
    hips: findCharacterBone(root, REQUIRED_CHARACTER_BONES.hips),
    shoulderL: findCharacterBone(root, REQUIRED_CHARACTER_BONES.shoulderL),
    shoulderR: findCharacterBone(root, REQUIRED_CHARACTER_BONES.shoulderR),
    upperArmL: findCharacterBone(root, REQUIRED_CHARACTER_BONES.upperArmL),
    upperArmR: findCharacterBone(root, REQUIRED_CHARACTER_BONES.upperArmR),
    lowerArmL: findCharacterBone(root, REQUIRED_CHARACTER_BONES.lowerArmL),
    lowerArmR: findCharacterBone(root, REQUIRED_CHARACTER_BONES.lowerArmR),
    wristR: findCharacterBone(root, REQUIRED_CHARACTER_BONES.wristR),
    wristL: findCharacterBone(root, REQUIRED_CHARACTER_BONES.wristL),
    upperLegL: findCharacterBone(root, REQUIRED_CHARACTER_BONES.upperLegL),
    upperLegR: findCharacterBone(root, REQUIRED_CHARACTER_BONES.upperLegR),
    lowerLegL: findCharacterBone(root, REQUIRED_CHARACTER_BONES.lowerLegL),
    lowerLegR: findCharacterBone(root, REQUIRED_CHARACTER_BONES.lowerLegR),
    footL: findCharacterBone(root, REQUIRED_CHARACTER_BONES.footL),
    footR: findCharacterBone(root, REQUIRED_CHARACTER_BONES.footR),
  };
}

const _wristWorldQ = new THREE.Quaternion();
const _desiredWorldQ = new THREE.Quaternion();
const _localAlignQ = new THREE.Quaternion();
const _eulerPiY = new THREE.Euler(0, Math.PI, 0);
const _wristWorldPos = new THREE.Vector3();

/**
 * Clones a cached GLTF character using SkeletonUtils so skeletons stay independent,
 * wires up the AnimationMixer with all built-in locomotion/combat clips, and attaches
 * a calibrated weapon anchor to Wrist.R oriented cleanly along the character's forward aim.
 */
export function instantiateCharacterGltf(cached: CachedCharacterGltf): ClonedCharacterInstance {
  const modelRoot = SkeletonUtils.clone(cached.gltf.scene);
  const wrapper = new THREE.Group();
  wrapper.name = `gltf_char_${cached.kind}`;

  // GLTF models face +Z; game characters face -Z. Rotate inside wrapper so bodyPivot.rotation.y aligns!
  modelRoot.rotation.set(0, Math.PI, 0);
  modelRoot.scale.setScalar(cached.scale);
  modelRoot.position.set(0, cached.footOffsetY, 0);
  wrapper.add(modelRoot);

  const meshes: THREE.SkinnedMesh[] = [];
  const origEmissive = new Map<THREE.Material, { color: number; intensity: number }>();

  modelRoot.traverse((obj) => {
    if (obj.name === 'Pistol' || obj.name.toLowerCase().includes('pistol')) {
      obj.visible = false;
      return;
    }
    if (obj instanceof THREE.SkinnedMesh || obj instanceof THREE.Mesh) {
      obj.castShadow = false;
      obj.receiveShadow = false;
      obj.frustumCulled = false;
      if (obj.geometry) {
        obj.geometry.userData = { ...(obj.geometry.userData || {}), sharedGltf: true };
      }
      if (obj instanceof THREE.SkinnedMesh) {
        meshes.push(obj);
      }
      // Clone material per instance so skins, team tints & hit-flashes never mutate the global template
      if (Array.isArray(obj.material)) {
        obj.material = obj.material.map((m) => {
          const cloned = m.clone();
          cloned.userData = { ...(cloned.userData || {}), sharedGltf: false };
          const std = cloned as THREE.MeshStandardMaterial;
          if (std.emissive) {
            origEmissive.set(cloned, {
              color: std.emissive.getHex(),
              intensity: std.emissiveIntensity ?? 0,
            });
          }
          return cloned;
        });
      } else if (obj.material) {
        const cloned = obj.material.clone();
        cloned.userData = { ...(cloned.userData || {}), sharedGltf: false };
        const std = cloned as THREE.MeshStandardMaterial;
        if (std.emissive) {
          origEmissive.set(cloned, {
            color: std.emissive.getHex(),
            intensity: std.emissiveIntensity ?? 0,
          });
        }
        obj.material = cloned;
      }
    }
  });

  const bones = collectCharacterBoneRefs(modelRoot);

  // Animation setup
  const mixer = new THREE.AnimationMixer(modelRoot);
  const actions = new Map<string, THREE.AnimationAction>();
  const clipNames = [
    'Idle_Gun_Pointing',
    'Idle_Gun',
    'Idle',
    'Run',
    'Run_Back',
    'Run_Left',
    'Run_Right',
    'Run_Shoot',
    'Gun_Shoot',
    'HitRecieve',
    'Death',
  ];
  for (const name of clipNames) {
    const clip = cached.clipMap.get(name);
    if (!clip) continue;
    const action = mixer.clipAction(clip);
    if (name === 'Death') {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    } else if (name === 'HitRecieve') {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = false;
    } else {
      action.setLoop(THREE.LoopRepeat, Infinity);
    }
    actions.set(name, action);
  }

  // Prefer Idle_Gun_Pointing so the right arm is raised straight forward at chest height
  const idleClipName = actions.has('Idle_Gun_Pointing')
    ? 'Idle_Gun_Pointing'
    : actions.has('Idle_Gun')
      ? 'Idle_Gun'
      : actions.has('Idle')
        ? 'Idle'
        : '';
  let currentLocoName = idleClipName;
  const initialAction = currentLocoName ? actions.get(currentLocoName) ?? null : null;
  if (initialAction) {
    initialAction.reset();
    initialAction.enabled = true;
    initialAction.setEffectiveWeight(1);
    initialAction.play();
    mixer.update(0.001);
  }
  wrapper.updateMatrixWorld(true);

  // Calibrate weapon anchor on WristR so barrel points straight along game -Z in Idle_Gun_Pointing
  const weaponAnchor = new THREE.Group();
  weaponAnchor.name = 'gltf_weapon_anchor';
  if (bones.wristR) {
    bones.wristR.getWorldQuaternion(_wristWorldQ);
    bones.wristR.getWorldPosition(_wristWorldPos);
    const invScale = 1 / Math.max(0.01, cached.scale);
    // Desired world orientation for our weapon rig (barrel along -Z, up along +Y)
    _desiredWorldQ.identity();
    // Solve localAlignQ = inv(wristWorldQ) * desiredWorldQ
    _localAlignQ.copy(_wristWorldQ).invert().multiply(_desiredWorldQ);
    weaponAnchor.quaternion.copy(_localAlignQ);
    // Seat the weapon pistol grip right inside the closed right palm (world offset converted to WristR local)
    const palmOffsetWorld = new THREE.Vector3(0, -0.025, -0.045);
    palmOffsetWorld.applyQuaternion(_localAlignQ).multiplyScalar(invScale);
    weaponAnchor.position.copy(palmOffsetWorld);
    // Scale compensation so weapon size stays identical to 1.0x world units
    weaponAnchor.scale.setScalar(invScale);
    bones.wristR.add(weaponAnchor);
  } else {
    weaponAnchor.position.set(0.16, 1.32, -0.49);
    weaponAnchor.quaternion.setFromEuler(_eulerPiY);
    wrapper.add(weaponAnchor);
  }

  let lastTime = -1;
  let lastDead = false;
  let lastHitActive = false;
  let flashOn = false;
  const deathAction: THREE.AnimationAction | null = actions.get('Death') ?? null;
  const hitAction: THREE.AnimationAction | null = actions.get('HitRecieve') ?? null;
  const shootAction: THREE.AnimationAction | null = actions.get('Gun_Shoot') ?? null;
  let lastShooting = false;
  let shootLatchTimer = 0;

  const crossFadeTo = (nextName: string, fadeSec = 0.22) => {
    if (!nextName || nextName === currentLocoName) return;
    const nextAction = actions.get(nextName);
    if (!nextAction) return;
    const prevAction = currentLocoName ? actions.get(currentLocoName) : null;
    nextAction.reset();
    nextAction.setEffectiveWeight(1);
    nextAction.enabled = true;
    nextAction.play();
    if (prevAction && prevAction !== nextAction) {
      prevAction.crossFadeTo(nextAction, fadeSec, false);
    }
    currentLocoName = nextName;
  };

  const applyAnim = (input: BotAnimInput) => {
    const dt =
      typeof input.dt === 'number' && Number.isFinite(input.dt)
        ? Math.min(0.08, Math.max(0, input.dt))
        : lastTime >= 0
          ? Math.min(0.08, Math.max(0, input.time - lastTime))
          : 0.016;
    lastTime = input.time;

    if (input.dead) {
      if (!lastDead && deathAction) {
        // Stop any active loco/hit/shoot actions cleanly so Death owns the rig
        actions.forEach((act, key) => {
          if (key !== 'Death') act.stop();
        });
        deathAction.reset();
        deathAction.enabled = true;
        deathAction.setEffectiveWeight(1);
        deathAction.play();
        currentLocoName = 'Death';
      }
      lastDead = true;
      shootLatchTimer = 0;
      if (deathAction) {
        const dur = deathAction.getClip().duration;
        deathAction.time = Math.min(dur - 0.001, Math.max(0, input.deathProgress * dur));
        mixer.update(0);
      } else {
        mixer.update(dt);
      }
      return;
    }

    if (lastDead) {
      lastDead = false;
      deathAction?.stop();
      lastHitActive = false;
      lastShooting = false;
      shootLatchTimer = 0;
      currentLocoName = '';
      crossFadeTo(idleClipName || 'Idle', 0.05);
    }

    // Latch shooting briefly so Gun_Shoot / Run_Shoot stay visible beyond the 60ms muzzle flash
    if (input.shooting) {
      shootLatchTimer = 0.26;
    } else if (shootLatchTimer > 0) {
      shootLatchTimer = Math.max(0, shootLatchTimer - dt);
    }
    const isMoving = input.horizSpeed > 0.35;
    const isShooting = Boolean(input.shooting) || shootLatchTimer > 0;
    let desired = idleClipName || 'Idle_Gun';

    if (isMoving) {
      const absFwd = Math.abs(input.forwardRatio);
      const absStrafe = Math.abs(input.strafeRatio);
      if (isShooting && actions.has('Run_Shoot')) {
        desired = 'Run_Shoot';
      } else if (absStrafe > absFwd + 0.18) {
        desired = input.strafeRatio >= 0 ? 'Run_Right' : 'Run_Left';
      } else if (input.forwardRatio < -0.25) {
        desired = 'Run_Back';
      } else {
        desired = 'Run';
      }
    } else if (isShooting && actions.has('Gun_Shoot')) {
      desired = 'Gun_Shoot';
    } else {
      desired = idleClipName || 'Idle_Gun';
    }

    if (!actions.has(desired)) {
      desired = idleClipName || 'Idle';
    }

    crossFadeTo(desired, isMoving ? 0.13 : 0.16);

    // Sync run playback rate roughly to ground speed so feet stay grounded
    const activeAct = actions.get(currentLocoName);
    if (activeAct && isMoving) {
      activeAct.timeScale = Math.min(1.45, Math.max(0.72, input.horizSpeed / 4.8));
    } else if (activeAct) {
      activeAct.timeScale = 1.0;
    }

    // Overlay one-shot HitRecieve flinch
    const hitNow = input.hitReact > 0.2;
    if (hitNow && !lastHitActive && hitAction) {
      hitAction.reset();
      hitAction.enabled = true;
      hitAction.setEffectiveWeight(0.85);
      hitAction.play();
    }
    lastHitActive = hitNow;

    // Subtle Gun_Shoot kick when moving & shooting simultaneously
    if (isShooting && isMoving && !lastShooting && shootAction && currentLocoName !== 'Run_Shoot') {
      shootAction.reset();
      shootAction.enabled = true;
      shootAction.setEffectiveWeight(0.6);
      shootAction.play();
    }
    lastShooting = Boolean(input.shooting);

    // Slight crouch drop keeping feet near ground
    modelRoot.position.y = cached.footOffsetY - (input.crouching ? 0.22 : 0);

    mixer.update(dt);

    // Subtle aim pitch on upper spine/head so characters look up/down accurately
    if (Math.abs(input.aimPitch) > 0.015) {
      const p = THREE.MathUtils.clamp(input.aimPitch, -0.55, 0.55);
      if (bones.chest) bones.chest.rotation.x += p * 0.22;
      if (bones.head) bones.head.rotation.x += p * 0.28;
    }
  };

  const setFlash = (on: boolean) => {
    if (flashOn === on) return;
    flashOn = on;
    for (const mesh of meshes) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        const std = m as THREE.MeshStandardMaterial;
        if (!std.emissive) continue;
        if (on) {
          std.emissive.setHex(0xffffff);
          std.emissiveIntensity = 0.65;
        } else {
          const orig = origEmissive.get(m);
          if (orig) {
            std.emissive.setHex(orig.color);
            std.emissiveIntensity = orig.intensity;
          } else {
            std.emissive.setHex(0x000000);
            std.emissiveIntensity = 0;
          }
        }
      }
    }
  };

  const dispose = () => {
    mixer.stopAllAction();
    mixer.uncacheRoot(modelRoot);
    for (const mesh of meshes) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (!m.userData?.sharedGltf) m.dispose();
      }
    }
  };

  return {
    kind: cached.kind,
    wrapper,
    modelRoot,
    bones,
    meshes,
    weaponAnchor,
    mixer,
    actions,
    applyAnim,
    setFlash,
    dispose,
  };
}
