import * as THREE from 'three';
import { range, toggle } from '../../../utils/schema.js';

export default {
  id: 'cone',
  label: 'Cone / Cylinder',
  equation: 'x² + z² = r(y)²,   r running straight from the bottom radius to the top',
  schema: [
    range('cn_rt', 'top radius', 0, 4, 0.05, 0, { detail: true }),
    range('cn_rb', 'bot radius', 0, 4, 0.05, 1.5, { detail: true }),
    range('cn_h', 'height', 0.1, 8, 0.05, 3, { detail: true }),
    range('cn_rs', 'radial segs', 3, 64, 1, 16, { detail: true }),
    range('cn_hs', 'height segs', 1, 32, 1, 4, { detail: true }),
    toggle('cn_open', 'open ends', false, { detail: true }),
    range('cn_arc', 'arc', 0.1, 6.28, 0.01, 6.28),
  ],
  build(p) {
    return new THREE.CylinderGeometry(p.cn_rt, p.cn_rb, p.cn_h, Math.round(p.cn_rs), Math.round(p.cn_hs), p.cn_open > 0.5, p.cn_arc);
  },
  describe(p) {
    return `Cone/Cyl — top:${p.cn_rt} bot:${p.cn_rb} h:${p.cn_h}`;
  },
};
