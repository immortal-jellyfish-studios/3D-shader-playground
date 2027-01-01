import * as THREE from 'three';
import { range } from '../../../utils/schema.js';

export default {
  id: 'octa',
  label: 'Octahedron',
  equation: '|x| + |y| + |z| = r',
  schema: [range('oc_r', 'radius', 0.3, 5, 0.05, 1.8, { detail: true }), range('oc_det', 'detail', 0, 5, 1, 0, { detail: true })],
  build(p) {
    return new THREE.OctahedronGeometry(p.oc_r, Math.round(p.oc_det));
  },
  describe(p) {
    return `Octahedron — r:${p.oc_r} detail:${p.oc_det}`;
  },
};
