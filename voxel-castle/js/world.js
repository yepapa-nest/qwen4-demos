import * as THREE from 'three';
import { VoxelBatch, rand } from './voxel.js';

export const R = 60; // terrain half-size
const GRASS = ['#5d9b4a', '#63a24e', '#589343', '#6bab55'];
const GRAVEL = ['#9b9789', '#8f8b7e', '#a5a193'];
const pick = a => a[Math.floor(Math.random() * a.length)];

export function buildWorld(scene) {
  const t = new VoxelBatch(); // terrain
  const w = new VoxelBatch(); // moat water

  for (let x = -R; x < R; x++) for (let z = -R; z < R; z++) {
    const ch = Math.max(Math.abs(x), Math.abs(z));
    const road = Math.abs(x) <= 2 && z >= 23; // road from the south gate
    if (ch >= 26 && ch <= 30) {               // moat: carved dip + water
      t.box(x, -3, z, 1, 2, 1, '#4e3d29');
      w.box(x, -1, z, 1, 0.8, 1, '#3a76a8');
    } else if (road) {
      t.box(x, -1, z, 1, 1, 1, pick(GRAVEL));
    } else {
      t.box(x, -1, z, 1, 1, 1, Math.random() < 0.09 ? '#7fae57' : pick(GRASS));
    }
  }

  // forest + boulders outside the moat
  for (let i = 0; i < 110; i++) {
    const x = Math.round(rand(-R + 3, R - 4)), z = Math.round(rand(-R + 3, R - 4));
    if (Math.max(Math.abs(x), Math.abs(z)) < 34 || (Math.abs(x) <= 4 && z > 18)) continue;
    addTree(t, x, z);
  }
  for (let i = 0; i < 45; i++) {
    const x = Math.round(rand(-R + 3, R - 4)), z = Math.round(rand(-R + 3, R - 4));
    if (Math.max(Math.abs(x), Math.abs(z)) < 34 || (Math.abs(x) <= 4 && z > 18)) continue;
    const s = rand(0.8, 2.2);
    t.box(x, 0, z, s, s * 0.75, s * rand(0.8, 1.3), pick(['#7d7f83', '#6f7175', '#8a8c90']));
  }

  const terrain = t.build(scene);
  const water = w.build(scene, { opacity: 0.78 });
  const clouds = buildClouds(scene);
  return { terrain, water, clouds };
}

function addTree(t, x, z) {
  const h = rand(1.6, 3.4);
  t.box(x, 0, z, 0.8, h, 0.8, pick(['#6e4f30', '#7a5936', '#63482c']));
  t.box(x, h - 0.3, z, 3.6, 1.5, 3.6, pick(['#3f7d3a', '#437f37']));
  t.box(x, h + 1.0, z, 2.7, 1.3, 2.7, '#4a8c44');
  t.box(x, h + 2.1, z, 1.5, 1.2, 1.5, '#569a4e');
}

function buildClouds(scene) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.92 });
  const clouds = [];
  for (let i = 0; i < 7; i++) {
    const g = new THREE.Group();
    const n = 4 + Math.floor(Math.random() * 4);
    for (let j = 0; j < n; j++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(rand(4, 9), rand(1.4, 2.6), rand(3, 6)), mat);
      m.position.set(rand(-6, 6), rand(-0.6, 0.6), rand(-3, 3));
      g.add(m);
    }
    g.position.set(rand(-140, 140), rand(36, 50), rand(-140, 140));
    g.userData.speed = rand(0.8, 2.2);
    g.children.forEach(c => { c.castShadow = false; });
    scene.add(g); clouds.push(g);
  }
  return clouds;
}
