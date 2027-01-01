/* Turns a material into something a person, or another program, can rebuild it from: its GLSL, and every
   uniform that GLSL declares with its type and its value right now. */
export const tidy = (v) => {
  if (typeof v === 'number') return +v.toPrecision(7);
  if (Array.isArray(v)) return v.map(tidy);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, tidy(x)]));
  return v;
};

function uniformValue(v) {
  if (v === null || v === undefined) return null;
  if (v.isTexture) return `<texture${v.name ? ': ' + v.name : ''}>`;
  if (Array.isArray(v)) return v.map(uniformValue);
  if (ArrayBuffer.isView(v)) return tidy([...v]);
  return v.toArray ? tidy(v.toArray()) : tidy(v);
}

/* The branches of the shared GLSL that are really compiled: the ones for bodies not in use are left out. */
function compiled(source, defines) {
  const on = (name) => name in defines;
  const open = []; // one { keep, other } per nested condition; other: not ours, passed through
  return source
    .split('\n')
    .filter((line) => {
      const [, word, rest] = line.match(/^\s*#\s*(ifdef|ifndef|if|else|endif)\b(.*)$/) || [];
      if (!word) return open.every((c) => c.keep);
      if (word === 'endif') return open.pop().other;
      if (word === 'else') {
        const c = open[open.length - 1];
        c.keep = c.other || !c.keep;
        return c.other;
      }
      const names = rest.match(/SP_\w+|USE_COLOR/g);
      if (!names) open.push({ keep: true, other: true }); // not one of ours: leave it to the compiler
      else open.push({ keep: word === 'ifndef' ? !on(names[0]) : names.some(on), other: false });
      return !names;
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/* three.js supplies these to a line or shadow material; only the ones with a value are worth listing. */
export function describePass(p) {
  const m = p.material;
  const own = m.uniforms || {};
  const defines = { ...m.defines, ...(m.vertexColors ? { USE_COLOR: '' } : {}) };
  const vertexShader = compiled(m.vertexShader || '', defines);
  const fragmentShader = compiled(m.fragmentShader || '', defines);
  const source = vertexShader + '\n' + fragmentShader;
  const uniforms = {};
  for (const [, type, names] of source.matchAll(/uniform\s+(?:highp\s+|mediump\s+|lowp\s+)?(\w+)\s+([^;]+);/g))
    names.split(',').forEach((n) => {
      const found = n.trim().match(/^(\w+)\s*(\[\w+\])?/);
      if (!found) return;
      const [, name, size] = found;
      uniforms[name] = { type: type + (size || ''), value: uniformValue(own[name] && own[name].value) };
    });
  return {
    name: p.name,
    drawsInto: p.into || 'screen, or the finish',
    geometry: typeof p.geometry === 'function' ? p.geometry() : p.geometry,
    material: { type: m.type, transparent: m.transparent, depthWrite: m.depthWrite, side: ['front', 'back', 'double'][m.side], ...(m.wireframe ? { wireframe: true } : {}) },
    uniforms,
    ...(vertexShader ? { vertexShader, fragmentShader } : {}),
  };
}

/* What each setting is and what it can be, so the file can be edited by hand. */
export function describeControls(schema) {
  const out = {};
  schema.forEach((d) => {
    if (!d.key) return;
    const { type, label, min, max, step, options, help, default: initial } = d;
    out[d.key] = { type, label, ...(type === 'range' ? { min, max, step } : {}), ...(options ? { options: options.map((o) => (Array.isArray(o) ? o[0] : o)) } : {}), default: initial, ...(help ? { help } : {}) };
  });
  return out;
}
