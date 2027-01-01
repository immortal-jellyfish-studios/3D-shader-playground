import * as THREE from 'three';
import { range } from '../../../utils/schema.js';

export default {
  id: 'icosa',
  label: 'Icosahedron',
  equation: 'vertices (0, ±1, ±φ) and cyclic shifts,   φ = (1 + √5) / 2',
  schema: [range('ic_r', 'radius', 0.3, 5, 0.05, 1.8, { detail: true }), range('ic_det', 'detail', 0, 5, 1, 1, { detail: true })],
  build(p) {
    return new THREE.IcosahedronGeometry(p.ic_r, Math.round(p.ic_det));
  },
  describe(p) {
    return `Icosahedron — r:${p.ic_r} detail:${p.ic_det}`;
  },
};
