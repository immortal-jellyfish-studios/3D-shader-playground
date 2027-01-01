import * as THREE from 'three';
import { range } from '../../../utils/schema.js';
import { joinNormals } from '../geometry-helpers.js';

// ── Klein bottle: one closed surface, one side, no inside ──
// A tube of radius r(u) runs up the bottle, over the top, down the neck, through the wall and back to the base.
// It arrives there mirrored, (π, v) = (0, π − v), and that twist is what leaves it with a single side.
export default {
  id: 'klein',
  label: 'Klein Bottle',
  equation: 'r = ⅖ + ⅔ cos u sin u     (π, v) = (0, π − v)     one side, χ = 0',
  schema: [
    range('kl_scale', 'scale', 0.2, 3, 0.05, 1, { detail: true }),
    range('kl_su', 'u segs', 20, 150, 2, 80, { detail: true }),
    range('kl_sv', 'v segs', 20, 150, 2, 80, { detail: true }),
    range('kl_r1', 'body r', 0.5, 4, 0.05, 2.6),
    range('kl_r2', 'tube r', 0.1, 1.5, 0.05, 0.8),
    range('kl_loop', 'loop', 0.5, 3, 0.05, 1.4),
  ],
  build(p) {
    const su = Math.round(p.kl_su),
      sv = Math.round(p.kl_sv / 2) * 2, // even, so that v and π − v are both on the grid
      size = p.kl_scale * p.kl_r1 * 0.5,
      positions = [],
      indices = [];
    for (let i = 0; i <= su; i++) {
      const u = (i / su) * Math.PI, // 0 to π is the whole bottle; going on to 2π would only cover it again
        c = Math.cos(u),
        s = Math.sin(u),
        c4 = c ** 4,
        r = 2 / 5 + (2 / 3) * c * s;
      for (let j = 0; j < sv; j++) {
        const v = (j / sv) * Math.PI * 2;
        const x = 4 * c * s * (1 - 3 * c4 + 2 * c4 * c * c) - r * c * Math.cos(v),
          y = 4 * s * s - 0.5 * r * s ** 3 * (1 - 16 * c4) * Math.cos(v),
          z = r * Math.sin(v);
        positions.push(size * x, size * y * p.kl_loop, size * z * p.kl_r2);
      }
    }
    for (let i = 0; i < su; i++)
      for (let j = 0; j < sv; j++) {
        const a = i * sv + j,
          b = i * sv + ((j + 1) % sv);
        indices.push(a, a + sv, b, b, a + sv, b + sv);
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.center(); // before the normals: it would stretch them back to full length
    geo.computeVertexNormals();
    joinNormals(
      geo.attributes.normal,
      Array.from({ length: sv }, (_, j) => [j, su * sv + ((sv * 1.5 - j) % sv)]),
      (k) => Math.sin((Math.floor(k / sv) / su) * Math.PI) / 0.4,
    );
    return geo;
  },
  describe(p) {
    return `Klein Bottle — r1:${p.kl_r1}`;
  },
};
