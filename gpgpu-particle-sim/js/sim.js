// GPUComputationRenderer + Position/Velocity Ping-Pong FBO 텍스처
import * as THREE from 'three';
import { GPUComputationRenderer } from 'three/addons/misc/GPUComputationRenderer.js';
import { velocityShader, positionShader } from './shaders.js';

export const SIM_SIZE = 224;               // 224 x 224 = 50,176 입자
export const BOUND = 7.0;                  // 경계 반경

export function createSimulation(renderer){
  const gpgpu = new GPUComputationRenderer(SIM_SIZE, SIM_SIZE, renderer);
  gpgpu.setDataType(THREE.HalfFloatType);

  // 초기 상태: 반경 6 구체 안에 무작위 배치
  const posData = new Float32Array(SIM_SIZE * SIM_SIZE * 4);
  for(let i = 0; i < posData.length; i += 4){
    const r = 6.0 * Math.cbrt(Math.random());
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(2 * Math.random() - 1);
    posData[i    ] = r * Math.sin(ph) * Math.cos(th);
    posData[i + 1] = r * Math.sin(ph) * Math.sin(th);
    posData[i + 2] = r * Math.cos(ph);
    posData[i + 3] = 1.0;
  }
  const posTex0 = gpgpu.createTexture();
  posTex0.image.data.set(posData);
  const velTex0 = gpgpu.createTexture(); // 0으로 초기화

  const posVar = gpgpu.addVariable('texturePosition', positionShader, posTex0);
  const velVar = gpgpu.addVariable('textureVelocity', velocityShader, velTex0);
  gpgpu.setVariableDependencies(posVar, [posVar, velVar]);
  gpgpu.setVariableDependencies(velVar, [posVar, velVar]);

  const common = {
    uTime:         { value: 0 },
    uDelta:        { value: 0 },
    uNoiseScale:   { value: 0.28 },
    uSpeed:        { value: 2.2 },
    uMouse:        { value: new THREE.Vector3(999, 999, 999) },
    uMouseRadius:  { value: 2.6 },
    uMouseStrength:{ value: 0.12 },
    uBound:        { value: BOUND },
  };
  Object.assign(posVar.material.uniforms, {
    uTime: common.uTime, uDelta: common.uDelta, uBound: common.uBound,
  });
  Object.assign(velVar.material.uniforms, {
    uTime: common.uTime, uDelta: common.uDelta,
    uNoiseScale: common.uNoiseScale, uSpeed: common.uSpeed,
    uMouse: common.uMouse, uMouseRadius: common.uMouseRadius,
    uMouseStrength: common.uMouseStrength,
  });

  const err = gpgpu.init();
  if(err) throw new Error('GPUComputationRenderer 초기화 실패: ' + err);

  return { gpgpu, posVar, velVar, common };
}
