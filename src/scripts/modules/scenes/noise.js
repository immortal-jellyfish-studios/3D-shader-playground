import * as THREE from 'three';
import { HALO_FS } from '../glsl/backdrop.glsl.js';
import { BLOB_VS, NOISE_FS } from './glsl/blob.glsl.js';
import { icosphere } from '../../utils/geometry.js';
import { lampSchema, touchSchema, parallaxSchema } from '../shared/touch-settings.js';
import { finish } from './finish-settings.js';
import { RADIUS, BlobScene } from './blob-scene.js';
import { V3, clamp, lerp, linear, spring } from '../../utils/math.js';
import { range, color, toggle } from '../../utils/schema.js';

/* ---------------- 03 NOISE LAB ---------------- */
export const GRABS = [0, 1, 2];
export class NoiseScene extends BlobScene {
  build() {
    Object.assign(this.U, this.blobUniforms(), {
      u_baseColor: { value: new THREE.Color() },
      u_refColor: { value: new THREE.Color() },
      u_metal: { value: 1 },
      u_gloss: { value: 1 },
      u_rim: { value: 1 },
      u_contour: { value: 0 },
      u_grabSize: { value: 1 },
      u_wrinkle: { value: 1 },
      u_bgColor: { value: new THREE.Color() },
      u_halo: { value: new THREE.Color() },
      u_haloAmt: { value: 1 },
    });
    this.haloMat = this.fullscreen(HALO_FS);
    this.backdropMesh(this.haloMat, 2);
    this.blobMat = this.material(
      BLOB_VS,
      NOISE_FS,
      {
        u_grabA: { value: GRABS.map(() => new THREE.Vector4()) },
        u_grabP: { value: GRABS.map(() => V3()) },
        u_grabB: { value: GRABS.map(() => V3()) },
      },
      { extensions: { derivatives: true }, defines: { STRETCH: 1 } },
    );
    this.grabs = GRABS.map(() => this.newGrab());
    this.held = null;
    this.tilt = new THREE.Quaternion();
    this.buildBlob(this.blobMat, this.params.detail);
    this.passes.push(
      { name: 'halo backdrop', material: this.haloMat, geometry: 'fullscreen quad', into: 'scene (HDR, 4x MSAA)' },
      { name: 'noise blob', material: this.blobMat, geometry: () => this.ball.geometry.userData.desc, into: 'scene (HDR, 4x MSAA)' },
    );
  }
  onParam(key, v, initial) {
    if (key === 'detail' && !initial) {
      this.ball.geometry.dispose();
      this.ball.geometry = icosphere(RADIUS, v);
    }
    if (key === 'refColor') this.U.u_halo.value.copy(linear(v)).multiplyScalar(0.6);
  }
  /* ---- stretch: grab the skin, pull it out to the cursor, let it snap back ---- */
  newGrab() {
    return {
      on: false,
      a: V3(0, 0, 1),
      dir: V3(0, 0, 1),
      slip: V3(),
      tip: [0, 1, 2].map(() => ({ x: 0, v: 0 })),
      body: [0, 1, 2].map(() => ({ x: 0, v: 0 })),
    };
  }
  onDown(ray) {
    const p = this.probe(ray),
      c = this.rig.position,
      rest = p.dir.clone().multiplyScalar(RADIUS).add(c);
    const at = ray.o.clone().addScaledVector(ray.d, (rest.z - ray.o.z) / ray.d.z);
    if (!p.on && at.distanceTo(rest) > RADIUS * 0.2) return; // noise bulges a little past the sphere
    const size = (g) => (g.on ? Math.hypot(...g.tip.map((s) => s.x)) + 1e-3 : 0);
    const g = this.grabs.reduce((m, x) => (size(x) < size(m) ? x : m)); // free slot, or the calmest one
    Object.assign(g, this.newGrab(), { on: true, dir: p.dir.clone(), slip: rest.sub(at) });
    g.a.copy(p.dir).applyQuaternion(this.rig.quaternion.clone().invert());
    this.held = g;
  }
  onUp() {
    const g = this.held;
    if (!g) return;
    this.held = null;
    const len = Math.hypot(...g.tip.map((s) => s.x)),
      dir = g.a.clone().applyQuaternion(this.rig.quaternion);
    g.tip.forEach((s) => {
      s.v -= s.x * 7 * this.params.snap;
    }); // stored tension lets go at once
    this.ripple(dir, (len < 0.25 ? 0.9 : 0.3) * this.params.ripple); // a plain click is a poke
    if (len >= 0.25) this.easeBack = 0; // let the recoil play out before hovering dents it again
    if (len > 0.8) this.ripple(dir.negate(), clamp(len * 0.15, 0, 0.45) * this.params.ripple);
  }
  tickStretch(dt) {
    const P = this.params,
      q = this.rig.quaternion,
      h = this.held,
      goal = new THREE.Quaternion(),
      ray = this.pointer.ray(this.pointer.raw),
      want = V3();
    const onPlane = (z) =>
      ray.o
        .clone()
        .addScaledVector(ray.d, (z - ray.o.z) / ray.d.z)
        .add(h.slip);
    let lift = 0;
    if (!h && this.easeBack !== undefined) this.easeBack = Math.min(1, this.easeBack + dt / 1.6);
    if (h) {
      // dragging inward turns the grabbed side to face you
      const out = V3(h.dir.x, h.dir.y, 0);
      if (out.length() > 0.05) {
        out.normalize();
        const rest = h.dir.clone().multiplyScalar(RADIUS).add(this.rig.position),
          inward = -onPlane(rest.z).sub(rest).dot(out) / RADIUS;
        if (inward > 0) {
          const ang = Math.min(Math.acos(clamp(h.dir.z, -1, 1)) + 0.1, 2 * inward);
          goal.setFromAxisAngle(out.cross(V3(0, 0, 1)).normalize(), ang);
          lift = 0.15 * ang * RADIUS;
        }
      }
    }
    const before = this.tilt.clone().invert();
    this.tilt.slerp(goal, 1 - Math.pow(h ? 0.9 : 0.95, dt * 60));
    q.premultiply(before.premultiply(this.tilt)).normalize();
    const inv = q.clone().invert(),
      lean = V3();
    if (h) {
      const rest = h.a.clone().applyQuaternion(q).multiplyScalar(RADIUS).add(this.rig.position);
      want.copy(onPlane(rest.z + lift)).sub(rest);
      const l = want.length(),
        soft = 3.2;
      if (l > soft) want.multiplyScalar((soft + 2.2 * Math.tanh((l - soft) / 2.2)) / l); // skin gets stiffer near its limit
      want.applyQuaternion(inv);
    }
    // after letting go the skin whips home in ~0.2 s, then rides on the body, which sways slowly for a second or two
    const wt = 13 * P.snap,
      wb = 5.4 * P.snap,
      zt = lerp(0.95, 0.33, P.wobble),
      zb = lerp(0.45, 0.05, P.wobble),
      U = this.blobMat.uniforms;
    this.grabs.forEach((g, i) => {
      if (g.on) {
        const f = g === h,
          kt = f ? 420 : wt * wt,
          ct = f ? 34 : 2 * zt * wt,
          kb = f ? 180 : wb * wb,
          cb = f ? 14 : 2 * zb * wb;
        let energy = 0;
        ['x', 'y', 'z'].forEach((ax, j) => {
          spring(g.body[j], f ? want[ax] * 0.3 : 0, kb, cb, dt);
          spring(g.tip[j], f ? want[ax] : g.body[j].x * 0.88, kt, ct, dt);
          energy += Math.abs(g.tip[j].x) + Math.abs(g.body[j].x) + (Math.abs(g.tip[j].v) + Math.abs(g.body[j].v)) * 0.05;
        });
        if (!f && energy < 0.012) g.on = false;
        lean.x += g.body[0].x;
        lean.y += g.body[1].x;
        lean.z += g.body[2].x;
      }
      U.u_grabA.value[i].set(g.a.x, g.a.y, g.a.z, g.on ? 1 : 0);
      U.u_grabP.value[i].set(g.tip[0].x, g.tip[1].x, g.tip[2].x);
      U.u_grabB.value[i].set(g.body[0].x, g.body[1].x, g.body[2].x);
    });
    const l = lean.length(); // the whole body lengthens along the pull and thins across it
    if (l > 0.01) {
      lean.divideScalar(l);
      this.U.u_stretch.value.set(lean.x, lean.y, lean.z, clamp(l * 0.13, 0, 0.17));
    }
    if (h) this.holder.style.cursor = 'grabbing';
  }
  tick(dt) {
    this.tickBlob(dt, this.params.autoRotate && !this.held ? 0.1 : 0);
    this.tickStretch(dt);
    this.U.u_excite.value = this.params.exciteAmt * this.params.amp1 * this.pointer.active * clamp(Math.abs(this.press.x) * 1.2, 0, 1.4);
  }
  draw() {
    this.drawMain();
  }
  getState() {
    return {
      ...super.getState(),
      u_excite: this.U.u_excite.value,
      tilt: this.tilt.toArray(),
      grabs: this.grabs
        .filter((g) => g.on)
        .map((g) => [
          ...g.a.toArray(),
          ...g.tip.map((s) => s.x),
          ...g.body.map((s) => s.x),
          ...g.tip.map((s) => s.v),
          ...g.body.map((s) => s.v),
        ]),
    };
  }
  setState(s) {
    super.setState(s);
    this.U.u_excite.value = s.u_excite;
    this.held = null;
    if (s.tilt) this.tilt.fromArray(s.tilt);
    const U = this.blobMat.uniforms; // an export made mid-wobble carries on wobbling
    this.grabs = GRABS.map((i) => {
      const g = this.newGrab(),
        a = (s.grabs || [])[i];
      if (a) {
        g.on = true;
        g.a.fromArray(a);
        [0, 1, 2].forEach((j) => {
          g.tip[j] = { x: a[3 + j], v: a[9 + j] };
          g.body[j] = { x: a[6 + j], v: a[12 + j] };
        });
      }
      U.u_grabA.value[i].set(g.a.x, g.a.y, g.a.z, g.on ? 1 : 0);
      U.u_grabP.value[i].set(...g.tip.map((s) => s.x));
      U.u_grabB.value[i].set(...g.body.map((s) => s.x));
      return g;
    });
  }
}
Object.assign(NoiseScene, {
  id: 'noise',
  title: 'Noise Lab',
  cameraZ: 12,
  fit: 3.3,
  lampZ: 4.8,
  interaction:
    'Click and drag stretches the surface like rubber skin: the grabbed point follows the cursor, folds fan out from it, dragging inward tilts the body, and letting go snaps it back with a wobble. A plain click pokes it. Hovering dents it and stirs up a finer octave of noise.',
  schema: [
    { section: 'noise' },
    range('amp1', 'amplitude', 0, 12, 0.05, 2.4),
    range('freq1', 'frequency', 0.05, 4, 0.01, 0.55),
    range('speed1', 'speed', 0, 40, 0.1, 9.18),
    range('detail', 'mesh detail', 2, 64, 1, 54, { integer: true }),
    { section: 'material' },
    range('metal', 'metal', 0, 1, 0.01, 0.9),
    range('gloss', 'gloss', 0, 1, 0.01, 0.86),
    range('contour', 'contour lines', 0, 1.5, 0.01, 0.12, { help: 'topographic lines of the displacement' }),
    range('rim', 'rim', 0, 1.5, 0.01, 0.55),
    color('refColor', 'crest + rim colour', '#e8a33d'),
    color('baseColor', 'valley colour', '#1d2140'),
    color('bgColor', 'background', '#0d0d10'),
    range('haloAmt', 'backdrop glow', 0, 3, 0.01, 0.7),
    { section: 'stretch (click + drag)' },
    range('grabSize', 'skin grabbed', 0.4, 1.8, 0.01, 1.2, { help: 'small = pinch, large = the whole side comes along' }),
    range('wrinkle', 'wrinkles', 0, 3, 0.01, 1),
    range('snap', 'snap back', 0.3, 2.5, 0.01, 1, { help: 'speed of the recoil' }),
    range('wobble', 'wobble', 0, 1, 0.01, 0.6, { help: 'how long it jiggles after letting go' }),
    { section: 'cursor' },
    range('exciteAmt', 'noise under cursor', 0, 3, 0.01, 0.45),
    ...touchSchema({ touch: 0.8, size: 0.5, visc: 0.3 }),
    ...lampSchema(1),
    ...parallaxSchema(1.2, 0.05),
    toggle('autoRotate', 'auto rotate', true),
    ...finish({ bloom: 0.5 }),
  ],
});
