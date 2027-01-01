/* Every model, shader, motion, finish and scene lists its settings with these helpers.
   The control panel, the JSON export and the cursor bindings are all built from that list,
   so a setting added to a schema shows up in all three without further wiring. */

export const range = (key, label, min, max, step, def, extra) => ({ key, label, type: 'range', min, max, step, default: def, ...extra });
export const color = (key, label, def, extra) => ({ key, label, type: 'color', default: def, ...extra });
export const toggle = (key, label, def, extra) => ({ key, label, type: 'toggle', default: def, ...extra });

/* options: ['a', 'b'] or [[value, 'Label'], ...] */
export const select = (key, label, options, def, extra) => ({ key, label, type: 'select', options, default: def, ...extra });

/* A heading between settings. */
export const section = (title) => ({ section: title });

export const optionPairs = (options) => options.map((o) => (Array.isArray(o) ? o : [o, o]));

/* The settings of a schema at their defaults, with `overrides` on top. Keys the schema does not know are dropped. */
export function defaults(schema, overrides = {}) {
  const out = {};
  schema.forEach((d) => {
    if (d.key) out[d.key] = d.key in overrides ? overrides[d.key] : d.default;
  });
  return out;
}

/* Bring a value from a file back inside what the control allows; anything unusable becomes the default. */
export function sanitise(def, value) {
  if (def.type === 'range') {
    const n = Number(value);
    return value === null || value === '' || !Number.isFinite(n) ? def.default : n;
  }
  if (def.type === 'toggle') return typeof value === 'number' ? value > 0.5 : value === undefined ? def.default : !!value;
  if (def.type === 'color') return /^#[0-9a-f]{6}$/i.test(value) ? value : def.default;
  if (def.type === 'select') return optionPairs(def.options).some(([v]) => v === value) ? value : def.default;
  return value;
}

export const decimalsOf = (step) => (String(step).split('.')[1] || '').length;
