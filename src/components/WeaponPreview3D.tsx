import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ArsenalItem } from '../game/arsenal';
import { CharacterSkinDef, CosmeticSkinDef, KnifeDef } from '../game/cosmetics';
import { FpsModelFactory } from '../game/models';
import { createFpsTextures, FpsTextures } from '../game/textures';
import { buildKnifeRig, buildWeaponRig, updateWeaponRigEffects, WeaponRig } from '../game/weaponBuilder';
import { buildProceduralWeaponEnv } from '../game/weaponParts';

interface WeaponPreview3DProps {
  item?: ArsenalItem;
  knife?: KnifeDef;
  character?: CharacterSkinDef;
  skin?: CosmeticSkinDef | null;
  className?: string;
  transparentBg?: boolean;
  interactive?: boolean;
  enableBloom?: boolean;
}

const _boundsBox = new THREE.Box3();
const _childBox = new THREE.Box3();
const _boundsSize = new THREE.Vector3();
const _boundsCenter = new THREE.Vector3();
const _boundsSphere = new THREE.Sphere();

function computeMeshBounds(root: THREE.Object3D): THREE.Box3 {
  _boundsBox.makeEmpty();
  root.updateMatrixWorld(true);
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.visible) {
      _childBox.setFromObject(obj);
      _boundsBox.union(_childBox);
    }
  });
  return _boundsBox.clone();
}

export function WeaponPreview3D({
  item,
  knife,
  character,
  skin = null,
  className = 'w-full h-40 sm:h-48',
  transparentBg = false,
  interactive = true,
  enableBloom = true,
}: WeaponPreview3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    holder: THREE.Group;
    renderer: THREE.WebGLRenderer;
    composer: EffectComposer | null;
    bloomPass: UnrealBloomPass | null;
    textures: FpsTextures;
    models: FpsModelFactory;
    envMap: THREE.Texture;
    isSoftwareGl: boolean;
    activeMesh: THREE.Object3D | null;
    activeRig: WeaponRig | null;
    fitBounds: { width: number; height: number; depth: number; radius: number };
    yaw: number;
    pitch: number;
    dragStartX: number | null;
    frameId: number;
    isTimer: boolean;
    disposed: boolean;
    fitCamera: () => void;
    renderFrame: () => void;
  } | null>(null);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    const isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: transparentBg,
      powerPreference: 'low-power',
      preserveDrawingBuffer: true,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    if (transparentBg) {
      renderer.setClearColor(0x000000, 0);
    } else {
      renderer.setClearColor(0x202933, 1);
    }
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));

    const w = Math.max(90, el.clientWidth || 320);
    const h = Math.max(54, el.clientHeight || 160);
    renderer.setSize(w, h, false);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const textures = createFpsTextures(Math.min(4, renderer.capabilities.getMaxAnisotropy()));
    const models = new FpsModelFactory(textures);
    const envMap = buildProceduralWeaponEnv(renderer);
    scene.environment = envMap;

    const ambient = new THREE.AmbientLight(0xffffff, 0.78);
    scene.add(ambient);
    const hemi = new THREE.HemisphereLight(0xdaf0ff, 0x5c5346, 1.22);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff5dc, 2.35);
    key.position.set(2.4, 3.0, 3.4);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xffdfb0, 0.95);
    fill.position.set(-2.5, 0.4, 2.2);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(0x69d2ff, 1.65);
    rim.position.set(-1.8, 2.2, -3.0);
    scene.add(rim);

    const camera = new THREE.PerspectiveCamera(34, w / h, 0.04, 25);
    camera.position.set(0, 0.08, 1.4);
    camera.lookAt(0, 0, 0);

    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (!isSoftwareGl && enableBloom && !transparentBg) {
      composer = new EffectComposer(renderer);
      composer.setSize(w, h);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.36, 0.32, 0.8);
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
    }

    const holder = new THREE.Group();
    scene.add(holder);

    const fitBounds = { width: 0.9, height: 0.45, depth: 0.45, radius: 0.55 };

    const fitCamera = () => {
      const cw = Math.max(80, el.clientWidth || w);
      const ch = Math.max(48, el.clientHeight || h);
      const aspect = cw / ch;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();

      const vFov = THREE.MathUtils.degToRad(camera.fov);
      const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);

      // Fit camera tightly to actual silhouette + slight rotation margin without shrinking long rifles
      const spanXZ = Math.hypot(fitBounds.width * 0.92, fitBounds.depth);
      const effHalfH = Math.max(fitBounds.height * 0.56, fitBounds.radius * 0.28, 0.08);
      const effHalfW = Math.max(spanXZ * 0.5, fitBounds.width * 0.54, 0.14);
      const pad = 1.18;

      const distV = (effHalfH * pad) / Math.tan(vFov / 2);
      const distH = (effHalfW * pad) / Math.tan(hFov / 2);
      const dist = Math.max(distV, distH, 0.42);

      camera.position.set(0, dist * 0.05, dist);
      camera.lookAt(0, 0, 0);
    };

    const renderFrame = () => {
      if (composer) composer.render();
      else renderer.render(scene, camera);
    };

    const ctx = {
      scene,
      camera,
      holder,
      renderer,
      composer,
      bloomPass,
      textures,
      models,
      envMap,
      isSoftwareGl,
      activeMesh: null as THREE.Object3D | null,
      activeRig: null as WeaponRig | null,
      fitBounds,
      yaw: 0.96,
      pitch: 0.08,
      dragStartX: null as number | null,
      frameId: 0,
      isTimer: false,
      disposed: false,
      fitCamera,
      renderFrame,
    };
    stateRef.current = ctx;

    const ro = new ResizeObserver(() => {
      if (ctx.disposed) return;
      const nw = Math.max(80, el.clientWidth);
      const nh = Math.max(48, el.clientHeight);
      renderer.setSize(nw, nh, false);
      if (composer) composer.setSize(nw, nh);
      if (bloomPass) bloomPass.resolution.set(nw, nh);
      fitCamera();
      renderFrame();
    });
    ro.observe(el);

    const startTime = performance.now();
    let last = startTime;
    const tick = () => {
      if (ctx.disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      const elapsed = (now - startTime) / 1000;
      last = now;
      if (ctx.dragStartX === null) ctx.yaw += dt * 0.55;
      if (ctx.activeRig) {
        updateWeaponRigEffects(ctx.activeRig, elapsed, dt);
      }
      ctx.holder.rotation.set(ctx.pitch, ctx.yaw, 0);
      renderFrame();

      if (isSoftwareGl) {
        ctx.isTimer = true;
        ctx.frameId = window.setTimeout(tick, 135);
      } else {
        ctx.isTimer = false;
        ctx.frameId = requestAnimationFrame(tick);
      }
    };
    ctx.frameId = isSoftwareGl ? window.setTimeout(tick, 16) : requestAnimationFrame(tick);

    return () => {
      ctx.disposed = true;
      ro.disconnect();
      if (ctx.isTimer) window.clearTimeout(ctx.frameId);
      else cancelAnimationFrame(ctx.frameId);
      bloomPass?.dispose();
      composer?.dispose();
      textures.dispose();
      envMap.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === el) el.removeChild(renderer.domElement);
      stateRef.current = null;
    };
  }, [transparentBg, enableBloom]);

  useEffect(() => {
    const ctx = stateRef.current;
    if (!ctx) return;
    if (ctx.activeMesh) {
      ctx.holder.remove(ctx.activeMesh);
      ctx.activeMesh = null;
      ctx.activeRig = null;
    }

    let pivot: THREE.Object3D;
    let rig: WeaponRig | null = null;
    let targetUnitSpan = 1.0;

    if (character) {
      const botRig = ctx.models.createBotRig({
        bodyColor: character.bodyColor,
        trimColor: character.trimColor,
        team: 'blue',
        variant: character.id === 'char_cosmic' ? 3 : character.id === 'char_shadow' ? 2 : 0,
        charSkin: character,
      });
      botRig.hpBarBg.visible = false;
      botRig.shadow.visible = false;
      botRig.setWeaponKind('rifle');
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
      });
      pivot = botRig.root;
      targetUnitSpan = 0.92;
    } else if (knife) {
      rig = buildKnifeRig(knife, ctx.textures, false, skin);
      pivot = rig.weaponPivot;
      targetUnitSpan = 0.72;
    } else if (item) {
      rig = buildWeaponRig(item, ctx.textures, false, skin);
      rig.muzzleFlash.visible = false;
      rig.muzzleFlash.removeFromParent();
      pivot = rig.weaponPivot;
      targetUnitSpan = 1.04;
    } else {
      return;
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

    // Record exact scaled bounding dimensions for aspect-aware camera auto-fitting
    wrapper.updateMatrixWorld(true);
    const scaledBox = computeMeshBounds(wrapper);
    scaledBox.getSize(_boundsSize);
    scaledBox.getBoundingSphere(_boundsSphere);
    ctx.fitBounds = {
      width: _boundsSize.x,
      height: _boundsSize.y,
      depth: _boundsSize.z,
      radius: _boundsSphere.radius,
    };

    ctx.holder.add(wrapper);
    ctx.activeMesh = wrapper;
    ctx.activeRig = rig;
    ctx.yaw = character ? 0.38 : 1.08;
    ctx.pitch = character ? 0.04 : 0.08;
    ctx.holder.rotation.set(ctx.pitch, ctx.yaw, 0);
    ctx.fitCamera();
    ctx.renderFrame();
  }, [item, knife, character, skin]);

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
              if (!stateRef.current) return;
              e.currentTarget.setPointerCapture?.(e.pointerId);
              stateRef.current.dragStartX = e.clientX;
            }
          : undefined
      }
      onPointerMove={
        interactive
          ? (e) => {
              const ctx = stateRef.current;
              if (!ctx || ctx.dragStartX === null) return;
              const dx = e.clientX - ctx.dragStartX;
              ctx.dragStartX = e.clientX;
              ctx.yaw += dx * 0.015;
              ctx.holder.rotation.set(ctx.pitch, ctx.yaw, 0);
              ctx.renderFrame();
            }
          : undefined
      }
      onPointerUp={interactive ? () => { if (stateRef.current) stateRef.current.dragStartX = null; } : undefined}
      onPointerCancel={interactive ? () => { if (stateRef.current) stateRef.current.dragStartX = null; } : undefined}
      aria-label={`پیش‌نمایش سه‌بعدی ${label}`}
    />
  );
}
