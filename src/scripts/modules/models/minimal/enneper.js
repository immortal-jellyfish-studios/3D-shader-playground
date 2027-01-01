import * as THREE from 'three';
import { range } from '../../../utils/schema.js';

export default {
  id: 'enneper',
  label: 'Enneper Surface',
  equation: 'x = r cos φ − r^(2n+1) cos((2n+1)φ) ⁄ (2n+1)    z = r² cos 2φ ⁄ 2',
  schema: [
    range('en_s', 'scale', 0.1, 2, 0.05, 0.4, { detail: true }),
    range('en_n', 'n (order)', 1, 5, 1, 1),
    range('en_rmax', 'r max', 0.5, 4, 0.05, 2),
    range('en_su', 'u segs', 8, 120, 2, 60, { detail: true }),
    range('en_sv', 'v segs', 8, 120, 2, 60, { detail: true }),
  ],
  build(p) {
    const positions = [],
      indices = [],
      su = Math.round(p.en_su),
      sv = Math.round(p.en_sv),
      s = p.en_s,
      n = Math.round(p.en_n),
      rm = p.en_rmax;
    for (let j = 0; j <= sv; j++) {
      for (let i = 0; i <= su; i++) {
        const r = (i / su) * rm,
          phi = (j / sv) * Math.PI * 2;
        const x = s * (r * Math.cos(phi) - ((Math.pow(r, 2 * n + 1) / (2 * n + 1)) * Math.cos((2 * n + 1) * phi)) / (2 * n + 1));
        const y = s * (r * Math.sin(phi) + ((Math.pow(r, 2 * n + 1) / (2 * n + 1)) * Math.sin((2 * n + 1) * phi)) / (2 * n + 1));
        const z = s * ((Math.pow(r, 2) * Math.cos(2 * phi)) / 2);
        positions.push(x, z, y);
      }
    }
    for (let j = 0; j < sv; j++)
      for (let i = 0; i < su; i++) {
        const a = j * (su + 1) + i;
        indices.push(a, a + 1, a + su + 1, a + 1, a + su + 2, a + su + 1);
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  },
  describe(p) {
    return `Enneper — n:${p.en_n} scale:${p.en_s}`;
  },
};
