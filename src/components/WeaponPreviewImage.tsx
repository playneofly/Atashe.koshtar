import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ARSENAL_MAP } from '../game/arsenal';
import { getEquippedSkinForTarget, getKnifeDef, SKIN_MAP } from '../game/cosmetics';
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

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const skin = cosmetics ? getEquippedSkinForTarget(itemId, cosmetics as any) : null;
    const key = `${itemId}:${skin?.id ?? 'default'}`;
    if (cache.has(key)) {
      setDataUrl(cache.get(key)!);
      return;
    }

    const item = ARSENAL_MAP[itemId];
    if (!item) return;

    const width = 256;
    const height = 256;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(1);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 50);
    camera.position.set(0, 0, 3.2);

    const ambient = new THREE.AmbientLight(0xffffff, 1.2);
    scene.add(ambient);

    const dir1 = new THREE.DirectionalLight(0xffffff, 2.0);
    dir1.position.set(5, 5, 5);
    scene.add(dir1);

    const dir2 = new THREE.DirectionalLight(0x90caf9, 1.0);
    dir2.position.set(-5, -3, -2);
    scene.add(dir2);

    let rig: WeaponRig | null = null;
    try {
      if (item.subType === 'knife') {
        const knifeDef = getKnifeDef(itemId);
        rig = buildKnifeRig(knifeDef, null, false, skin, null);
      } else if (item.subType === 'grenade' || item.id === 'kevlar' || item.id === 'helmet' || item.id === 'defuse_kit') {
        const glockItem = ARSENAL_MAP['glock18'] ?? item;
        rig = buildWeaponRig(glockItem, null, false, null, null);
      } else {
        rig = buildWeaponRig(item, null, false, skin, null);
      }

      if (rig && rig.root) {
        rig.root.position.set(0, -0.05, 0);
        rig.root.rotation.set(0.1, -Math.PI / 2 + 0.15, 0.05);
        scene.add(rig.root);
      }
    } catch {}

    renderer.render(scene, camera);
    const url = canvas.toDataURL('image/png');
    cache.set(key, url);
    setDataUrl(url);

    renderer.dispose();
  }, [itemId, cosmetics]);

  if (!dataUrl) {
    return <div className={`bg-slate-200/50 animate-pulse ${className}`} />;
  }

  return <img src={dataUrl} alt={itemId} className={className} />;
}
