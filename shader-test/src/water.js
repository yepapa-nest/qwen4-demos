// 수면 객체 — 커스텀 ShaderMaterial 을 감싸고 클릭·드래그 파문을 등록한다.
// 파문은 총 MAX_RIPPLES 개 슬롯만 돌리며(가장 오래된 것을 덮어씀), 유니폼 객체 자체를
// 계속 재사용하므로 매 프레임 새 배열을 만들지 않는다 → GC 스텝 없음.
import * as THREE from 'three';
import { MAX_RIPPLES, WATER_VERT, WATER_FRAG } from './shaders/water.js';

export const WATER_SIZE = 220;

export function createWater({ size = WATER_SIZE, segments = 192 } = {}) {
  // 평면 한 장. 세그먼트 수 = 변위 해상도라 성능과 직접 상관된다.
  const makeGeometry = (n) => {
    const g = new THREE.PlaneGeometry(size, size, n, n);
    g.rotateX(-Math.PI / 2);
    return g;
  };

  const ripples = [];
  for (let i = 0; i < MAX_RIPPLES; i++) ripples.push(new THREE.Vector4(0, 0, -999, 0));

  const material = new THREE.ShaderMaterial({
    vertexShader: WATER_VERT,
    fragmentShader: WATER_FRAG,
    uniforms: {
      uTime:     { value: 0 },
      uRipples:  { value: ripples },        // vec4[] → three 이 한 번에 업로드
      uDisplace: { value: 1.0 },
      uCube:     { value: null },           // main.js 가 반사 환경맵을 주입
      uCamPos:   { value: new THREE.Vector3() },
      uSunDir:   { value: new THREE.Vector3(0.55, 0.26, -0.79).normalize() },
    },
  });

  const mesh = new THREE.Mesh(makeGeometry(segments), material);
  mesh.matrixAutoUpdate = false;            // 정적: 행렬 재계산 없음
  mesh.updateMatrix();
  mesh.frustumCulled = false;

  let cursor = 0;

  return {
    mesh,
    material,
    sunDir: material.uniforms.uSunDir.value,
    halfExtent: size * 0.5,

    // (x, z) 에서 파문 발생. 진폭 0 이면 슬롯 비우기
    addRipple(x, z, amp = 0.55, time = 0) {
      ripples[cursor].set(x, z, time, amp);
      cursor = (cursor + 1) % MAX_RIPPLES;
    },

    clearRipples() {
      for (const r of ripples) r.set(0, 0, -999, 0);
    },

    tick(t, camPos) {
      material.uniforms.uTime.value = t;
      material.uniforms.uCamPos.value.copy(camPos);
    },

    // 성능이 부족할 때 변위 해상도를 낮춘다 (구 지오메트리는 해제)
    setSegments(next) {
      const current = mesh.geometry.parameters.widthSegments;
      if (next === current) return;
      const previous = mesh.geometry;
      mesh.geometry = makeGeometry(next);
      previous.dispose();
    },
  };
}
