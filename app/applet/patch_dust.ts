import * as fs from 'fs';
let code = fs.readFileSync('src/game/engine.ts', 'utf8');

const target = `if (isNightPort) {
      this.nightPortVisuals = buildNightPortVisuals(mapData, this.textures, this.isSoftwareGl);`;

const dustCreation = `
    // Phase 4: Ambient Dust / Haze Particles matching map quality profile
    if (this.ambientDust) {
      this.scene.remove(this.ambientDust);
      if (this.ambientDustGeo) this.ambientDustGeo.dispose();
      (this.ambientDust.material as THREE.Material).dispose();
      this.ambientDust = null;
      this.ambientDustGeo = null;
    }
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
    }

    if (isNightPort) {
      this.nightPortVisuals = buildNightPortVisuals(mapData, this.textures, this.isSoftwareGl);`;

if (code.includes(target) && !code.includes('this.ambientDustGeo')) {
  code = code.replace(target, dustCreation);
  fs.writeFileSync('src/game/engine.ts', code, 'utf8');
  console.log('Ambient dust injected successfully.');
}
