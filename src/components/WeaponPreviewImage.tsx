import React, { useEffect, useState } from 'react';
import * as THREE from 'three';
import { ARSENAL_MAP } from '../game/arsenal';
import { CosmeticSaveState, getEquippedSkinForTarget, getKnifeDef } from '../game/cosmetics';
import { createFpsTextures, FpsTextures } from '../game/textures';
import { buildKnifeRig, buildWeaponRig, WeaponRig } from '../game/weaponBuilder';
import { getCachedGunFbx, hasWeaponFbxMapping, loadGunFbx, onAnyGunFbxLoaded } from '../game/gunFbxLoader';
import { isSharedFbxResource } from '../game/gunSkinEffects';
import { buildProceduralWeaponEnv } from '../game/weaponParts';
import { getCachedWeaponPreview } from '../game/weaponPreviewCache';

const THUMB_WIDTH = 384;
const THUMB_HEIGHT = 216;
const THUMB_FOV = 26;

const thumbnailCache = new Map<string, string>();

interface RenderJob {
  key: string;
  itemId: string;
  skin: ReturnType<typeof getEquippedSkinForTarget>;
  callbacks: Set<(url: string) => void>;
}

const pendingJobs = new Map<string, RenderJob>();
const jobQueue: RenderJob[] = [];
let queueScheduled = false;
let sharedRenderer: THREE.WebGLRenderer | null = null;
let sharedScene: THREE.Scene | null = null;
let sharedCamera: THREE.PerspectiveCamera | null = null;
let sharedTextures: FpsTextures | null = null;
let sharedEnvMap: THREE.Texture | null = null;
let sharedContextLost = false;
let sharedInitFailed = false;
let fbxListenerInstalled = false;
const thumbRefreshListeners = new Map<string, Set<() => void>>();

function ensureFbxThumbListener(): void {
  if (fbxListenerInstalled) return;
  fbxListenerInstalled = true;
  onAnyGunFbxLoaded((weaponId) => {
    const prefix = `${weaponId}:`;
    for (const k of Array.from(thumbnailCache.keys())) {
      if (k.startsWith(prefix)) {
        thumbnailCache.delete(k);
      }
    }
    const cbs = thumbRefreshListeners.get(weaponId);
    if (cbs) {
      cbs.forEach((cb) => cb());
    }
  });
}

function disposeRigResources(root: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  const texs = new Set<THREE.Texture>();

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Sprite) {
      if (obj instanceof THREE.Mesh && obj.geometry) {
        geos.add(obj.geometry);
      }
      const rawMat = obj.material;
      const matList = Array.isArray(rawMat) ? rawMat : rawMat ? [rawMat] : [];
      for (const m of matList) {
        mats.add(m);
        const rec = m as unknown as Record<string, unknown>;
        for (const prop of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap']) {
          const val = rec[prop];
          if (val instanceof THREE.Texture && val !== sharedEnvMap) {
            texs.add(val);
          }
        }
      }
    }
  });

  // Dispose only non-shared geometries/materials; keep shared FBX & skin caches alive
  for (const g of geos) {
    if (!isSharedFbxResource(g)) g.dispose();
  }
  for (const m of mats) {
    if (!isSharedFbxResource(m)) m.dispose();
  }
  const sharedSet = new Set<THREE.Texture>();
  if (sharedTextures) {
    for (const v of Object.values(sharedTextures as unknown as Record<string, unknown>)) {
      if (v instanceof THREE.Texture) sharedSet.add(v);
    }
  }
  for (const t of texs) {
    if (!sharedSet.has(t) && !isSharedFbxResource(t)) {
      // Only dispose procedural skin maps owned by the rig, not global FpsTextures
      if (t.userData?.ownedByRig) t.dispose();
    }
  }
}

function computeModelBounds(root: THREE.Object3D, muzzleObj?: THREE.Object3D | null): THREE.Box3 {
  const box = new THREE.Box3();
  root.updateMatrixWorld(true);
  const childBox = new THREE.Box3();
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.visible) return;
    let p: THREE.Object3D | null = obj;
    while (p) {
      if (!p.visible || p === muzzleObj) return;
      p = p.parent;
    }
    childBox.setFromObject(obj);
    if (!childBox.isEmpty()) box.union(childBox);
  });
  return box;
}

function ensureSharedThumbnailRenderer(): boolean {
  if (typeof document === 'undefined' || sharedInitFailed) return false;
  if (sharedRenderer && sharedScene && sharedCamera) return !sharedContextLost;

  try {
    const canvas = document.createElement('canvas');
    canvas.width = THUMB_WIDTH;
    canvas.height = THUMB_HEIGHT;

    const renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: 'low-power',
    });
    renderer.setSize(THUMB_WIDTH, THUMB_HEIGHT, false);
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;

    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      sharedContextLost = true;
    });
    canvas.addEventListener('webglcontextrestored', () => {
      sharedContextLost = false;
      try {
        sharedEnvMap?.dispose();
        sharedEnvMap = buildProceduralWeaponEnv(renderer);
        if (sharedScene) sharedScene.environment = sharedEnvMap;
      } catch {
        // ignore restore env failure
      }
      if (jobQueue.length > 0) scheduleQueue();
    });

    const scene = new THREE.Scene();
    sharedEnvMap = buildProceduralWeaponEnv(renderer);
    scene.environment = sharedEnvMap;

    const ambient = new THREE.AmbientLight(0xffffff, 1.35);
    const hemi = new THREE.HemisphereLight(0xdaf0ff, 0x5c5346, 0.9);
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.35);
    keyLight.position.set(3, 4, 5);
    const fillLight = new THREE.DirectionalLight(0xbfe0ff, 1.25);
    fillLight.position.set(-4, -2, 3);
    const rimLight = new THREE.DirectionalLight(0xfff3db, 1.55);
    rimLight.position.set(0, 5, -4);
    scene.add(ambient, hemi, keyLight, fillLight, rimLight);

    const camera = new THREE.PerspectiveCamera(THUMB_FOV, THUMB_WIDTH / THUMB_HEIGHT, 0.04, 50);

    sharedTextures = createFpsTextures(2);
    sharedRenderer = renderer;
    sharedScene = scene;
    sharedCamera = camera;
    return true;
  } catch {
    sharedInitFailed = true;
    return false;
  }
}

function renderSingleJob(job: RenderJob): string {
  if (!sharedRenderer || !sharedScene || !sharedCamera || sharedContextLost) return '';

  const item = ARSENAL_MAP[job.itemId];
  if (!item) return '';

  let rig: WeaponRig | null = null;
  const pivot = new THREE.Group();
  const holder = new THREE.Group();
  pivot.add(holder);
  sharedScene.add(pivot);

  try {
    if (item.subType === 'knife') {
      const knifeDef = getKnifeDef(job.itemId);
      rig = buildKnifeRig(knifeDef, sharedTextures, false, job.skin, null);
    } else {
      rig = buildWeaponRig(item, sharedTextures, false, job.skin, null);
    }

    if (!rig || !rig.root) return '';
    if (rig.handsGroup) rig.handsGroup.visible = false;
    if (rig.muzzleFlash) rig.muzzleFlash.visible = false;

    holder.add(rig.root);

    // Side-view hero orientation pointing cleanly along the frame
    pivot.rotation.set(0.04, -Math.PI / 2 + 0.08, 0.02);
    const rawBounds = computeModelBounds(holder, rig.muzzleFlash);
    if (rawBounds.isEmpty()) return '';

    const center = new THREE.Vector3();
    rawBounds.getCenter(center);
    holder.position.sub(center);

    const fitBox = computeModelBounds(pivot, rig.muzzleFlash);
    const size = new THREE.Vector3();
    fitBox.getSize(size);

    const aspect = THUMB_WIDTH / THUMB_HEIGHT;
    const fovRad = (THUMB_FOV * Math.PI) / 180;
    const fitHeightDist = size.y / 2 / Math.tan(fovRad / 2);
    const fitWidthDist = size.x / 2 / (Math.tan(fovRad / 2) * aspect);
    const targetDist = Math.max(fitHeightDist, fitWidthDist, 0.14) / 0.9 + size.z / 2;

    sharedCamera.position.set(0, 0, Math.max(targetDist, 0.25));
    sharedCamera.lookAt(0, 0, 0);
    sharedCamera.updateProjectionMatrix();

    sharedRenderer.setClearColor(0x000000, 0);
    sharedRenderer.clear();
    sharedRenderer.render(sharedScene, sharedCamera);
    return sharedRenderer.domElement.toDataURL('image/png');
  } catch {
    return '';
  } finally {
    sharedScene.remove(pivot);
    if (rig?.root) {
      holder.remove(rig.root);
      disposeRigResources(rig.root);
    }
  }
}

function processNextInQueue(): void {
  queueScheduled = false;
  if (jobQueue.length === 0) return;

  if (!ensureSharedThumbnailRenderer()) {
    if (sharedContextLost) return; // Will resume automatically on webglcontextrestored
    // Renderer permanently unavailable: clear queue safely
    while (jobQueue.length > 0) {
      const dropped = jobQueue.shift()!;
      pendingJobs.delete(dropped.key);
    }
    return;
  }

  const job = jobQueue.shift()!;
  pendingJobs.delete(job.key);

  if (thumbnailCache.has(job.key)) {
    const cached = thumbnailCache.get(job.key)!;
    job.callbacks.forEach((cb) => cb(cached));
  } else {
    const url = renderSingleJob(job);
    if (url) {
      thumbnailCache.set(job.key, url);
      job.callbacks.forEach((cb) => cb(url));
    } else if (sharedContextLost) {
      // Put back on front of queue so it renders once context restores
      jobQueue.unshift(job);
      pendingJobs.set(job.key, job);
      return;
    }
  }

  if (jobQueue.length > 0) {
    scheduleQueue();
  }
}

function scheduleQueue(): void {
  if (queueScheduled || sharedContextLost) return;
  queueScheduled = true;
  if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    window.requestAnimationFrame(() => processNextInQueue());
  } else {
    setTimeout(processNextInQueue, 16);
  }
}

function enqueueThumbnailJob(
  key: string,
  itemId: string,
  skin: ReturnType<typeof getEquippedSkinForTarget>,
  onDone: (url: string) => void,
): () => void {
  const existing = pendingJobs.get(key);
  if (existing) {
    existing.callbacks.add(onDone);
    return () => {
      existing.callbacks.delete(onDone);
    };
  }

  const job: RenderJob = {
    key,
    itemId,
    skin,
    callbacks: new Set([onDone]),
  };
  pendingJobs.set(key, job);
  jobQueue.push(job);
  scheduleQueue();

  return () => {
    job.callbacks.delete(onDone);
  };
}

interface WeaponPreviewProps {
  itemId: string;
  cosmetics?: Pick<CosmeticSaveState, 'ownedSkinIds' | 'equippedSkins' | 'equippedKnifeId'>;
  className?: string;
}

export function WeaponPreviewImage({
  itemId,
  cosmetics,
  className = 'w-full h-full object-contain',
}: WeaponPreviewProps) {
  const skin = cosmetics ? getEquippedSkinForTarget(itemId, cosmetics as CosmeticSaveState) : null;
  const key = `${itemId}:${skin?.id ?? 'default'}`;

  const [dataUrl, setDataUrl] = useState<string | null>(() => {
    if (thumbnailCache.has(key)) return thumbnailCache.get(key)!;
    if (!skin) return getCachedWeaponPreview(itemId);
    return null;
  });

  const [fbxTick, setFbxTick] = useState(0);

  useEffect(() => {
    ensureFbxThumbListener();
    let set = thumbRefreshListeners.get(itemId);
    if (!set) {
      set = new Set();
      thumbRefreshListeners.set(itemId, set);
    }
    const onRefresh = () => setFbxTick((n) => n + 1);
    set.add(onRefresh);
    return () => {
      set?.delete(onRefresh);
    };
  }, [itemId]);

  useEffect(() => {
    const fbxReady = Boolean(getCachedGunFbx(itemId));
    const needsFbx = hasWeaponFbxMapping(itemId) && !fbxReady;
    if (needsFbx) {
      void loadGunFbx(itemId);
    }

    if (thumbnailCache.has(key)) {
      setDataUrl(thumbnailCache.get(key)!);
      return;
    }
    if (!skin && !fbxReady) {
      const preloaded = getCachedWeaponPreview(itemId);
      if (preloaded) {
        thumbnailCache.set(key, preloaded);
        setDataUrl(preloaded);
        return;
      }
    }

    let cancelled = false;
    const cancelJob = enqueueThumbnailJob(key, itemId, skin, (url) => {
      if (!cancelled) setDataUrl(url);
    });

    return () => {
      cancelled = true;
      cancelJob();
    };
  }, [key, itemId, skin, fbxTick]);

  if (!dataUrl) {
    return <div className={`bg-slate-200/40 animate-pulse rounded-lg ${className}`} />;
  }

  return <img src={dataUrl} alt={itemId} className={className} draggable={false} />;
}
