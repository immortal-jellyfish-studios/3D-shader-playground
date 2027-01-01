import * as THREE from 'three';
import { FIELD_FS, COPY_FS, HALO_FS } from '../glsl/backdrop.glsl.js';
import { BLOB_VS, HONEY_FS } from './glsl/blob.glsl.js';
import { paletteSchema } from '../shared/palettes.js';
import { lampSchema, touchSchema, parallaxSchema } from '../shared/touch-settings.js';
import { finish } from './finish-settings.js';
import { BlobScene } from './blob-scene.js';
import { BubbleSwarm, fieldUniforms } from './bubble-swarm.js';
import { V3, clamp } from '../../utils/math.js';
import { range, color } from '../../utils/schema.js';

/* ---------------- 01 HONEY BALL ---------------- */
export class BallScene extends BlobScene {
  build() {
    Object.assign(this.U, this.blobUniforms(), fieldUniforms(), {
      u_ior: { value: 1 },
      u_blur: { value: 0 },
      u_dispersion: { value: 0 },
      u_density: { value: 1 },
      u_glow: { value: 1 },
      u_gloss: { value: 1 },
      u_rim: { value: 1 },
      u_tintInt: { value: 0 },
      u_lightfac: { value: 1 },
      u_targColor: { value: new THREE.Color() },
      u_refColor: { value: new THREE.Color() },
      u_trans: { value: 0 },
      u_bgColor: { value: new THREE.Color() },
      u_halo: { value: new THREE.Color() },
      u_haloAmt: { value: 1 },
    });
    this.fieldRT = this.target('field', 0.25, { mips: true });
    this.behindRT = this.target('behind', 0.5, { mips: true, depth: true });
    this.fieldMat = this.fullscreen(FIELD_FS);
    this.copyMat = this.fullscreen(COPY_FS, { u_tex: { value: this.fieldRT.texture } });
    this.haloMat = this.fullscreen(HALO_FS);
    this.backdropMesh(this.copyMat, 1);
    this.backdropMesh(this.haloMat, 2);
    this.swarm = new BubbleSwarm(this, {
      base: 0.2,
      zNear: 1,
      zFar: -8,
      spread: 4.2,
      behindNear: this.fieldRT.texture,
      layerNear: 1,
      max: 120,
      own: {
        u_ior: { value: 1.12 },
        u_blur: { value: 0.03 },
        u_dispersion: { value: 0 },
        u_rim: { value: 0.7 },
        u_film: { value: 0 },
        u_refColor: this.U.u_palHi,
        u_speed1: { value: 4 },
        u_freq1: { value: 0.7 },
        u_amp1: { value: 1 },
      },
    });
    this.swarm.min = 0.12;
    this.swarm.maxScale = 2.6;
    this.honeyMat = this.material(BLOB_VS.replace(/#ifdef STRETCH[\s\S]*?#endif\n/g, ''), HONEY_FS, {
      u_behind: { value: this.behindRT.texture },
    });
    this.buildBlob(this.honeyMat, 40);
    this.pulseT = -1;
    this.transT = 1;
    this.envHigh = this.U.u_envHigh.value.clone();
    this.envLow = this.U.u_envLow.value.clone();
    this.passes.push(
      { name: 'palette field', material: this.fieldMat, geometry: 'fullscreen quad', into: 'field (1/4 size, mip-mapped)' },
      {
        name: 'bubbles inside the honey',
        material: this.swarm.near.material,
        geometry: this.swarm.near.geometry.userData.desc,
        into: 'behind (1/2 size, mip-mapped; starts as a copy of field)',
      },
      { name: 'halo backdrop', material: this.haloMat, geometry: 'fullscreen quad', into: 'scene (HDR, 4x MSAA)' },
      { name: 'honey ball', material: this.honeyMat, geometry: this.ball.geometry.userData.desc, into: 'scene (HDR, 4x MSAA)' },
    );
  }
  onParam(key, v) {
    if (key === 'bubbleCount') this.swarm.setCount(v);
  }
  swapPalette(i) {
    this.setPalette(i);
    this.transT = 0;
  }
  /* same choreography as the original pulse(): swell, flash and a turn */
  pulse(clockWise) {
    this.pulseT = 0;
    this.pulseDir = clockWise ? -1 : 1;
    this.pulseTurn = 0;
    this.ripple(V3(0, 0, 1), 1.2 * this.params.ripple);
  }
  tick(dt) {
    const P = this.params,
      U = this.U;
    this.tickBlob(dt, 0.12);
    let f = 0;
    if (this.pulseT >= 0) {
      this.pulseT += dt;
      const x = clamp(1 - Math.abs(this.pulseT / P.pulseDur - 1), 0, 1); // there and back
      f = x < 0.5 ? 16 * x ** 5 : 1 - (-2 * x + 2) ** 5 / 2;
      const turn = 2 * (1 - (1 - clamp(this.pulseT / P.rotDur, 0, 1)) ** 5);
      this.rig.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), (turn - this.pulseTurn) * this.pulseDir));
      this.pulseTurn = turn;
      if (this.pulseT > Math.max(P.pulseDur * 2, P.rotDur)) this.pulseT = -1;
    }
    U.u_amp1.value = P.amp1 + f * P.pulseAmp;
    U.u_freq1.value = P.freq1 + f * P.pulseFreq;
    U.u_lightfac.value = P.lightfac + f * P.pulseLight;
    if (this.transT < 1) this.transT = Math.min(1, this.transT + dt);
    U.u_trans.value = this.transT;
    this.swarm.step(dt, {
      speed: P.bubbleSpeed,
      force: 0.5,
      reach: 0.9,
      swirl: 0.5,
      active: this.pointer.active,
      ray: this.pointer.ray(),
      vel: this.pointer.vel,
      gather: false,
    });
    this.swarm.write();
  }
  draw() {
    const U = this.U; // room and halo take on the palette
    U.u_halo.value.copy(U.u_palMid.value).lerp(U.u_palLight.value, 0.5);
    U.u_envHigh.value.copy(this.envHigh).lerp(U.u_palLight.value, 0.28);
    U.u_envLow.value.copy(this.envLow).lerp(U.u_palDeep.value, 0.6);
    this.blit(this.fieldMat, this.fieldRT);
    this.camera.layers.set(1);
    this.renderer.setRenderTarget(this.behindRT);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    this.drawMain();
  }
  getState() {
    return { ...super.getState(), bubbles: this.swarm.getState() };
  }
  setState(s) {
    super.setState(s);
    this.swarm.setState(s.bubbles);
  }
}
Object.assign(BallScene, {
  id: 'ball',
  title: 'Honey Ball',
  cameraZ: 15,
  fit: 3.3,
  lampZ: 5.2,
  interaction:
    'Cursor over the ball dents it (with a raised collar), smears the surface along fast strokes and leaves ripples. Near the ball, the honey reaches out to the cursor. Click pokes, drag spins with inertia. A lamp follows the cursor and its light pools on the far side of the body.',
  schema: [
    { section: 'material' },
    range('ior', 'refraction ior', 1, 1.6, 0.001, 1.13),
    range('blur', 'fbo blur', 0, 0.6, 0.005, 0),
    range('dispersion', 'dispersion', 0, 0.06, 0.001, 0.005),
    range('density', 'honey density', 0, 3, 0.01, 0.95, { help: 'absorption through the thick middle' }),
    range('glow', 'inner glow', 0, 3, 0.01, 1),
    range('gloss', 'gloss', 0, 1, 0.01, 0.96),
    range('rim', 'rim', 0, 1.5, 0.01, 0.8),
    range('tintInt', 'tint intensity', 0, 1, 0.01, 0),
    range('lightfac', 'light factor', 0.2, 4, 0.01, 1),
    color('refColor', 'fresnel / reflection', '#edece2'),
    color('targColor', 'tint target', '#323232'),
    color('bgColor', 'background', '#0d0d10'),
    range('haloAmt', 'backdrop glow', 0, 3, 0.01, 1),
    { section: 'surface noise' },
    range('speed1', 'noise speed', 0, 30, 0.01, 9.18),
    range('freq1', 'noise freq', 0.05, 3, 0.01, 0.55),
    range('amp1', 'noise amp', 0, 10, 0.05, 2.2),
    { section: 'cursor' },
    ...touchSchema(),
    ...lampSchema(1),
    ...parallaxSchema(2.2, 0.045),
    { section: 'pulse' },
    range('pulseAmp', 'pulse amp factor', 0, 15, 0.1, 6),
    range('pulseFreq', 'pulse freq factor', 0, 1, 0.01, 0.01),
    range('pulseLight', 'pulse light factor', 0, 6, 0.1, 1.2),
    range('pulseDur', 'pulse duration', 0.1, 1.5, 0.01, 0.35),
    range('rotDur', 'rotation duration', 0.1, 2.5, 0.01, 0.8),
    { section: 'bubbles' },
    range('bubbleCount', 'bubble count (fbo)', 0, 120, 1, 34, { integer: true }),
    range('bubbleSpeed', 'bubble speed', -5, 5, 0.01, 0.5, { help: 'negative rises' }),
    ...paletteSchema(0),
    ...finish({ bloom: 0.55 }),
  ],
});
