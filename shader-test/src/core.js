// 유리 구체 안의 발광 코어 3개 — 각각 다르는 다른 타원·경사 궤도를 돈다.
// 글로우는 텍스처 없이 셰이더로 그린 라디얼 필(additive 빌보드) 이다.
import * as THREE from 'three';

// 카메라를 향하는 사각형(빌보드): 정점 셰이더에서 뷰 스페이스로 직접 배치
const GLOW_VERT = /* glsl */ `
uniform float uSize;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  mv.xy += position.xy * uSize;
  gl_Position = projectionMatrix * mv;
}`;

const GLOW_FRAG = /* glsl */ `
uniform vec3  uColor;
uniform float uIntensity;
varying vec2  vUv;
void main() {
  float d = clamp(length(vUv - 0.5) * 2.0, 0.0, 1.0);
  float core = pow(1.0 - d, 4.0);        // 중심이 밝은 해일
  float halo = pow(1.0 - d, 1.4) * 0.35; // 바깥까지 내려오는 은은한 광량
  float a = core + halo;
  gl_FragColor = vec4(uColor * a * uIntensity, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const CORE_VERT = /* glsl */ `
varying vec3 vNrm;
varying vec3 vView;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vNrm = normalize(mat3(modelMatrix) * normal);
  vView = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const CORE_FRAG = /* glsl */ `
uniform vec3  uColor;
uniform float uPulse;
uniform float uTime;
varying vec3  vNrm;
varying vec3  vView;
void main() {
  float facing = max(dot(normalize(vNrm), normalize(vView)), 0.0);
  float rim = pow(1.0 - facing, 2.5);                    // 면의 끝자리가 밝게 테
  float beat = 0.82 + 0.18 * sin(uTime * 2.4 + uPulse);
  vec3 col = uColor * (0.85 * beat + rim * 2.2);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// 코어 설정: 형상 · 색 · 궤도(반경·이심·경사·속도·위상)가 모두 다름
const SPEC = [
  { geo: new THREE.IcosahedronGeometry(0.46, 0), color: [0.25, 0.95, 1.00], rx: 1.30, rz: 0.85, tilt: 0.20, speed: 0.62, phase: 0.0,  spin: 1.10, pulse: 0.0, glow: 2.6 },
  { geo: new THREE.OctahedronGeometry(0.40, 0),  color: [1.00, 0.62, 0.22], rx: 1.55, rz: 1.05, tilt: -0.55, speed: 0.44, phase: 2.1, spin: -0.85, pulse: 2.0, glow: 2.2 },
  { geo: new THREE.DodecahedronGeometry(0.36, 0), color: [0.72, 0.45, 1.00], rx: 1.05, rz: 1.45, tilt: 0.85, speed: 0.79, phase: 4.0, spin: 1.45, pulse: 4.0, glow: 2.9 },
];

export function createCoreCluster(center = new THREE.Vector3(0, 2.2, 0)) {
  const group = new THREE.Group();
  group.position.copy(center);

  const quad = new THREE.PlaneGeometry(1, 1);
  const items = SPEC.map((s) => {
    const coreMat = new THREE.ShaderMaterial({
      vertexShader: CORE_VERT,
      fragmentShader: CORE_FRAG,
      uniforms: {
        uColor: { value: new THREE.Color().setRGB(...s.color) },
        uPulse: { value: s.pulse },
        uTime:  { value: 0 },
      },
    });
    const mesh = new THREE.Mesh(s.geo, coreMat);

    const glowMat = new THREE.ShaderMaterial({
      vertexShader: GLOW_VERT,
      fragmentShader: GLOW_FRAG,
      uniforms: {
        uColor:     { value: new THREE.Color().setRGB(...s.color) },
        uIntensity: { value: s.glow },
        uSize:      { value: 2.0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const glow = new THREE.Mesh(quad, glowMat);
    glow.renderOrder = 5;

    const holder = new THREE.Group();
    holder.add(mesh);
    holder.add(glow);
    group.add(holder);
    return { spec: s, holder, mesh, coreMat, glowMat };
  });

  const api = {
    group,
    tick(t) {
      for (const it of items) {
        const s = it.spec;
        const a = s.phase + t * s.speed;
        // 서로 다른 반경·이심률의 타원 궤도 + 각 코어 전용 경사면
        const x = Math.cos(a) * s.rx;
        const z = Math.sin(a) * s.rz;
        const y = Math.sin(a * 2.0 + s.phase) * 0.28;
        const tilt = Math.sin(s.tilt);
        it.holder.position.set(x, y * Math.cos(tilt) - z * tilt * 0.15, z);
        it.mesh.rotation.y = t * s.spin;
        it.mesh.rotation.x = t * s.spin * 0.6;
        it.coreMat.uniforms.uTime.value = t;
      }
    },
    dispose() {
      for (const it of items) { it.mesh.geometry.dispose(); it.coreMat.dispose(); it.glowMat.dispose(); }
      quad.dispose();
    },
  };
  return api;
}
