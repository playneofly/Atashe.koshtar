import React, { useEffect, useState } from 'react';
import * as THREE from 'three';
import { ARSENAL_MAP } from '../game/arsenal';
import { getEquippedSkinForTarget, getKnifeDef } from '../game/cosmetics';
import { buildKnifeRig, buildWeaponRig, WeaponRig } from '../game/weaponBuilder';

const cache = new Map<string, string>();

interface WeaponPreviewProps {
  itemId: string;
  cosmetics?: {
    ownedSkinIds: string[];
    equippedSkins: Record<string, string>;
    equippedKnifeId: string;
  };
  className?: string;
}

export function WeaponPreviewImage({ itemId, cosmetics, className = 'w-full h-full object-contain' }: WeaponPreviewProps) {
  const [dataUrl, setDataUrl] = useState<string | null>(() => {
    const skin = cosmetics ? getEquippedSkinForTarget(itemId, cosmetics as any) : null;
    const key = `${itemId}:${skin?.id ?? 'default'}`;
    return cache.get(key) ?? null;
  });

  useEffect(() => {
    const skin = cosmetics ? getEquippedSkinForTarget(itemId, cosmetics as any) : null;
    const key = `${itemId}:${skin?.id ?? 'default'}`;
    if (cache.has(key)) {
      setDataUrl(cache.get(key)!);
      return;
    }

    const item = ARSENAL_MAP[itemId];
    if (!item) return;

    // High resolution render target
    const width = 384;
    const height = 216;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    const fov = 26;
    const aspect = width / height;
    const camera = new THREE.PerspectiveCamera(fov, aspect, 0.05, 50);

    // Studio 3-point lighting
    const ambient = new THREE.AmbientLight(0xffffff, 1.4);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.4);
    keyLight.position.set(3, 4, 5);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xbfe0ff, 1.3);
    fillLight.position.set(-4, -2, 3);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xfff3db, 1.6);
    rimLight.position.set(0, 5, -4);
    scene.add(rimLight);

    let rig: WeaponRig | null = null;
    try {
      if (item.subType === 'knife') {
        const knifeDef = getKnifeDef(itemId);
        rig = buildKnifeRig(knifeDef, null, false, skin, null);
      } else {
        rig = buildWeaponRig(item, null, false, skin, null);
      }

      if (rig && rig.root) {
        // Hide hands, arms, and muzzle effects in thumbnail
        if (rig.handsGroup) rig.handsGroup.visible = false;
        if (rig.muzzleFlash) rig.muzzleFlash.visible = false;

        // Side view orientation: points along +X, slight tilt for depth
        rig.root.position.set(0, 0, 0);
        rig.root.rotation.set(0.04, -Math.PI / 2 + 0.08, 0.02);
        scene.add(rig.root);

        rig.root.updateMatrixWorld(true);

        // Compute 3D bounding box to center model at (0, 0, 0)
        const initialBox = new THREE.Box3().setFromObject(rig.root);
        const center = new THREE.Vector3();
        initialBox.getCenter(center);

        rig.root.position.x -= center.x;
        rig.root.position.y -= center.y;
        rig.root.position.z -= center.z;
        rig.root.updateMatrixWorld(true);

        // Compute fitted bounding box dimensions
        const fitBox = new THREE.Box3().setFromObject(rig.root);
        const size = new THREE.Vector3();
        fitBox.getSize(size);

        // Fit camera distance so the model fills ~90% of the image viewport
        const fovRad = (fov * Math.PI) / 180;
        const fitHeightDist = (size.y / 2) / Math.tan(fovRad / 2);
        const fitWidthDist = (size.x / 2) / (Math.tan(fovRad / 2) * aspect);
        const targetDist = Math.max(fitHeightDist, fitWidthDist) / 0.90 + (size.z / 2);

        camera.position.set(0, 0, Math.max(targetDist, 0.3));
        camera.lookAt(0, 0, 0);
        camera.updateProjectionMatrix();
      }
    } catch {}

    renderer.render(scene, camera);
    const url = canvas.toDataURL('image/png');
    cache.set(key, url);
    setDataUrl(url);

    renderer.dispose();
  }, [itemId, cosmetics]);

  if (!dataUrl) {
    return <div className={`bg-slate-200/50 animate-pulse rounded-lg ${className}`} />;
  }

  return <img src={dataUrl} alt={itemId} className={className} />;
}
