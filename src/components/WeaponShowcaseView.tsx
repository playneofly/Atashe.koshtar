import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { ARSENAL, getItem } from '../game/arsenal';
import {
  CHARACTER_SKINS,
  COSMETIC_SKINS,
  CosmeticSkinDef,
  getKnifeDef,
  KNIVES,
} from '../game/cosmetics';
import { getCachedGunFbx, hasWeaponFbxMapping, loadGunFbx } from '../game/gunFbxLoader';
import { isSharedFbxResource } from '../game/gunSkinEffects';
import { createFpsTextures, FpsTextures } from '../game/textures';
import { buildKnifeRig, buildWeaponRig, updateWeaponRigEffects } from '../game/weaponBuilder';
import { buildProceduralWeaponEnv } from '../game/weaponParts';

type ShowcaseMode = 'studio' | 'hands' | 'ads' | 'reload' | 'skins';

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
  initialMode: ShowcaseMode;
  cycleOnly: boolean;
  cards: ShowcaseCardSpec[];
} {
  const rawMode = (params.get('mode') ?? 'hands') as ShowcaseMode;
  const initialMode: ShowcaseMode =
    rawMode === 'hands' || rawMode === 'ads' || rawMode === 'reload' || rawMode === 'skins' || rawMode === 'studio'
      ? rawMode
      : 'hands';
  const listParam = params.get('weaponShowcase') ?? 'all';
  const cycleOnly = listParam === 'cycle';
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
  } else if (listParam === 'all' || listParam === 'cycle') {
    ids = [...ARSENAL.map((a) => a.id), ...KNIVES.map((k) => k.id)];
  } else {
    ids = listParam
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }

  const featuredSkinByTarget: Record<string, string> = {
    ak47: 'ak47_nebula',
    m4a1s: 'm4a1s_ember_dragon',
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
        skinParam ?? (initialMode === 'skins' ? featuredSkinByTarget[id] : undefined);
      const skin = targetSkinId
        ? COSMETIC_SKINS.find((s) => s.id === targetSkinId) ?? null
        : null;
      for (const ang of angleSpecs) {
        const suffix = ang.label ? ` · ${ang.label}` : '';
        cards.push({
          key: `${id}-${skin?.id ?? 'default'}-${ang.label || 'single'}`,
          title: knifeDef.nameFa,
          subtitle: skin ? `${knifeDef.id} · ${skin.nameFa}${suffix}` : `${knifeDef.id}${suffix}`,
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
    } else if (initialMode === 'skins') {
      const fid = featuredSkinByTarget[item.id];
      skin = fid
        ? COSMETIC_SKINS.find((s) => s.id === fid) ?? null
        : COSMETIC_SKINS.find((s) => s.targetId === item.id) ?? null;
    }
    for (const ang of angleSpecs) {
      const suffix = ang.label ? ` · ${ang.label}` : '';
      cards.push({
        key: `${item.id}-${skin?.id ?? 'default'}-${ang.label || 'single'}`,
        title: item.nameFa,
        subtitle: skin ? `${item.id} · ${skin.nameFa}${suffix}` : `${item.id}${suffix}`,
        weaponId: item.id,
        isKnife: false,
        skin,
        angleYaw: ang.yaw,
        anglePitch: ang.pitch,
      });
    }
  }

  return { initialMode, cycleOnly, cards };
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

function formatVec3(v: [number, number, number] | THREE.Vector3 | undefined): string {
  if (!v) return 'n/a';
  const [x, y, z] = Array.isArray(v) ? v : [v.x, v.y, v.z];
  return `[${x.toFixed(3)}, ${y.toFixed(3)}, ${z.toFixed(3)}]`;
}

export function WeaponShowcaseView() {
  const { initialMode, cycleOnly, cards } = useMemo(
    () => resolveShowcaseCards(new URLSearchParams(window.location.search)),
    [],
  );
  const [mode, setMode] = useState<ShowcaseMode>(initialMode);
  const [activeIdx, setActiveIdx] = useState(0);
  const [fbxReadyCount, setFbxReadyCount] = useState(0);
  const [reloadPhase, setReloadPhase] = useState(0.5);
  const [metricsText, setMetricsText] = useState('');
  const [renderedCards, setRenderedCards] = useState<ShowcaseCardSpec[]>(cards);
  const liveCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const activeCard = cards[activeIdx] ?? cards[0];

  // Preload all mapped FBX models so showcase displays the real FBX weapons and anchors
  useEffect(() => {
    let cancelled = false;
    const mappedIds = Array.from(
      new Set(cards.filter((c) => !c.isKnife && hasWeaponFbxMapping(c.weaponId)).map((c) => c.weaponId)),
    );
    if (mappedIds.length === 0) return;
    let done = 0;
    void Promise.all(
      mappedIds.map(async (id) => {
        await loadGunFbx(id);
        done += 1;
        if (!cancelled) setFbxReadyCount(done);
      }),
    );
    return () => {
      cancelled = true;
    };
  }, [cards]);

  // Keyboard cycling: Left / Right arrows switch weapon; 1-4 switch mode
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        setActiveIdx((i) => (i + 1) % cards.length);
      } else if (e.key === 'ArrowLeft') {
        setActiveIdx((i) => (i - 1 + cards.length) % cards.length);
      } else if (e.key === '1') setMode('hands');
      else if (e.key === '2') setMode('ads');
      else if (e.key === '3') setMode('reload');
      else if (e.key === '4') setMode('studio');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cards.length]);

  // Live single-weapon preview canvas (used in cycling mode or above the grid)
  useEffect(() => {
    const canvas = liveCanvasRef.current;
    if (!canvas || !activeCard) return;

    const w = 800;
    const h = 450;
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
    renderer.setClearColor(mode === 'studio' || mode === 'skins' ? 0x131922 : 0x26313d, 1);
    renderer.setSize(w, h, false);

    const textures: FpsTextures = createFpsTextures(4);
    const envMap = buildProceduralWeaponEnv(renderer);
    const shadowTex = createContactShadowTexture();
    const charSkin = CHARACTER_SKINS[0] ?? null;
    const includeHands = mode === 'hands' || mode === 'ads' || mode === 'reload';

    const scene = new THREE.Scene();
    scene.environment = envMap;
    scene.add(new THREE.AmbientLight(0xffffff, 0.72));
    scene.add(new THREE.HemisphereLight(0xdaf0ff, 0x383129, 1.22));
    const key = new THREE.DirectionalLight(0xfff4dd, 2.7);
    key.position.set(2.4, 3.4, 3.2);
    const fill = new THREE.DirectionalLight(0x88ccff, 1.15);
    fill.position.set(-2.9, 0.9, 2.0);
    const rim = new THREE.DirectionalLight(0xffcf94, 1.85);
    rim.position.set(1.4, 2.4, -3.5);
    scene.add(key, fill, rim);

    const rig = activeCard.isKnife
      ? buildKnifeRig(getKnifeDef(activeCard.weaponId), textures, includeHands, activeCard.skin, charSkin)
      : buildWeaponRig(getItem(activeCard.weaponId), textures, includeHands, activeCard.skin, charSkin);

    rig.muzzleFlash.visible = false;
    rig.muzzleFlash.removeFromParent();
    updateWeaponRigEffects(rig, 0.6, 0.016);

    const fbx = !activeCard.isKnife ? getCachedGunFbx(activeCard.weaponId) : null;
    setMetricsText(
      [
        `id=${activeCard.weaponId}`,
        `fbx=${fbx ? fbx.spec.file : 'procedural'}`,
        `R=${fbx ? formatVec3(fbx.rightHandAnchor) : 'custom'}`,
        `L=${fbx ? formatVec3(fbx.leftHandAnchor) : 'custom'}`,
        `muzzle=${formatVec3(rig.muzzlePoint.position)}`,
        `sightY=${rig.sightHeightY.toFixed(3)}`,
        `ads=${formatVec3(rig.adsLocalPos)}`,
      ].join('  |  '),
    );

    const camera = new THREE.PerspectiveCamera(
      mode === 'ads' ? 54 : includeHands ? 68 : 34,
      w / h,
      0.02,
      30,
    );

    if (includeHands) {
      scene.add(rig.root);
      if (mode === 'ads') {
        rig.root.position.copy(rig.adsLocalPos);
      } else if (mode === 'reload') {
        const drop = Math.sin(reloadPhase * Math.PI);
        rig.root.position.set(
          rig.hipLocalPos.x,
          rig.hipLocalPos.y - drop * 0.12,
          rig.hipLocalPos.z,
        );
        rig.root.rotation.set(-drop * 0.25, 0.04, -drop * 0.32);
        rig.magMesh.position.y = rig.magRestY - drop * 0.16;
      } else {
        rig.root.position.copy(rig.hipLocalPos);
        rig.root.rotation.set(0.03, -0.06, 0);
      }
      camera.position.set(0, 0, 0);
      camera.lookAt(0, 0, -1);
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
      holder.rotation.set(activeCard.anglePitch ?? 0.11, activeCard.angleYaw ?? 1.06, 0.03);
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
      if (shadowTex) {
        const shadowPlane = new THREE.Mesh(
          new THREE.PlaneGeometry(Math.max(size.x * 1.25, 0.25), Math.max(size.z * 1.6, 0.22)),
          new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.7 }),
        );
        shadowPlane.rotation.x = -Math.PI / 2;
        shadowPlane.position.set(0, -size.y * 0.62, 0);
        scene.add(shadowPlane);
      }
      const vFov = THREE.MathUtils.degToRad(camera.fov);
      const hFov = 2 * Math.atan(Math.tan(vFov / 2) * (w / h));
      const dist = Math.max((size.y * 0.62) / Math.tan(vFov / 2), (size.x * 0.58) / Math.tan(hFov / 2), 0.34) + size.z * 0.45;
      camera.position.set(0, dist * 0.05, dist);
      camera.lookAt(0, -size.y * 0.02, 0);
    }

    renderer.render(scene, camera);

    return () => {
      disposeTree(scene);
      shadowTex?.dispose();
      textures.dispose();
      envMap.dispose();
      renderer.dispose();
      renderer.forceContextLoss?.();
    };
  }, [activeCard, mode, fbxReadyCount, reloadPhase]);

  // Grid batch render (when not in cycleOnly mode)
  useEffect(() => {
    if (cycleOnly) return;
    const w = 480;
    const h = 300;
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
    renderer.setClearColor(mode === 'studio' || mode === 'skins' ? 0x131922 : 0x26313d, 1);
    renderer.setSize(w, h, false);

    const textures: FpsTextures = createFpsTextures(4);
    const envMap = buildProceduralWeaponEnv(renderer);
    const charSkin = CHARACTER_SKINS[0] ?? null;
    const includeHands = mode === 'hands' || mode === 'ads' || mode === 'reload';
    const out: ShowcaseCardSpec[] = [];

    for (const card of cards) {
      const scene = new THREE.Scene();
      scene.environment = envMap;
      scene.add(new THREE.AmbientLight(0xffffff, 0.72));
      scene.add(new THREE.HemisphereLight(0xdaf0ff, 0x383129, 1.22));
      const key = new THREE.DirectionalLight(0xfff4dd, 2.7);
      key.position.set(2.4, 3.4, 3.2);
      const fill = new THREE.DirectionalLight(0x88ccff, 1.15);
      fill.position.set(-2.9, 0.9, 2.0);
      scene.add(key, fill);

      const rig = card.isKnife
        ? buildKnifeRig(getKnifeDef(card.weaponId), textures, includeHands, card.skin, charSkin)
        : buildWeaponRig(getItem(card.weaponId), textures, includeHands, card.skin, charSkin);

      rig.muzzleFlash.visible = false;
      rig.muzzleFlash.removeFromParent();
      updateWeaponRigEffects(rig, 0.6, 0.016);

      const camera = new THREE.PerspectiveCamera(
        mode === 'ads' ? 54 : includeHands ? 68 : 34,
        w / h,
        0.02,
        30,
      );

      if (includeHands) {
        scene.add(rig.root);
        if (mode === 'ads') {
          rig.root.position.copy(rig.adsLocalPos);
        } else if (mode === 'reload') {
          rig.root.position.set(rig.hipLocalPos.x, rig.hipLocalPos.y - 0.11, rig.hipLocalPos.z);
          rig.root.rotation.set(-0.22, 0.04, -0.32);
          rig.magMesh.position.y = rig.magRestY - 0.14;
        } else {
          rig.root.position.copy(rig.hipLocalPos);
          rig.root.rotation.set(0.03, -0.06, 0);
        }
        camera.position.set(0, 0, 0);
        camera.lookAt(0, 0, -1);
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
        const vFov = THREE.MathUtils.degToRad(camera.fov);
        const hFov = 2 * Math.atan(Math.tan(vFov / 2) * (w / h));
        const dist = Math.max((size.y * 0.62) / Math.tan(vFov / 2), (size.x * 0.58) / Math.tan(hFov / 2), 0.34) + size.z * 0.45;
        camera.position.set(0, dist * 0.05, dist);
        camera.lookAt(0, -size.y * 0.02, 0);
      }

      renderer.render(scene, camera);
      out.push({ ...card, imageUrl: canvas.toDataURL('image/png') });
      disposeTree(scene);
    }

    setRenderedCards(out);
    textures.dispose();
    envMap.dispose();
    renderer.dispose();
    renderer.forceContextLoss?.();
  }, [cards, cycleOnly, mode, fbxReadyCount]);

  return (
    <div
      className="min-h-screen w-full overflow-y-auto bg-[#0f141b] p-4 text-white"
      data-testid="weapon-showcase"
      data-ready="true"
    >
      <div className="mx-auto max-w-[1400px] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveIdx((i) => (i - 1 + cards.length) % cards.length)}
              className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-bold hover:bg-slate-700"
            >
              Prev
            </button>
            <select
              value={activeIdx}
              onChange={(e) => setActiveIdx(Number(e.target.value))}
              className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs font-mono text-white"
            >
              {cards.map((c, idx) => (
                <option key={c.key} value={idx}>
                  {idx + 1}/{cards.length} — {c.weaponId} ({c.title})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setActiveIdx((i) => (i + 1) % cards.length)}
              className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-bold hover:bg-slate-700"
            >
              Next
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(['hands', 'ads', 'reload', 'studio'] as ShowcaseMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold uppercase ${
                  mode === m ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        {/* Live cycling weapon inspector */}
        <div className="overflow-hidden rounded-2xl border border-slate-700 bg-slate-900">
          <div className="relative aspect-[16/9] max-h-[420px] w-full bg-[#1a222c]">
            <canvas ref={liveCanvasRef} className="h-full w-full object-contain" />
            {(mode === 'ads' || mode === 'hands') && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="h-3 w-3 rounded-full border border-emerald-400/80" />
                <div className="absolute h-0.5 w-3 bg-emerald-400/75" />
                <div className="absolute h-3 w-0.5 bg-emerald-400/75" />
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950 px-3 py-2 font-mono text-[11px] text-slate-300">
            <span>{metricsText}</span>
            {mode === 'reload' && (
              <label className="flex items-center gap-2">
                <span>Reload</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={reloadPhase}
                  onChange={(e) => setReloadPhase(Number(e.target.value))}
                />
              </label>
            )}
          </div>
        </div>

        {!cycleOnly && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {renderedCards.map((card, idx) => (
              <button
                key={card.key}
                type="button"
                onClick={() => setActiveIdx(idx)}
                className={`relative flex flex-col overflow-hidden rounded-2xl border bg-slate-900 text-left shadow-xl ${
                  idx === activeIdx ? 'border-amber-400' : 'border-slate-700'
                }`}
              >
                <div className="relative aspect-[16/10] w-full bg-[#131922]">
                  {card.imageUrl && (
                    <img src={card.imageUrl} alt={card.title} className="h-full w-full object-cover" />
                  )}
                  {mode === 'ads' && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <div className="h-3 w-3 rounded-full border border-emerald-400/80" />
                    </div>
                  )}
                </div>
                <div className="flex w-full items-center justify-between bg-slate-950/80 px-3 py-2 text-xs text-slate-200">
                  <span className="font-bold text-amber-300">{card.title}</span>
                  <span className="font-mono text-[11px] text-slate-400">{card.subtitle}</span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
