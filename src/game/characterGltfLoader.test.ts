import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import {
  REQUIRED_CHARACTER_BONES,
  collectCharacterBoneRefs,
  findCharacterBone,
} from './characterGltfLoader';

interface RawGltfNode {
  name?: string;
  children?: number[];
}

interface RawGltf {
  nodes: RawGltfNode[];
  animations: Array<{ name: string }>;
}

/**
 * Simulates THREE.GLTFLoader node naming by running every node name through
 * THREE.PropertyBinding.sanitizeNodeName (which strips dots like Wrist.R -> WristR).
 */
function buildSanitizedHierarchy(gltf: RawGltf): THREE.Group {
  const root = new THREE.Group();
  const objs = gltf.nodes.map((n) => {
    const o = new THREE.Bone();
    o.name = n.name ? THREE.PropertyBinding.sanitizeNodeName(n.name) : '';
    return o;
  });
  const hasParent = new Set<number>();
  gltf.nodes.forEach((n, idx) => {
    for (const childIdx of n.children ?? []) {
      hasParent.add(childIdx);
      objs[idx].add(objs[childIdx]);
    }
  });
  objs.forEach((o, idx) => {
    if (!hasParent.has(idx)) root.add(o);
  });
  return root;
}

const REQUIRED_CLIPS = [
  'Idle_Gun_Pointing',
  'Idle_Gun',
  'Run',
  'Run_Back',
  'Run_Left',
  'Run_Right',
  'Run_Shoot',
  'Gun_Shoot',
  'HitRecieve',
  'Death',
];

for (const file of ['Swat.gltf', 'Punk.gltf']) {
  test(`${file}: all required bones are found after GLTFLoader name sanitization`, () => {
    const fullPath = path.resolve(process.cwd(), 'public/models/characters', file);
    const gltf = JSON.parse(fs.readFileSync(fullPath, 'utf8')) as RawGltf;
    const hierarchy = buildSanitizedHierarchy(gltf);

    // Sanity check: confirm GLTFLoader really strips dots (so raw lookup would fail)
    assert.equal(
      hierarchy.getObjectByName('Wrist.R'),
      undefined,
      `${file} should have sanitized Wrist.R -> WristR`,
    );
    assert.ok(
      findCharacterBone(hierarchy, 'Wrist.R'),
      `${file} findCharacterBone('Wrist.R') must resolve WristR`,
    );

    const bones = collectCharacterBoneRefs(hierarchy);
    for (const [key, rawName] of Object.entries(REQUIRED_CHARACTER_BONES)) {
      const resolved = bones[key as keyof typeof bones];
      assert.ok(
        resolved !== null,
        `${file} missing required bone "${key}" (raw GLTF name "${rawName}")`,
      );
    }
  });

  test(`${file}: all required combat and locomotion animation clips exist`, () => {
    const fullPath = path.resolve(process.cwd(), 'public/models/characters', file);
    const gltf = JSON.parse(fs.readFileSync(fullPath, 'utf8')) as RawGltf;
    const names = new Set(gltf.animations.map((a) => a.name));
    for (const clip of REQUIRED_CLIPS) {
      assert.ok(names.has(clip), `${file} missing required clip "${clip}"`);
    }
  });
}
