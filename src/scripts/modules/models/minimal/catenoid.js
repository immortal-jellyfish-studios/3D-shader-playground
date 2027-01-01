import * as THREE from 'three';
import { range } from '../../../utils/schema.js';

export default {
  id: 'catenoid',
  label: 'Catenoid',
  equation: 'x² + y² = a² cosh²(z ⁄ a)',
  schema: [
    range('ca_a', 'a (waist)', 0.1, 3, 0.05, 1),
    range('ca_h', 'height', 0.5, 6, 0.05, 3, { detail: true }),
    range('ca_su', 'u segs', 4, 150, 1, 40, { detail: true }),
    range('ca_sv', 'v segs', 4, 150, 1, 40, { detail: true }),
    range('ca_blend', '→ helicoid', 0, 1, 0.01, 0),
  ],
  build(p) {
    const positions = [],
      indices = [],
      su = Math.round(p.ca_su),
      sv = Math.round(p.ca_sv),
      a = p.ca_a,
      H = p.ca_h / 2,
      bl = p.ca_blend;
    for (let j = 0; j <= sv; j++) {
      for (let i = 0; i <= su; i++) {
        const u = (i / su) * Math.PI * 2,
          v = -H + (j / sv) * H * 2;
        const cat_x = a * Math.cosh(v / a) * Math.cos(u),
          cat_y = a * Math.cosh(v / a) * Math.sin(u);
        const hel_x = v * Math.cos(u),
          hel_y = v * Math.sin(u),
          hel_z = (a * u) / Math.PI;
        positions.push(cat_x * (1 - bl) + hel_x * bl, cat_y * (1 - bl) + hel_y * bl, v * (1 - bl) + hel_z * bl);
      }
    }
    for (let j = 0; j < sv; j++)
      for (let i = 0; i < su; i++) {
        const a2 = j * (su + 1) + i;
        indices.push(a2, a2 + 1, a2 + su + 1, a2 + 1, a2 + su + 2, a2 + su + 1);
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  },
  describe(p) {
    return `Catenoid — a:${p.ca_a} blend:${p.ca_blend}`;
  },
};
