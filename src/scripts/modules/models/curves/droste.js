import * as THREE from 'three';
import { range } from '../../../utils/schema.js';

export default {
  id: 'droste',
  label: 'Spiral Tower',
  equation: 'r = r₀ + (r₁ − r₀)t    θ = 2π·turns·(1 + twist)·t    y = h·t',
  schema: [
    range('dr_turns', 'turns', 1, 12, 0.5, 4),
    range('dr_r0', 'inner r', 0.1, 2, 0.05, 0.3),
    range('dr_r1', 'outer r', 0.5, 4, 0.05, 2),
    range('dr_height', 'height', 0.5, 6, 0.05, 3, { detail: true }),
    range('dr_tube', 'tube radius', 0.01, 0.3, 0.01, 0.06, { detail: true }),
    range('dr_seg', 'segments', 64, 1000, 8, 600, { detail: true }),
    range('dr_tseg', 'tube segs', 3, 16, 1, 7, { detail: true }),
    range('dr_twist', 'twist', 0, 10, 0.1, 2),
  ],
  build(p) {
    const N = Math.round(p.dr_seg),
      pts = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N,
        angle = t * Math.PI * 2 * p.dr_turns,
        r = p.dr_r0 + (p.dr_r1 - p.dr_r0) * t,
        twist = angle * p.dr_twist;
      pts.push(new THREE.Vector3(r * Math.cos(angle + twist), -p.dr_height / 2 + t * p.dr_height, r * Math.sin(angle + twist)));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false), N, p.dr_tube, Math.round(p.dr_tseg), false);
  },
  describe(p) {
    return `Spiral Tower — turns:${p.dr_turns}`;
  },
};
