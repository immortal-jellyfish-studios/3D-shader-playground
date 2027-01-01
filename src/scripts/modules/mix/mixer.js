import { LAYERS, entriesOf, entryOf } from '../library.js';
import { freshBindings, freshParams, newMix, readMix, writeBindings } from './mix.js';

/* Swaps layers on the stage and remembers the settings of everything that has been on it, so coming back to
   a shader finds it as it was left. */
export class Mixer {
  constructor(stage) {
    this.stage = stage;
    this.memory = {};
    this.bindings = {}; // per shader
  }
  get mix() {
    return this.stage.mix;
  }
  load(mix) {
    LAYERS.forEach((kind) => this.remember(kind, mix[kind]));
    this.bindings[mix.shader.id] = mix.bindings;
    this.stage.load(mix);
  }
  remember(kind, { id, params }) {
    this.memory[`${kind}/${id}`] = params;
  }
  choose(kind, id) {
    if (this.mix[kind].id === id) return;
    const params = (this.memory[`${kind}/${id}`] ||= freshParams(kind, id));
    let bindings;
    if (kind === 'shader') bindings = this.bindings[id] ||= freshBindings(id);
    this.stage.use(kind, id, params, bindings);
  }
  /* Back to the settings an entry came with. */
  reset(kind) {
    const { params } = this.mix[kind];
    const fresh = freshParams(kind, this.mix[kind].id);
    Object.keys(fresh).forEach((key) => params[key] !== fresh[key] && this.stage.set(kind, key, fresh[key], 'reset'));
    if (kind === 'shader') {
      this.bindings[this.mix.shader.id] = this.stage.mix.bindings = freshBindings(this.mix.shader.id);
      this.stage.bindings.load(this.stage.mix.bindings);
    }
  }
  /* Roll the settings that change the look; the ones that only change its fineness stay. */
  randomise(kind) {
    const { id } = this.mix[kind];
    entryOf(kind, id).schema.forEach((d) => {
      if (d.type !== 'range' || d.detail) return;
      const steps = Math.floor((d.max - d.min) / d.step);
      const value = d.min + Math.floor(Math.random() * (steps + 1)) * d.step;
      this.stage.set(kind, d.key, Number(value.toFixed(6)), 'random');
    });
  }
  /* Pick a model, shader, body and finish at random, each as it comes. */
  surprise() {
    const one = (list) => list[Math.floor(Math.random() * list.length)];
    const pick = {
      model: one(entriesOf('model').filter((e) => e.id !== 'custom')),
      shader: one(entriesOf('shader')),
      body: Math.random() < 0.4 ? entryOf('body', 'solid') : one(entriesOf('body')),
      finish: Math.random() < 0.5 ? entryOf('finish', 'none') : one(entriesOf('finish')),
    };
    LAYERS.forEach((kind) => this.choose(kind, pick[kind].id));
  }

  /* ---- keep the current mix across visits ---- */
  save() {
    try {
      localStorage.setItem('shader-playground', JSON.stringify({ ...this.mix, cursor: writeBindings(this.mix.bindings) }));
    } catch {
      /* private window or full storage: nothing to do */
    }
  }
  static saved() {
    try {
      const mix = readMix(JSON.parse(localStorage.getItem('shader-playground')));
      if (mix.model.id === 'custom') mix.model = newMix().model; // the uploaded file itself is not kept
      return mix;
    } catch {
      return null;
    }
  }
}
