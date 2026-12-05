// 셰이더 테스트 — 메인 엔트리
// 구성: 절차적 하늘 / 커스텀 셰이더 수면(CubeCamera 반사) / 유리 구체(IOR 1.5 굴절+반사) / 발광 코어 3개
// 최적화 ① 환경맵은 더블 버퍼로 번갈아 갱신(읽기·쓰기 대상 분리) ② FPS 에 따라 픽살 비율·
// 환경맵 주기·수면 해상도를 단계적으로 낮춤 ③ 파문 유니폼 재사용 ④ 정적 객체 행렬 고정
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createWater } from './water.js';
import { createSky } from './shaders/sky.js';
import { createGlassSphere } from './shaders/glass.js';
import { createCoreCluster } from './core.js';

const SPHERE_CENTER = new THREE.Vector3(0, 2.2, 0);
const SPHERE_RADIUS = 2.0;
const SUN_DIR = new THREE.Vector3(0.55, 0.26, -0.79).normalize();

const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight, false);
let pixelRatio = Math.min(window.devicePixelRatio, 2);
renderer.setPixelRatio(pixelRatio);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 600);
camera.position.set(0, 4.6, 11.5);

const controls = new OrbitControls(camera, canvas);
controls.target.copy(SPHERE_CENTER);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 4.5;
controls.maxDistance = 45;
controls.maxPolarAngle = Math.PI * 0.495;              // 수면 아래로 들어가지 않게
controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
controls.touches = { ONE: null, TWO: THREE.TOUCH.DOLLY_ROTATE };
controls.update();

/* ── 객체 ── */
const sky = createSky(SUN_DIR);
scene.add(sky);

const water = createWater({ segments: 192 });
water.sunDir.copy(SUN_DIR);
scene.add(water.mesh);

const glass = createGlassSphere(SPHERE_RADIUS, 1.5);
glass.position.copy(SPHERE_CENTER);
scene.add(glass);

const cores = createCoreCluster(SPHERE_CENTER);
scene.add(cores.group);

/* ── CubeCamera 더블 버퍼 ──
   수면·유리가 이 환경맵을 샘플하므로, 그리는 대상과 샘플 대상을 번갈아 쓴다.
   한 렌더 타깃을 동시에 읽고 쓰면 결과가 정의되지 않기 때문(ping-pong). */
const cubeTargets = [0, 1].map(() => new THREE.WebGLCubeRenderTarget(128, {
  generateMipmaps: false,
  minFilter: THREE.LinearFilter,
  magFilter: THREE.LinearFilter,
}));
const cubeCamera = new THREE.CubeCamera(0.1, 400, cubeTargets[0]);
cubeCamera.position.copy(SPHERE_CENTER);
let cubeIndex = 0;
let cubeTick = 0;

function refreshCube() {
  const next = 1 - cubeIndex;
  cubeCamera.renderTarget = cubeTargets[next];
  glass.visible = false;                     // 자기 자신을 반사에 넣지 않음
  cubeCamera.update(renderer, scene);
  glass.visible = true;
  cubeIndex = next;
  const texture = cubeTargets[cubeIndex].texture;
  water.material.uniforms.uCube.value = texture;
  glass.material.uniforms.uCube.value = texture;
}
refreshCube();                                 // 첫 프레임이 검은 화면이 되지 않게 미리 채움

/* ── 클릭·드래그 → 파문 ──
   7만 삼각형 메시 레이스캐스트 대신 y=0 수평 평면과의 교차점을 쓴다(훨씬 저렴). */
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const hit = new THREE.Vector3();
const countEl = document.getElementById('count');
let dragging = false, lastSpawn = 0, rippleTotal = 0;

function spawnRipple(clientX, clientY, amp) {
  ndc.set((clientX / window.innerWidth) * 2 - 1, -(clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  if (!raycaster.ray.intersectPlane(groundPlane, hit)) return;
  if (Math.abs(hit.x) > water.halfExtent || Math.abs(hit.z) > water.halfExtent) return;
  water.addRipple(hit.x, hit.z, amp, water.material.uniforms.uTime.value);
  rippleTotal += 1;
  if (countEl) countEl.textContent = String(rippleTotal);
}

canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;                 // 왼쪽 = 파문 전용
  dragging = true;
  spawnRipple(e.clientX, e.clientY, 0.6);
});
canvas.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  const now = performance.now();
  if (now - lastSpawn < 65) return;           // 드래그 중에는 초당 약 15개로 제한
  lastSpawn = now;
  spawnRipple(e.clientX, e.clientY, 0.42);
});
window.addEventListener('pointerup', () => { dragging = false; });
window.addEventListener('keydown', (e) => {
  if (e.key === 'h' || e.key === 'H') document.getElementById('hud').classList.toggle('off');
  if (e.key === 'r' || e.key === 'R') { water.clearRipples(); rippleTotal = 0; if (countEl) countEl.textContent = '0'; }
});

/* ── 성능 자동 조정: 60fps 가 안 되면 픽셀 비율 → 환경맵 주기 → 수면 해상도 순으로 낮춘다 ── */
const fpsEl = document.getElementById('fps');
const resEl = document.getElementById('res');
let frames = 0, windowSeconds = 0, cubeStride = 1, waterSegments = 192;

function adaptQuality(dt) {
  frames += 1;
  windowSeconds += dt;
  if (windowSeconds < 0.6) return;
  const fps = frames / windowSeconds;
  frames = 0;
  windowSeconds = 0;

  if (fps < 45 && pixelRatio > 1) {
    pixelRatio = Math.max(1, pixelRatio - 0.25);
    renderer.setPixelRatio(pixelRatio);
  } else if (fps < 40 && cubeStride < 3) {
    cubeStride += 1;
  } else if (fps < 32 && waterSegments > 96) {
    waterSegments = 96;
    water.setSegments(waterSegments);
  }
  if (fpsEl) fpsEl.textContent = fps.toFixed(0);
  if (resEl) resEl.textContent = `${pixelRatio.toFixed(2)}x · env ${cubeStride}f · 물 ${waterSegments}`;
}

/* ── 리사이즈 (디바운스) ── */
let resizeTimer = 0;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  }, 120);
});

/* ── 렌더 루프 (탭이 숨어 있으면 rAF 가 알아서 멈춘다) ── */
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  cores.tick(t);
  sky.userData.tick(t);
  water.tick(t, camera.position);
  glass.material.uniforms.uCamPos.value.copy(camera.position);

  controls.update();
  if (cubeTick++ % cubeStride === 0) refreshCube();

  renderer.render(scene, camera);
  adaptQuality(dt);
}
animate();
