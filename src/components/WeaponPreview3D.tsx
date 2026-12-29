import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ArsenalItem } from '../game/arsenal';
import { CharacterSkinDef, CosmeticSkinDef, KnifeDef } from '../game/cosmetics';
import { loadCharacterGltf, onAnyCharacterGltfLoaded } from '../game/characterGltfLoader';
import { BotRig, FpsModelFactory } from '../game/models';
import { createFpsTextures, FpsTextures } from '../game/textures';
import { hasWeaponFbxMapping, loadGunFbx, onAnyGunFbxLoaded } from '../game/gunFbxLoader';
import { isSharedFbxResource } from '../game/gunSkinEffects';
import { buildKnifeRig, buildWeaponRig, updateWeaponRigEffects, WeaponRig } from '../game/weaponBuilder';
import { buildProceduralWeaponEnv } from '../game/weaponParts';

interface WeaponPreview3DProps {
  item?: ArsenalItem;
  knife?: KnifeDef;
  character?: CharacterSkinDef;
  previewTeam?: 'blue' | 'red';
  skin?: CosmeticSkinDef | null;
  className?: string;
  transparentBg?: boolean;
  interactive?: boolean;
  enableBloom?: boolean;
}

interface FitBounds {
  width: number;
  height: number;
  depth: number;
  radius: number;
}

interface CachedPreviewEntry {
  wrapper: THREE.Group;
  rig: WeaponRig | null;
  botRig?: BotRig | null;
  fitBounds: FitBounds;
  isCharacter: boolean;
}

const MAX_CACHE_ENTRIES = 24;
const _boundsBox = new THREE.Box3();
const _childBox = new THREE.Box3();
const _boundsSize = new THREE.Vector3();
const _boundsCenter = new THREE.Vector3();
const _boundsSphere = new THREE.Sphere();

function isMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth < 768 || (navigator.maxTouchPoints ?? 0) > 0;
}

function computeMeshBounds(root: THREE.Object3D): THREE.Box3 {
  _boundsBox.makeEmpty();
  root.updateMatrixWorld(true);
  root.traverseVisible((obj) => {
    if (obj instanceof THREE.Mesh) {
      _childBox.setFromObject(obj);
      _boundsBox.union(_childBox);
    }
  });
  return _boundsBox.clone();
}

function disposeObjectTree(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj.geometry) geometries.add(obj.geometry);
      if (Array.isArray(obj.material)) {
        for (const m of obj.material) materials.add(m);
      } else if (obj.material) {
        materials.add(obj.material);
      }
    }
  });
  for (const g of geometries) {
    if (!isSharedFbxResource(g)) g.dispose();
  }
  for (const m of materials) {
    if (!isSharedFbxResource(m)) m.dispose();
  }
}

class SharedPreviewRenderer {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly holder: THREE.Group;
  public readonly textures: FpsTextures;
  public readonly models: FpsModelFactory;
  public readonly envMap: THREE.Texture;
  public readonly isSoftwareGl: boolean;
  public readonly isMobile: boolean;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private currentWidth = 0;
  private currentHeight = 0;
  private currentTransparent: boolean | null = null;
  private currentActive: THREE.Object3D | null = null;
  private contextLost = false;
  private readonly cache = new Map<string, CachedPreviewEntry>();
  private readonly onRestoreCallbacks = new Set<() => void>();

  constructor() {
    this.isMobile = isMobileViewport();
    const rendererOpts: THREE.WebGLRendererParameters = {
      antialias: !this.isMobile,
      alpha: true,
      powerPreference: 'low-power',
      preserveDrawingBuffer: true,
    };
    try {
      this.renderer = new THREE.WebGLRenderer(rendererOpts);
    } catch {
      this.renderer = new THREE.WebGLRenderer({
        ...rendererOpts,
        antialias: false,
      });
    }
    this.isSoftwareGl = (() => {
      try {
        const gl = this.renderer.getContext();
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.24;
    const dpr = window.devicePixelRatio || 1;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(dpr, this.isMobile ? 1.25 : 1.5));

    this.scene = new THREE.Scene();
    this.textures = createFpsTextures(Math.min(this.isMobile ? 2 : 4, this.renderer.capabilities.getMaxAnisotropy()));
    this.models = new FpsModelFactory(this.textures);
    this.envMap = buildProceduralWeaponEnv(this.renderer);
    this.scene.environment = this.envMap;

    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.contextLost = true;
    });
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.contextLost = false;
      this.composer = null;
      this.bloomPass = null;
      this.currentTransparent = null;
      try {
        this.scene.environment = buildProceduralWeaponEnv(this.renderer);
      } catch {
        // ignore restore env failure
      }
      this.onRestoreCallbacks.forEach((cb) => cb());
    });

    const ambient = new THREE.AmbientLight(0xffffff, 0.78);
    this.scene.add(ambient);
    const hemi = new THREE.HemisphereLight(0xdaf0ff, 0x5c5346, 1.22);
    this.scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff5dc, 2.35);
    key.position.set(2.4, 3.0, 3.4);
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0xffdfb0, 0.95);
    fill.position.set(-2.5, 0.4, 2.2);
    this.scene.add(fill);
    const rim = new THREE.DirectionalLight(0x69d2ff, 1.65);
    rim.position.set(-1.8, 2.2, -3.0);
    this.scene.add(rim);

    this.camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.04, 25);
    this.camera.position.set(0, 0.08, 1.4);
    this.camera.lookAt(0, 0, 0);

    this.holder = new THREE.Group();
    this.scene.add(this.holder);
    this.ensureSize(320, 180);
  }

  public onContextRestored(cb: () => void): () => void {
    this.onRestoreCallbacks.add(cb);
    return () => {
      this.onRestoreCallbacks.delete(cb);
    };
  }

  public evictWeapon(weaponId: string): void {
    const prefix = `item|${weaponId}|`;
    for (const [k, entry] of Array.from(this.cache.entries())) {
      if (k.startsWith(prefix)) {
        if (this.currentActive === entry.wrapper) {
          this.holder.remove(entry.wrapper);
          this.currentActive = null;
        }
        disposeObjectTree(entry.wrapper);
        this.cache.delete(k);
      }
    }
  }

  public evictCharacters(): void {
    for (const [k, entry] of Array.from(this.cache.entries())) {
      if (k.startsWith('char|')) {
        if (this.currentActive === entry.wrapper) {
          this.holder.remove(entry.wrapper);
          this.currentActive = null;
        }
        entry.botRig?.disposeGltf?.();
        disposeObjectTree(entry.wrapper);
        this.cache.delete(k);
      }
    }
  }

  public getOrBuildEntry(
    item?: ArsenalItem,
    knife?: KnifeDef,
    character?: CharacterSkinDef,
    skin?: CosmeticSkinDef | null,
    previewTeam?: 'blue' | 'red',
  ): CachedPreviewEntry | null {
    const resolvedCharTeam: 'blue' | 'red' = character?.team ?? previewTeam ?? 'blue';
    const key = character
      ? `char|${character.id}|${resolvedCharTeam}`
      : knife
        ? `knife|${knife.id}|${skin?.id ?? ''}`
        : item
          ? `item|${item.id}|${skin?.id ?? ''}`
          : '';
    if (!key) return null;

    const existing = this.cache.get(key);
    if (existing) {
      this.cache.delete(key);
      this.cache.set(key, existing);
      return existing;
    }

    let pivot: THREE.Object3D;
    let rig: WeaponRig | null = null;
    let botRig: BotRig | null = null;
    let targetUnitSpan = 1.0;
    const isCharacter = Boolean(character);

    if (character) {
      const charTeam = resolvedCharTeam;
      botRig = this.models.createBotRig({
        bodyColor: character.bodyColor,
        trimColor: character.trimColor,
        team: charTeam,
        variant: character.id === 'char_cosmic' ? 3 : character.id === 'char_shadow' ? 2 : 0,
        charSkin: character,
      });
      botRig.hpBarBg.visible = false;
      botRig.shadow.visible = false;
      botRig.setEquippedWeapon(
        character.id === 'char_cosmic' ? 'awp' : character.id === 'char_ronin' ? 'm4a1s' : 'ak47',
        character.id === 'char_cosmic' ? 'awp_saturn' : character.id === 'char_ronin' ? 'm4a1s_ember_dragon' : null,
      );
      botRig.applyAnim({
        horizSpeed: 0,
        strafeRatio: 0,
        forwardRatio: 0,
        walkDist: 0,
        time: 0.4,
        crouching: false,
        airborne: false,
        aiming: true,
        aimPitch: 0,
        reloadProgress: 0,
        hitReact: 0,
        dead: false,
        deathProgress: 0,
        deathVariant: 0,
        dt: 0.016,
      });
      pivot = botRig.root;
      targetUnitSpan = 0.94;
    } else if (knife) {
      rig = buildKnifeRig(knife, this.textures, false, skin ?? null);
      pivot = rig.weaponPivot;
      targetUnitSpan = 0.72;
    } else if (item) {
      rig = buildWeaponRig(item, this.textures, false, skin ?? null);
      rig.muzzleFlash.visible = false;
      rig.muzzleFlash.removeFromParent();
      pivot = rig.weaponPivot;
      targetUnitSpan = 1.04;
    } else {
      return null;
    }

    const box = computeMeshBounds(pivot);
    box.getSize(_boundsSize);
    box.getCenter(_boundsCenter);

    pivot.position.set(-_boundsCenter.x, -_boundsCenter.y, -_boundsCenter.z);
    const maxDim = Math.max(_boundsSize.x, _boundsSize.y, _boundsSize.z, 0.22);
    const fitScale = targetUnitSpan / maxDim;
    const wrapper = new THREE.Group();
    wrapper.scale.setScalar(fitScale);
    wrapper.add(pivot);

    wrapper.updateMatrixWorld(true);
    const scaledBox = computeMeshBounds(wrapper);
    scaledBox.getSize(_boundsSize);
    scaledBox.getBoundingSphere(_boundsSphere);

    const entry: CachedPreviewEntry = {
      wrapper,
      rig,
      botRig,
      isCharacter,
      fitBounds: {
        width: _boundsSize.x,
        height: _boundsSize.y,
        depth: _boundsSize.z,
        radius: _boundsSphere.radius,
      },
    };

    this.cache.set(key, entry);
    if (this.cache.size > MAX_CACHE_ENTRIES) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey) {
        const evicted = this.cache.get(oldestKey);
        if (evicted && evicted.wrapper !== this.currentActive) {
          evicted.botRig?.disposeGltf?.();
          disposeObjectTree(evicted.wrapper);
          this.cache.delete(oldestKey);
        }
      }
    }
    return entry;
  }

  private ensureSize(w: number, h: number): void {
    const rw = Math.max(90, Math.round(w));
    const rh = Math.max(54, Math.round(h));
    if (rw === this.currentWidth && rh === this.currentHeight) return;
    this.currentWidth = rw;
    this.currentHeight = rh;
    this.renderer.setSize(rw, rh, false);
    if (this.composer) this.composer.setSize(rw, rh);
    if (this.bloomPass) this.bloomPass.resolution.set(rw, rh);
  }

  private ensureComposer(wantBloom: boolean, w: number, h: number): boolean {
    if (!wantBloom || this.isSoftwareGl || this.isMobile) return false;
    if (!this.composer) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.setSize(w, h);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.34, 0.3, 0.82);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    }
    return true;
  }

  public renderToTarget(
    targetCanvas: HTMLCanvasElement,
    entry: CachedPreviewEntry,
    opts: {
      width: number;
      height: number;
      transparentBg: boolean;
      enableBloom: boolean;
      yaw: number;
      pitch: number;
      elapsed: number;
      dt: number;
    },
  ): void {
    if (this.contextLost) return;
    const cw = Math.max(90, Math.round(opts.width));
    const ch = Math.max(54, Math.round(opts.height));
    this.ensureSize(cw, ch);

    if (this.currentTransparent !== opts.transparentBg) {
      this.currentTransparent = opts.transparentBg;
      if (opts.transparentBg) {
        this.renderer.setClearColor(0x000000, 0);
      } else {
        this.renderer.setClearColor(0x202933, 1);
      }
    }

    if (this.currentActive !== entry.wrapper) {
      if (this.currentActive) this.holder.remove(this.currentActive);
      this.holder.add(entry.wrapper);
      this.currentActive = entry.wrapper;
    }

    const aspect = cw / ch;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();

    const vFov = THREE.MathUtils.degToRad(this.camera.fov);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
    const fb = entry.fitBounds;
    const diagXZ = Math.hypot(fb.width, fb.depth);
    const effHalfH = Math.max(fb.height * 0.52 + diagXZ * 0.06, fb.radius * 0.36, 0.08);
    const effHalfW = Math.max(diagXZ * 0.5, fb.width * 0.52, 0.14);
    const pad = 1.24;
    const distV = (effHalfH * pad) / Math.tan(vFov / 2);
    const distH = (effHalfW * pad) / Math.tan(hFov / 2);
    const dist = Math.max(distV, distH, 0.48);

    this.camera.position.set(0, dist * 0.05, dist);
    this.camera.lookAt(0, 0, 0);

    if (entry.rig && opts.dt >= 0) {
      updateWeaponRigEffects(entry.rig, opts.elapsed, opts.dt);
    }
    if (entry.botRig && opts.dt > 0) {
      entry.botRig.applyAnim({
        horizSpeed: 0,
        strafeRatio: 0,
        forwardRatio: 0,
        walkDist: 0,
        time: opts.elapsed,
        crouching: false,
        airborne: false,
        aiming: true,
        aimPitch: 0,
        reloadProgress: 0,
        hitReact: 0,
        dead: false,
        deathProgress: 0,
        deathVariant: 0,
        dt: opts.dt,
        shooting: false,
      });
    }

    this.holder.rotation.set(opts.pitch, opts.yaw, 0);

    const useBloom = this.ensureComposer(opts.enableBloom && !opts.transparentBg, cw, ch);
    if (useBloom && this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    const dpr = this.renderer.getPixelRatio();
    const tw = Math.max(90, Math.round(cw * dpr));
    const th = Math.max(54, Math.round(ch * dpr));
    if (targetCanvas.width !== tw || targetCanvas.height !== th) {
      targetCanvas.width = tw;
      targetCanvas.height = th;
    }
    const ctx2d = targetCanvas.getContext('2d');
    if (ctx2d) {
      ctx2d.clearRect(0, 0, tw, th);
      ctx2d.drawImage(this.renderer.domElement, 0, 0, tw, th);
    }
  }
}

let sharedInstance: SharedPreviewRenderer | null = null;

function getSharedPreviewRenderer(): SharedPreviewRenderer | null {
  if (typeof document === 'undefined') return null;
  if (!sharedInstance) {
    try {
      sharedInstance = new SharedPreviewRenderer();
    } catch {
      return null;
    }
  }
  return sharedInstance;
}

export function WeaponPreview3D({
  item,
  knife,
  character,
  previewTeam,
  skin = null,
  className = 'w-full h-40 sm:h-48',
  transparentBg = false,
  interactive = true,
  enableBloom = true,
}: WeaponPreview3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<{
    entry: CachedPreviewEntry | null;
    yaw: number;
    pitch: number;
    dragStartX: number | null;
    transparentBg: boolean;
    enableBloom: boolean;
    interactive: boolean;
    renderNow: (dt: number, elapsed: number) => void;
  }>({
    entry: null,
    yaw: 1.08,
    pitch: 0.08,
    dragStartX: null,
    transparentBg,
    enableBloom,
    interactive,
    renderNow: () => {},
  });

  stateRef.current.transparentBg = transparentBg;
  stateRef.current.enableBloom = enableBloom;
  stateRef.current.interactive = interactive;

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    const shared = getSharedPreviewRenderer();
    if (!host || !canvas || !shared) return;

    const startTime = performance.now();
    let last = startTime;
    let frameId = 0;
    let isTimer = false;
    let disposed = false;

    const renderNow = (dt: number, elapsed: number) => {
      if (disposed) return;
      const st = stateRef.current;
      if (!st.entry) return;
      const w = Math.max(90, host.clientWidth || 320);
      const h = Math.max(54, host.clientHeight || 160);
      shared.renderToTarget(canvas, st.entry, {
        width: w,
        height: h,
        transparentBg: st.transparentBg,
        enableBloom: st.enableBloom,
        yaw: st.yaw,
        pitch: st.pitch,
        elapsed,
        dt,
      });
    };

    stateRef.current.renderNow = renderNow;

    const ro = new ResizeObserver(() => {
      if (disposed) return;
      renderNow(0, (performance.now() - startTime) / 1000);
    });
    ro.observe(host);

    const unsubRestore = shared.onContextRestored(() => {
      if (disposed) return;
      renderNow(0, (performance.now() - startTime) / 1000);
    });

    const entry = shared.getOrBuildEntry(item, knife, character, skin, previewTeam);
    stateRef.current.entry = entry;
    stateRef.current.yaw = character ? Math.PI + 0.22 : 1.08;
    stateRef.current.pitch = character ? 0.04 : 0.08;
    renderNow(0, 0);

    // Non-interactive banner previews render once and stay frozen (zero ongoing GPU cost!)
    if (!interactive) {
      return () => {
        disposed = true;
        unsubRestore();
        ro.disconnect();
      };
    }

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      const elapsed = (now - startTime) / 1000;
      last = now;
      const st = stateRef.current;
      if (st.dragStartX === null) st.yaw += dt * 0.55;
      renderNow(dt, elapsed);

      if (shared.isSoftwareGl) {
        isTimer = true;
        frameId = window.setTimeout(tick, 140);
      } else {
        isTimer = false;
        frameId = requestAnimationFrame(tick);
      }
    };
    if (shared.isSoftwareGl) {
      isTimer = true;
      frameId = window.setTimeout(tick, 32);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      unsubRestore();
      ro.disconnect();
      if (isTimer) window.clearTimeout(frameId);
      else cancelAnimationFrame(frameId);
    };
    // Keep one loop alive for interactive preview; prop changes update entry below instantly
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interactive]);

  // Swap cached model instantly when selected item changes (and upgrade automatically when FBX/GLTF finishes loading)
  useEffect(() => {
    const shared = getSharedPreviewRenderer();
    if (!shared) return;
    if (item && hasWeaponFbxMapping(item.id)) {
      void loadGunFbx(item.id);
    }
    const resolvedTeam: 'blue' | 'red' = character?.team ?? previewTeam ?? 'blue';
    if (character) {
      void loadCharacterGltf(resolvedTeam === 'red' ? 'punk' : 'swat');
    }
    const apply = () => {
      const entry = shared.getOrBuildEntry(item, knife, character, skin, previewTeam);
      stateRef.current.entry = entry;
      stateRef.current.yaw = character ? Math.PI + 0.22 : 1.08;
      stateRef.current.pitch = character ? 0.04 : 0.08;
      stateRef.current.renderNow(0, 0);
    };
    apply();
    const unsubGun = item
      ? onAnyGunFbxLoaded((loadedId) => {
          if (loadedId === item.id) {
            shared.evictWeapon(loadedId);
            apply();
          }
        })
      : null;
    const unsubChar = character
      ? onAnyCharacterGltfLoaded((kind) => {
          const wantKind = resolvedTeam === 'red' ? 'punk' : 'swat';
          if (kind === wantKind) {
            shared.evictCharacters();
            apply();
          }
        })
      : null;
    return () => {
      unsubGun?.();
      unsubChar?.();
    };
  }, [item, knife, character, previewTeam, skin]);

  const label = character?.nameFa ?? knife?.nameFa ?? item?.nameFa ?? 'پیش‌نمایش';

  return (
    <div
      ref={hostRef}
      className={`relative overflow-hidden ${
        transparentBg ? 'bg-transparent' : 'rounded-2xl border-2 border-[#1A1820] bg-[#202933]'
      } ${interactive ? 'cursor-grab active:cursor-grabbing' : 'pointer-events-none'} ${className}`}
      style={{ touchAction: interactive ? 'none' : undefined }}
      onPointerDown={
        interactive
          ? (e) => {
              e.currentTarget.setPointerCapture?.(e.pointerId);
              stateRef.current.dragStartX = e.clientX;
            }
          : undefined
      }
      onPointerMove={
        interactive
          ? (e) => {
              const st = stateRef.current;
              if (st.dragStartX === null) return;
              const dx = e.clientX - st.dragStartX;
              st.dragStartX = e.clientX;
              st.yaw += dx * 0.015;
              st.renderNow(0, performance.now() / 1000);
            }
          : undefined
      }
      onPointerUp={interactive ? () => { stateRef.current.dragStartX = null; } : undefined}
      onPointerCancel={interactive ? () => { stateRef.current.dragStartX = null; } : undefined}
      aria-label={`پیش‌نمایش سه‌بعدی ${label}`}
    >
      <canvas ref={canvasRef} className="block w-full h-full" />
    </div>
  );
}
