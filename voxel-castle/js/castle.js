import * as THREE from 'three';
import { VoxelBatch, pyramid } from './voxel.js';
import { torch, flag, courtyard } from './castle-parts.js';

const STONE = '#a49f93', DARK = '#8f8b82', SLATE = '#54617a', SLATE_D = '#3f4a5e',
      WOOD = '#6e4f30', WOOD_D = '#4a3623', RED = '#b32633', GOLD = '#d8a93c';
const H = 8; // curtain wall height

export function buildCastle(scene) {
  const b = new VoxelBatch(), win = new VoxelBatch();
  const flames = [], lights = [], flags = [];
  const T = (x, y, z) => torch(b, flames, lights, scene, x, y, z);
  const F = (x, y, z, h = 4) => flag(b, flags, scene, x, y, z, h);

  // ---- curtain walls with crenellations ----
  const wallX = (z, from, to, skip) => {
    for (let s = from; s <= to; s += 2) {
      if (skip && skip(s)) continue;
      b.box(s, 0, z, 2, H, 2, STONE);
      b.box(s, H, z - 0.7, 1, 1.3, 0.6, DARK);
      b.box(s, H, z + 0.7, 1, 1.3, 0.6, DARK);
    }
  };
  const wallZ = (x, from, to) => {
    for (let s = from; s <= to; s += 2) {
      b.box(x, 0, s, 2, H, 2, STONE);
      b.box(x - 0.7, H, s, 0.6, 1.3, 1, DARK);
      b.box(x + 0.7, H, s, 0.6, 1.3, 1, DARK);
    }
  };
  wallX(-20, -16, 16); wallZ(-20, -16, 16); wallZ(20, -16, 16);
  wallX(20, -16, 16, s => Math.abs(s) <= 2); // gate opening on the south wall

  // ---- gatehouse: lintel, portcullis, flanking towers, drawbridge ----
  for (const s of [-2, 0, 2]) {
    b.box(s, 6.5, 20, 2, 1.5, 2, STONE);
    b.box(s, 8, 19.3, 1, 1.3, 0.6, DARK); b.box(s, 8, 20.7, 1, 1.3, 0.6, DARK);
  }
  for (const xb of [-2.5, -1.25, 0, 1.25, 2.5]) b.box(xb, 4.8, 20, 0.28, 1.8, 0.28, '#2f343a');
  b.box(0, 6.3, 20, 5.6, 0.3, 0.3, '#2f343a');
  for (const gx of [-5.5, 5.5]) {
    b.box(gx, 0, 20, 3, 11, 4, STONE);
    b.box(gx, 11, 20, 3.6, 0.5, 4.6, DARK);
    T(gx, 5.2, 22.35);
  }
  b.box(0, -0.5, 27.5, 6.5, 0.7, 8.5, WOOD); // drawbridge over the moat

  // ---- corner towers with slate roofs and flags ----
  for (const cx of [-20, 20]) for (const cz of [-20, 20]) {
    b.box(cx, 0, cz, 8, 13, 8, STONE);
    b.box(cx, 13, cz, 8.8, 0.6, 8.8, DARK);
    pyramid(b, cx, 13.6, cz, 9.4, 5, SLATE, SLATE_D);
    win.box(cx, 9, cz + Math.sign(cz) * 4.15, 0.6, 1.8, 0.3);
    win.box(cx + Math.sign(cx) * 4.15, 9, cz, 0.3, 1.8, 0.6);
    F(cx, 18.4, cz);
  }

  // ---- the keep (18×18, door facing the gate) ----
  b.box(0, 0, -8, 18, 12, 2, STONE);
  b.box(-8, 0, 0, 2, 12, 16, STONE);
  b.box(8, 0, 0, 2, 12, 16, STONE);
  b.box(-5.4, 0, 8, 7.2, 12, 2, STONE); // south wall, door gap between
  b.box(5.4, 0, 8, 7.2, 12, 2, STONE);
  b.box(0, 12, 0, 18, 0.6, 18, DARK);   // roof walk
  for (let s = -9; s <= 9; s += 2) {
    b.box(s, 12.5, -8.7, 1, 1.2, 0.6, DARK); b.box(s, 12.5, 8.7, 1, 1.2, 0.6, DARK);
  }
  for (let s = -8; s <= 8; s += 2) {
    b.box(-8.7, 12.5, s, 0.6, 1.2, 1, DARK); b.box(8.7, 12.5, s, 0.6, 1.2, 1, DARK);
  }
  b.box(0, 0, 8.9, 3.2, 4.6, 0.4, WOOD_D);            // great door
  b.box(0, 4.6, 8.95, 4.2, 0.9, 0.5, DARK);           // arch
  b.box(0, 0, 10.2, 4.5, 0.3, 1.4, DARK);             // step
  b.box(0, 0, 14.5, 3, 0.16, 9, '#9b9789');           // courtyard path
  for (const bx of [-3.2, 3.2]) {
    b.box(bx, 5.2, 9.2, 1.5, 5, 0.25, RED);           // banner
    b.box(bx, 4.9, 9.28, 1.5, 0.45, 0.3, GOLD);
    b.box(bx + Math.sign(bx) * 1.1, 0, 10.4, 1.1, 0.7, 1.1, DARK);
    T(bx + Math.sign(bx) * 1.1, 0.7, 10.4);           // braziers
  }
  for (const y of [3.5, 8]) for (const x of [-7, -4.5, 4.5, 7]) win.box(x, y, 9.15, 0.9, 1.5, 0.3);
  for (const y of [3.5, 8]) for (const z of [-4, 0, 4]) {
    win.box(-9.15, y, z, 0.3, 1.5, 0.9); win.box(9.15, y, z, 0.3, 1.5, 0.9);
  }
  for (const tx of [-9, 9]) for (const tz of [-9, 9]) {
    b.box(tx, 0, tz, 4, 15, 4, STONE);
    b.box(tx, 15, tz, 4.6, 0.5, 4.6, DARK);
    pyramid(b, tx, 15.5, tz, 5, 3, SLATE, SLATE_D);
    win.box(tx, 10.5, tz + Math.sign(tz) * 2.15, 0.55, 1.5, 0.3);
  }
  b.box(0, 12.6, 0, 5, 5.4, 5, STONE);                 // central tower
  b.box(0, 18, 0, 5.8, 0.5, 5.8, DARK);
  pyramid(b, 0, 18.5, 0, 6.2, 4, SLATE, SLATE_D);
  b.box(0, 22.5, 0, 0.4, 0.7, 0.4, GOLD);
  F(0, 22.9, 0, 4.5);

  courtyard(b, win, T, flames, lights);

  const windowsMesh = win.build(scene, { emissive: '#ffb84d' });
  b.build(scene);
  return { flames, lights, flags, windowsMat: windowsMesh.material };
}
