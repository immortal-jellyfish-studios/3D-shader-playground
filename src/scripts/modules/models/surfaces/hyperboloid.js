import { range } from '../../../utils/schema.js';
import { gridSurface } from '../geometry-helpers.js';

// ── Hyperboloid of one sheet, built the way it is ruled: straight lines between two twisted rings ──
export default {
  id: 'hyperboloid',
  label: 'Hyperboloid',
  equation: 'x²⁄a² + z²⁄a² − y²⁄c² = 1     twist 0 is a cylinder, ±π a double cone',
  schema: [
    range('hy_r', 'rim radius', 0.3, 3, 0.05, 1.6, { detail: true }),
    range('hy_h', 'height', 0.5, 6, 0.05, 3.2, { detail: true }),
    range('hy_tw', 'twist', -3.14, 3.14, 0.01, 2.1),
    range('hy_su', 'rulings', 6, 120, 1, 40, { detail: true }),
    range('hy_sv', 'height segs', 1, 40, 1, 10, { detail: true }),
  ],
  build(p) {
    const R = p.hy_r,
      H = p.hy_h,
      tw = p.hy_tw;
    return gridSurface(Math.round(p.hy_su), Math.round(p.hy_sv), (u, v, t) => {
      const a0 = u * Math.PI * 2,
        a1 = a0 + tw; // each ruling joins angle a0 on the bottom ring to a0 + twist on the top
      t.set(R * (Math.cos(a0) * (1 - v) + Math.cos(a1) * v), -H / 2 + v * H, R * (Math.sin(a0) * (1 - v) + Math.sin(a1) * v));
    });
  },
  describe(p) {
    return `Hyperboloid — twist:${p.hy_tw} waist:${(p.hy_r * Math.abs(Math.cos(p.hy_tw / 2))).toFixed(2)}`;
  },
};
