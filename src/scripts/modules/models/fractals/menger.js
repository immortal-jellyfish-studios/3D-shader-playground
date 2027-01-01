import * as THREE from 'three';
import { range } from '../../../utils/schema.js';

export default {
  id: 'menger',
  flat: true,
  label: 'Menger Sponge',
  equation: 'cube → 20 copies of ⅓ cube, n times     dimension = log 20 ⁄ log 3 ≈ 2.727',
  schema: [range('mg_depth', 'depth', 0, 3, 1, 2, { detail: true }), range('mg_scale', 'scale', 0.5, 4, 0.05, 2, { detail: true })],
  build(p) {
    const depth = Math.round(p.mg_depth),
      scale = p.mg_scale,
      positions = [],
      indices = [];
    let idx = 0;
    function addBox(cx, cy, cz, s) {
      const h = s / 2,
        v = [
          [cx - h, cy - h, cz - h],
          [cx + h, cy - h, cz - h],
          [cx + h, cy + h, cz - h],
          [cx - h, cy + h, cz - h],
          [cx - h, cy - h, cz + h],
          [cx + h, cy - h, cz + h],
          [cx + h, cy + h, cz + h],
          [cx - h, cy + h, cz + h],
        ];
      const faces = [
          [0, 3, 2, 1],
          [4, 5, 6, 7],
          [0, 1, 5, 4],
          [2, 3, 7, 6],
          [0, 4, 7, 3],
          [1, 2, 6, 5],
        ],
        base = idx;
      v.forEach(([x, y, z]) => {
        positions.push(x, y, z);
        idx++;
      });
      faces.forEach(([a, b, c, d]) => {
        indices.push(base + a, base + b, base + c, base + a, base + c, base + d);
      });
    }
    function menger(cx, cy, cz, s, d) {
      if (d === 0) {
        addBox(cx, cy, cz, s);
        return;
      }
      const ns = s / 3;
      for (let x = -1; x <= 1; x++)
        for (let y = -1; y <= 1; y++)
          for (let z = -1; z <= 1; z++) {
            if ((x === 0) + (y === 0) + (z === 0) >= 2) continue;
            menger(cx + x * ns, cy + y * ns, cz + z * ns, ns, d - 1);
          }
    }
    menger(0, 0, 0, scale * 2, depth);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  },
  describe(p) {
    return `Menger — depth:${p.mg_depth}`;
  },
};
