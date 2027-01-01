import * as THREE from 'three';
import { range } from '../../utils/schema.js';
import { V3, clamp, lerp, smooth, spring } from '../../utils/math.js';

/* The touch of the Honey Ball and the Noise Lab, on any model: the cursor dents it, fast strokes smear it and
   leave ripples, and dragging stretches it until it snaps back. The bending itself is in glsl/deform.glsl.js. */
const SLOTS = [0, 1, 2];
const trio = () => SLOTS.map(() => ({ x: 0, v: 0 }));
const newGrab = () => ({ on: false, a: V3(0, 0, 1), slip: V3(), tip: trio(), body: trio() });
const REACH = 1.45; // how near the cursor has to be to a model for it to reach out, in model radii

export default {
  id: 'skin',
  label: 'Rubber skin',
  phrase: 'with rubber skin',
  about: 'Hover to dent it, stroke it to send ripples, or drag it to stretch the skin and let go. Drag beside the model to turn the view.',
  schema: [
    { section: 'Surface' },
    range('skinAmp', 'swell', 0, 12, 0.05, 1.6),
    range('skinFreq', 'swell frequency', 0.05, 4, 0.01, 0.55),
    range('skinSpeed', 'swell speed', 0, 40, 0.1, 9),
    { section: 'Touch' },
    range('touch', 'touch depth', 0, 2.5, 0.01, 0.8, { help: 'how far the cursor pushes in' }),
    range('touchSize', 'touch size', 0.15, 1.1, 0.01, 0.42),
    range('pull', 'smear and lean', 0, 3, 0.01, 1, { help: 'surface dragged along by fast strokes' }),
    range('ripple', 'ripples', 0, 3, 0.01, 1),
    range('viscosity', 'viscosity', 0, 1, 0.01, 0.3, { help: '0 is water, 1 is cold honey' }),
    range('exciteAmt', 'noise under cursor', 0, 3, 0.01, 0.45),
    { section: 'Stretch' },
    range('grabSize', 'skin grabbed', 0.2, 1.8, 0.01, 0.9, { help: 'small pinches, large brings the whole side along' }),
    range('wrinkle', 'wrinkles', 0, 3, 0.01, 1),
    range('snap', 'snap back', 0.3, 2.5, 0.01, 1),
    range('wobble', 'wobble', 0, 1, 0.01, 0.6, { help: 'how long it jiggles after letting go' }),
  ],
  create(stage, params) {
    const U = {
      u_skinTime: { value: 0 }, u_skinFreq: { value: 1 }, u_skinAmp: { value: 1 }, u_press: { value: 0 }, u_touchSize: { value: 0.4 }, u_excite: { value: 0 },
      u_grabSize: { value: 1 }, u_wrinkle: { value: 1 }, u_hit: { value: V3(0, 0, 1) }, u_smear: { value: V3() }, u_stretch: { value: new THREE.Vector4(0, 1, 0, 0) },
      u_ripples: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 1, -1)) }, u_rippleAmp: { value: new Array(8).fill(0) },
      u_grabA: { value: SLOTS.map(() => new THREE.Vector4()) }, u_grabP: { value: SLOTS.map(() => V3()) }, u_grabB: { value: SLOTS.map(() => V3()) },
    };
    const press = { x: 0, v: 0 };
    const smear = trio();
    const lean = [{ x: 0, v: 0 }, { x: 0, v: 0 }];
    const hit = V3(0, 0, 1); // object space, in model radii
    let grabs = SLOTS.map(newGrab);
    let held = null;
    let nextRipple = 0;
    let travel = 0;
    let settle = 1; // 0 right after a recoil, so hovering does not dent it again at once
    let contact = { on: false, press: 0 };
    let wait = 0;

    const inverse = () => stage.rig.quaternion.clone().invert();
    const radius = () => stage.U.u_modelRadius.value;
    const toObject = (world) => stage.rig.worldToLocal(world.clone()).divideScalar(radius());
    const ripple = (at, amp) => {
      const i = nextRipple++ % 8;
      U.u_ripples.value[i].set(at.x, at.y, at.z, 0);
      U.u_rippleAmp.value[i] = amp;
    };
    /* On the model: the touched spot. Off it: the nearest part of its outline, which leans toward the cursor. */
    function probe(ray) {
      const found = stage.pick(ray);
      if (found) return { on: true, at: toObject(found.point), point: found.point, press: 1 };
      const c = stage.rig.position;
      const out = ray.o.clone().addScaledVector(ray.d, c.clone().sub(ray.o).dot(ray.d)).sub(c);
      const gap = out.length() / radius();
      if (gap > REACH) return { on: false, at: null, press: 0 };
      return { on: false, at: out.applyQuaternion(inverse()).normalize(), press: -smooth(REACH, 0.9, gap) * 0.6 };
    }
    /* Where a ray crosses the plane that faces the camera at a given point. */
    function facingPlane(ray, through) {
      const n = stage.camera.getWorldDirection(V3());
      return ray.o.clone().addScaledVector(ray.d, through.clone().sub(ray.o).dot(n) / Math.max(ray.d.dot(n), 0.05));
    }

    function stretch(dt) {
      const p = params;
      const inv = inverse();
      const sum = V3();
      const want = V3();
      if (held) {
        const rest = stage.rig.localToWorld(held.a.clone().multiplyScalar(radius()));
        want.copy(facingPlane(stage.pointer.ray(stage.pointer.raw), rest)).add(held.slip).sub(rest);
        const length = want.length();
        const soft = radius() * 1.3; // skin gets stiffer near its limit
        if (length > soft) want.multiplyScalar((soft + radius() * 0.9 * Math.tanh((length - soft) / (radius() * 0.9))) / length);
        want.applyQuaternion(inv);
      }
      // after letting go the skin whips home, then rides on the body, which sways on for a second or two
      const wt = 13 * p.snap;
      const wb = 5.4 * p.snap;
      const zt = lerp(0.95, 0.33, p.wobble);
      const zb = lerp(0.45, 0.05, p.wobble);
      grabs.forEach((g, i) => {
        if (g.on) {
          const mine = g === held;
          let energy = 0;
          ['x', 'y', 'z'].forEach((axis, j) => {
            spring(g.body[j], mine ? want[axis] * 0.3 : 0, mine ? 180 : wb * wb, mine ? 14 : 2 * zb * wb, dt);
            spring(g.tip[j], mine ? want[axis] : g.body[j].x * 0.88, mine ? 420 : wt * wt, mine ? 34 : 2 * zt * wt, dt);
            energy += Math.abs(g.tip[j].x) + Math.abs(g.body[j].x) + (Math.abs(g.tip[j].v) + Math.abs(g.body[j].v)) * 0.05;
          });
          if (!mine && energy < 0.012) g.on = false;
          sum.add(V3(g.body[0].x, g.body[1].x, g.body[2].x));
        }
        show(g, i);
      });
      const l = sum.length(); // the whole body lengthens along the pull and thins across it
      if (l > 0.01) {
        sum.divideScalar(l);
        U.u_stretch.value.set(sum.x, sum.y, sum.z, clamp((l / radius()) * 0.32, 0, 0.17));
      } else U.u_stretch.value.w = 0;
    }
    const show = (g, i) => {
      U.u_grabA.value[i].set(g.a.x, g.a.y, g.a.z, g.on ? 1 : 0);
      U.u_grabP.value[i].set(g.tip[0].x, g.tip[1].x, g.tip[2].x);
      U.u_grabB.value[i].set(g.body[0].x, g.body[1].x, g.body[2].x);
    };
    const readSettings = () => {
      U.u_skinFreq.value = params.skinFreq;
      U.u_skinAmp.value = params.skinAmp;
      U.u_touchSize.value = params.touchSize;
      U.u_grabSize.value = params.grabSize;
      U.u_wrinkle.value = params.wrinkle;
    };

    return {
      define: 'SP_SKIN',
      uniforms: U,
      set: readSettings,
      /* The stage asks this before a drag turns the view. */
      grab(ray) {
        const p = probe(ray);
        if (!p.on) return false;
        const size = (g) => (g.on ? Math.hypot(...g.tip.map((s) => s.x)) + 1e-3 : 0);
        const g = grabs.reduce((m, x) => (size(x) < size(m) ? x : m)); // a free slot, or the calmest one
        const rest = stage.rig.localToWorld(p.at.clone().multiplyScalar(radius()));
        Object.assign(g, newGrab(), { on: true, a: p.at.clone(), slip: rest.clone().sub(facingPlane(ray, rest)) });
        held = g;
        stage.holder.style.cursor = 'grabbing';
        return true;
      },
      release() {
        const g = held;
        if (!g) return;
        held = null;
        const length = Math.hypot(...g.tip.map((s) => s.x)) / radius();
        g.tip.forEach((s) => (s.v -= s.x * 7 * params.snap)); // stored tension lets go at once
        ripple(g.a, (length < 0.1 ? 0.9 : 0.3) * params.ripple); // a plain click is a poke
        if (length >= 0.1) settle = 0;
        if (length > 0.32) ripple(g.a.clone().negate(), clamp(length * 0.4, 0, 0.45) * params.ripple);
        stage.holder.style.cursor = '';
      },
      tick(dt) {
        const p = params;
        const { pointer } = stage;
        readSettings();
        U.u_skinTime.value += dt * 0.1 * p.skinSpeed;
        settle = Math.min(1, settle + dt / 1.6);

        // finding the touched spot costs more on a dense model, so do it less often there
        if (--wait <= 0 && !held) {
          const t = performance.now();
          contact = pointer.active > 0.01 ? probe(pointer.ray()) : { on: false, at: null, press: 0 };
          wait = Math.min(6, Math.ceil((performance.now() - t) / 3));
        }
        if (!held) stage.holder.style.cursor = contact.on && pointer.inside ? 'grab' : '';
        const free = held ? 0 : settle; // a stretched surface is not also dented or smeared
        const before = hit.clone();
        if (contact.at) hit.lerp(contact.at, 1 - Math.exp(-lerp(30, 5, p.viscosity) * dt));
        spring(press, contact.press * free * pointer.active, 130, lerp(9, 24, p.viscosity), dt);

        // smear: the surface is dragged along with the cursor, then pulled home by its own tension
        const half = stage.cameraDistance() * Math.tan((stage.camera.fov * Math.PI) / 360);
        const vel = V3(pointer.vel.x * half * stage.camera.aspect, pointer.vel.y * half, 0);
        const speed = vel.length();
        if (speed > 9) vel.multiplyScalar(9 / speed);
        vel.applyQuaternion(stage.camera.quaternion).applyQuaternion(inverse());
        const on = contact.on ? free : 0;
        ['x', 'y', 'z'].forEach((axis, i) => spring(smear[i], vel[axis] * 0.03 * radius() * on * p.pull * pointer.active, lerp(170, 60, p.viscosity), lerp(9, 13, p.viscosity), dt));
        travel += on * before.distanceTo(hit);
        if (travel > 0.34 && on && speed > 2.2) {
          travel = 0;
          ripple(hit, clamp(speed * 0.07, 0, 0.75) * p.ripple);
        }
        U.u_ripples.value.forEach((r) => {
          if (r.w >= 0 && (r.w += dt) > 3.2) r.w = -1;
        });

        // the whole model leans toward the cursor
        const amount = p.pull * 0.12 * pointer.active * free;
        const right = V3().setFromMatrixColumn(stage.camera.matrixWorld, 0);
        const up = V3().setFromMatrixColumn(stage.camera.matrixWorld, 1);
        spring(lean[0], clamp(pointer.pos.x * 1.6, -1, 1) * amount, 38, 5.2, dt);
        spring(lean[1], pointer.pos.y * amount, 38, 5.2, dt);
        stage.sway.copy(right.multiplyScalar(lean[0].x)).addScaledVector(up, lean[1].x);

        U.u_hit.value.copy(hit);
        U.u_press.value = press.x * p.touch;
        U.u_smear.value.set(smear[0].x, smear[1].x, smear[2].x);
        U.u_excite.value = p.exciteAmt * p.skinAmp * pointer.active * clamp(Math.abs(press.x) * 1.2, 0, 1.4);
        stretch(dt);
      },
      capture: () => ({
        skinTime: U.u_skinTime.value, press: [press.x, press.v], u_press: U.u_press.value, u_excite: U.u_excite.value, hit: hit.toArray(),
        smear: smear.map((s) => [s.x, s.v]), lean: lean.map((s) => [s.x, s.v]), stretch: U.u_stretch.value.toArray(), travel, settle, nextRipple,
        ripples: U.u_ripples.value.map((r, i) => [...r.toArray(), U.u_rippleAmp.value[i]]),
        grabs: grabs.filter((g) => g.on).map((g) => [...g.a.toArray(), ...[g.tip, g.body].flatMap((t) => t.map((s) => s.x)), ...[g.tip, g.body].flatMap((t) => t.map((s) => s.v))]),
        sway: stage.sway.toArray(),
      }),
      restore(s) {
        U.u_skinTime.value = s.skinTime;
        [press.x, press.v] = s.press;
        ({ travel, settle, nextRipple } = s);
        U.u_press.value = s.u_press;
        U.u_excite.value = s.u_excite;
        U.u_hit.value.copy(hit.fromArray(s.hit));
        s.smear.forEach(([x, v], i) => Object.assign(smear[i], { x, v }));
        U.u_smear.value.fromArray(s.smear.map(([x]) => x));
        s.lean.forEach(([x, v], i) => Object.assign(lean[i], { x, v }));
        U.u_stretch.value.fromArray(s.stretch);
        s.ripples.forEach((r, i) => {
          U.u_ripples.value[i].fromArray(r);
          U.u_rippleAmp.value[i] = r[4];
        });
        held = null;
        grabs = SLOTS.map((i) => {
          const g = newGrab();
          const a = s.grabs[i];
          if (a) {
            g.on = true;
            g.a.fromArray(a);
            SLOTS.forEach((j) => {
              g.tip[j] = { x: a[3 + j], v: a[9 + j] };
              g.body[j] = { x: a[6 + j], v: a[12 + j] };
            });
          }
          show(g, i);
          return g;
        });
        stage.sway.fromArray(s.sway);
      },
    };
  },
};
