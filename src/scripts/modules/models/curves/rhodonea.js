import * as THREE from 'three';
import { range } from '../../../utils/schema.js';

export default {
  id: 'rhodonea',
  label: 'Rhodonea',
  equation: 'r = cos(n⁄d · θ)    y = h sin(fθ)',
  schema: [
    range('rh_n', 'petals (n)', 1, 12, 1, 5),
    range('rh_d', 'divisor (d)', 1, 8, 1, 3),
    range('rh_r', 'scale', 0.5, 3, 0.05, 1.8, { detail: true }),
    range('rh_h', 'height amp', 0, 2, 0.05, 0.6, { detail: true }),
    range('rh_hf', 'height freq', 1, 12, 1, 3, { detail: true }),
    range('rh_tube', 'tube radius', 0.01, 0.3, 0.01, 0.07, { detail: true }),
    range('rh_seg', 'path segs', 64, 800, 8, 500, { detail: true }),
    range('rh_ts', 'tube segs', 3, 12, 1, 6, { detail: true }),
  ],
  build(p) {
    const pts = [],
      N = Math.round(p.rh_seg),
      k = p.rh_n / p.rh_d,
      loops = p.rh_d % 2 === 0 ? 2 : 1;
    for (let i = 0; i <= N; i++) {
      const t = (i / N) * Math.PI * 2 * loops,
        r = p.rh_r * Math.cos(k * t);
      pts.push(new THREE.Vector3(r * Math.cos(t), p.rh_h * Math.sin(p.rh_hf * t), r * Math.sin(t)));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), N, p.rh_tube, Math.round(p.rh_ts), true);
  },
  describe(p) {
    return `Rhodonea — n:${p.rh_n} d:${p.rh_d}`;
  },
};
