import * as THREE from 'three';
import { range } from '../../../utils/schema.js';

export default {
  id: 'torus',
  label: 'Torus',
  equation: '(√(x² + y²) − R)² + z² = r²',
  schema: [
    range('to_r', 'radius', 0.3, 4, 0.05, 1.5, { detail: true }),
    range('to_tube', 'tube', 0.05, 2, 0.01, 0.5),
    range('to_rs', 'radial segs', 3, 64, 1, 24, { detail: true }),
    range('to_ts', 'tube segs', 3, 64, 1, 80, { detail: true }),
    range('to_arc', 'arc (0–6.28)', 0.1, 6.28, 0.01, 6.28),
  ],
  build(p) {
    return new THREE.TorusGeometry(p.to_r, p.to_tube, p.to_rs, p.to_ts, p.to_arc);
  },
  describe(p) {
    return `Torus — r:${p.to_r} tube:${p.to_tube}`;
  },
};
