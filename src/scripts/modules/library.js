import { MODEL_GROUPS } from './models/index.js';
import { SHADER_GROUPS } from './shaders/index.js';
import { BODY_GROUPS } from './bodies/index.js';
import { FINISH_GROUPS } from './finishes/index.js';

/* The four shelves a mix is made from. */
export const SHELVES = {
  model: { label: 'Models', one: 'model', groups: MODEL_GROUPS },
  shader: { label: 'Shaders', one: 'shader', groups: SHADER_GROUPS },
  body: { label: 'Bodies', one: 'body', groups: BODY_GROUPS },
  finish: { label: 'Finishes', one: 'finish', groups: FINISH_GROUPS },
};
export const LAYERS = Object.keys(SHELVES);

const byId = Object.fromEntries(LAYERS.map((kind) => [kind, new Map(SHELVES[kind].groups.flatMap((g) => g.items).map((e) => [e.id, e]))]));
export const entryOf = (kind, id) => byId[kind].get(id);
export const entriesOf = (kind) => [...byId[kind].values()];
