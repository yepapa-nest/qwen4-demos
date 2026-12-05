// 수면 셰이더 — 커스텀 Vertex/Fragment (절차적 파면 + 클릭 파문)
// 외부 텍스처 없음: 높이장은 사인 중첩 + 클릭에서 퍼지는 감쇠 파동으로 전부 절차적 생성.
export const MAX_RIPPLES = 12;

// vertex / fragment 양쪽이 공유하는 파면(ripple field) 코드
export const WAVE_CHUNK = /* glsl */ `
#define MAX_RIPPLES ${MAX_RIPPLES}
uniform float uTime;
uniform vec4  uRipples[MAX_RIPPLES];   // xy = 발생 좌표(xz), z = 발생 시각, w = 진폭(0 = 빈 칸)

// 절차적 파면 높이: 저주파 중첩 + 클릭 파동(퍼지는 선단 + 지수 감쇠)
float rippleField(vec2 p) {
  float h = 0.0;
  h += 0.180 * sin(p.x * 0.26 + uTime * 0.85);
  h += 0.120 * sin(p.y * 0.34 - uTime * 0.72) * cos(p.x * 0.11 + uTime * 0.20);
  h += 0.070 * sin((p.x + p.y) * 0.52 + uTime * 1.25);
  h += 0.045 * sin((p.x - p.y) * 0.78 - uTime * 1.60);
  h += 0.030 * sin(p.x * 1.70 + uTime * 2.00) * sin(p.y * 1.50 - uTime * 1.70);

  for (int i = 0; i < MAX_RIPPLES; i++) {
    float amp = uRipples[i].w;
    float t   = uTime - uRipples[i].z;
    if (amp > 0.0 && t > 0.0 && t < 7.0) {
      float d = distance(p, uRipples[i].xy);
      float x = d - t * 3.0;                      // 파동 선단(전파 속도 3.0)
      float env = exp(-abs(x) * 0.50)             // 선단 주변만 보이는 파력
                * exp(-t * 0.42)                  // 시간 감쇠
                / (1.0 + d * 0.18);               // 거리 감쇠
      h += amp * sin(x * 2.6 - x * x * 0.06) * env;
    }
  }
  return h;
}

// 높이장의 수치 미분으로 법선 계산 (정점 셰이더·프래그먼트 공용)
vec3 waveNormal(vec2 p, float e) {
  float h  = rippleField(p);
  float hx = rippleField(p + vec2(e, 0.0));
  float hz = rippleField(p + vec2(0.0, e));
  return normalize(vec3((h - hx) / e, 1.0, (h - hz) / e));
}
`;

export const WATER_VERT = /* glsl */ `
${WAVE_CHUNK}
uniform float uDisplace;
varying vec3  vWorld;
varying vec3  vNrm;
varying float vH;

void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vec2 p  = wp.xz;
  float h = rippleField(p);            // 정점 변위: 높이장으로 Y 방향 밀어냄
  wp.y += h * uDisplace;
  vH = h;
  vNrm = waveNormal(p, 0.45);           // 정점 간격에 맞춘 미분 스텝
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const WATER_FRAG = /* glsl */ `
uniform samplerCube uCube;              // CubeCamera가 매 프레임 갱신하는 환경 맵
uniform vec3  uCamPos;
uniform vec3  uSunDir;
varying vec3  vWorld;
varying vec3  vNrm;
varying float vH;

void main() {
  vec3 N = normalize(vNrm);
  vec3 I = normalize(vWorld - uCamPos);           // 시선 방향

  // 슈벨(fresnel): 비스듬히 볼수록 반사가 강해짐
  float fres = 0.02 + 0.98 * pow(1.0 - max(dot(-I, N), 0.0), 5.0);
  vec3  refl = textureCube(uCube, normalize(reflect(I, N))).rgb;

  // 물살 색: 파도에 따라 심수↔천수를 오감 (절차적)
  vec3  deep    = vec3(0.012, 0.052, 0.082);
  vec3  shallow = vec3(0.045, 0.215, 0.265);
  vec3  body    = mix(deep, shallow, smoothstep(-0.28, 0.34, vH));

  // 태양 반대편에서의 투명·산란 느낌
  float ss = pow(max(dot(-I, normalize(uSunDir + N * 0.55)), 0.0), 3.0);
  body += vec3(0.05, 0.17, 0.15) * ss * 0.7;

  vec3 col = mix(body, refl, clamp(fres * 1.55, 0.0, 1.0));

  // Blinn-Phong 태양 반사 + 파선 스프라클
  vec3  H = normalize(uSunDir - I);
  col += vec3(1.0, 0.94, 0.82) * pow(max(dot(N, H), 0.0), 220.0) * 1.7;
  col += vec3(0.55, 0.75, 0.80) * pow(max(dot(N, H), 0.0), 28.0) * 0.10;

  // 파문 선단의 거품
  float foam = smoothstep(0.42, 0.95, vH);
  col = mix(col, vec3(0.72, 0.86, 0.90), foam * 0.28);

  // 원근 안개: 수평선 쪽으로 하늘색에 섞어 원근감
  float dist = length(vWorld.xz - uCamPos.xz);
  col = mix(col, vec3(0.055, 0.085, 0.13), smoothstep(30.0, 95.0, dist));

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
