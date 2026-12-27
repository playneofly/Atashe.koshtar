import * as THREE from 'three';
import { ARSENAL, ArsenalItem } from './arsenal';
import { createFpsTextures, FpsTextures } from './textures';
import { buildWeaponRig, WeaponRig } from './weaponBuilder';

const PREVIEW_WIDTH = 320;
const PREVIEW_HEIGHT = 180;

const previewImageCache = new Map<string, string>();
let cacheInitialized = false;

function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose();
      const mat = obj.material;
      if (Array.isArray(mat)) {
        for (const m of mat) m.dispose();
      } else if (mat) {
        mat.dispose();
      }
    }
  });
}

function disposeTextures(textures: FpsTextures): void {
  const values = Object.values(textures);
  for (const val of values) {
    if (val instanceof THREE.Texture) {
      val.dispose();
    }
  }
}

function computeWeaponBounds(root: THREE.Object3D, muzzleObj?: THREE.Object3D | null): THREE.Box3 {
  const box = new THREE.Box3();
  root.updateMatrixWorld(true);
  const childBox = new THREE.Box3();
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.visible) return;
    if (muzzleObj && (obj === muzzleObj || muzzleObj.children.includes(obj))) return;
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

/**
 * Renders an ArsenalItem offscreen once and returns a data URL.
 * Uses a single reused WebGLRenderer to avoid multiple contexts.
 */
export function generateWeaponPreviewDataUrl(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  textures: FpsTextures,
  item: ArsenalItem,
): string {
  while (scene.children.length > 0) {
    scene.remove(scene.children[0]);
  }

  const ambLight = new THREE.AmbientLight(0xffffff, 1.35);
  scene.add(ambLight);

  const dirLight1 = new THREE.DirectionalLight(0xfffaed, 1.8);
  dirLight1.position.set(4, 5, 4);
  scene.add(dirLight1);

  const dirLight2 = new THREE.DirectionalLight(0x81d4fa, 0.85);
  dirLight2.position.set(-4, -1, 3);
  scene.add(dirLight2);

  let rig: WeaponRig | null = null;
  const pivot = new THREE.Group();
  const holder = new THREE.Group();
  pivot.add(holder);
  scene.add(pivot);

  try {
    rig = buildWeaponRig(item, textures, false, null);
    if (rig.handsGroup) rig.handsGroup.visible = false;
    if (rig.muzzleFlash) rig.muzzleFlash.visible = false;
    holder.add(rig.root);
  } catch {
    return '';
  }

  const rawBounds = computeWeaponBounds(holder, rig.muzzleFlash);
  if (rawBounds.isEmpty()) {
    holder.remove(rig.root);
    disposeObject3D(rig.root);
    return '';
  }

  const center = new THREE.Vector3();
  rawBounds.getCenter(center);
  holder.position.sub(center);

  // Broadside hero angle so barrel length fills the 16:9 preview thumbnail
  pivot.rotation.set(0.08, -Math.PI * 0.44, 0.03);

  const rotBounds = computeWeaponBounds(pivot, rig.muzzleFlash);
  const size = new THREE.Vector3();
  rotBounds.getSize(size);

  const fovRad = (camera.fov * Math.PI) / 180;
  const aspect = camera.aspect || PREVIEW_WIDTH / PREVIEW_HEIGHT;
  const distV = (size.y / 2) / Math.tan(fovRad / 2);
  const distH = (size.x / 2) / (Math.tan(fovRad / 2) * aspect);
  const camDist = Math.max(distV, distH, 0.18) * 1.18 + size.z * 0.45;
  camera.position.set(0, 0.01, camDist);
  camera.lookAt(0, 0, 0);

  renderer.render(scene, camera);
  const dataUrl = renderer.domElement.toDataURL('image/png');

  holder.remove(rig.root);
  disposeObject3D(rig.root);
  return dataUrl;
}

/**
 * Pre-warms and caches preview images for all arsenal items once during startup.
 */
export function preloadAllArsenalPreviews(): void {
  if (cacheInitialized || typeof document === 'undefined') return;
  cacheInitialized = true;

  let renderer: THREE.WebGLRenderer | null = null;
  let textures: FpsTextures | null = null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = PREVIEW_WIDTH;
    canvas.height = PREVIEW_HEIGHT;

    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: 'low-power',
    });
    renderer.setSize(PREVIEW_WIDTH, PREVIEW_HEIGHT, false);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, PREVIEW_WIDTH / PREVIEW_HEIGHT, 0.05, 50);

    textures = createFpsTextures(4);

    for (const item of ARSENAL) {
      if (previewImageCache.has(item.id)) continue;
      const url = generateWeaponPreviewDataUrl(renderer, scene, camera, textures, item);
      if (url) {
        previewImageCache.set(item.id, url);
      }
    }
  } catch (err) {
    console.warn('Offscreen weapon preview generation fallback:', err);
  } finally {
    if (textures) disposeTextures(textures);
    if (renderer) {
      renderer.dispose();
      renderer.forceContextLoss?.();
    }
  }
}

export function isPreviewsPreloaded(): boolean {
  return cacheInitialized;
}

/**
 * Retrieves a pre-cached data URL for a weapon item.
 */
export function getCachedWeaponPreview(itemId: string): string | null {
  return previewImageCache.get(itemId) ?? null;
}
