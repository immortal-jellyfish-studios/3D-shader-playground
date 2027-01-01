import * as THREE from 'three';
import { range } from '../../../utils/schema.js';

export default {
  id: 'julia',
  label: 'Julia Sphere',
  equation: 'z → z² + c,   escape time pushed out along the sphere’s normal',
  schema: [
    range('ju_cr', 'c real', -2, 2, 0.01, -0.7),
    range('ju_ci', 'c imag', -2, 2, 0.01, 0.27),
    range('ju_iter', 'max iter', 8, 64, 1, 24, { detail: true }),
    range('ju_r', 'radius', 0.5, 3, 0.05, 1.8, { detail: true }),
    range('ju_w', 'w segs', 8, 128, 2, 80, { detail: true }),
    range('ju_h', 'h segs', 8, 64, 2, 40, { detail: true }),
    range('ju_amp', 'disp amp', 0, 1, 0.01, 0.35),
  ],
  build(p) {
    const geo = new THREE.SphereGeometry(p.ju_r, p.ju_w, p.ju_h),
      pos = geo.attributes.position,
      cr = p.ju_cr,
      ci = p.ju_ci,
      maxIter = Math.round(p.ju_iter);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        y = pos.getY(i),
        z = pos.getZ(i),
        len = Math.sqrt(x * x + y * y + z * z) || 1,
        nx = x / len,
        ny = y / len,
        nz = z / len;
      let zr = nx * 2,
        zi = ny * 2,
        iter = 0;
      while (iter < maxIter && zr * zr + zi * zi < 4) {
        const tmp = zr * zr - zi * zi + cr;
        zi = 2 * zr * zi + ci;
        zr = tmp;
        iter++;
      }
      const disp = p.ju_amp * (1 - iter / maxIter);
      pos.setXYZ(i, x + nx * disp, y + ny * disp, z + nz * disp);
    }
    geo.computeVertexNormals();
    return geo;
  },
  describe(p) {
    return `Julia — c:(${p.ju_cr}, ${p.ju_ci}i)`;
  },
};
