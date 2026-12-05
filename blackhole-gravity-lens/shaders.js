// GLSL 셰이더 — 전체 화면 Quad에 입히되는 커스텀 프래그먼트 셰이더
// 물리: 슈바르츠실트 광선 측지선 근사 (rs = 1 단위)

export const vertexShader = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export const fragmentShader = `
precision highp float;

uniform vec2  uRes;    // 캔버스 픽셀 크기
uniform float uTime;   // 경과 시간(초)
uniform float uYaw;    // 마우스 드래그 — 수평 궤도각
uniform float uPitch;  // 마우스 드래그 — 상하 궤도각

#define RS 1.0                 // 슈바르츠실트 반경 (장면 단위)
#define MAX_STEPS 240

// ---------- 해시 / 3D 노이즈 ----------
float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}

float vnoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash13(i + vec3(0,0,0)), hash13(i + vec3(1,0,0)), f.x),
        mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), f.x),
        mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), f.x), f.y),
    f.z);
}

// 3D FBM (Fractional Brownian Motion)
float fbm(vec3 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.03 + 11.5; a *= 0.5; }
  return s;
}

// ---------- 절차적 배경: 성운 + 별 ----------
float starLayer(vec3 d, float scale, float density) {
  vec3 p = d * scale;
  vec3 id = floor(p);
  vec3 f = fract(p) - 0.5;
  float h = hash13(id);
  float on = step(density, h);
  float tw = 0.65 + 0.35 * sin(uTime * 2.5 + h * 97.0);
  return on * exp(-dot(f, f) * 38.0) * tw * (0.5 + 1.5 * fract(h * 13.7));
}

vec3 background(vec3 d) {
  float n1 = fbm(d * 2.6 + vec3(0.0, uTime * 0.008, 0.0));
  float n2 = fbm(d * 5.5 + n1 + 4.7);
  vec3 neb = mix(vec3(0.012, 0.02, 0.05), vec3(0.16, 0.07, 0.30), smoothstep(0.35, 0.80, n1));
  neb = mix(neb, vec3(0.02, 0.20, 0.24), smoothstep(0.55, 0.90, n2) * 0.55);
  vec3 col = neb;
  col += vec3(0.90, 0.95, 1.00) * starLayer(d, 55.0, 0.988);
  col += vec3(1.00, 0.85, 0.70) * starLayer(d, 28.0, 0.991);
  col += vec3(0.70, 0.80, 1.00) * starLayer(d, 90.0, 0.985) * 0.6;
  return col;
}

// ---------- 강착 원반: FBM 소용돌이 + 상대론적 도플러 ----------
vec3 shadeDisk(vec3 p, vec3 rayDir) {
  float r = length(p.xz);
  float rIn = 3.0 * RS;              // ISCO (내부 안정 원궤도)
  float rOut = 9.5 * RS;
  float t = clamp((r - rIn) / (rOut - rIn), 0.0, 1.0);

  // 케플러 회전 (안쪽이 빠름) — 점 회전으로 소용돌이 표현
  float omega = 2.2 * pow(r / RS, -1.5);
  float a = -uTime * omega;
  float ca = cos(a), sa = sin(a);
  vec2 rot = mat2(ca, -sa, sa, ca) * p.xz;

  // 3D FBM 노이즈 소용돌이
  vec3 np = vec3(rot.x, p.y * 6.0, rot.y) * 1.1 + vec3(0.0, 0.0, r * 0.8);
  float n = fbm(np * 2.0);
  float density = smoothstep(0.32, 0.72, n);

  // 반경 프로파일: 가장자리 밝고 바깥으로 감쇠
  float radial = (1.0 - t) * (1.0 - t) * smoothstep(0.0, 0.07, t);
  float thick = exp(-abs(p.y) * 14.0);

  // 온도 색: 내부청백 → 주황 → 외부적흑
  vec3 base = mix(vec3(1.0, 0.98, 0.92), vec3(1.0, 0.62, 0.22), smoothstep(0.0, 0.45, t));
  base = mix(base, vec3(0.55, 0.12, 0.04), smoothstep(0.45, 1.0, t));

  // 도플러: 접근측은 밝고 푸르게, 후퇴측은 어둡고 붉게
  float beta = 0.72 * sqrt(RS / (2.0 * r));
  vec3 vHat = normalize(cross(vec3(0.0, 1.0, 0.0), p));  // 궤도 속도 방향
  float approach = dot(vHat, -rayDir);                    // +면 관측자에게 접근
  float gamma = inversesqrt(1.0 - beta * beta);
  float delta = (1.0 / gamma) / (1.0 - beta * approach);  // 도플러 인자
  float beam = pow(clamp(delta, 0.2, 4.0), 3.0);          // 상대론적 비밍
  vec3 shift = vec3(pow(delta, -0.7), 1.0, pow(delta, 0.55));

  return base * shift * (density * radial) * beam * 3.2 * thick;
}

void main() {
  vec2 uv = (gl_FragCoord.xy * 2.0 - uRes) / uRes.y;

  // 드래그로 넘겨받은 각도 → 궤도 카메라 (360도)
  float cp = cos(uPitch), sp = sin(uPitch);
  vec3 camPos = 16.5 * vec3(cp * sin(uYaw), sp, cp * cos(uYaw));
  vec3 fwd = normalize(-camPos);
  vec3 right = normalize(cross(fwd, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(right, fwd);
  vec3 dir = normalize(fwd * 1.7 + right * uv.x + up * uv.y);

  // 광선 측지선 적분 — 보존량 h = |pos x dir| 로 중력 휨 계산
  vec3 pos = camPos;
  float h2 = dot(cross(pos, dir), cross(pos, dir));

  vec3 col = vec3(0.0);
  vec3 trans = vec3(1.0);
  bool captured = false;

  for (int i = 0; i < MAX_STEPS; i++) {
    float r = length(pos);
    if (r < RS * 1.03) { captured = true; break; }        // 사건의 지평선 포획
    if (r > 46.0 && dot(pos, dir) > 0.0) break;           // 탈출

    float dt = 0.24 * clamp((r - RS) * 0.25, 0.12, 1.0);  // 가까울수록 세밀하게
    vec3 acc = -1.5 * h2 * pos / pow(r, 5.0);             // 중력 렌즈 광선 휨
    dir = normalize(dir + acc * dt);
    vec3 npos = pos + dir * dt;

    // y = 0 평면(원반) 교차 검출
    if (pos.y * npos.y < 0.0) {
      vec3 hit = mix(pos, npos, pos.y / (pos.y - npos.y));
      float rh = length(hit.xz);
      if (rh > 2.6 * RS && rh < 10.0 * RS) {
        vec3 e = shadeDisk(hit, dir);
        col += trans * e;
        trans *= 0.60;                                    // 원반 흡수 반투명
      }
    }
    pos = npos;
    if (dot(trans, trans) < 0.01) break;
  }

  if (!captured) col += trans * background(normalize(dir));

  // 톤매핑 + 감마 보정
  col = 1.0 - exp(-col * 1.6);
  col = pow(col, vec3(0.4545));
  gl_FragColor = vec4(col, 1.0);
}
`;
