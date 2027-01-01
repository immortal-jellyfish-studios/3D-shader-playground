import * as THREE from 'three';
import { range } from '../../../utils/schema.js';

export default {
  id: 'torusknot',
  label: 'Torus Knot',
  equation: 'x = (2 + cos qφ) cos pφ    y = (2 + cos qφ) sin pφ    z = sin qφ',
  schema: [
    range('tk_r', 'radius', 0.5, 4, 0.05, 1.5, { detail: true }),
    range('tk_tube', 'tube', 0.05, 1.5, 0.01, 0.4),
    range('tk_p', 'p (winds)', 1, 10, 1, 2),
    range('tk_q', 'q (coils)', 1, 10, 1, 3),
    range('tk_rseg', 'radial segs', 32, 300, 4, 100, { detail: true }),
    range('tk_tseg', 'tube segs', 4, 32, 1, 16, { detail: true }),
  ],
  build(p) {
    return new THREE.TorusKnotGeometry(p.tk_r, p.tk_tube, p.tk_rseg, p.tk_tseg, p.tk_p, p.tk_q);
  },
  describe(p) {
    return `Torus Knot — p:${p.tk_p} q:${p.tk_q} tube:${p.tk_tube}`;
  },
};
