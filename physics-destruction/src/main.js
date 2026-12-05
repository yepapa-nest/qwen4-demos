import * as THREE from 'three';
import { createScene, addLights, makeEnvironment } from './scene.js';
import { Tower, IMPACT_THRESHOLD, BLOCK_COUNT } from './tower.js';
import { ProjectileSystem } from './projectile.js';

const STAT_DEFAULT = '화면 클릭 → 금속 구체 발사 (강한 충돌 시 블록이 붉어짐)';
const loadEl = document.getElementById('load');
const statEl = document.getElementById('stat');
const hintEl = document.getElementById('hint');
const HINT_BASE = hintEl ? hintEl.textContent : '';

let renderer, scene, camera, controls;
try {
  ({ renderer, scene, camera, controls } = createScene());
  addLights(scene);
  makeEnvironment(scene, renderer);
} catch (err) {
  // WebGL 미지원 등: 원인을 화면에 띄움
  if (loadEl) loadEl.textContent = '⚠ 3D 시작 실패: ' + (err && err.message ? err.message : err);
  console.error(err);
}

let hits = 0;
const tower = new Tower(scene, () => {
  hits++;
  statEl.textContent = `강한 충돌 ${hits}회 발생 (> ${IMPACT_THRESHOLD} m/s)`;
});
const projectiles = new ProjectileSystem(scene, tower.world, tower.physMat);

if (loadEl) {
  const gl = renderer.getContext();
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : 'WebGL';
  loadEl.textContent = `✓ 시작 완료 — 블록 ${tower.count}개 · ${gpu.slice(0, 42)}`;
}

document.getElementById('reset').addEventListener('click', () => {
  tower.reset();
  projectiles.clear();
  hits = 0;
  statEl.textContent = STAT_DEFAULT;
});

// 드래그(시점 회전)와 클릭(발사) 구분: 6px 이내 이동만 발사로 처리
let down = null;
renderer.domElement.addEventListener('pointerdown', (e) => {
  down = { x: e.clientX, y: e.clientY };
});
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!down) return;
  const dx = e.clientX - down.x, dy = e.clientY - down.y;
  down = null;
  if (e.button === 0 && dx * dx + dy * dy <= 36) {
    projectiles.fire(e.clientX, e.clientY, camera, renderer.domElement);
  }
});

const clock = new THREE.Clock();
let diagAt = performance.now();
let diagFrames = 0;

// 한 프레임: 물리 단계 + InstancedMesh 동기화 + 렌더 + 진단 표시
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  projectiles.update();
  tower.world.step(1 / 60, dt, 3);
  tower.sync(); // 물리 바디 → InstancedMesh 행렬 동기화
  controls.update();
  renderer.render(scene, camera);
  diagFrames++;
  const now = performance.now();
  if (now - diagAt >= 1000) {
    const fps = Math.round((diagFrames * 1000) / (now - diagAt));
    const inf = renderer.info.render;
    if (hintEl) hintEl.textContent = `${HINT_BASE}\n${fps} FPS · 드로우콜 ${inf.calls} · 삼각형 ${inf.triangles.toLocaleString()} · 구체 ${projectiles.items.length}`;
    diagFrames = 0;
    diagAt = now;
  }
}

// 첫 프레임은 즉시 그린다 — 화면이 최전경이 아니어도 빈 화면이 남지 않게
frame();

// requestAnimationFrame이 일시정지되면 폴백 타이머로 계속 그린다
let rafTicked = false;
renderer.setAnimationLoop(() => {
  rafTicked = true;
  frame();
});
setTimeout(() => {
  if (rafTicked) return;
  const id = setInterval(() => {
    if (rafTicked) { clearInterval(id); return; }
    frame();
  }, 1000 / 12);
}, 1200);
