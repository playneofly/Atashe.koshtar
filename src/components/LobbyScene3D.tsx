import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { CheckCircle2, Crown, Radio, Wifi, X } from 'lucide-react';
import { getEffectiveCharacterSkinForTeam } from '../game/cosmetics';
import { connectionLabelFa, pingColorClass } from '../game/lobbyLogic';
import { BotRig, FpsModelFactory } from '../game/models';
import { LobbyPlayer } from '../game/onlineTypes';
import { toFaDigits } from '../game/rules';
import { createFpsTextures } from '../game/textures';

interface LobbyScene3DProps {
  players: LobbyPlayer[];
  hostUid: string;
  myUid: string;
  onKick?: (uid: string) => void;
}

interface ProjectedTag {
  uid: string;
  x: number;
  y: number;
  visible: boolean;
}

interface RigEntry {
  rig: BotRig;
  characterId: string;
  team: 'blue' | 'red';
  slotIdx: number;
  basePos: THREE.Vector3;
}

// CS2-style dual V-formation (5 slots Blue on left, 5 slots Red on right)
function getSlotWorldPos(team: 'blue' | 'red', idx: number): { x: number; z: number; yaw: number } {
  const side = team === 'blue' ? -1 : 1;
  // Center front -> slightly angled staggered wings
  const offsets: [number, number][] = [
    [2.3, 0.7],
    [3.5, 0.05],
    [4.7, -0.75],
    [1.6, -1.15],
    [3.1, -1.55],
  ];
  const [ox, oz] = offsets[idx % offsets.length];
  const x = side * ox;
  const z = oz;
  const yaw = Math.atan2(-x * 0.25, 5.5 - z) + Math.PI;
  return { x, z, yaw };
}

function disposeObjectResources(root: THREE.Object3D, skipMat?: THREE.Material): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !geos.has(mesh.geometry)) {
      geos.add(mesh.geometry);
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of list) {
        if (m && m !== skipMat && !mats.has(m)) {
          mats.add(m);
          m.dispose();
        }
      }
    }
  });
}

export function LobbyScene3D({ players, hostUid, myUid, onKick }: LobbyScene3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const modelsRef = useRef<FpsModelFactory | null>(null);
  const rigsRef = useRef<Map<string, RigEntry>>(new Map());
  const playersRef = useRef<LobbyPlayer[]>(players);
  const [tags, setTags] = useState<ProjectedTag[]>([]);
  const lastTagPushRef = useRef(0);

  playersRef.current = players;

  // Initialize Three.js studio scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    const camera = new THREE.PerspectiveCamera(44, w / h, 0.2, 80);
    camera.position.set(0, 2.35, 8.2);
    camera.lookAt(0, 1.05, -0.4);
    cameraRef.current = camera;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x131926);
    scene.fog = new THREE.Fog(0x131926, 12, 34);
    sceneRef.current = scene;

    // Static studio lights (zero runtime add/remove)
    const hemi = new THREE.HemisphereLight(0xaed6ff, 0x263238, 1.25);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff3d4, 1.55);
    keyLight.position.set(5, 10, 9);
    scene.add(keyLight);

    const blueRim = new THREE.DirectionalLight(0x4fc3f7, 0.9);
    blueRim.position.set(-9, 4, -4);
    scene.add(blueRim);

    const redRim = new THREE.DirectionalLight(0xff7043, 0.9);
    redRim.position.set(9, 4, -4);
    scene.add(redRim);

    // Arena floor + dual team podium glow rings
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(18, 40),
      new THREE.MeshStandardMaterial({ color: 0x1b2333, roughness: 0.72, metalness: 0.22 }),
    );
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    const makeTeamRing = (x: number, color: number) => {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(2.7, 3.05, 42),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(x, 0.02, -0.25);
      scene.add(ring);

      const disc = new THREE.Mesh(
        new THREE.CircleGeometry(2.7, 36),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.09, side: THREE.DoubleSide }),
      );
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(x, 0.015, -0.25);
      scene.add(disc);
    };
    makeTeamRing(-3.1, 0x4fc3f7);
    makeTeamRing(3.1, 0xff5252);

    // Subtle floating embers/dust particles
    const pCount = 56;
    const pPos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      pPos[i * 3] = (Math.random() - 0.5) * 16;
      pPos[i * 3 + 1] = 0.4 + Math.random() * 5.2;
      pPos[i * 3 + 2] = (Math.random() - 0.5) * 8 - 1;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const pMat = new THREE.PointsMaterial({ color: 0xffd54f, size: 0.085, transparent: true, opacity: 0.55 });
    const particles = new THREE.Points(pGeo, pMat);
    scene.add(particles);

    const textures = createFpsTextures(2);
    const models = new FpsModelFactory(textures);
    modelsRef.current = models;

    const handleResize = () => {
      const cw = Math.max(1, container.clientWidth);
      const ch = Math.max(1, container.clientHeight);
      camera.aspect = cw / ch;
      // Pull camera back slightly on narrower landscape/portrait viewports so all 10 slots fit
      camera.position.z = cw / ch < 1.55 ? 10.6 : 8.2;
      camera.updateProjectionMatrix();
      renderer.setSize(cw, ch, false);
    };
    handleResize();

    const ro = new ResizeObserver(handleResize);
    ro.observe(container);

    const projVec = new THREE.Vector3();
    let frameId = 0;
    let disposed = false;
    let startTs = performance.now();

    let contextLost = false;
    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
    };
    const onContextRestored = () => {
      contextLost = false;
      startTs = performance.now();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const tick = () => {
      if (disposed) return;
      if (contextLost) {
        frameId = requestAnimationFrame(tick);
        return;
      }
      const now = performance.now();
      const t = (now - startTs) * 0.001;

      // Subtle cinematic camera sway
      camera.position.x = Math.sin(t * 0.25) * 0.35;
      camera.lookAt(0, 1.05, -0.4);
      particles.rotation.y = t * 0.04;

      rigsRef.current.forEach((entry, uid) => {
        const idxOffset = entry.slotIdx * 0.9;
        entry.rig.applyAnim({
          horizSpeed: 0,
          strafeRatio: 0,
          forwardRatio: 0,
          walkDist: 0,
          time: t + idxOffset,
          crouching: false,
          airborne: false,
          aiming: false,
          aimPitch: 0,
          reloadProgress: 0,
          hitReact: 0,
          dead: false,
          deathProgress: 0,
          deathVariant: 0,
        });
        entry.rig.root.position.copy(entry.basePos);
        if (uid === myUid) {
          entry.rig.bodyPivot.rotation.y += Math.sin(t * 0.8) * 0.0005;
        }
      });

      renderer.render(scene, camera);

      // Update projected HTML overlays at ~20 Hz to stay super light on mobile
      if (now - lastTagPushRef.current > 50) {
        lastTagPushRef.current = now;
        const cw = Math.max(1, container.clientWidth);
        const ch = Math.max(1, container.clientHeight);
        const nextTags: ProjectedTag[] = [];
        rigsRef.current.forEach((entry, uid) => {
          projVec.set(entry.basePos.x, entry.basePos.y - 0.12, entry.basePos.z);
          projVec.project(camera);
          nextTags.push({
            uid,
            x: (projVec.x * 0.5 + 0.5) * cw,
            y: (-projVec.y * 0.5 + 0.5) * ch,
            visible: projVec.z >= -1 && projVec.z <= 1,
          });
        });
        setTags(nextTags);
      }

      frameId = requestAnimationFrame(tick);
    };
    frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      rigsRef.current.forEach((entry) => {
        disposeObjectResources(entry.rig.root, models.outlineMat);
      });
      rigsRef.current.clear();
      disposeObjectResources(scene, models.outlineMat);
      models.outlineMat.dispose();
      textures.dispose();
      renderer.dispose();
      renderer.forceContextLoss?.();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneRef.current = null;
      modelsRef.current = null;
    };
  }, [myUid]);

  // Synchronize player rigs when roster, skins, or teams change
  useEffect(() => {
    const scene = sceneRef.current;
    const models = modelsRef.current;
    if (!scene || !models) return;

    const bluePlayers = players.filter((p) => p.team === 'blue').sort((a, b) => a.joinedAt - b.joinedAt);
    const redPlayers = players.filter((p) => p.team === 'red').sort((a, b) => a.joinedAt - b.joinedAt);
    const activeIds = new Set(players.map((p) => p.uid));

    // Remove departed players
    for (const [uid, entry] of rigsRef.current.entries()) {
      if (!activeIds.has(uid)) {
        scene.remove(entry.rig.root);
        disposeObjectResources(entry.rig.root, models.outlineMat);
        rigsRef.current.delete(uid);
      }
    }

    const placeTeam = (list: LobbyPlayer[], team: 'blue' | 'red') => {
      list.forEach((p, idx) => {
        const pos = getSlotWorldPos(team, idx);
        const existing = rigsRef.current.get(p.uid);
        if (existing && existing.characterId === p.characterId && existing.team === team) {
          existing.slotIdx = idx;
          existing.basePos.set(pos.x, 0, pos.z);
          existing.rig.bodyPivot.rotation.y = pos.yaw;
          return;
        }
        if (existing) {
          scene.remove(existing.rig.root);
          disposeObjectResources(existing.rig.root, models.outlineMat);
          rigsRef.current.delete(p.uid);
        }
        const charSkin = getEffectiveCharacterSkinForTeam(p.characterId, team);
        const rig = models.createBotRig({
          bodyColor: team === 'blue' ? 0x2980b9 : 0xe55039,
          trimColor: team === 'blue' ? 0x4fc3f7 : 0xff7043,
          team,
          variant: idx,
          charSkin,
        });
        rig.root.position.set(pos.x, 0, pos.z);
        rig.bodyPivot.rotation.y = pos.yaw;
        rig.hpBarBg.visible = false;
        rig.gunFlash.visible = false;
        rig.setWeaponKind(p.equippedWeaponId === 'awp' ? 'sniper' : 'rifle');
        scene.add(rig.root);
        rigsRef.current.set(p.uid, {
          rig,
          characterId: p.characterId,
          team,
          slotIdx: idx,
          basePos: new THREE.Vector3(pos.x, 0, pos.z),
        });
      });
    };

    placeTeam(bluePlayers, 'blue');
    placeTeam(redPlayers, 'red');
  }, [players]);

  const byUid = new Map(players.map((p) => [p.uid, p]));
  const amHost = myUid === hostUid;

  return (
    <div className="absolute inset-0 w-full h-full overflow-hidden">
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Projected crisp HTML nameplates under each 3D character */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        {tags.map((tag) => {
          if (!tag.visible) return null;
          const p = byUid.get(tag.uid);
          if (!p) return null;
          const isHost = p.uid === hostUid;
          const isBlue = p.team === 'blue';
          return (
            <div
              key={p.uid}
              dir="rtl"
              data-testid={`lobby-tag-${p.uid}`}
              className="absolute -translate-x-1/2 -translate-y-1 flex flex-col items-center gap-0.5 pointer-events-auto"
              style={{ left: `${tag.x}px`, top: `${tag.y}px` }}
            >
              <div
                className={`flex items-center gap-1 px-2 py-0.5 rounded-xl border-2 text-[10px] sm:text-[11px] font-black shadow-md whitespace-nowrap ${
                  isBlue
                    ? 'bg-[#0C2540]/92 border-[#4FC3F7] text-[#E3F2FD]'
                    : 'bg-[#3D1414]/92 border-[#FF5252] text-[#FFEBEE]'
                }`}
              >
                {isHost && <Crown className="w-3 h-3 text-[#FFD54F] shrink-0" aria-label="میزبان" />}
                <span className="max-w-[78px] sm:max-w-[100px] truncate">{p.name}</span>
                {p.ready && (
                  <CheckCircle2 className="w-3 h-3 text-[#2ED573] shrink-0" aria-label="آماده" />
                )}
                {amHost && !isHost && onKick && (
                  <button
                    type="button"
                    aria-label={`اخراج ${p.name}`}
                    onClick={() => onKick(p.uid)}
                    className="mr-0.5 w-4 h-4 rounded-full bg-[#FF5252] hover:bg-[#FF6B6B] text-white flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1 px-1.5 py-0.5 rounded-lg bg-[#101622]/85 text-[9px] font-black border border-white/15 whitespace-nowrap">
                {p.connectionType === 'relay' ? (
                  <Radio className="w-2.5 h-2.5 text-[#FFD54F]" />
                ) : (
                  <Wifi className={`w-2.5 h-2.5 ${p.connectionType === 'webrtc' ? 'text-[#2ED573]' : 'text-[#4FC3F7]'}`} />
                )}
                <span className="text-white/90">{connectionLabelFa(p.connectionType)}</span>
                {p.connectionType !== 'host' && (
                  <span className={`tabular-nums ${pingColorClass(p.pingMs)}`}>
                    {p.pingMs > 0 ? `${toFaDigits(p.pingMs)}ms` : '…'}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
