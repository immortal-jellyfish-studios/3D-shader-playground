import { defaults, sanitise } from '../../utils/schema.js';
import { LAYERS, SHELVES, entryOf } from '../library.js';
import { MOTION_SCHEMA, BACKDROP_SCHEMA, CAMERA_SCHEMA } from '../stage/settings.js';
import { SLOTS, emptyBindings } from '../stage/bindings.js';

/* A mix is plain data: which model, shader, body and finish, every setting of each, how it moves, what is
   behind it, where the camera is and what the cursor drives. The stage plays it, the export writes it. */
export const FORMAT = 'shader-playground';
export const VERSION = 1;
export const STAGE_SCHEMAS = { motion: MOTION_SCHEMA, stage: BACKDROP_SCHEMA, camera: CAMERA_SCHEMA };
export const START = { model: 'torusknot', shader: 'honey', body: 'skin', finish: 'none' };

export const freshParams = (kind, id) => defaults(entryOf(kind, id).schema);
export const freshBindings = (shaderId) => {
  const { bindings } = entryOf('shader', shaderId);
  return bindings ? bindings() : emptyBindings();
};

export function newMix(ids = {}) {
  const pick = { ...START, ...ids };
  const mix = {};
  LAYERS.forEach((kind) => (mix[kind] = { id: pick[kind], params: freshParams(kind, pick[kind]) }));
  Object.entries(STAGE_SCHEMAS).forEach(([name, schema]) => (mix[name] = defaults(schema)));
  return { ...mix, pose: [0, 0, 0, 1], bindings: freshBindings(pick.shader) };
}

const readParams = (schema, from) => {
  const out = defaults(schema);
  schema.forEach((d) => {
    if (d.key && from && d.key in from) out[d.key] = sanitise(d, from[d.key]);
  });
  return out;
};

/* Build a mix from a file or from storage. Missing or unusable settings get their defaults. */
export function readMix(data) {
  const mix = {};
  LAYERS.forEach((kind) => {
    const { id, params } = data[kind] || {};
    const entry = entryOf(kind, id);
    if (!entry) throw new Error(`This file asks for a ${SHELVES[kind].one} called "${id}", which is not in the library.`);
    mix[kind] = { id, params: readParams(entry.schema, params) };
  });
  Object.entries(STAGE_SCHEMAS).forEach(([name, schema]) => (mix[name] = readParams(schema, data[name])));
  const pose = (Array.isArray(data.pose) ? data.pose : []).map(Number);
  mix.pose = pose.length === 4 && pose.every(Number.isFinite) && Math.hypot(...pose) > 0.5 ? pose : [0, 0, 0, 1];
  mix.bindings = readBindings(data.cursor);
  return mix;
}

/* Cursor bindings use the keys of the etch-hero preset: cursorOn, cursorRest, cursorEase, and per slot its
   target plus Lo and Hi, the part of the target's range that is swept. Lo > Hi runs backwards. */
export function writeBindings({ rest, ease, slots }) {
  const out = { cursorOn: Object.keys(slots).length > 0, cursorRest: rest, cursorEase: ease.x };
  if (ease.y !== ease.x) out.cursorEaseY = ease.y;
  SLOTS.forEach((slot) => {
    const s = slots[slot];
    if (s) Object.assign(out, { [slot]: s.target, [slot + 'Lo']: s.lo, [slot + 'Hi']: s.hi });
  });
  return out;
}
export function readBindings(cursor = {}) {
  const out = emptyBindings();
  const number = (v, or) => (v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : or);
  out.rest = !!cursor.cursorRest;
  out.ease.x = number(cursor.cursorEase, out.ease.x);
  out.ease.y = number(cursor.cursorEaseY, out.ease.x);
  if (cursor.cursorOn !== false)
    SLOTS.forEach((slot) => {
      if (typeof cursor[slot] === 'string') out.slots[slot] = { target: cursor[slot], lo: number(cursor[slot + 'Lo'], 0), hi: number(cursor[slot + 'Hi'], 1) };
    });
  return out;
}

/* The mix in words, in the order it is made up. The stage shows this, and it names the export. */
export const phraseOf = (kind, id) => {
  const entry = entryOf(kind, id);
  if (id === 'custom') return entry.describe();
  return kind === 'model' ? entry.label : entry.phrase;
};
/* [layer, what follows its phrase] */
export const SENTENCE = [['model', ''], ['shader', ','], ['body', ','], ['finish', '.']];
export const inWords = (mix) => SENTENCE.map(([kind, after]) => phraseOf(kind, mix[kind].id) + after).join(' ');

export const equationOf = ({ id, params }) => {
  const { equation } = entryOf('model', id);
  return typeof equation === 'function' ? equation(params) : equation;
};
