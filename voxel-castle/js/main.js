import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildWorld } from './world.js';
import { buildCastle } from './castle.js';

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.5, 700);
camera.position.set(58, 34, 78);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.getElementById('app').appendChild(renderer.domElement);

const hemi = new THREE.HemisphereLight(0xcfe4f5, 0x6f8f5f, 0.9);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
sun.position.set(70, 95, 40);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -80, right: 80, top: 80, bottom: -80, near: 10, far: 320 });
sun.shadow.bias = -0.0006;
scene.add(sun);
scene.fog = new THREE.Fog(0x9cc4e4, 70, 210);

const world = buildWorld(scene);
const castle = buildCastle(scene);

// stars for the night mode
const pts = [];
for (let i = 0; i < 500; i++) {
  const a = Math.random() * Math.PI * 2, r = 150 + Math.random() * 150;
  pts.push(Math.cos(a) * r, 45 + Math.random() * 200, Math.sin(a) * r);
}
const starGeo = new THREE.BufferGeometry();
starGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xf5f8ff, size: 2, sizeAttenuation: false }));
stars.visible = false;
scene.add(stars);

// ---- modes ----
const MODES = [
  { label: '☀ Day', bg: 0x9cc4e4, fogN: 70, fogF: 210, hemi: 0.9, sunI: 2.4, sunC: 0xfff1d6, pos: [70, 95, 40], stars: false, win: 0, torch: 1 },
  { label: '🌇 Dusk', bg: 0xd97b53, fogN: 60, fogF: 190, hemi: 0.45, sunI: 1.7, sunC: 0xffb070, pos: [-80, 28, 35], stars: false, win: 1.3, torch: 1.7 },
  { label: '🌙 Night', bg: 0x0d1526, fogN: 50, fogF: 175, hemi: 0.22, sunI: 0.35, sunC: 0x9fb8e8, pos: [-60, 80, -40], stars: true, win: 2.2, torch: 2.8 },
];
let modeIdx = 0, torchBase = 1;

function applyMode(i) {
  const m = MODES[i];
  scene.background = new THREE.Color(m.bg);
  scene.fog.color.set(m.bg); scene.fog.near = m.fogN; scene.fog.far = m.fogF;
  hemi.intensity = m.hemi;
  sun.intensity = m.sunI; sun.color.set(m.sunC); sun.position.set(...m.pos);
  stars.visible = m.stars;
  castle.windowsMat.emissiveIntensity = m.win;
  torchBase = m.torch;
  document.getElementById('btn-mode').textContent = m.label;
}

// ---- camera ----
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 7, 0);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.49;
controls.minDistance = 12; controls.maxDistance = 240;
controls.autoRotate = true; controls.autoRotateSpeed = 0.5;
controls.addEventListener('start', () => {
  controls.autoRotate = false;
  document.getElementById('btn-spin').classList.remove('active');
});

const VIEWS = {
  overview: { pos: [62, 38, 80], tgt: [0, 8, 0] },
  gate: { pos: [1, 6, 52], tgt: [0, 7, 14] },
  keep: { pos: [22, 15, 26], tgt: [0, 11, 0] },
};
let flyFrom = null, flyTo = null, flyT = 0;
function flyToView(v) {
  flyFrom = { pos: camera.position.clone(), tgt: controls.target.clone() };
  flyTo = { pos: new THREE.Vector3(...v.pos), tgt: new THREE.Vector3(...v.tgt) };
  flyT = 0; controls.autoRotate = false;
  document.getElementById('btn-spin').classList.remove('active');
}

// ---- UI ----
applyMode(0);
document.getElementById('btn-mode').onclick = () => { modeIdx = (modeIdx + 1) % MODES.length; applyMode(modeIdx); };
document.getElementById('btn-spin').onclick = e => {
  controls.autoRotate = !controls.autoRotate;
  e.currentTarget.classList.toggle('active', controls.autoRotate);
};
document.querySelectorAll('.view').forEach(btn =>
  btn.onclick = () => flyToView(VIEWS[btn.dataset.view]));

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ---- loop ----
const clock = new THREE.Clock();
let first = true;
function loop() {
  requestAnimationFrame(loop);
  const dt = clock.getDelta(), t = clock.elapsedTime;

  world.water.position.y = Math.sin(t * 1.1) * 0.06;
  world.clouds.forEach(c => {
    c.position.x += c.userData.speed * dt;
    if (c.position.x > 165) c.position.x = -165;
  });
  castle.flags.forEach((f, i) => { f.rotation.y = Math.sin(t * 2.2 + i * 1.3) * 0.42; });
  castle.flames.forEach((f, i) => {
    const s = 1 + 0.22 * Math.sin(t * 12 + i * 3.1);
    f.scale.set(s, 1 + 0.35 * Math.sin(t * 14 + i), s);
  });
  castle.lights.forEach((l, i) => {
    l.intensity = torchBase * (1.05 + 0.3 * Math.sin(t * 11 + i * 2.7) + 0.15 * Math.sin(t * 23 + i));
  });

  if (flyTo) {
    flyT = Math.min(flyT + dt / 1.4, 1);
    const e = flyT < 0.5 ? 2 * flyT * flyT : 1 - Math.pow(-2 * flyT + 2, 2) / 2;
    camera.position.lerpVectors(flyFrom.pos, flyTo.pos, e);
    controls.target.lerpVectors(flyFrom.tgt, flyTo.tgt, e);
    if (flyT >= 1) flyTo = null;
  }

  controls.update();
  renderer.render(scene, camera);
  if (first) { first = false; document.getElementById('loading').style.display = 'none'; }
}
loop();
