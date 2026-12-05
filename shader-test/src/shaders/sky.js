// 절차적 하늘 셰이더 — 텍스처 없이 그라데이션 + fbm 구름 + 해시 별 + 태양 광량
import * as THREE from 'three';

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const SKY_FRAG = /* glsl */ `
uniform vec3  uSunDir;
uniform float uTime;
varying vec3  vDir;

float hash21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
             mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { s += a * vnoise(p); p *= 2.03; a *= 0.5; }
  return s;
}

void main() {
  vec3  d = normalize(vDir);
  float up = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);

  // 황혼 그라데이션: 지평선이 따뜻하고 위로 갈수록 짙다
  vec3 zenith  = vec3(0.016, 0.035, 0.090);
  vec3 horizon = vec3(0.180, 0.120, 0.135);
  vec3 col = mix(horizon, zenith, pow(up, 0.65));

  // 태양: 디스크 + 대기 확산
  float sd = max(dot(d, normalize(uSunDir)), 0.0);
  col += vec3(1.00, 0.62, 0.32) * pow(sd, 900.0) * 6.0;
  col += vec3(1.00, 0.55, 0.28) * pow(sd, 24.0) * 0.35;
  col += vec3(0.90, 0.45, 0.30) * pow(sd, 4.0) * 0.08;

  // fbm 구름: 구면 좌표를 평면으로 펴서 얹고, 지평선 부근에만
  if (d.y > 0.01) {
    vec2 q = d.xz / (d.y + 0.28);
    float c = fbm(q * 0.85 + vec2(uTime * 0.010, uTime * 0.006));
    float mask = smoothstep(0.48, 0.86, c) * smoothstep(0.02, 0.22, d.y) * (1.0 - smoothstep(0.55, 0.95, d.y));
    vec3 cloudCol = mix(vec3(0.10, 0.09, 0.12), vec3(0.95, 0.60, 0.42), pow(sd, 3.0) * 0.8 + 0.15);
    col = mix(col, cloudCol, mask * 0.75);
  }

  // 별: 해시 셀 노이즈, 하늘 위쪽과 태양과 먼 곳에만
  if (up > 0.35 && sd < 0.75) {
    vec2  cell = floor(d.xz * 220.0 / (d.y + 0.6));
    float s = hash21(cell);
    float twinkle = 0.65 + 0.35 * sin(uTime * 2.2 + s * 40.0);
    float star = smoothstep(0.9955, 0.9995, s) * twinkle * (1.0 - smoothstep(0.2, 0.75, sd));
    col += vec3(0.85, 0.90, 1.0) * star * smoothstep(0.35, 0.7, up) * 1.4;
  }

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createSky(sunDir) {
  const material = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    uniforms: {
      uSunDir: { value: sunDir.clone().normalize() },
      uTime: { value: 0 },
    },
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  // 저_POL 고해상 구체 대신 중간 해상도 — 어차피 로우폴리 그라데이션
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(320, 32, 20), material);
  mesh.matrixAutoUpdate = false;   // 정적 객체: 행렬 한 번만 계산
  mesh.updateMatrix();
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;
  mesh.userData.tick = (t) => { material.uniforms.uTime.value = t; };
  return mesh;
}
