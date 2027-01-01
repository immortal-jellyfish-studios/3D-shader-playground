import * as THREE from 'three';
import { range } from '../../../utils/schema.js';
import { tubeFromPoints } from '../geometry-helpers.js';

// ── Aizawa attractor: a chaotic orbit that wraps a sphere and threads back down its own axis ──
export default {
  id: 'aizawa',
  label: 'Aizawa',
  equation: 'ẋ = (z − b)x − dy    ẏ = dx + (z − b)y    ż = c + az − z³⁄3 − (x² + y²)(1 + ez) + f z x³',
  schema: [
    range('az_a', 'a', 0.5, 1.2, 0.01, 0.95),
    range('az_b', 'b', 0.3, 1.2, 0.01, 0.7),
    range('az_c', 'c', 0.2, 1, 0.01, 0.6),
    range('az_d', 'd (spin)', 1, 8, 0.05, 3.5),
    range('az_e', 'e', 0, 0.6, 0.01, 0.25),
    range('az_f', 'f (skew)', 0, 0.3, 0.005, 0.1),
    range('az_steps', 'steps', 500, 15000, 100, 7000, { detail: true }),
    range('az_scale', 'scale', 0.4, 2.5, 0.05, 1.35, { detail: true }),
    range('az_tube', 'tube radius', 0.004, 0.1, 0.002, 0.014, { detail: true }),
    range('az_tseg', 'tube segs', 3, 10, 1, 4, { detail: true }),
  ],
  build(p) {
    const a = p.az_a,
      b = p.az_b,
      c = p.az_c,
      d = p.az_d,
      e = p.az_e,
      f = p.az_f,
      h = 0.01,
      sc = p.az_scale,
      steps = Math.round(p.az_steps);
    const F = (x, y, z) => [
      (z - b) * x - d * y,
      d * x + (z - b) * y,
      c + a * z - (z * z * z) / 3 - (x * x + y * y) * (1 + e * z) + f * z * x * x * x,
    ];
    const pts = [];
    let x = 0.1,
      y = 0,
      z = 0;
    for (let i = 0; i < steps; i++) {
      // fourth-order Runge–Kutta
      const k1 = F(x, y, z),
        k2 = F(x + (h / 2) * k1[0], y + (h / 2) * k1[1], z + (h / 2) * k1[2]),
        k3 = F(x + (h / 2) * k2[0], y + (h / 2) * k2[1], z + (h / 2) * k2[2]),
        k4 = F(x + h * k3[0], y + h * k3[1], z + h * k3[2]);
      x += (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
      y += (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
      z += (h / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]);
      if (!isFinite(x + y + z) || Math.abs(x) + Math.abs(y) + Math.abs(z) > 50) break; // these constants let the orbit escape: keep what was traced
      pts.push(new THREE.Vector3(x * sc, (z - 0.7) * sc, y * sc));
    }
    if (pts.length < 4) throw new Error('Aizawa: the orbit left the attractor straight away with these constants');
    return tubeFromPoints(pts, p.az_tube, Math.round(p.az_tseg));
  },
  describe(p) {
    return `Aizawa — a:${p.az_a} d:${p.az_d} steps:${p.az_steps}`;
  },
};
