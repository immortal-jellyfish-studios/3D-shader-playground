import { range, toggle } from '../../../utils/schema.js';
import { surfaceNets, clipToCube } from '../geometry-helpers.js';

// ── Gyroid: the triply periodic minimal surface, meshed from its level-set equation ──
export default {
  id: 'gyroid',
  label: 'Gyroid',
  equation: 'sin x cos y + sin y cos z + sin z cos x = c',
  schema: [
    range('gy_size', 'size', 0.5, 3, 0.05, 1.7, { detail: true }),
    range('gy_per', 'periods', 0.5, 4, 0.25, 1.5),
    range('gy_level', 'level (c)', -1.2, 1.2, 0.01, 0),
    range('gy_wall', 'wall thickness', 0, 1, 0.01, 0),
    toggle('gy_sphere', 'cut to a sphere', false),
    range('gy_res', 'resolution', 16, 80, 2, 44, { detail: true }),
  ],
  build(p) {
    const half = p.gy_size,
      k = (p.gy_per * Math.PI) / half,
      level = p.gy_level,
      wall = p.gy_wall,
      sphere = p.gy_sphere > 0.5;
    const closed = wall > 0 || sphere; // a thick wall or a sphere cut makes a solid, so the grid gets a margin to close it in
    const res = Math.round(p.gy_res),
      margin = closed ? half * 0.07 : (2 * half) / (res - 2);
    const geo = surfaceNets(res, half + margin, (x, y, z) => {
      const X = x * k,
        Y = y * k,
        Z = z * k;
      const g = Math.sin(X) * Math.cos(Y) + Math.sin(Y) * Math.cos(Z) + Math.sin(Z) * Math.cos(X) - level;
      const f = wall > 0 ? Math.abs(g) - wall : g;
      if (!closed) return f;
      const edge = sphere ? Math.sqrt(x * x + y * y + z * z) - half : Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) - half;
      return Math.max(f, edge * k);
    });
    // An open sheet was meshed one cell past the cube, and is trimmed back to it here
    return closed ? geo : clipToCube(geo, half);
  },
  describe(p) {
    return `Gyroid — periods:${p.gy_per} c:${p.gy_level}${p.gy_wall > 0 ? ' wall:' + p.gy_wall : ''}`;
  },
};
