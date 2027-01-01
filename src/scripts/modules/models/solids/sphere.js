import * as THREE from 'three';
import { range } from '../../../utils/schema.js';

export default {
  id: 'sphere',
  label: 'Sphere',
  equation: 'x² + y² + z² = r²',
  schema: [
    range('sp_r', 'radius', 0.3, 5, 0.05, 1.8, { detail: true }),
    range('sp_w', 'w segs', 3, 128, 1, 32, { detail: true }),
    range('sp_h', 'h segs', 2, 64, 1, 16, { detail: true }),
    range('sp_pt', 'phi start', 0, 6.28, 0.05, 0, { detail: true }),
    range('sp_pl', 'phi length', 0.1, 6.28, 0.05, 6.28, { detail: true }),
    range('sp_tt', 'theta start', 0, 3.14, 0.05, 0, { detail: true }),
    range('sp_tl', 'theta length', 0.1, 3.14, 0.05, 3.14, { detail: true }),
  ],
  build(p) {
    return new THREE.SphereGeometry(p.sp_r, p.sp_w, p.sp_h, p.sp_pt, p.sp_pl, p.sp_tt, p.sp_tl);
  },
  describe(p) {
    return `Sphere — r:${p.sp_r} w:${p.sp_w} h:${p.sp_h}`;
  },
};
