import * as THREE from 'three';
import { range } from '../../../utils/schema.js';

export default {
  id: 'sierpinski',
  flat: true,
  label: 'Sierpinski',
  equation: 'T → four copies of ½T, n times     dimension = log 4 ⁄ log 2 = 2',
  schema: [
    range('si_depth', 'depth', 0, 5, 1, 3, { detail: true }),
    range('si_scale', 'scale', 0.5, 4, 0.05, 2, { detail: true }),
    range('si_shrink', 'shrink', 0.3, 0.7, 0.01, 0.5),
  ],
  build(p) {
    const depth = Math.round(p.si_depth),
      scale = p.si_scale,
      positions = [],
      indices = [];
    let idx = 0;
    const BASE = [new THREE.Vector3(1, 1, 1), new THREE.Vector3(-1, -1, 1), new THREE.Vector3(-1, 1, -1), new THREE.Vector3(1, -1, -1)];
    function addTet(pts, d) {
      if (d === 0) {
        const faces = [
            [0, 2, 1],
            [0, 1, 3],
            [0, 3, 2],
            [1, 2, 3],
          ],
          base = idx;
        pts.forEach((pt) => {
          positions.push(pt.x, pt.y, pt.z);
          idx++;
        });
        faces.forEach(([a, b, c]) => indices.push(base + a, base + b, base + c));
        return;
      }
      const m = (a, b) => a.clone().add(b).multiplyScalar(0.5),
        v = pts;
      const m01 = m(v[0], v[1]),
        m02 = m(v[0], v[2]),
        m03 = m(v[0], v[3]),
        m12 = m(v[1], v[2]),
        m13 = m(v[1], v[3]),
        m23 = m(v[2], v[3]);
      addTet([v[0], m01, m02, m03], d - 1);
      addTet([m01, v[1], m12, m13], d - 1);
      addTet([m02, m12, v[2], m23], d - 1);
      addTet([m03, m13, m23, v[3]], d - 1);
    }
    addTet(
      BASE.map((v) => v.clone().multiplyScalar(scale)),
      depth,
    );
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  },
  describe(p) {
    return `Sierpinski — depth:${p.si_depth}`;
  },
};
