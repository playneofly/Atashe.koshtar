import * as fs from 'fs';
let code = fs.readFileSync('src/game/engine.ts', 'utf8');

if (!code.includes('private clouds: THREE.Mesh[] = [];')) {
  code = code.replace(
    'private ownedMapTextures: THREE.CanvasTexture[] = [];',
    'private ownedMapTextures: THREE.CanvasTexture[] = [];\n  private clouds: THREE.Mesh[] = [];\n  private ambientDust: THREE.Points | null = null;\n  private ambientDustGeo: THREE.BufferGeometry | null = null;'
  );
}

const targetLoadMap = 'this.ownedMapTextures.length = 0;\n    this.clouds.length = 0;';
const replacementLoadMap = `this.ownedMapTextures.length = 0;
    for (const c of this.clouds) {
      c.geometry.dispose();
      if (Array.isArray(c.material)) c.material.forEach((m: any) => m.dispose());
      else (c.material as any).dispose();
    }
    this.clouds.length = 0;
    if (this.ambientDust) {
      this.scene.remove(this.ambientDust);
      if (this.ambientDustGeo) this.ambientDustGeo.dispose();
      (this.ambientDust.material as THREE.Material).dispose();
      this.ambientDust = null;
      this.ambientDustGeo = null;
    }`;

if (code.includes(targetLoadMap)) {
  code = code.replace(targetLoadMap, replacementLoadMap);
}

const skyDomeEndTarget = `this.mapGroup.add(skyDome);`;
const atmosphericAddition = `this.mapGroup.add(skyDome);

    // Phase 4: Realistic volumetric clouds & atmospheric particles
    const cloudMat = new THREE.MeshStandardMaterial({
      color: isNightPort ? 0x1e3a60 : isKarvansara ? 0xfff3d6 : 0xf0f4f8,
      roughness: 0.9,
      metalness: 0.1,
      transparent: true,
      opacity: isNightPort ? 0.35 : 0.45,
      depthWrite: false,
    });
    const cloudGeo = new THREE.PlaneGeometry(35, 14);
    const cloudCount = isNightPort ? 14 : 10;
    for (let i = 0; i < cloudCount; i++) {
      const cm = new THREE.Mesh(cloudGeo, cloudMat);
      const angle = (i / cloudCount) * Math.PI * 2 + Math.random() * 0.4;
      const dist = 70 + Math.random() * 50;
      cm.position.set(Math.cos(angle) * dist, 45 + Math.random() * 25, Math.sin(angle) * dist);
      cm.lookAt(0, cm.position.y, 0);
      this.mapGroup.add(cm);
      this.clouds.push(cm);
    }

    // Phase 4: Ambient Dust / Haze Particles matching map quality profile
    const qProf = this.qualityProfile;
    if (!this.isSoftwareGl && qProf.particleMultiplier > 0.4) {
      const dustCount = qProf.effectiveLevel === 'high' ? 180 : 90;
      const dustGeo = new THREE.BufferGeometry();
      const positions = new Float32Array(dustCount * 3);
      for (let i = 0; i < dustCount * 3; i += 3) {
        positions[i] = (Math.random() - 0.5) * 140;
        positions[i + 1] = Math.random() * 35;
        positions[i + 2] = (Math.random() - 0.5) * 140;
      }
      dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      this.ambientDustGeo = dustGeo;
      const dustMat = new THREE.PointsMaterial({
        color: isNightPort ? 0x93c5fd : isKarvansara ? 0xfde047 : 0xe2e8f0,
        size: isNightPort ? 0.7 : 0.5,
        transparent: true,
        opacity: isNightPort ? 0.38 : 0.28,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      this.ambientDust = new THREE.Points(dustGeo, dustMat);
      this.scene.add(this.ambientDust);
    }`;

if (code.includes(skyDomeEndTarget) && !code.includes('Phase 4: Realistic volumetric clouds')) {
  code = code.replace(skyDomeEndTarget, atmosphericAddition);
}

fs.writeFileSync('src/game/engine.ts', code, 'utf8');
console.log('Atmospheric effects patch script executed successfully.');
