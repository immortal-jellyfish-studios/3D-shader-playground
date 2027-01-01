import * as THREE from 'three';
import { FIELD_FS } from '../../glsl/backdrop.glsl.js';
import { BubbleSwarm, fieldUniforms } from '../../scenes/bubble-swarm.js';
import { V3 } from '../../../utils/math.js';

/* The picture inside the honey: a drifting palette with bubbles in it. It is drawn off stage, by a camera of
   its own, and only ever seen through the surface. */
export function hiddenBubbles(stage, colours) {
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
  const home = V3(0, 0, 15);
  camera.position.copy(home);
  const scene = new THREE.Scene();
  const U = {
    ...fieldUniforms(), ...colours, u_time: { value: 0 }, u_aspect: { value: 1 }, u_ptr: { value: new THREE.Vector2(0.5, 0.5) }, u_ptrGlow: { value: 0 },
    u_viewProj: { value: new THREE.Matrix4() }, u_light: { value: V3(-2, 2, 5.2) }, u_lightCol: stage.U.u_lightCol, u_envLow: stage.U.u_envLow, u_envHigh: stage.U.u_envHigh,
  };
  const field = stage.createTarget({ scale: 0.25, mips: true });
  const behind = stage.createTarget({ scale: 0.5, mips: true, depth: true });
  const fieldMaterial = stage.fullscreenMaterial(FIELD_FS, U);
  const copy = stage.fullscreenMaterial('varying vec2 vUv; uniform sampler2D u_tex; void main(){ gl_FragColor = vec4(textureLod(u_tex, vUv, 0.).rgb, 0.); }', { u_tex: { value: field.texture } });
  const host = { scene, camera, camHome: home, time: 0, material: (vertexShader, fragmentShader, own) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...U, ...own } }) };
  const swarm = new BubbleSwarm(host, {
    base: 0.2, zNear: 1, zFar: -8, spread: 4.2, behindNear: field.texture, layerNear: 0, max: 120,
    own: {
      u_ior: { value: 1.12 }, u_blur: { value: 0.03 }, u_dispersion: { value: 0 }, u_rim: { value: 0.7 }, u_film: { value: 0 }, u_refColor: U.u_palHi,
      u_speed1: { value: 4 }, u_freq1: { value: 0.7 }, u_amp1: { value: 1 },
    },
  });
  swarm.min = 0.12;
  swarm.maxScale = 2.6;

  return {
    texture: behind.texture,
    setCount: (n) => swarm.setCount(n),
    step(dt, speed) {
      camera.aspect = stage.camera.aspect;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      U.u_viewProj.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      host.time = stage.time * 1000;
      const { pointer } = stage;
      const way = V3(pointer.pos.x, pointer.pos.y, 0.5).unproject(camera).sub(home).normalize();
      swarm.step(dt, { speed, force: 0.5, reach: 0.9, swirl: 0.5, active: pointer.active, ray: { o: home.clone(), d: way }, vel: pointer.vel, gather: false });
      swarm.write();
      U.u_aspect.value = camera.aspect;
      U.u_ptr.value.set(pointer.pos.x * 0.5 + 0.5, pointer.pos.y * 0.5 + 0.5);
      U.u_ptrGlow.value = pointer.active;
    },
    draw() {
      U.u_time.value = stage.time * 1000;
      stage.blit(fieldMaterial, field);
      stage.blit(copy, behind);
      stage.renderer.clearDepth();
      stage.renderer.render(scene, camera);
      stage.renderer.setRenderTarget(null); // finishes the mip levels
    },
    passes: () => [
      { name: 'palette field', material: fieldMaterial, geometry: 'fullscreen quad', into: 'field (1/4 size, mip-mapped)' },
      { name: 'bubbles inside the honey', material: swarm.near.material, geometry: 'icosphere, one instance per bubble', into: 'u_behind (1/2 size, mip-mapped; starts as a copy of field)' },
    ],
    capture: () => swarm.getState(),
    restore: (s) => swarm.setState(s),
    dispose() {
      stage.dropTarget(field);
      stage.dropTarget(behind);
      swarm.near.geometry.dispose();
      [swarm.near.material, fieldMaterial, copy].forEach((m) => m.dispose());
    },
  };
}
