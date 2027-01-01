import * as THREE from 'three';
import { FIELD_FS, COPY_FS } from '../glsl/backdrop.glsl.js';
import { RIPPLE_FS } from './glsl/water.glsl.js';
import { DROPLET_VS, DROPLET_FS } from './glsl/bubble.glsl.js';
import { paletteSchema } from '../shared/palettes.js';
import { lampSchema, parallaxSchema } from '../shared/touch-settings.js';
import { finish } from './finish-settings.js';
import { SceneBase } from './scene-base.js';
import { BubbleSwarm, bubbleUniforms, fieldUniforms } from './bubble-swarm.js';
import { V3, clamp, lerp } from '../../utils/math.js';
import { range, color, toggle } from '../../utils/schema.js';

/* ---------------- 02 BUBBLE FIELD ---------------- */
export class BubblesScene extends SceneBase {
  build() {
    Object.assign(this.U, fieldUniforms(), bubbleUniforms(), {
      u_refColor: { value: new THREE.Color() },
      u_speed1: { value: 4 },
      u_freq1: { value: 0.7 },
      u_amp1: { value: 1 },
      u_pxPerUnit: { value: 1 },
    });
    this.fieldRT = this.target('field', 0.25, { mips: true });
    this.behindRT = this.target('behind', 0.5, { mips: true, depth: true });
    /* water surface: two small float targets that take turns */
    this.water =
      this.hdr === THREE.HalfFloatType
        ? [0, 1].map((i) => {
            const t = new THREE.WebGLRenderTarget(256, 144, {
              type: this.hdr,
              depthBuffer: false,
              minFilter: THREE.LinearFilter,
              magFilter: THREE.LinearFilter,
            });
            t.texture.name = 'water' + i;
            return t;
          })
        : null;
    this.waterMat = this.fullscreen(RIPPLE_FS, {
      u_prev: { value: null },
      u_damp: { value: 0.985 },
      u_seg: { value: new THREE.Vector4(0.5, 0.5, 0.5, 0.5) },
      u_segAmt: { value: 0 },
      u_drops: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 1, 0)) },
    });
    this.drops = [];
    this.waterClock = 0;
    this.seg = [0.5, 0.5];

    this.fieldMat = this.fullscreen(FIELD_FS);
    this.copyMat = this.fullscreen(COPY_FS, { u_tex: { value: this.fieldRT.texture } });
    this.backdropMesh(this.copyMat, 1).layers.enable(2);
    this.swarm = new BubbleSwarm(this, {
      base: 0.3,
      zNear: 4.5,
      zFar: -8,
      split: -1,
      behindFar: this.fieldRT.texture,
      behindNear: this.behindRT.texture,
      layerFar: 1,
      layerNear: 2,
    });

    const N = (this.sprayN = 192),
      g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    g.setAttribute('a_life', new THREE.BufferAttribute(new Float32Array(N * 2), 2));
    this.sprayMat = this.material(
      DROPLET_VS,
      DROPLET_FS,
      {},
      {
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        blendSrcAlpha: THREE.ZeroFactor,
        blendDstAlpha: THREE.OneFactor,
      },
    );
    this.spray = new THREE.Points(g, this.sprayMat);
    this.spray.frustumCulled = false;
    this.spray.layers.set(2);
    this.spray.renderOrder = 5;
    this.scene.add(this.spray);
    this.sprayV = new Float32Array(N * 3);
    this.sprayI = 0;
    this.passes.push(
      ...(this.water
        ? [
            {
              name: 'water ripples (ping-pong)',
              material: this.waterMat,
              geometry: 'fullscreen quad',
              into: 'water0/water1 (256x144 half float), up to 3 steps of 1/60 s per frame',
            },
          ]
        : []),
      { name: 'palette field', material: this.fieldMat, geometry: 'fullscreen quad', into: 'field (1/4 size, mip-mapped)' },
      {
        name: 'far bubbles (z < -1)',
        material: this.swarm.far.material,
        geometry: this.swarm.far.geometry.userData.desc,
        into: 'behind (1/2 size, mip-mapped; starts as a copy of field), then again into scene',
      },
      {
        name: 'near bubbles (refract everything behind them)',
        material: this.swarm.near.material,
        geometry: this.swarm.near.geometry.userData.desc,
        into: 'scene (HDR, 4x MSAA)',
      },
      { name: 'pop spray', material: this.sprayMat, geometry: '192 points', into: 'scene (HDR, 4x MSAA)' },
    );
  }
  onParam(key, v) {
    if (key === 'count') this.swarm.setCount(v);
    if (key === 'minScale') this.swarm.min = v;
    if (key === 'maxScale') this.swarm.maxScale = v;
    if (key === 'waves' && this.water) this.U.u_rippleAmt.value = v;
  }
  onResize(w, h) {
    this.U.u_pxPerUnit.value = (h * this.scale * this.renderer.getPixelRatio()) / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
  }
  sizeTargets() {
    super.sizeTargets();
    if (this.ready) this.onResize(0, this.holder.clientHeight);
  }
  splash(p, radius, strength) {
    const c = p.clone().project(this.camera);
    this.drops.push([c.x * 0.5 + 0.5, c.y * 0.5 + 0.5, radius, strength]);
  }
  burst(b) {
    const r = this.swarm.radius(b),
      n = Math.round(clamp(10 + r * 34, 10, 34)),
      P = this.spray.geometry.attributes.position,
      L = this.spray.geometry.attributes.a_life;
    b.pop = 0.001;
    for (let k = 0; k < n; k++) {
      const i = this.sprayI++ % this.sprayN,
        d = V3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
        s = (1.1 + Math.random() * 2.6) * (0.6 + r);
      P.setXYZ(i, b.p.x + d.x * r, b.p.y + d.y * r, b.p.z + d.z * r);
      L.setXY(i, 1, (0.03 + Math.random() * 0.06) * (0.6 + r));
      this.sprayV.set([d.x * s + b.v.x * 0.4, d.y * s + b.v.y * 0.4, d.z * s], i * 3);
    }
    this.swarm.shock(b.p, 1.8 * this.params.cursorForce * (0.5 + r), 1.3 + r * 1.6);
    this.splash(b.p, 0.025 + r * 0.03, 0.5);
  }
  onDown(ray) {
    const b = this.swarm.pick(ray);
    this.gathering = !b;
    if (b && this.params.popOnClick) this.burst(b);
  }
  onUp(ray) {
    if (!this.gathering) return;
    this.gathering = false;
    const at = ray.o.clone().addScaledVector(ray.d, (0 - ray.o.z) / ray.d.z),
      k = clamp(0.6 + this.pointer.held * 1.6, 0, 2.4);
    this.swarm.shock(at, 2.6 * k * this.params.cursorForce, 2.6);
    this.splash(at, 0.05, 0.45 + 0.2 * k);
  }
  stepWater(dt) {
    if (!this.water) return;
    this.waterClock = Math.min(this.waterClock + dt, 3 / 60);
    const u = this.waterMat.uniforms,
      x = this.pointer.pos.x * 0.5 + 0.5,
      y = this.pointer.pos.y * 0.5 + 0.5,
      steps = Math.floor(this.waterClock * 60 + 1e-6);
    if (!steps) return;
    const moved = Math.hypot((x - this.seg[0]) * this.camera.aspect, y - this.seg[1]);
    for (let s = 0; s < steps; s++) {
      u.u_seg.value.set(
        lerp(this.seg[0], x, s / steps),
        lerp(this.seg[1], y, s / steps),
        lerp(this.seg[0], x, (s + 1) / steps),
        lerp(this.seg[1], y, (s + 1) / steps),
      );
      u.u_segAmt.value = this.pointer.active * clamp((moved / steps) * 9, 0, 0.16);
      u.u_drops.value.forEach((v, i) => {
        const d = s === 0 && this.drops[i];
        d ? v.fromArray(d) : v.set(0, 0, 1, 0);
      });
      if (s === 0) this.drops.splice(0, 4);
      u.u_prev.value = this.water[0].texture;
      this.blit(this.waterMat, this.water[1]);
      this.water.reverse();
    }
    this.seg = [x, y];
    this.waterClock -= steps / 60;
    this.U.u_waterTex.value = this.water[0].texture;
  }
  tick(dt) {
    const P = this.params;
    const hovered = P.popOnClick && this.pointer.inside && !this.pointer.down ? this.swarm.pick(this.pointer.ray(this.pointer.raw)) : null;
    this.holder.style.cursor = hovered ? 'pointer' : '';
    this.swarm.step(dt, {
      hovered,
      speed: P.speed,
      force: P.cursorForce,
      reach: P.cursorReach,
      swirl: P.swirl,
      active: this.pointer.active,
      ray: this.pointer.ray(),
      vel: this.pointer.vel,
      gather: this.gathering && this.pointer.down && this.pointer.held > 0.12,
    });
    this.swarm.write();
    const pos = this.spray.geometry.attributes.position,
      life = this.spray.geometry.attributes.a_life,
      v = this.sprayV,
      drag = Math.exp(-2.6 * dt);
    for (let i = 0; i < this.sprayN; i++) {
      if (life.getX(i) <= 0) continue;
      v[i * 3] *= drag;
      v[i * 3 + 1] = v[i * 3 + 1] * drag - 2.4 * dt;
      v[i * 3 + 2] *= drag;
      pos.setXYZ(i, pos.getX(i) + v[i * 3] * dt, pos.getY(i) + v[i * 3 + 1] * dt, pos.getZ(i) + v[i * 3 + 2] * dt);
      life.setX(i, life.getX(i) - dt * 1.35);
    }
    pos.needsUpdate = life.needsUpdate = true;
    this.stepWater(dt);
  }
  draw() {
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
    this.seg = [s.pointer.x * 0.5 + 0.5, s.pointer.y * 0.5 + 0.5];
    this.swarm.setState(s.bubbles);
  }
}
Object.assign(BubblesScene, {
  id: 'bubbles',
  title: 'Bubble Field',
  cameraZ: 14,
  lampZ: 6,
  interaction:
    'The cursor parts the bubbles along its whole depth, drags them in its wake and makes them wobble. Click a bubble to pop it (spray, shockwave, ripple). Press and hold on empty space to gather bubbles, release to fling them. Cursor motion leaves waves in the backdrop, which the bubbles refract.',
  schema: [
    { section: 'field' },
    range('count', 'count', 1, 200, 1, 70, { integer: true }),
    range('speed', 'fall speed', -6, 6, 0.01, 0.55, { help: 'negative rises' }),
    range('minScale', 'min scale', 0.01, 1, 0.01, 0.15),
    range('maxScale', 'max scale', 0.5, 4, 0.01, 2.6),
    range('flow', 'backdrop flow', 0, 5, 0.01, 1),
    { section: 'material' },
    range('ior', 'refraction ior', 1, 1.6, 0.001, 1.12),
    range('blur', 'blur', 0, 0.6, 0.005, 0.02),
    range('dispersion', 'dispersion', 0, 0.06, 0.001, 0.012),
    range('amp1', 'surface noise amp', 0, 6, 0.05, 1),
    range('film', 'iridescence', 0, 1, 0.01, 0.6),
    range('rim', 'rim', 0, 1.5, 0.01, 0.75),
    color('refColor', 'fresnel rim', '#ffffff'),
    { section: 'cursor' },
    range('cursorForce', 'push / pull', -2, 2, 0.01, 1, { help: 'negative attracts' }),
    range('cursorReach', 'reach', 0.2, 4, 0.01, 1.45),
    range('swirl', 'swirl', -2, 2, 0.01, 0.35),
    range('waves', 'water ripples', 0, 3, 0.01, 1),
    toggle('popOnClick', 'click pops bubbles', true),
    ...lampSchema(1, '#f4f8ff'),
    ...parallaxSchema(0.7, 0.05),
    ...paletteSchema(1),
    ...finish({ bloom: 0.45 }),
  ],
});
