import { range } from '../../../utils/schema.js';
import { gridSurface, joinNormals } from '../geometry-helpers.js';

// ── Boy's surface: the projective plane in 3D, with no pinch points (Bryant–Kusner form) ──
export default {
  id: 'boy',
  label: "Boy's Surface",
  equation: 'g = ( −3⁄2 Im[w(1 − w⁴)⁄D],  −3⁄2 Re[w(1 + w⁴)⁄D],  Im[(1 + w⁶)⁄D] − ½ ) ⁄ |g|²     D = w⁶ + √5 w³ − 1,  |w| ≤ 1',
  schema: [
    range('bo_scale', 'scale', 0.3, 3, 0.05, 1.5, { detail: true }),
    range('bo_cut', 'disk radius', 0.05, 1, 0.01, 1, { detail: true }),
    range('bo_su', 'radial segs', 8, 120, 2, 44, { detail: true }),
    range('bo_sv', 'angular segs', 12, 240, 4, 132, { detail: true }),
  ],
  build(p) {
    const sc = p.bo_scale,
      rmax = p.bo_cut,
      S5 = Math.sqrt(5);
    const div = (a, b, c, d) => {
      const q = c * c + d * d;
      return [(a * c + b * d) / q, (b * c - a * d) / q];
    }; // (a+bi)/(c+di)
    const su = Math.round(p.bo_su),
      sv = Math.round(p.bo_sv / 2) * 2; // even, so that every point of the rim has its opposite
    const geo = gridSurface(su, sv, (u, v, t) => {
      // w = r·e^(iθ) covers the unit disk; opposite points of its rim land on the same point of the surface.
      const r = Math.max(u * rmax, 1e-6),
        th = v * Math.PI * 2;
      const w = (k) => [Math.pow(r, k) * Math.cos(k * th), Math.pow(r, k) * Math.sin(k * th)];
      const w1 = w(1),
        w3 = w(3),
        w5 = w(5),
        w6 = w(6),
        Dr = w6[0] + S5 * w3[0] - 1,
        Di = w6[1] + S5 * w3[1];
      const A = div(w1[0] - w5[0], w1[1] - w5[1], Dr, Di),
        B = div(w1[0] + w5[0], w1[1] + w5[1], Dr, Di),
        C = div(1 + w6[0], w6[1], Dr, Di);
      const g1 = -1.5 * A[1],
        g2 = -1.5 * B[0],
        g3 = C[1] - 0.5,
        g = g1 * g1 + g2 * g2 + g3 * g3;
      t.set((sc * g1) / g, sc * (g3 / g + 0.78), (sc * g2) / g); // three-fold axis upright, centred
    });
    if (rmax === 1) {
      const row = su + 1,
        rim = (j) => j * row + su;
      joinNormals(
        geo.attributes.normal,
        Array.from({ length: sv / 2 + 1 }, (_, j) => [rim(j), rim(j + sv / 2)]),
        (k) => (1 - (k % row) / su) / 0.3,
      );
    }
    return geo;
  },
  describe(p) {
    return p.bo_cut < 1 ? `Boy's Surface — opened at r:${p.bo_cut}` : `Boy's Surface — closed`;
  },
};
