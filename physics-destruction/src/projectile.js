import * as THREE from 'three';
import * as CANNON from 'cannon-es';

const RADIUS = 0.9, SPEED = 48, MAX = 8; // 고밀도 금속 구체: 질량 45, 빠른 발사 속도

export class ProjectileSystem {
  constructor(scene, world, material) {
    this.scene = scene;
    this.world = world;
    this.material = material; // 블록/바닥과 같은 물리 재질(접촉 재료 공유)
    this.items = [];
    this.geo = new THREE.SphereGeometry(RADIUS, 32, 16);
    this.mat = new THREE.MeshStandardMaterial({ color: 0x9aa2ad, metalness: 1.0, roughness: 0.22 });
    this.ray = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
  }

  // 클릭한 화면 좌표 방향으로 3D Ray를 쏴서 구체를 발사
  fire(clientX, clientY, camera, dom) {
    const rect = dom.getBoundingClientRect();
    this.ndc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.ray.setFromCamera(this.ndc, camera);
    const dir = this.ray.ray.direction; // 정규화된 발사 방향

    const mesh = new THREE.Mesh(this.geo, this.mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.position.copy(camera.position);
    this.scene.add(mesh);

    const body = new CANNON.Body({
      mass: 45,
      shape: new CANNON.Sphere(RADIUS),
      material: this.material,
    });
    body.position.set(camera.position.x, camera.position.y, camera.position.z);
    body.velocity.set(dir.x * SPEED, dir.y * SPEED, dir.z * SPEED);
    body.angularDamping = 0.1;
    body.allowSleep = false;
    this.world.addBody(body);

    this.items.push({ mesh, body });
    if (this.items.length > MAX) this.removeAt(0);
  }

  removeAt(i) {
    const it = this.items[i];
    this.scene.remove(it.mesh);
    this.world.removeBody(it.body);
    this.items.splice(i, 1);
  }

  update() {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.mesh.position.copy(it.body.position);
      it.mesh.quaternion.copy(it.body.quaternion);
      if (it.body.position.y < -30) this.removeAt(i);
    }
  }

  clear() {
    while (this.items.length) this.removeAt(0);
  }
}
