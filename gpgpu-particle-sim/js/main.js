// 장면 · EffectComposer + UnrealBloomPass · 마우스 Raycasting · lil-gui
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import GUI from 'lil-gui';
import { createSimulation, SIM_SIZE, BOUND } from './sim.js';
import { renderVertex, renderFragment } from './shaders.js';

const COUNT = SIM_SIZE * SIM_SIZE; // 50,176

// ── 렌더러 / 장면 / 카메라 ──
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000106);
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 100);
camera.position.set(0, 2.5, 13);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 3;
controls.maxDistance = 30;

// ── GPGPU 시뮬레이션 (Ping-Pong FBO) ──
const sim = createSimulation(renderer);

// ── 파티클 포인트 (렌더링 전용 쉐이더) ──
const refs = new Float32Array(COUNT * 2);
for(let i = 0; i < COUNT; i++){
  refs[i * 2    ] = (i % SIM_SIZE + 0.5) / SIM_SIZE;
  refs[i * 2 + 1] = (Math.floor(i / SIM_SIZE) + 0.5) / SIM_SIZE;
}
const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3)); // 자리채움
geo.setAttribute('reference', new THREE.BufferAttribute(refs, 2));

const params = { size: 1.6, maxSpeed: 3.5, timeScale: 1.0, paused: false };
const mat = new THREE.ShaderMaterial({
  vertexShader: renderVertex,
  fragmentShader: renderFragment,
  uniforms: {
    uPosTex:   { value: null },
    uVelTex:   { value: null },
    uSize:     { value: params.size },
    uMaxSpeed: { value: params.maxSpeed },
  },
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
});
scene.add(new THREE.Points(geo, mat));

// ── EffectComposer + UnrealBloomPass ──
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 1.1, 0.55, 0.12);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// ── 마우스 3D Raycasting (z=0 평면) ──
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const hit = new THREE.Vector3();
const mouseTarget = new THREE.Vector3(999, 999, 999);
addEventListener('pointermove', (e) => {
  ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  if(raycaster.ray.intersectPlane(plane, hit)) mouseTarget.copy(hit);
  else mouseTarget.set(999, 999, 999);
});
addEventListener('pointerleave', () => mouseTarget.set(999, 999, 999));

// ── lil-gui 실시간 제어 ──
const gui = new GUI({ title: '파티클 제어' });
gui.add(sim.common.uNoiseScale, 'value', 0.05, 1.0, 0.01).name('노이즈 스케일');
gui.add(sim.common.uSpeed, 'value', 0.2, 6.0, 0.1).name('흐름 속도');
gui.add(sim.common.uMouseRadius, 'value', 0.5, 6.0, 0.1).name('반발 반경');
gui.add(sim.common.uMouseStrength, 'value', 0.0, 0.4, 0.005).name('반발 세기');
const bloomCtl = gui.addFolder('블룸');
bloomCtl.add(bloom, 'strength', 0.0, 2.5, 0.05).name('강도');
bloomCtl.add(bloom, 'radius', 0.0, 1.0, 0.01).name('반경');
const pCtl = gui.addFolder('렌더');
const sizeCtl = pCtl.add(params, 'size', 0.4, 4.0, 0.1).name('입자 크기')
  .onChange(v => mat.uniforms.uSize.value = v);
const speedCtl = pCtl.add(params, 'maxSpeed', 1.0, 8.0, 0.1).name('발색 기준 속도')
  .onChange(v => mat.uniforms.uMaxSpeed.value = v);
pCtl.add(params, 'timeScale', 0.1, 3.0, 0.05).name('시간 배속');
const pauseCtl = pCtl.add(params, 'paused').name('일시정지');

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
});

// HUD
const hud = document.createElement('div');
hud.id = 'hud';
hud.innerHTML = `GPGPU 파티클 <b>${COUNT.toLocaleString()}</b> · 컬 노이즈 필드<br>드래그: 회전 · 휠: 줌 · 커서: 반발력`;
document.body.appendChild(hud);

// ── 루프 ──
const clock = new THREE.Clock();
function tick(){
  requestAnimationFrame(tick);
  const delta = Math.min(clock.getDelta(), 0.033);

  if(!params.paused){
    const s = sim.common;
    s.uTime.value += delta * params.timeScale;
    s.uDelta.value = delta * params.timeScale;
    // 마우스 좌표 부드럽게 추적하고 셰이더 유니폼으로 전달
    s.uMouse.value.lerp(mouseTarget, Math.min(1, delta * 12));
    sim.gpgpu.compute();
  }

  mat.uniforms.uPosTex.value = sim.gpgpu.getCurrentRenderTarget(sim.posVar).texture;
  mat.uniforms.uVelTex.value = sim.gpgpu.getCurrentRenderTarget(sim.velVar).texture;

  controls.update();
  composer.render();
}
tick();
