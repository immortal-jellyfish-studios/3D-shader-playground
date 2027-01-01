import * as THREE from 'three';
import { range } from '../../../utils/schema.js';

export default {
  id: 'lorenz',
  label: 'Lorenz',
  equation: 'ẋ = σ(y − x)    ẏ = x(ρ − z) − y    ż = xy − βz',
  schema: [
    range('lo_sigma', 'sigma', 1, 20, 0.1, 10),
    range('lo_rho', 'rho', 1, 50, 0.1, 28),
    range('lo_beta', 'beta', 0.1, 5, 0.05, 2.667),
    range('lo_dt', 'dt', 0.001, 0.02, 0.001, 0.005, { detail: true }),
    range('lo_steps', 'steps', 500, 15000, 100, 6000, { detail: true }),
    range('lo_scale', 'scale', 0.02, 0.2, 0.005, 0.08, { detail: true }),
    range('lo_tube', 'tube radius', 0.01, 0.2, 0.005, 0.04, { detail: true }),
    range('lo_tseg', 'tube segs', 3, 12, 1, 5, { detail: true }),
  ],
  build(p) {
    const pts = [];
    let x = 0.1,
      y = 0,
      z = 0;
    const steps = Math.round(p.lo_steps);
    for (let i = 0; i < steps; i++) {
      x += p.lo_sigma * (y - x) * p.lo_dt;
      y += (x * (p.lo_rho - z) - y) * p.lo_dt;
      z += (x * y - p.lo_beta * z) * p.lo_dt;
      pts.push(new THREE.Vector3(x * p.lo_scale, z * p.lo_scale - 1.5, y * p.lo_scale));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false), steps, p.lo_tube, Math.round(p.lo_tseg), false);
  },
  describe(p) {
    return `Lorenz — steps:${p.lo_steps}`;
  },
};
