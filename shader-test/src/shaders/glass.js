// 유리 구체 셰이더 — CubeCamera 환경맵을 반사·굴절시켜 유리처럼 그리움
// 굴절: refract(I, N, 1/IOR) 로 입사각별 굴절 벡터 구하고, 채널별로 IOR 을 아주 조금씩
// 다르게 해 프리즘(분산) 을 준다. 불투명도는 프레넬: 정면은 투명, 테두리는 거울.
import * as THREE from 'three';

const GLASS_VERT = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNrm;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld  = wp.xyz;
  vNrm = normalize(mat3(modelMatrix) * normal);   // 비균일 스케일이 없으므로 그대로 사용
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const GLASS_FRAG = /* glsl */ `
uniform samplerCube uCube;
uniform vec3  uCamPos;
uniform float uIor;          // 1.5
uniform float uRim;
uniform vec3  uTint;
varying vec3  vWorld;
varying vec3  vNrm;

// 한 채널만 굴절시켜 샘플 (분산용)
vec3 bend(vec3 I, vec3 N, float ior) {
  return normalize(refract(I, N, 1.0 / ior));
}

void main() {
  vec3 N = normalize(vNrm);
  vec3 I = normalize(vWorld - uCamPos);

  // 슈벨 프리넬 + 유리의 기본 반사율 F0 = ((n-1)/(n+1))^2
  float cosI = max(dot(-I, N), 0.0);
  float F0   = pow((uIor - 1.0) / (uIor + 1.0), 2.0);          // ≈ 0.04
  float fres = F0 + (1.0 - F0) * pow(1.0 - cosI, 5.0);

  // ① 반사
  vec3 refl = textureCube(uCube, normalize(reflect(I, N))).rgb;

  // ② 굴절 (두께가 있는 유리처럼 한 번 더 꺾어 사용)
  vec3 rg = bend(I, N, uIor);
  vec3 entry = textureCube(uCube, rg).rgb;
  vec3 inner = refract(rg, -N, uIor);                    // 내부 면에서의 출사
  if (dot(inner, inner) < 1e-6) inner = rg;              // 전 반사 보호
  vec3 exit = normalize(mix(rg, inner, 0.55));
  vec3 refr = textureCube(uCube, exit).rgb;

  // ③ 분산: 채널마다 IOR 을 미세하게 다르게 샘플해 무색프름
  float dr = 0.012;
  vec3 disp;
  disp.r = textureCube(uCube, normalize(bend(I, N, uIor - dr))).r;
  disp.g = entry.g;
  disp.b = textureCube(uCube, normalize(bend(I, N, uIor + dr))).b;

  vec3 glass = mix(disp, refr, 0.45) * uTint;
  vec3 col   = mix(glass, refl, clamp(fres * 1.25 + uRim * pow(1.0 - cosI, 3.0), 0.0, 1.0));

  // 하이라이트(태양 반사 광점)
  col += vec3(1.0, 0.92, 0.85) * pow(clamp(fres, 0.0, 1.0), 6.0) * 0.25;

  // 정면은 실제로 안의 코어가 비치도록 알파를 낮추고, 테두리는 불투명하게
  float alpha = clamp(0.18 + fres * 0.95, 0.0, 1.0);
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createGlassSphere(radius = 2.0, ior = 1.5) {
  const material = new THREE.ShaderMaterial({
    vertexShader: GLASS_VERT,
    fragmentShader: GLASS_FRAG,
    uniforms: {
      uCube:   { value: null },                 // main.js 가 더블 버퍼로 매칭
      uCamPos: { value: new THREE.Vector3() },
      uIor:    { value: ior },
      uRim:    { value: 0.35 },
      uTint:   { value: new THREE.Color(0.86, 0.95, 1.0) },
    },
    transparent: true,
    depthWrite: false,          // 안의 코어를 가리지 않음
    blending: THREE.NormalBlending,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 96, 64), material);
  mesh.renderOrder = 10;        // 코어·물보다 마지막에 그림
  return mesh;
}
