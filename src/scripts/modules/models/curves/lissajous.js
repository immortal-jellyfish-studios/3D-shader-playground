import * as THREE from 'three';
import { range } from '../../../utils/schema.js';

export default {
  id: 'lissajous',
  label: 'Lissajous Knot',
  equation: 'x = sin(at + φa)    y = sin(bt + φb)    z = sin(ct)',
  schema: [
    range('li_a', 'freq A', 1, 8, 1, 3),
    range('li_b', 'freq B', 1, 8, 1, 4),
    range('li_c', 'freq C', 1, 8, 1, 5),
    range('li_pa', 'phase A', 0, 6.28, 0.01, 0.1),
    range('li_pb', 'phase B', 0, 6.28, 0.01, 0.7),
    range('li_r', 'scale', 0.5, 4, 0.05, 1.8, { detail: true }),
    range('li_tube', 'tube radius', 0.01, 0.4, 0.01, 0.08, { detail: true }),
    range('li_seg', 'path segs', 64, 800, 8, 400, { detail: true }),
    range('li_tseg', 'tube segs', 3, 16, 1, 8, { detail: true }),
  ],
  build(p) {
    const pts = [],
      N = Math.round(p.li_seg);
    for (let i = 0; i <= N; i++) {
      const t = (i / N) * Math.PI * 2;
      pts.push(
        new THREE.Vector3(p.li_r * Math.sin(p.li_a * t + p.li_pa), p.li_r * Math.sin(p.li_b * t + p.li_pb), p.li_r * Math.sin(p.li_c * t)),
      );
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), N, p.li_tube, Math.round(p.li_tseg), true);
  },
  describe(p) {
    return `Lissajous — ${p.li_a}:${p.li_b}:${p.li_c}`;
  },
};
