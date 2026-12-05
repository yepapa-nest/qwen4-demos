// 시뮬레이션·렌더링 셰이더 소스
import { SIMPLEX, CURL } from './noise.js';

// ── Velocity Fragment Shader (컬 노이즈 흐름 + 마우스 반발력) ──
export const velocityShader = /* glsl */ `
uniform float uTime;
uniform float uDelta;
uniform float uNoiseScale;
uniform float uSpeed;
uniform vec3  uMouse;        // 마우스의 3D Raycasting 좌표
uniform float uMouseRadius;  // 반발 반경
uniform float uMouseStrength;

${SIMPLEX}
${CURL}

void main(){
  vec2 uv = gl_FragCoord.xy / resolution.xy;
  vec3 pos = texture2D(texturePosition, uv).xyz;
  vec3 vel = texture2D(textureVelocity, uv).xyz;

  // 컬 노이즈 필드를 따라 흐름 (프레임 독립 스티어링)
  vec3 flow = curlNoise(pos * uNoiseScale + vec3(0.0, uTime * 0.12, uTime * 0.15)) * uSpeed;
  vel = mix(vel, flow, 1.0 - exp(-3.0 * uDelta));

  // 마우스 커서 주변 반발력 (Repulsion Force)
  vec3 away = pos - uMouse;
  float d = max(length(away), 0.0001);
  float falloff = smoothstep(uMouseRadius, 0.0, d);
  vel += (away / d) * falloff * uMouseStrength * uDelta * 60.0;

  gl_FragColor = vec4(vel, 1.0);
}
`;

// ── Position Fragment Shader (Ping-Pong FBO 좌표 갱신) ──
export const positionShader = /* glsl */ `
uniform float uTime;
uniform float uDelta;
uniform float uBound;

vec3 hash3(vec3 p){
  p = vec3(dot(p, vec3(127.1, 311.7, 74.7)),
           dot(p, vec3(269.5, 183.3, 246.1)),
           dot(p, vec3(113.5, 271.9, 124.6)));
  return fract(sin(p) * 43758.5453123);
}

void main(){
  vec2 uv = gl_FragCoord.xy / resolution.xy;
  vec3 pos = texture2D(texturePosition, uv).xyz;
  vec3 vel = texture2D(textureVelocity, uv).xyz;

  pos += vel * uDelta;

  // 경계 밖으로 나가면 다시 생성 (respawn)
  if(length(pos) > uBound){
    vec3 rnd = hash3(pos * 1.7 + vec3(uTime, -uTime, uTime * 0.3));
    pos = (rnd - 0.5) * 2.0 * uBound * 0.85;
  }

  gl_FragColor = vec4(pos, 1.0);
}
`;

// ── 렌더링 Vertex Shader (속도 전달 + 포인트 크기) ──
export const renderVertex = /* glsl */ `
uniform sampler2D uPosTex;
uniform sampler2D uVelTex;
uniform float uSize;
attribute vec2 reference;
varying float vSpeed;

void main(){
  vec3 pos = texture2D(uPosTex, reference).xyz;
  vSpeed = length(texture2D(uVelTex, reference).xyz);
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_PointSize = uSize * (140.0 / -mv.z);
  gl_Position = projectionMatrix * mv;
}
`;

// ── 렌더링 Fragment Shader (딥블루 → 시안 → 마젠타 속도 발색) ──
export const renderFragment = /* glsl */ `
uniform float uMaxSpeed;
varying float vSpeed;

void main(){
  float d = length(gl_PointCoord - 0.5);
  float alpha = smoothstep(0.5, 0.05, d);
  if(alpha < 0.01) discard;

  float t = clamp(vSpeed / uMaxSpeed, 0.0, 1.0);
  vec3 deepBlue = vec3(0.02, 0.09, 0.45);
  vec3 cyan     = vec3(0.00, 0.90, 1.00);
  vec3 magenta  = vec3(1.00, 0.10, 0.90);
  vec3 col = t < 0.5
    ? mix(deepBlue, cyan, t * 2.0)
    : mix(cyan, magenta, (t - 0.5) * 2.0);

  gl_FragColor = vec4(col * 1.6, alpha);
}
`;
