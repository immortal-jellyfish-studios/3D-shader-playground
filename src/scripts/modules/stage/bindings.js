import { clamp } from '../../utils/math.js';

/* The cursor as a pair of hands on the sliders: each axis drives up to two targets, each across its own
   min..max. Any slider of the shader, body or finish can be a target, and so can the model and the camera.
   The export writes them with the keys of the etch-hero preset: cursorX, cursorX2, cursorY, cursorY2 (+ Lo / Hi). */
export const SLOTS = ['cursorX', 'cursorX2', 'cursorY', 'cursorY2'];
export const emptyBindings = () => ({ rest: false, ease: { x: 0.81, y: 0.81 }, slots: {} });

export class Bindings {
  constructor(stage) {
    this.stage = stage;
    this.data = emptyBindings();
    this.live = {}; // slot -> { current, rest }
    this.fixed = {
      rotY: { label: 'model rotation Y (°)', min: -180, max: 180, get: (s) => s.nudge.rotY, set: (s, v) => (s.nudge.rotY = v) },
      rotX: { label: 'model rotation X (°)', min: -180, max: 180, get: (s) => s.nudge.rotX, set: (s, v) => (s.nudge.rotX = v) },
      posX: { label: 'model offset X', min: -3, max: 3, get: (s) => s.nudge.posX, set: (s, v) => (s.nudge.posX = v) },
      posY: { label: 'model offset Y', min: -3, max: 3, get: (s) => s.nudge.posY, set: (s, v) => (s.nudge.posY = v) },
      posZ: { label: 'model offset Z', min: -5, max: 5, get: (s) => s.nudge.posZ, set: (s, v) => (s.nudge.posZ = v) },
      cameraZoom: { label: 'camera distance', min: 4, max: 25, get: (s) => s.cameraDistance(), set: (s, v) => s.setCameraDistance(v) },
    };
  }
  /* Everything that can be driven right now: key -> { label, min, max, get, set, group } */
  targets() {
    const out = {};
    ['shader', 'body', 'finish'].forEach((kind) => {
      const { entry, params } = this.stage.layers[kind];
      const name = (key) => (kind === 'shader' ? key : `${kind}.${key}`);
      entry.schema.forEach((d) => {
        if (d.type === 'range') {
          out[name(d.key)] = { label: d.label, group: entry.label, kind, min: d.min, max: d.max, get: () => params[d.key], set: (s, v) => s.set(kind, d.key, v, 'cursor') };
        } else if (d.hue) {
          out[name(d.key) + ':hue'] = { label: d.label + ' hue', group: entry.label, kind, min: 0, max: 360, ...this.hueTarget(kind, d.key, params) };
        }
      });
    });
    Object.entries(this.fixed).forEach(([key, t]) => (out[key] = { ...t, group: 'Model and camera', get: () => t.get(this.stage), set: t.set }));
    return out;
  }
  hueTarget(kind, key, params) {
    const hsl = {};
    const read = () => this.stage.colour.set(params[key]).getHSL(hsl);
    return {
      get: () => read().h * 360,
      set: (s, v) => {
        read();
        s.set(kind, key, '#' + s.colour.setHSL((v / 360) % 1, Math.max(hsl.s, 0.4), clamp(hsl.l, 0.35, 0.8)).getHexString(), 'cursor');
      },
    };
  }
  load(data) {
    this.data = data;
    this.live = {};
    const { nudge } = this.stage;
    const driven = Object.values(data.slots).map((s) => s.target);
    Object.keys(nudge).forEach((k) => {
      if (!driven.includes(k)) nudge[k] = 0; // offsets nothing drives go back to the middle
    });
  }
  /* lo / hi: the part of the target's range the cursor sweeps, as fractions. lo > hi runs it backwards. */
  bind(slot, target, lo = 0, hi = 1) {
    if (target) this.data.slots[slot] = { target, lo, hi };
    else delete this.data.slots[slot];
    this.load(this.data);
  }
  drivenKeys() {
    return new Set(Object.values(this.data.slots).map((s) => s.target));
  }
  apply(dt) {
    const { slots, rest, ease } = this.data;
    const names = Object.keys(slots);
    if (!names.length) return;
    const targets = this.targets();
    const { pointer } = this.stage;
    names.forEach((slot) => {
      const s = slots[slot];
      const t = targets[s.target];
      if (!t) return; // belongs to a shader that is not on the stage
      const live = (this.live[slot] ||= { current: t.get(), rest: t.get() });
      const axis = slot.startsWith('cursorX') ? 'x' : 'y';
      let goal;
      if (pointer.inside) goal = t.min + (s.lo + (pointer.raw[axis] * 0.5 + 0.5) * (s.hi - s.lo)) * (t.max - t.min);
      else if (!pointer.client && rest) goal = live.rest;
      else return; // no cursor over the stage: hold
      live.current += (goal - live.current) * (1 - Math.pow(1 - ease[axis], dt * 60));
      t.set(this.stage, live.current);
    });
  }
}
