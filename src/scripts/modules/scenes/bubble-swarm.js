import * as THREE from 'three';
import { BUBBLE_VS, BUBBLE_FS } from './glsl/bubble.glsl.js';
import { icosphere } from '../../utils/geometry.js';
import { V3, clamp, lerp, smooth, damp, spring } from '../../utils/math.js';

/* ================================================================
   BUBBLE SWARM — CPU motion, instanced drawing. Used by 01 and 02.
================================================================ */
export class BubbleSwarm {
  constructor(scene, { base, zNear, zFar, spread, split, behindFar, behindNear, layerFar, layerNear, own = {}, max = 220 }) {
    Object.assign(this, { host: scene, base, zNear, zFar, spread, split, items: [], max });
    const make = (detail, behind, layer) => {
      const g = icosphere(1, detail);
      g.setAttribute('a_info', new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4));
      g.setAttribute('a_axis', new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4));
      const mesh = new THREE.InstancedMesh(g, scene.material(BUBBLE_VS, BUBBLE_FS, { ...own, u_behind: { value: behind } }), max);
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.layers.set(layer);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.scene.add(mesh);
      return mesh;
    };
    this.far = split === undefined ? null : make(7, behindFar, layerFar);
    this.near = make(split === undefined ? 8 : 10, behindNear, layerNear);
    if (this.far) this.far.layers.enable(layerNear);
    this.min = 0.1;
    this.maxScale = 2;
  }
  half(z) {
    const h = (this.host.camHome.z - z) * Math.tan((this.host.camera.fov * Math.PI) / 360);
    return { h, w: Math.min(h * this.host.camera.aspect, this.spread || 1e9) };
  }
  radius(b) {
    return this.base * lerp(this.min, this.maxScale, b.size) * b.grow;
  }
  spawn(anywhere, dir = -1) {
    const z = lerp(this.zFar, this.zNear, Math.random()),
      e = this.half(z),
      size = Math.pow(Math.random(), 1.35),
      r = this.base * lerp(this.min, this.maxScale, size);
    return {
      p: V3(
        (Math.random() * 2 - 1) * e.w * 1.05,
        anywhere ? (Math.random() * 2 - 1) * e.h * 1.1 : -dir * (e.h + r + Math.random() * e.h * 0.6),
        z,
      ),
      v: V3(),
      size,
      seed: Math.random(),
      grow: anywhere ? 1 : 0,
      pop: 0,
      wob: { x: 0, v: 0 },
      axis: V3(0, 1, 0),
    };
  }
  setCount(n) {
    while (this.items.length < n) this.items.push(this.spawn(true));
    this.items.length = n;
  }
  /* c: { speed, force, reach, swirl, active, ray, vel (NDC/s), gather, hovered } */
  step(dt, c) {
    const it = this.items,
      vigour = lerp(0.3, 1, smooth(0.3, 2.2, Math.hypot(c.vel.x, c.vel.y))), // slow hand nudges, fast hand scatters
      dir = c.speed < 0 ? 1 : -1,
      time = this.host.time * 0.001,
      tmp = V3(),
      side = V3();
    for (const b of it) {
      if (b.pop > 0) {
        b.pop += dt * 3.6;
        if (b.pop >= 1) Object.assign(b, this.spawn(false, dir));
        continue;
      }
      b.grow = damp(b.grow, 1, 3, dt);
      const r = this.radius(b),
        e = this.half(b.p.z),
        slow = 1.25 - b.size * 0.5;
      // drift: buoyancy plus a lazy sideways sway
      const tx = Math.sin(time * (0.5 + b.seed) + b.seed * 40) * 0.16 * Math.min(1, Math.abs(c.speed)),
        ty = -c.speed * slow;
      const drag = 1 - Math.exp(-1.9 * dt);
      b.v.x += (tx - b.v.x) * drag;
      b.v.y += (ty - b.v.y) * drag;
      b.v.z += (0 - b.v.z) * drag;
      // cursor: a soft column through the scene along the pointer ray
      if (b === c.hovered)
        b.v.multiplyScalar(Math.exp(-14 * dt * (1 - smooth(0.6, 2.5, Math.hypot(c.vel.x, c.vel.y))))); // holds still to be clicked, unless swept past
      else if (c.active > 0.01) {
        const t = tmp.copy(b.p).sub(c.ray.o).dot(c.ray.d);
        tmp.copy(c.ray.o).addScaledVector(c.ray.d, t).sub(b.p).negate(); // from ray to bubble
        const d = tmp.length() || 1e-4,
          R = c.reach + r;
        if (d < R * (c.gather ? 2.4 : 1)) {
          tmp.divideScalar(d);
          const f = Math.pow(1 - d / (R * (c.gather ? 2.4 : 1)), 2) * c.active,
            inv = 1 / (0.55 + r * 1.6);
          const push = c.gather ? -15 * smooth(r, r + 0.5, d) : c.force * 26 * vigour;
          b.v.addScaledVector(tmp, push * f * inv * dt);
          side.crossVectors(c.ray.d, tmp);
          b.v.addScaledVector(side, c.swirl * f * inv * dt * 16);
          const wake = f * dt * 11 * Math.sign(c.force || 1) * inv; // moving water drags bubbles along
          b.v.x += clamp(c.vel.x * e.h * this.host.camera.aspect, -14, 14) * wake;
          b.v.y += clamp(c.vel.y * e.h, -14, 14) * wake;
          b.axis.lerp(tmp, 1 - Math.exp(-12 * dt)).normalize();
          b.wob.v -= (Math.abs(push) * 0.05 + Math.hypot(c.vel.x, c.vel.y) * 0.55) * f * dt * 10;
        }
      }
      const sp = b.v.length();
      if (sp > 11) b.v.multiplyScalar(11 / sp);
      spring(b.wob, 0, clamp(60 / (r + 0.12), 60, 420), 3.2, dt);
      b.wob.x = clamp(b.wob.x, -0.3, 0.3);
      b.p.addScaledVector(b.v, dt);
      b.p.z = clamp(b.p.z, this.zFar, this.zNear);
      // leave one edge, come back at the other
      const gone = dir < 0 ? b.p.y < -(e.h + r * 1.2) : b.p.y > e.h + r * 1.2;
      if (gone) Object.assign(b, this.spawn(false, dir));
      else if (b.p.x > e.w * 1.12 + r) b.p.x = -e.w * 1.12 - r;
      else if (b.p.x < -e.w * 1.12 - r) b.p.x = e.w * 1.12 + r;
    }
    // soft contacts between bubbles
    for (let i = 0; i < it.length; i++)
      for (let j = i + 1; j < it.length; j++) {
        const a = it[i],
          b = it[j];
        if (a.pop || b.pop) continue;
        const min = this.radius(a) + this.radius(b),
          dx = b.p.x - a.p.x;
        if (dx > min || dx < -min) continue;
        const dy = b.p.y - a.p.y,
          dz = b.p.z - a.p.z,
          d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > min * min || d2 < 1e-8) continue;
        const d = Math.sqrt(d2),
          ma = Math.pow(this.radius(a) + 0.01, 3),
          mb = Math.pow(this.radius(b) + 0.01, 3),
          push = ((min - d) / d) * 34 * dt,
          wa = mb / (ma + mb),
          wb = 1 - wa;
        a.v.x -= dx * push * wa;
        a.v.y -= dy * push * wa;
        a.v.z -= dz * push * wa;
        b.v.x += dx * push * wb;
        b.v.y += dy * push * wb;
        b.v.z += dz * push * wb;
        a.wob.v -= (min - d) * 12 * dt * wa;
        b.wob.v -= (min - d) * 12 * dt * wb;
      }
  }
  pick(ray) {
    let best = null,
      bt = 1e9;
    const tmp = V3();
    for (const b of this.items) {
      if (b.pop) continue;
      const t = tmp.copy(b.p).sub(ray.o).dot(ray.d),
        d = tmp.addScaledVector(ray.d, -t).length();
      if (d < this.radius(b) * 1.08 + 0.03 && t < bt) {
        bt = t;
        best = b;
      }
    }
    return best;
  }
  shock(center, strength, reach) {
    for (const b of this.items) {
      const d = b.p.clone().sub(center);
      d.z *= 0.35;
      const l = d.length() || 1e-4,
        f = (Math.exp((-l * l) / (reach * reach)) * strength) / (0.6 + this.radius(b));
      b.v.addScaledVector(d.divideScalar(l), f);
      b.axis.copy(d);
      b.wob.v -= f * 0.55;
    }
  }
  write() {
    const m = new THREE.Matrix4(),
      e = m.elements,
      count = { far: 0, near: 0 };
    const order = this.items.slice().sort((a, b) => b.p.z - a.p.z); // near first, so hidden pixels are skipped
    for (const b of order) {
      const key = this.far && b.p.z < this.split ? 'far' : 'near',
        mesh = this[key],
        i = count[key]++,
        r = Math.max(this.radius(b), 1e-4);
      const sp = b.v.length(),
        k = clamp(sp * 0.035, 0, 0.28),
        x = sp ? b.v.x / sp : 0,
        y = sp ? b.v.y / sp : 0,
        z = sp ? b.v.z / sp : 0,
        s = r * (1 - k * 0.5),
        t = r * k * 1.5;
      e[0] = s + t * x * x;
      e[1] = e[4] = t * x * y;
      e[2] = e[8] = t * x * z;
      e[5] = s + t * y * y;
      e[6] = e[9] = t * y * z;
      e[10] = s + t * z * z;
      e[12] = b.p.x;
      e[13] = b.p.y;
      e[14] = b.p.z;
      mesh.setMatrixAt(i, m);
      mesh.geometry.attributes.a_info.setXYZW(i, b.seed, b.pop, r, 0);
      mesh.geometry.attributes.a_axis.setXYZW(i, b.axis.x, b.axis.y, b.axis.z, b.wob.x);
    }
    ['far', 'near'].forEach((k) => {
      const mesh = this[k];
      if (!mesh) return;
      mesh.count = count[k];
      mesh.instanceMatrix.needsUpdate = true;
      mesh.geometry.attributes.a_info.needsUpdate = true;
      mesh.geometry.attributes.a_axis.needsUpdate = true;
    });
  }
  getState() {
    return this.items.map((b) => [
      ...b.p.toArray(),
      ...b.v.toArray(),
      b.size,
      b.seed,
      b.grow,
      b.pop,
      b.wob.x,
      b.wob.v,
      ...b.axis.toArray(),
    ]);
  }
  setState(rows) {
    this.items = rows.map((a) => ({
      p: V3(a[0], a[1], a[2]),
      v: V3(a[3], a[4], a[5]),
      size: a[6],
      seed: a[7],
      grow: a[8],
      pop: a[9],
      wob: { x: a[10], v: a[11] },
      axis: V3(a[12], a[13], a[14]),
    }));
    this.write();
  }
}
export const bubbleUniforms = () => ({
  u_film: { value: 0 },
  u_ior: { value: 1 },
  u_blur: { value: 0 },
  u_rim: { value: 1 },
  u_dispersion: { value: 0 },
});
export const fieldUniforms = () => ({
  u_palDeep: { value: new THREE.Color() },
  u_palMid: { value: new THREE.Color() },
  u_palLight: { value: new THREE.Color() },
  u_palHi: { value: new THREE.Color() },
  u_palLow: { value: new THREE.Color() },
  u_flow: { value: 1 },
  u_waterTex: { value: null },
  u_rippleAmt: { value: 0 },
});
