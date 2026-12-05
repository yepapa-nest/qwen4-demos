import * as THREE from 'three';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(),
      _s = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Color();

export const rand = (a, b) => a + Math.random() * (b - a);

// Every box is placed by its (x, z) centre; y is the BOTTOM of the block.
export class VoxelBatch {
  constructor() { this.items = []; }

  box(x, y, z, sx, sy, sz, color, ry = 0) {
    this.items.push([x, y, z, sx, sy, sz, color, ry]);
    return this;
  }

  // Hollow cased rectangular shell of unit blocks.
  shell(x0, x1, y0, y1, z0, z1, color) {
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++)
      if (y === y1 || y === y0 || x === x0 || x === x1 || z === z0 || z === z1)
        this.box(x, y, z, 1, 1, 1, color);
    return this;
  }

  build(scene, opts = {}) {
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
    if (opts.emissive) { mat.emissive = new THREE.Color(opts.emissive); mat.emissiveIntensity = 0; }
    if (opts.opacity) { mat.transparent = true; mat.opacity = opts.opacity; }
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, this.items.length);
    this.items.forEach((it, i) => {
      _p.set(it[0], it[1] + it[4] / 2, it[2]); _s.set(it[3], it[4], it[5]);
      _q.setFromEuler(_e.set(0, it[7], 0));
      _m.compose(_p, _q, _s); mesh.setMatrixAt(i, _m);
      _c.set(it[6]).multiplyScalar(0.88 + Math.random() * 0.2); // per-block tint variation
      mesh.setColorAt(i, _c);
    });
    mesh.castShadow = true; mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  }
}

export function pyramid(b, x, y, z, size, levels, c1, c2) {
  for (let i = 0; i < levels; i++) {
    const s = Math.max(size - 1.7 * i, 0.4);
    b.box(x, y + i * 1.0, z, s, 1.0, s, i % 2 ? c2 : c1);
  }
}
