import * as THREE from 'three';
import { ARSENAL, ArsenalItem } from './arsenal';
import { createFpsTextures, FpsTextures } from './textures';
import { isSharedFbxResource } from './gunSkinEffects';
import { buildWeaponRig, WeaponRig } from './weaponBuilder';
import { buildProceduralWeaponEnv } from './weaponParts';

const PREVIEW_WIDTH = 320;
const PREVIEW_HEIGHT = 180;

const previewImageCache = new Map<string, string>();
let cacheInitialized = false;

function disposeObject3D(root: THREE.Object3D): void {
  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj.geometry && !disposedGeos.has(obj.geometry) && !isSharedFbxResource(obj.geometry)) {
        disposedGeos.add(obj.geometry);
        obj.geometry.dispose();
      }
      const mat = obj.material;
      if (Array.isArray(mat)) {
        for (const m of mat) {
          if (m && !disposedMats.has(m) && !isSharedFbxResource(m)) {
            disposedMats.add(m);
            m.dispose();
          }
        }
      } else if (mat && !disposedMats.has(mat) && !isSharedFbxResource(mat)) {
        disposedMats.add(mat);
        mat.dispose();
      }
    }
  });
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
 * Uses a single reused WebGLRenderer + procedural studio reflection env map.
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

  const ambLight = new THREE.AmbientLight(0xffffff, 0.85);
  scene.add(ambLight);

  const hemiLight = new THREE.HemisphereLight(0xdaf0ff, 0x4c463d, 1.05);
  scene.add(hemiLight);

  const dirLight1 = new THREE.DirectionalLight(0xfff5dc, 2.15);
  dirLight1.position.set(3.6, 4.4, 3.8);
  scene.add(dirLight1);

  const dirLight2 = new THREE.DirectionalLight(0x7cc8ff, 1.25);
  dirLight2.position.set(-3.8, -0.5, 2.6);
  scene.add(dirLight2);

  const rimLight = new THREE.DirectionalLight(0xffdfb0, 1.15);
  rimLight.position.set(-1.5, 2.0, -3.5);
  scene.add(rimLight);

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

  // Broadside hero angle so barrel length & bevel highlights fill the 16:9 preview thumbnail
  pivot.rotation.set(0.08, -Math.PI * 0.44, 0.03);

  const rotBounds = computeWeaponBounds(pivot, rig.muzzleFlash);
  const size = new THREE.Vector3();
  rotBounds.getSize(size);

  const fovRad = (camera.fov * Math.PI) / 180;
  const aspect = camera.aspect || PREVIEW_WIDTH / PREVIEW_HEIGHT;
  const distV = (size.y / 2) / Math.tan(fovRad / 2);
  const distH = (size.x / 2) / (Math.tan(fovRad / 2) * aspect);
  const camDist = Math.max(distV, distH, 0.18) * 1.16 + size.z * 0.45;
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
  let envTex: THREE.Texture | null = null;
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
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.setSize(PREVIEW_WIDTH, PREVIEW_HEIGHT, false);

    const scene = new THREE.Scene();
    envTex = buildProceduralWeaponEnv(renderer);
    scene.environment = envTex;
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
    envTex?.dispose();
    textures?.dispose();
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
