import { range } from '../../../utils/schema.js';
import { surfaceNets, relaxMesh } from '../geometry-helpers.js';

// ── Mandelbulb: v → vⁿ + c in spherical coordinates, meshed where the distance estimate reaches zero ──
export default {
  id: 'mandelbulb',
  label: 'Mandelbulb',
  equation: 'v → vⁿ + c     vⁿ = rⁿ (sin nθ cos nφ, sin nθ sin nφ, cos nθ)',
  schema: [
    range('mb_pow', 'power (n)', 2, 12, 0.1, 8),
    range('mb_iter', 'iterations', 2, 12, 1, 5, { detail: true }),
    range('mb_scale', 'size', 0.5, 3, 0.05, 1.9, { detail: true }),
    range('mb_smooth', 'smoothing', 0, 6, 1, 1, { detail: true }),
    range('mb_res', 'resolution', 24, 110, 2, 64, { detail: true }),
  ],
  build(p) {
    const n = p.mb_pow,
      iters = Math.round(p.mb_iter),
      res = Math.round(p.mb_res);
    const half = Math.min(2.1, Math.pow(2, 1 / (n - 1)) * 1.1),
      cellSize = (2 * half) / res;
    const geo = surfaceNets(res, half, (cx, cy, cz) => {
      let x = cx,
        y = cy,
        z = cz,
        dr = 1,
        r = 0;
      for (let i = 0; i < iters; i++) {
        r = Math.sqrt(x * x + y * y + z * z);
        if (r > 4) return (0.5 * Math.log(r) * r) / dr; // escaped: estimated distance to the set
        if (r < 1e-9) return -0.5 * cellSize; // the origin never moves: inside
        const th = Math.acos(z / r) * n,
          ph = Math.atan2(y, x) * n,
          zr = Math.pow(r, n);
        dr = n * Math.pow(r, n - 1) * dr + 1;
        x = zr * Math.sin(th) * Math.cos(ph) + cx;
        y = zr * Math.sin(th) * Math.sin(ph) + cy;
        z = zr * Math.cos(th) + cz;
      }
      r = Math.sqrt(x * x + y * y + z * z);
      return r > 4 ? (0.5 * Math.log(r) * r) / dr : -0.5 * cellSize; // never escaped: inside
    });
    relaxMesh(geo, Math.round(p.mb_smooth));
    const fit = p.mb_scale / half;
    geo.scale(fit, fit, fit);
    geo.rotateX(-Math.PI / 2); // poles upright
    return geo.center(); // low powers grow off to one side
  },
  describe(p) {
    return `Mandelbulb — power:${p.mb_pow} iterations:${p.mb_iter}`;
  },
};
