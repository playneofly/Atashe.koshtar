import React, { useEffect, useState } from 'react';
import * as THREE from 'three';
import { ARSENAL, getItem } from '../game/arsenal';
import {
  CHARACTER_SKINS,
  COSMETIC_SKINS,
  CosmeticSkinDef,
  getKnifeDef,
  KNIVES,
} from '../game/cosmetics';
import { createFpsTextures, FpsTextures } from '../game/textures';
import { isSharedFbxResource } from '../game/gunSkinEffects';
import { buildKnifeRig, buildWeaponRig, updateWeaponRigEffects } from '../game/weaponBuilder';
import { buildProceduralWeaponEnv } from '../game/weaponParts';

type ShowcaseMode = 'studio' | 'hands' | 'ads' | 'skins';

interface ShowcaseCardSpec {
  key: string;
  title: string;
  subtitle: string;
  weaponId: string;
  isKnife: boolean;
  skin: CosmeticSkinDef | null;
  angleYaw?: number;
  anglePitch?: number;
  imageUrl?: string;
}

function createContactShadowTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.48);
  g.addColorStop(0, 'rgba(0, 0, 0, 0.56)');
  g.addColorStop(0.55, 'rgba(0, 0, 0, 0.22)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

function resolveShowcaseCards(params: URLSearchParams): {
  mode: ShowcaseMode;
  cards: ShowcaseCardSpec[];
} {
  const rawMode = (params.get('mode') ?? 'studio') as ShowcaseMode;
  const mode: ShowcaseMode =
    rawMode === 'hands' || rawMode === 'ads' || rawMode === 'skins' ? rawMode : 'studio';
  const listParam = params.get('weaponShowcase') ?? 'hero';
  const skinParam = params.get('skin');
  const multiAngles = params.get('angles') === '3';

  let ids: string[];
  if (listParam === 'hero' || listParam === '1' || listParam === '') {
    ids = ['ak47', 'm4a1s', 'm4a4', 'awp', 'deagle', 'usps', 'glock18'];
  } else if (listParam === 'knives') {
    ids = KNIVES.map((k) => k.id);
  } else if (listParam === 'grenades') {
    ids = ARSENAL.filter((a) => a.subType === 'grenade').map((a) => a.id);
  } else if (listParam === 'pistols') {
    ids = ARSENAL.filter((a) => a.subType === 'pistol').map((a) => a.id);
  } else if (listParam === 'smgs') {
    ids = ARSENAL.filter((a) => a.subType === 'smg').map((a) => a.id);
  } else if (listParam === 'rifles') {
    ids = ARSENAL.filter((a) => a.subType === 'rifle').map((a) => a.id);
  } else if (listParam === 'heavy') {
    ids = ARSENAL.filter(
      (a) => a.subType === 'shotgun' || a.subType === 'mg' || a.subType === 'taser',
    ).map((a) => a.id);
  } else if (listParam === 'snipers') {
    ids = ARSENAL.filter((a) => a.subType === 'sniper').map((a) => a.id);
  } else if (listParam === 'all') {
    ids = [...ARSENAL.map((a) => a.id), ...KNIVES.map((k) => k.id)];
  } else {
    ids = listParam
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }

  const featuredSkinByTarget: Record<string, string> = {
    ak47: 'ak47_nebula',
    m4a1s: 'm4a1s_meteor',
    m4a4: 'm4a4_crimson',
    awp: 'awp_saturn',
    deagle: 'deagle_eclipse',
    glock18: 'glock18_emerald',
    usps: 'usps_starlight',
    mp7: 'mp7_aurora',
    p90: 'p90_neon',
    he_grenade: 'he_nova',
    smoke: 'smoke_emerald',
    flashbang: 'flashbang_gold',
    knife_karambit: 'knife_karambit_galaxy',
    knife_butterfly: 'knife_butterfly_emerald',
    knife_bayonet: 'knife_bayonet_gold',
    knife_tactical: 'knife_tactical_cobalt',
  };

  const angleSpecs: Array<{ label: string; yaw: number; pitch: number }> = multiAngles
    ? [
        { label: 'Front 3/4', yaw: 1.06, pitch: 0.11 },
        { label: 'Side', yaw: Math.PI / 2, pitch: 0.02 },
        { label: 'Rear 3/4', yaw: -0.96, pitch: 0.18 },
      ]
    : [{ label: '', yaw: 1.06, pitch: 0.11 }];

  const cards: ShowcaseCardSpec[] = [];
  for (const id of ids) {
    const knifeDef = KNIVES.find((k) => k.id === id);
    if (knifeDef) {
      const targetSkinId =
        skinParam ?? (mode === 'skins' ? featuredSkinByTarget[id] : undefined);
      const skin = targetSkinId
        ? COSMETIC_SKINS.find((s) => s.id === targetSkinId) ?? null
        : null;
      for (const ang of angleSpecs) {
        const suffix = ang.label ? ` · ${ang.label}` : '';
        cards.push({
          key: `${id}-${skin?.id ?? 'default'}-${mode}-${ang.label || 'single'}`,
          title: knifeDef.nameFa,
          subtitle: skin ? `${knifeDef.id} · ${skin.nameFa}${suffix}` : `${knifeDef.id} · ${mode}${suffix}`,
          weaponId: id,
          isKnife: true,
          skin,
          angleYaw: ang.yaw,
          anglePitch: ang.pitch,
        });
      }
      continue;
    }

    const item = ARSENAL.find((a) => a.id === id) ?? getItem(id);
    if (!item) continue;
    let skin: CosmeticSkinDef | null = null;
    if (skinParam) {
      skin = COSMETIC_SKINS.find((s) => s.id === skinParam) ?? null;
    } else if (mode === 'skins') {
      const fid = featuredSkinByTarget[item.id];
      skin = fid
        ? COSMETIC_SKINS.find((s) => s.id === fid) ?? null
        : COSMETIC_SKINS.find((s) => s.targetId === item.id) ?? null;
    }
    for (const ang of angleSpecs) {
      const suffix = ang.label ? ` · ${ang.label}` : '';
      cards.push({
        key: `${item.id}-${skin?.id ?? 'default'}-${mode}-${ang.label || 'single'}`,
        title: item.nameFa,
        subtitle: skin ? `${item.id} · ${skin.nameFa}${suffix}` : `${item.id} · ${mode}${suffix}`,
        weaponId: item.id,
        isKnife: false,
        skin,
        angleYaw: ang.yaw,
        anglePitch: ang.pitch,
      });
    }
  }

  return { mode, cards };
}

function disposeTree(root: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj.geometry && !geos.has(obj.geometry) && !isSharedFbxResource(obj.geometry)) {
        geos.add(obj.geometry);
        obj.geometry.dispose();
      }
      if (Array.isArray(obj.material)) {
        for (const m of obj.material) {
          if (m && !mats.has(m) && !isSharedFbxResource(m)) {
            mats.add(m);
            m.dispose();
          }
        }
      } else if (obj.material && !mats.has(obj.material) && !isSharedFbxResource(obj.material)) {
        mats.add(obj.material);
        obj.material.dispose();
      }
    }
  });
}

export function WeaponShowcaseView() {
  const params = new URLSearchParams(window.location.search);
  const { mode, cards: initialCards } = resolveShowcaseCards(params);
  const [renderedCards, setRenderedCards] = useState<ShowcaseCardSpec[]>(initialCards);

  useEffect(() => {
    const w = 640;
    const h = 400;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'low-power',
      preserveDrawingBuffer: true,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.28;
    renderer.setClearColor(mode === 'hands' || mode === 'ads' ? 0x26313d : 0x131922, 1);
    renderer.setSize(w, h, false);

    const textures: FpsTextures = createFpsTextures(4);
    const envMap = buildProceduralWeaponEnv(renderer);
    const shadowTex = createContactShadowTexture();
    const charSkin = CHARACTER_SKINS[0] ?? null;
    const includeHands = mode === 'hands' || mode === 'ads';

    const out: ShowcaseCardSpec[] = [];

    for (const card of initialCards) {
      const scene = new THREE.Scene();
      scene.environment = envMap;

      const amb = new THREE.AmbientLight(0xffffff, 0.7);
      const hemi = new THREE.HemisphereLight(0xdaf0ff, 0x383129, 1.22);
      const key = new THREE.DirectionalLight(0xfff4dd, 2.7);
      key.position.set(2.4, 3.4, 3.2);
      const fill = new THREE.DirectionalLight(0x88ccff, 1.15);
      fill.position.set(-2.9, 0.9, 2.0);
      const rim = new THREE.DirectionalLight(0xffcf94, 1.85);
      rim.position.set(1.4, 2.4, -3.5);
      const topBounce = new THREE.DirectionalLight(0xc2e2ff, 0.65);
      topBounce.position.set(0, 4.0, -0.5);
      scene.add(amb, hemi, key, fill, rim, topBounce);

      const rig = card.isKnife
        ? buildKnifeRig(getKnifeDef(card.weaponId), textures, includeHands, card.skin, charSkin)
        : buildWeaponRig(getItem(card.weaponId), textures, includeHands, card.skin, charSkin);

      rig.muzzleFlash.visible = false;
      rig.muzzleFlash.removeFromParent();
      updateWeaponRigEffects(rig, 0.6, 0.016);

      const camera = new THREE.PerspectiveCamera(
        mode === 'ads' ? 54 : mode === 'hands' ? 68 : 34,
        w / h,
        0.03,
        30,
      );

      if (mode === 'hands' || mode === 'ads') {
        scene.add(rig.root);
        const targetPos = mode === 'ads' ? rig.adsLocalPos : rig.hipLocalPos;
        rig.root.position.copy(targetPos);
        if (mode === 'hands') {
          rig.root.rotation.set(0.03, -0.06, 0);
        }
        camera.position.set(0, 0, 0);
        camera.lookAt(0, 0, -1);

        const backPlane = new THREE.Mesh(
          new THREE.PlaneGeometry(16, 9),
          new THREE.MeshBasicMaterial({ color: 0x24303c }),
        );
        backPlane.position.set(0, 0, -8);
        scene.add(backPlane);
      } else {
        const pivot = rig.weaponPivot;
        scene.add(pivot);
        pivot.updateMatrixWorld(true);
        const box = new THREE.Box3();
        const childBox = new THREE.Box3();
        pivot.traverseVisible((obj) => {
          if (obj instanceof THREE.Mesh) {
            childBox.setFromObject(obj);
            box.union(childBox);
          }
        });
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);
        pivot.position.set(-center.x, -center.y, -center.z);

        const holder = new THREE.Group();
        holder.add(pivot);
        holder.rotation.set(card.anglePitch ?? 0.11, card.angleYaw ?? 1.06, 0.03);
        scene.add(holder);

        holder.updateMatrixWorld(true);
        const rBox = new THREE.Box3();
        holder.traverseVisible((obj) => {
          if (obj instanceof THREE.Mesh) {
            childBox.setFromObject(obj);
            rBox.union(childBox);
          }
        });
        rBox.getSize(size);

        // Soft radial studio contact shadow beneath the weapon
        if (shadowTex) {
          const shadowMat = new THREE.MeshBasicMaterial({
            map: shadowTex,
            transparent: true,
            depthWrite: false,
            opacity: 0.72,
          });
          const shadowPlane = new THREE.Mesh(
            new THREE.PlaneGeometry(Math.max(size.x * 1.25, 0.25), Math.max(size.z * 1.6, 0.22)),
            shadowMat,
          );
          shadowPlane.rotation.x = -Math.PI / 2;
          shadowPlane.position.set(0, -size.y * 0.62, 0);
          scene.add(shadowPlane);
        }

        const vFov = THREE.MathUtils.degToRad(camera.fov);
        const hFov = 2 * Math.atan(Math.tan(vFov / 2) * (w / h));
        const distV = (size.y * 0.62) / Math.tan(vFov / 2);
        const distH = (size.x * 0.58) / Math.tan(hFov / 2);
        const dist = Math.max(distV, distH, 0.34) + size.z * 0.45;
        camera.position.set(0, dist * 0.05, dist);
        camera.lookAt(0, -size.y * 0.02, 0);
      }

      renderer.render(scene, camera);
      const imageUrl = canvas.toDataURL('image/png');
      out.push({ ...card, imageUrl });

      disposeTree(scene);
    }

    setRenderedCards(out);

    shadowTex?.dispose();
    textures.dispose();
    envMap.dispose();
    renderer.dispose();
    renderer.forceContextLoss?.();
  }, [mode]);

  return (
    <div
      className="min-h-screen w-full overflow-y-auto bg-[#0f141b] p-4 text-white"
      data-testid="weapon-showcase"
      data-ready={renderedCards.every((c) => Boolean(c.imageUrl)) ? 'true' : 'false'}
    >
      <div className="mx-auto max-w-[1400px]">
        <div className="mb-3 flex items-center justify-between border-b border-slate-800 pb-2">
          <h1 className="text-sm font-bold tracking-wide text-slate-100">
            Weapon Showcase — {mode.toUpperCase()} ({renderedCards.length})
          </h1>
          <span className="font-mono text-xs text-slate-400">
            PBR Studio Env + ACES Filmic
          </span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {renderedCards.map((card) => (
            <div
              key={card.key}
              className="relative flex flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-xl"
            >
              <div className="relative aspect-[16/10] w-full bg-[#131922]">
                {card.imageUrl && (
                  <img
                    src={card.imageUrl}
                    alt={card.title}
                    className="h-full w-full object-cover"
                  />
                )}
                {mode === 'ads' && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="h-3 w-3 rounded-full border border-emerald-400/80" />
                    <div className="absolute h-0.5 w-3 bg-emerald-400/75" />
                    <div className="absolute h-3 w-0.5 bg-emerald-400/75" />
                  </div>
                )}
              </div>
              <div className="flex items-center justify-between bg-slate-950/80 px-3 py-2 text-xs text-slate-200">
                <span className="font-bold text-amber-300">{card.title}</span>
                <span className="font-mono text-[11px] text-slate-400">{card.subtitle}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
