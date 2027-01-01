import * as THREE from 'three';
import { icosphere } from '../../utils/geometry.js';
import { SceneBase } from './scene-base.js';
import { V3, clamp, lerp, smooth, damp, spring } from '../../utils/math.js';

/* ================================================================
   BLOB — shared touch behaviour for the honey ball and noise lab
================================================================ */
export const RADIUS = 2.5;
export class BlobScene extends SceneBase {
  buildBlob(material, detail) {
    this.rig = new THREE.Group();
    this.rig.layers.set(2);
    this.ball = new THREE.Mesh(icosphere(RADIUS, detail), material);
    this.ball.layers.set(2);
    this.ball.frustumCulled = false;
    this.rig.add(this.ball);
    this.scene.add(this.rig);
    this.press = { x: 0, v: 0 };
    this.off = [
      { x: 0, v: 0 },
      { x: 0, v: 0 },
      { x: 0, v: 0 },
    ];
    this.pullS = [
      { x: 0, v: 0 },
      { x: 0, v: 0 },
      { x: 0, v: 0 },
    ];
    this.hitW = V3(0, 0, 1);
    this.spin = V3(0, 0.12, 0);
    this.nextRipple = 0;
    this.travel = 0;
    this.grabbed = false;
  }
  blobUniforms() {
    return {
      u_speed1: { value: 1 },
      u_freq1: { value: 1 },
      u_amp1: { value: 1 },
      u_hit: { value: V3(0, 0, 1) },
      u_press: { value: 0 },
      u_touchSize: { value: 0.5 },
      u_smear: { value: V3() },
      u_stretch: { value: new THREE.Vector4(0, 1, 0, 0) },
      u_excite: { value: 0 },
      u_ripples: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 1, -1)) },
      u_rippleAmp: { value: new Array(8).fill(0) },
      u_center: { value: V3() },
      u_radius: { value: RADIUS },
      u_centerUv: { value: new THREE.Vector2(0.5, 0.5) },
    };
  }
  /* analytic ray/sphere: on the ball -> contact point, off the ball -> nearest bit of silhouette */
  probe({ o, d }) {
    const c = this.rig.position,
      t = c.clone().sub(o).dot(d),
      near = o.clone().addScaledVector(d, t),
      out = near.clone().sub(c),
      dist = out.length();
    if (dist < RADIUS) {
      const dir = near
        .addScaledVector(d, -Math.sqrt(RADIUS * RADIUS - dist * dist))
        .sub(c)
        .normalize();
      return { on: true, dir, press: smooth(0.05, 0.65, -dir.dot(d)) };
    }
    const gap = dist - RADIUS;
    return { on: false, dir: out.normalize(), press: -smooth(0, 0.4, gap) * Math.exp(-gap * 0.8) };
  }
  ripple(dirWorld, amp) {
    const q = this.rig.quaternion.clone().invert(),
      i = this.nextRipple++ % 8;
    const d = dirWorld.clone().applyQuaternion(q);
    this.U.u_ripples.value[i].set(d.x, d.y, d.z, 0);
    this.U.u_rippleAmp.value[i] = amp;
  }
  onDown(ray) {
    const p = this.probe(ray);
    if (!p.on) return;
    this.grabbed = true;
    this.hitW.copy(p.dir);
    this.ripple(p.dir, 1.5 * this.params.ripple);
    this.press.v += 7;
    this.holder.style.cursor = 'grabbing';
  }
  onUp() {
    if (this.grabbed) {
      this.grabbed = false;
      this.press.v -= 5;
      this.ripple(this.hitW, 0.7 * this.params.ripple);
      this.holder.style.cursor = '';
    }
  }

  tickBlob(dt, idleSpin) {
    const P = this.params,
      U = this.U,
      ptr = this.pointer,
      thick = P.viscosity,
      q = this.rig.quaternion;
    const p = this.probe(ptr.ray());
    if (!this.grabbed) this.holder.style.cursor = p.on && ptr.inside ? 'grab' : '';

    // the contact point trails the cursor; thicker honey trails further behind
    const before = this.hitW.clone();
    this.hitW.lerp(p.dir, 1 - Math.exp(-lerp(30, 5, thick) * dt)).normalize();
    const free = this.held ? 0 : this.easeBack === undefined ? 1 : this.easeBack; // a stretched surface isn't also dented or smeared
    spring(this.press, p.press * free * ptr.active * (this.grabbed ? 1.7 : 1), 130, lerp(9, 24, thick), dt);

    // smear: surface dragged along with the cursor, then pulled home by surface tension
    const reach = this.camHome.z * Math.tan((this.camera.fov * Math.PI) / 360),
      on = p.on ? free : 0;
    const vel = V3(ptr.vel.x * reach * this.camera.aspect, ptr.vel.y * reach, 0),
      speed = vel.length();
    if (speed > 9) vel.multiplyScalar(9 / speed);
    ['x', 'y', 'z'].forEach((a, i) =>
      spring(this.pullS[i], vel[a] * 0.075 * on * P.pull * ptr.active, lerp(170, 60, thick), lerp(9, 13, thick), dt),
    );

    // fast strokes leave a wake of ripples
    this.travel += on * before.angleTo(this.hitW);
    if (this.travel > 0.34 && on && speed > 2.2) {
      this.travel = 0;
      this.ripple(this.hitW, clamp(speed * 0.07, 0, 0.75) * P.ripple);
    }
    U.u_ripples.value.forEach((r) => {
      if (r.w >= 0 && (r.w += dt) > 3.2) r.w = -1;
    });

    // body: leans toward the cursor and squashes as it moves
    const lean = P.pull * 0.22 * ptr.active * free;
    spring(this.off[0], clamp(ptr.pos.x * 1.6, -1, 1) * lean, 38, 5.2, dt);
    spring(this.off[1], ptr.pos.y * lean, 38, 5.2, dt);
    this.rig.position.set(this.off[0].x, this.off[1].x, 0);
    const move = V3(this.off[0].v, this.off[1].v, 0),
      k = clamp(move.length() * 0.1, 0, 0.16);

    // drag to spin with inertia; idle drift otherwise
    if (this.grabbed) {
      this.spin.set(-ptr.vel.y * 2.2, ptr.vel.x * 2.2 * this.camera.aspect * 0.6, 0);
    } else {
      const f = lerp(0.7, 3, thick);
      this.spin.x = damp(this.spin.x, 0, f, dt);
      this.spin.y = damp(this.spin.y, idleSpin, f, dt);
      this.spin.z = damp(this.spin.z, 0, f, dt);
    }
    const w = this.spin.length();
    if (w > 1e-5) q.premultiply(new THREE.Quaternion().setFromAxisAngle(this.spin.clone().divideScalar(w), w * dt)).normalize();

    // hand it all to the vertex shader in object space
    const inv = q.clone().invert();
    U.u_hit.value.copy(this.hitW).applyQuaternion(inv);
    U.u_press.value = this.press.x * P.touch;
    U.u_smear.value.set(this.pullS[0].x, this.pullS[1].x, this.pullS[2].x).applyQuaternion(inv);
    if (k > 1e-4) {
      move.normalize().applyQuaternion(inv);
      U.u_stretch.value.set(move.x, move.y, move.z, k);
    } else U.u_stretch.value.w = 0;
    U.u_center.value.copy(this.rig.position);
    const c = this.rig.position.clone().project(this.camera);
    U.u_centerUv.value.set(c.x * 0.5 + 0.5, c.y * 0.5 + 0.5);
  }
  getState() {
    const U = this.U;
    return {
      ...super.getState(),
      rotation: this.rig.quaternion.toArray(),
      spin: this.spin.toArray(),
      offset: this.rig.position.toArray(),
      contact: this.hitW.toArray(),
      press: this.press.x,
      u_press: U.u_press.value,
      u_hit: U.u_hit.value.toArray(),
      u_smear: U.u_smear.value.toArray(),
      u_stretch: U.u_stretch.value.toArray(),
      ripples: U.u_ripples.value.map((r, i) => [...r.toArray(), U.u_rippleAmp.value[i]]),
    };
  }
  setState(s) {
    super.setState(s);
    const U = this.U;
    this.rig.quaternion.fromArray(s.rotation);
    this.spin.fromArray(s.spin);
    this.rig.position.fromArray(s.offset);
    this.hitW.fromArray(s.contact);
    this.off[0].x = s.offset[0];
    this.off[1].x = s.offset[1];
    this.press.x = s.press;
    U.u_press.value = s.u_press;
    U.u_hit.value.fromArray(s.u_hit);
    U.u_smear.value.fromArray(s.u_smear);
    U.u_stretch.value.fromArray(s.u_stretch);
    U.u_center.value.copy(this.rig.position);
    s.ripples.forEach((r, i) => {
      U.u_ripples.value[i].fromArray(r);
      U.u_rippleAmp.value[i] = r[4];
    });
    this.camera.updateMatrixWorld();
    const c = this.rig.position.clone().project(this.camera);
    U.u_centerUv.value.set(c.x * 0.5 + 0.5, c.y * 0.5 + 0.5);
  }
}
