import * as THREE from 'three';

const STONE = '#a49f93', DARK = '#8f8b82', SLATE = '#54617a',
      WOOD = '#6e4f30', WOOD_D = '#4a3623', GOLD = '#d8a93c';

const flameMat = new THREE.MeshStandardMaterial({ color: 0xff7b24, emissive: 0xff9a3c, emissiveIntensity: 1.4 });
const flagMat = new THREE.MeshStandardMaterial({ color: 0xb32633, roughness: 0.9 });
const poleMat = new THREE.MeshStandardMaterial({ color: 0x4b4f55, roughness: 0.6 });

export function torch(b, flames, lights, scene, x, y, z) {
  b.box(x, y, z, 0.3, 0.9, 0.3, WOOD); // handle
  const f = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), flameMat);
  f.position.set(x, y + 1.15, z);
  const l = new THREE.PointLight(0xff8c3a, 1.2, 20, 2);
  l.position.copy(f.position);
  scene.add(f, l);
  flames.push(f); lights.push(l);
}

export function flag(b, flags, scene, x, y, z, h = 4) {
  b.box(x, y, z, 0.18, h, 0.18, WOOD_D);
  const g = new THREE.Group();
  g.position.set(x, y + h - 0.75, z);
  const cloth = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.1, 0.08), flagMat);
  cloth.position.x = 1.2;
  cloth.castShadow = true;
  const tip = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.1),
    new THREE.MeshStandardMaterial({ color: 0xd8a93c, emissive: 0x7a5c14, emissiveIntensity: 0.4 }));
  tip.position.set(2.4, 0, 0);
  g.add(cloth, tip);
  scene.add(g); flags.push(g);
}

function house(b, wb, x, z, w, d, h, wallC, roofC) {
  b.box(x, 0, z, w, h, d, wallC);
  for (let i = 0; i < 3; i++)
    b.box(x, h + i * 0.8, z, w + 0.6 - 1.5 * i, 0.8, d + 0.6 - 1.5 * i, roofC);
  b.box(x, 0, z + d / 2 + 0.15, 1.4, 2.4, 0.3, WOOD_D);
  for (const wx of [x - w / 4, x + w / 4]) wb.box(wx, 2.2, z + d / 2 + 0.1, 0.8, 1.2, 0.24);
  b.box(x + w * 0.3, h + 0.6, z - d * 0.28, 0.8, 1.5, 0.8, DARK);
}

export function courtyard(b, win, T, flames, lights) {
  house(b, win, -15, -2, 7, 10, 4.5, '#b7b0a2', '#8a5a3a');   // barracks
  house(b, win, -14.5, 10.5, 8, 7, 3.5, '#a89a83', '#7a5a3a'); // stables
  house(b, win, 14.5, -11, 5.5, 5.5, 5, '#b7b0a2', '#8a5a3a'); // granary
  // chapel with bell tower and cross
  house(b, win, 15.5, 3, 6, 9, 6, '#cfc7b4', SLATE);
  b.box(15.5, 6, 8, 2, 3.4, 2, '#cfc7b4');
  for (let i = 0; i < 2; i++) b.box(15.5, 9.4 + i * 0.8, 8, 2.6 - 1.5 * i, 0.8, 2.6 - 1.5 * i, i ? '#3f4a5e' : SLATE);
  b.box(15.5, 11.1, 8, 0.25, 1.3, 0.25, GOLD);
  b.box(15.5, 11.5, 8, 0.95, 0.25, 0.25, GOLD);
  // well
  b.box(0, 0, 13.5, 2, 1, 2, DARK);
  b.box(-0.8, 1, 13.5, 0.25, 2.1, 0.25, WOOD);
  b.box(0.8, 1, 13.5, 0.25, 2.1, 0.25, WOOD);
  b.box(0, 3, 13.5, 2.4, 0.25, 1.8, '#8a5a3a');
  // courtyard torch posts
  for (const px of [-4, 4]) {
    b.box(px, 0, 16, 0.35, 3, 0.35, WOOD);
    T(px, 3, 16);
  }
}
