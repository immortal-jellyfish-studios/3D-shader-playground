import * as THREE from 'three';
import { range } from '../../../utils/schema.js';

export default {
  id: 'blob',
  label: 'Blob',
  equation: 'r(p) = R + Σₖ a·2⁻ᵏ [ sin(fₖx) cos(1.3 fₖy) + sin(0.9 fₖz) ],   fₖ = 2.1ᵏ f',
  schema: [
    range('bl_r', 'base radius', 0.5, 4, 0.05, 1.5, { detail: true }),
    range('bl_w', 'w segs', 8, 128, 2, 64, { detail: true }),
    range('bl_h', 'h segs', 8, 128, 2, 64, { detail: true }),
    range('bl_amp', 'noise amp', 0, 1.5, 0.01, 0.35),
    range('bl_freq', 'noise freq', 0.5, 10, 0.1, 2.5),
    range('bl_oct', 'octaves', 1, 6, 1, 3, { detail: true }),
    range('bl_seed', 'seed', 0, 200, 1, 42),
  ],
  build(p) {
    const geo = new THREE.SphereGeometry(p.bl_r, p.bl_w, p.bl_h);
    const pos = geo.attributes.position;
    const seed = p.bl_seed * 7.391;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        y = pos.getY(i),
        z = pos.getZ(i);
      let n = 0,
        amp = p.bl_amp,
        freq = p.bl_freq;
      for (let o = 0; o < p.bl_oct; o++) {
        n += amp * (Math.sin(x * freq + seed) * Math.cos(y * freq * 1.3 + seed) + Math.sin(z * freq * 0.9 + seed + o));
        amp *= 0.5;
        freq *= 2.1;
      }
      const len = Math.sqrt(x * x + y * y + z * z) || 1;
      pos.setXYZ(i, x + (x / len) * n, y + (y / len) * n, z + (z / len) * n);
    }
    geo.computeVertexNormals();
    return geo;
  },
  describe(p) {
    return `Blob — amp:${p.bl_amp} freq:${p.bl_freq} seed:${p.bl_seed}`;
  },
};
