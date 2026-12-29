import * as THREE from 'three';
import { ArenaMapData, QualityLevel } from './types';

export interface QualityProfileInput {
  isSoftwareGl: boolean;
  isCompactDevice: boolean;
  devicePixelRatio: number;
  maxTextureSize: number;
}

export interface QualityRenderProfile {
  requestedLevel: QualityLevel;
  effectiveLevel: QualityLevel;
  pixelRatio: number;
  shadowsEnabled: boolean;
  shadowMapSize: 0 | 512 | 1024 | 1536 | 2048;
  botLodDistance: number;
  particleMultiplier: number;
  enableShellCasings: boolean;
  enableTitleParticles: boolean;
  enableExtraKillRings: boolean;
  allowDesktopPostProcess: boolean;
}

export interface ShadowFrustumBounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
  near: number;
  far: number;
}

export const TITLE_SHADOW_FRUSTUM: ShadowFrustumBounds = {
  left: -6,
  right: 6,
  top: 6,
  bottom: -6,
  near: 1,
  far: 28,
};

export function computeQualityProfile(
  quality: QualityLevel,
  input: QualityProfileInput,
): QualityRenderProfile {
  const safeDpr =
    Number.isFinite(input.devicePixelRatio) && input.devicePixelRatio > 0
      ? input.devicePixelRatio
      : 1;
  const safeMaxTex =
    Number.isFinite(input.maxTextureSize) && input.maxTextureSize > 0
      ? input.maxTextureSize
      : 1024;

  if (input.isSoftwareGl || quality === 'low') {
    return {
      requestedLevel: quality,
      effectiveLevel: 'low',
      pixelRatio: 1,
      shadowsEnabled: false,
      shadowMapSize: 0,
      botLodDistance: 14,
      particleMultiplier: 0.45,
      enableShellCasings: false,
      enableTitleParticles: false,
      enableExtraKillRings: false,
      allowDesktopPostProcess: false,
    };
  }

  if (quality === 'medium') {
    const shadowMapSize: 512 | 1024 = safeMaxTex >= 1024 ? 1024 : 512;
    return {
      requestedLevel: quality,
      effectiveLevel: 'medium',
      pixelRatio: Math.min(safeDpr, 1.5),
      shadowsEnabled: true,
      shadowMapSize,
      botLodDistance: 22,
      particleMultiplier: 0.8,
      enableShellCasings: true,
      enableTitleParticles: true,
      enableExtraKillRings: true,
      allowDesktopPostProcess: false,
    };
  }

  const shadowMapSize: 512 | 1024 | 1536 | 2048 =
    safeMaxTex >= 2048
      ? input.isCompactDevice
        ? 1536
        : 2048
      : safeMaxTex >= 1024
        ? 1024
        : 512;

  return {
    requestedLevel: quality,
    effectiveLevel: 'high',
    pixelRatio: input.isCompactDevice ? Math.min(safeDpr, 1.75) : Math.min(safeDpr, 2),
    shadowsEnabled: true,
    shadowMapSize,
    botLodDistance: 34,
    particleMultiplier: 1.0,
    enableShellCasings: true,
    enableTitleParticles: true,
    enableExtraKillRings: true,
    allowDesktopPostProcess: !input.isCompactDevice,
  };
}

const _lightCamPos = new THREE.Vector3();
const _lightTarget = new THREE.Vector3(0, 0, 0);
const _lightUp = new THREE.Vector3(0, 1, 0);
const _lightWorld = new THREE.Matrix4();
const _lightView = new THREE.Matrix4();
const _corner = new THREE.Vector3();

/**
 * Computes a tight orthographic DirectionalLight shadow frustum in light view space
 * so every corner and solid of the arena map (including large maps like nightport)
 * falls cleanly inside [left, right, top, bottom, near, far] without wasted texels.
 */
export function computeMapShadowFrustum(
  mapData: ArenaMapData,
  lightPos: { x: number; y: number; z: number },
): ShadowFrustumBounds {
  const S = Math.max(12, mapData.halfSize);
  let minX = -S;
  let maxX = S;
  let minZ = -S;
  let maxZ = S;
  let minY = -1.0;
  let maxY = 8.0;

  for (const s of mapData.solids) {
    if (s.minX < minX) minX = s.minX;
    if (s.maxX > maxX) maxX = s.maxX;
    if (s.minZ < minZ) minZ = s.minZ;
    if (s.maxZ > maxZ) maxZ = s.maxZ;
    if (s.minY < minY) minY = s.minY;
    if (s.maxY > maxY) maxY = s.maxY;
  }

  _lightCamPos.set(lightPos.x, lightPos.y, lightPos.z);
  _lightWorld.lookAt(_lightCamPos, _lightTarget, _lightUp);
  _lightWorld.setPosition(_lightCamPos);
  _lightView.copy(_lightWorld).invert();

  let left = Infinity;
  let right = -Infinity;
  let bottom = Infinity;
  let top = -Infinity;
  let minViewZ = Infinity;
  let maxViewZ = -Infinity;

  const xs = [minX, maxX];
  const ys = [minY, maxY];
  const zs = [minZ, maxZ];

  for (let ix = 0; ix < 2; ix++) {
    for (let iy = 0; iy < 2; iy++) {
      for (let iz = 0; iz < 2; iz++) {
        _corner.set(xs[ix], ys[iy], zs[iz]).applyMatrix4(_lightView);
        if (_corner.x < left) left = _corner.x;
        if (_corner.x > right) right = _corner.x;
        if (_corner.y < bottom) bottom = _corner.y;
        if (_corner.y > top) top = _corner.y;
        if (_corner.z < minViewZ) minViewZ = _corner.z;
        if (_corner.z > maxViewZ) maxViewZ = _corner.z;
      }
    }
  }

  const padXY = 2.5;
  const padDepth = 6.0;
  // In Three.js camera view space, points in front of the light have negative Z.
  const near = Math.max(1, -maxViewZ - padDepth);
  const far = Math.max(near + 20, -minViewZ + padDepth);

  return {
    left: Math.floor(left - padXY),
    right: Math.ceil(right + padXY),
    bottom: Math.floor(bottom - padXY),
    top: Math.ceil(top + padXY),
    near: Math.floor(near),
    far: Math.ceil(far),
  };
}
