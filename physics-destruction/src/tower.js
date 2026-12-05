import * as THREE from 'three';
import * as CANNON from 'cannon-es';

export const BLOCK_COUNT = 500;
export const IMPACT_THRESHOLD = 8; // m/s — 이 속도로 충돌하면 블록이 붉어짐

const BW = 1, BH = 0.5, BD = 1, GAP = 0.02, LAYERS = 25; // 25층 × 20개 = 500개

export class Tower {
  constructor(scene, onImpact) {
    this.scene = scene;
    this.onImpact = onImpact || (() => {});

    this.world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.allowSleep = true;
    this.world.solver.iterations = 12;
    this.physMat = new CANNON.Material('all');
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.physMat, this.physMat, {
      friction: 0.45, restitution: 0.05,
    }));

    const ground = new CANNON.Body({ mass: 0, shape: new CANNON.Plane(), material: this.physMat });
    ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    this.world.addBody(ground);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(90, 64),
      new THREE.MeshStandardMaterial({ color: 0x161d29, roughness: 0.95, metalness: 0.05 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    this.baseColor = new THREE.Color(0x8fa3b8);
    this.hitColor = new THREE.Color(0xe02525);
    // 500개 블록 = InstancedMesh 1개 (드로우 콜 1회)
    this.mesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(BW, BH, BD),
      new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.1 }),
      BLOCK_COUNT
    );
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    scene.add(this.mesh);

    this.dummy = new THREE.Object3D();
    this.blocks = [];
    this.build();
  }

  build() {
    this.blocks.length = 0;
    let n = 0;
    for (let layer = 0; layer < LAYERS; layer++) {
      const even = layer % 2 === 0;
      const nx = even ? 5 : 4, nz = even ? 4 : 5; // 층마다 90도 교차 쌓기(Jenga식)
      for (let ix = 0; ix < nx && n < BLOCK_COUNT; ix++) {
        for (let iz = 0; iz < nz && n < BLOCK_COUNT; iz++) {
          const x = (ix - (nx - 1) / 2) * (BW + GAP);
          const z = (iz - (nz - 1) / 2) * (BD + GAP);
          const y = BH / 2 + layer * (BH + 0.001);
          const body = new CANNON.Body({
            mass: 1.6,
            shape: new CANNON.Box(new CANNON.Vec3(BW / 2, BH / 2, BD / 2)),
            position: new CANNON.Vec3(x, y, z),
            material: this.physMat,
          });
          body.allowSleep = true;
          body.sleepSpeedLimit = 0.3;
          body.sleepTimeLimit = 0.6;
          const idx = n;
          body.addEventListener('collide', (e) => this.onHit(idx, e));
          this.world.addBody(body);
          const c = this.baseColor.clone().offsetHSL(0, 0, (((ix + iz + layer) % 3) - 1) * 0.045);
          this.mesh.setColorAt(n, c);
          this.blocks.push({ body });
          n++;
        }
      }
    }
    this.count = n; // 500
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.sync();
  }

  // 충돌 속도(Impact Velocity) 계산 — 메서드가 없는 버전에서는 접점 상대속도로 직접 계산
  impactVelocity(e) {
    const c = e.contact;
    if (!c) return 0;
    if (typeof c.getImpactVelocityAlongNormal === 'function') {
      return Math.abs(c.getImpactVelocityAlongNormal());
    }
    // 대체 계산: (vj + ωj×rj) − (vi + ωi×ri) 를 법선 ni에 사영
    const vi = c.bi.velocity.vadd(c.bi.angularVelocity.cross(c.ri), new CANNON.Vec3());
    const vj = c.bj.velocity.vadd(c.bj.angularVelocity.cross(c.rj), new CANNON.Vec3());
    const rel = vi.vsub(vj, new CANNON.Vec3());
    return Math.abs(rel.dot(c.ni));
  }

  // 충돌 속도가 임계값을 넘으면 해당 인스턴스의 컬러가 붉게 변함
  onHit(i, e) {
    try {
      const v = this.impactVelocity(e);
      if (v > IMPACT_THRESHOLD) {
        this.mesh.setColorAt(i, this.hitColor);
        this.mesh.instanceColor.needsUpdate = true;
        this.onImpact(v);
      }
    } catch (err) {
      // 이벤트API 변화로 충돌 판정만 실패해도 시뮬레이션은 계속 동작
    }
  }

  // 매 프레임: 물리 바디의 Position/Quaternion을 setMatrixAt으로 동기화
  sync() {
    for (let i = 0; i < this.blocks.length; i++) {
      const b = this.blocks[i].body;
      this.dummy.position.set(b.position.x, b.position.y, b.position.z);
      this.dummy.quaternion.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  reset() {
    for (const b of this.blocks) this.world.removeBody(b.body);
    this.build();
  }
}
