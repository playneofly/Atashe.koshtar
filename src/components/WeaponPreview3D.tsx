import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { ArsenalItem } from '../game/arsenal';
import { createFpsTextures, FpsTextures } from '../game/textures';
import { buildWeaponRig } from '../game/weaponBuilder';
import { buildProceduralWeaponEnv } from '../game/weaponParts';

interface WeaponPreview3DProps {
  item: ArsenalItem;
  className?: string;
}

function computeMeshBounds(root: THREE.Object3D): THREE.Box3 {
  const box = new THREE.Box3();
  const childBox = new THREE.Box3();
  root.updateMatrixWorld(true);
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.visible) {
      childBox.setFromObject(obj);
      box.union(childBox);
    }
  });
  return box;
}

export function WeaponPreview3D({ item, className = 'w-full h-40 sm:h-48' }: WeaponPreview3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    holder: THREE.Group;
    renderer: THREE.WebGLRenderer;
    textures: FpsTextures;
    envMap: THREE.Texture;
    isSoftwareGl: boolean;
    activeMesh: THREE.Object3D | null;
    yaw: number;
    dragStartX: number | null;
    frameId: number;
    isTimer: boolean;
    disposed: boolean;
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
      alpha: false,
      powerPreference: 'low-power',
      preserveDrawingBuffer: true,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    renderer.setClearColor(0x232d35, 1);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));

    const w = Math.max(120, el.clientWidth || 320);
    const h = Math.max(90, el.clientHeight || 160);
    renderer.setSize(w, h, false);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const textures = createFpsTextures(Math.min(4, renderer.capabilities.getMaxAnisotropy()));
    const envMap = buildProceduralWeaponEnv(renderer);
    scene.environment = envMap;

    const ambient = new THREE.AmbientLight(0xffffff, 0.7);
    scene.add(ambient);
    const hemi = new THREE.HemisphereLight(0xdaf0ff, 0x5c5346, 1.15);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff5dc, 2.3);
    key.position.set(2.4, 3.0, 3.4);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xffdfb0, 0.9);
    fill.position.set(-2.5, 0.4, 2.2);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(0x69d2ff, 1.65);
    rim.position.set(-1.8, 2.2, -3.0);
    scene.add(rim);

    const camera = new THREE.PerspectiveCamera(32, w / h, 0.05, 20);
    camera.position.set(0, 0.12, 1.34);
    camera.lookAt(0, 0, 0);

    const holder = new THREE.Group();
    scene.add(holder);

    const ctx = {
      scene,
      camera,
      holder,
      renderer,
      textures,
      envMap,
      isSoftwareGl,
      activeMesh: null as THREE.Object3D | null,
      yaw: 0.92,
      dragStartX: null as number | null,
      frameId: 0,
      isTimer: false,
      disposed: false,
    };
    stateRef.current = ctx;

    const ro = new ResizeObserver(() => {
      if (ctx.disposed) return;
      const nw = Math.max(80, el.clientWidth);
      const nh = Math.max(60, el.clientHeight);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh, false);
      renderer.render(scene, camera);
    });
    ro.observe(el);

    let last = performance.now();
    const tick = () => {
      if (ctx.disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (ctx.dragStartX === null) ctx.yaw += dt * 0.55;
      ctx.holder.rotation.set(0.08, ctx.yaw, 0);
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        ctx.isTimer = true;
        ctx.frameId = window.setTimeout(tick, 140);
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
      textures.dispose();
      envMap.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === el) el.removeChild(renderer.domElement);
      stateRef.current = null;
    };
  }, []);

  useEffect(() => {
    const ctx = stateRef.current;
    if (!ctx) return;
    if (ctx.activeMesh) {
      ctx.holder.remove(ctx.activeMesh);
      ctx.activeMesh = null;
    }

    const rig = buildWeaponRig(item, ctx.textures, false);
    const pivot = rig.weaponPivot;

    rig.muzzleFlash.visible = false;
    rig.muzzleFlash.removeFromParent();

    const box = computeMeshBounds(pivot);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    pivot.position.set(-center.x, -center.y, -center.z);
    const maxDim = Math.max(size.x, size.y, size.z, 0.22);
    const fitScale = 0.96 / maxDim;
    const wrapper = new THREE.Group();
    wrapper.scale.setScalar(fitScale);
    wrapper.add(pivot);

    ctx.holder.add(wrapper);
    ctx.activeMesh = wrapper;
    ctx.yaw = 1.05;
    ctx.holder.rotation.set(0.08, ctx.yaw, 0);
    ctx.renderer.render(ctx.scene, ctx.camera);
  }, [item]);

  return (
    <div
      ref={hostRef}
      className={`relative rounded-2xl border-2 border-[#1A1820] overflow-hidden cursor-grab active:cursor-grabbing bg-[#232d35] ${className}`}
      style={{ touchAction: 'none' }}
      onPointerDown={(e) => {
        if (!stateRef.current) return;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        stateRef.current.dragStartX = e.clientX;
      }}
      onPointerMove={(e) => {
        const ctx = stateRef.current;
        if (!ctx || ctx.dragStartX === null) return;
        const dx = e.clientX - ctx.dragStartX;
        ctx.dragStartX = e.clientX;
        ctx.yaw += dx * 0.015;
        ctx.holder.rotation.set(0.08, ctx.yaw, 0);
        ctx.renderer.render(ctx.scene, ctx.camera);
      }}
      onPointerUp={() => { if (stateRef.current) stateRef.current.dragStartX = null; }}
      onPointerCancel={() => { if (stateRef.current) stateRef.current.dragStartX = null; }}
      aria-label={`پیش‌نمایش سه‌بعدی ${item.nameFa}`}
    />
  );
}
