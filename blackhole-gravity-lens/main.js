// 블랙홀 중력 렌즈 — 렌더러 + 마우스 드래그 궤도 카메라 (uYaw / uPitch 유님)
import * as THREE from 'three';
import { vertexShader, fragmentShader } from './shaders.js';

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));

const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

const uniforms = {
  uRes:   { value: new THREE.Vector2(1, 1) },
  uTime:  { value: 0 },
  uYaw:   { value: 0.6 },
  uPitch: { value: 0.18 },
};

const material = new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms });
scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material));

// ----- 리사이즈 -----
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h);
  renderer.getDrawingBufferSize(uniforms.uRes.value);
}
window.addEventListener('resize', resize);
resize();

// ----- 마우스/터치 드래그 → 유님 (yaw/pitch) -----
let tYaw = uniforms.uYaw.value, tPitch = uniforms.uPitch.value;
let dragging = false, lastX = 0, lastY = 0;

canvas.addEventListener('pointerdown', (e) => {
  dragging = true;
  lastX = e.clientX; lastY = e.clientY;
  canvas.classList.add('dragging');
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  const dx = e.clientX - lastX, dy = e.clientY - lastY;
  lastX = e.clientX; lastY = e.clientY;
  tYaw += dx * 0.005;                                   // 수평 360도 회전
  tPitch = THREE.MathUtils.clamp(tPitch + dy * 0.005, -1.35, 1.35); // 상하 제한
});
function endDrag(e) {
  dragging = false;
  canvas.classList.remove('dragging');
  if (e.pointerId !== undefined && canvas.hasPointerCapture(e.pointerId)) {
    canvas.releasePointerCapture(e.pointerId);
  }
}
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);

// ----- 애니메이션 루프 -----
const clock = new THREE.Clock();
let idle = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  uniforms.uTime.value += dt;

  // 드래그 중이 아닐 때 천천히 자동 공전 (아주 약하게)
  if (!dragging) {
    idle += dt;
    if (idle > 2.5) tYaw += dt * 0.03;
  }

  // 뎐핑 보간 — 유님에 반영
  const k = 1.0 - Math.exp(-dt * 8.0);
  uniforms.uYaw.value += (tYaw - uniforms.uYaw.value) * k;
  uniforms.uPitch.value += (tPitch - uniforms.uPitch.value) * k;

  renderer.render(scene, camera);
}

['pointerdown', 'wheel', 'touchstart'].forEach((ev) =>
  canvas.addEventListener(ev, () => { idle = 0; }, { passive: true })
);

animate();
