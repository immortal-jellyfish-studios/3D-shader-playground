import * as THREE from 'three';
import { range, select } from '../../../utils/schema.js';

export default {
  id: 'parametric',
  label: 'Parametric',
  equation: (p) =>
    [
      'x = a sin(u + b)    y = c sin(v + d)    z = ½(a + c) sin(bu + dv)',
      'r = a·e^(bu)    x = r cos u (1 + c cos v)    y = r sin u (1 + c cos v)    z = d·r sin v',
      'R = a + b(v − ½) cos(u/2)    x = R cos u    y = R sin u    z = bc(v − ½) sin(u/2)',
      'y = b sin(dx) cos(dz)',
      'r = a + b cos(cu)    x = r cos u    y = r sin u    z = d sin(cu) + b sin v',
    ][Math.round(p.pm_mode)] || '',
  schema: [
    select(
      'pm_mode',
      'equation',
      [
        [0, 'Lissajous sheet'],
        [1, 'Spiral shell'],
        [2, 'Möbius band'],
        [3, 'Egg box'],
        [4, 'Rippled ring'],
      ],
      0,
      { detail: true },
    ),
    range('pm_a', 'a', -4, 4, 0.05, 1),
    range('pm_b', 'b', -4, 4, 0.05, 0.3),
    range('pm_c', 'c', -4, 4, 0.05, 2),
    range('pm_d', 'd', -4, 4, 0.05, 0.5),
    range('pm_su', 'u segs', 4, 120, 2, 60, { detail: true }),
    range('pm_sv', 'v segs', 4, 120, 2, 60, { detail: true }),
  ],
  build(p) {
    const mode = Math.round(p.pm_mode),
      a = p.pm_a,
      b = p.pm_b,
      c = p.pm_c,
      d = p.pm_d;
    const fns = [
      (u, v, t) => {
        const pu = u * Math.PI * 2,
          pv = v * Math.PI * 2;
        t.set(a * Math.sin(pu + b), c * Math.sin(pv + d), (a + c) * 0.5 * Math.sin(pu * b + pv * d));
      },
      (u, v, t) => {
        const pu = u * Math.PI * 6,
          pv = v * Math.PI * 2;
        const r = a * Math.exp(b * pu);
        t.set(r * Math.cos(pu) * (1 + Math.cos(pv) * c), r * Math.sin(pu) * (1 + Math.cos(pv) * c), r * Math.sin(pv) * d);
      },
      (u, v, t) => {
        const pu = u * Math.PI * 2;
        const R = a + b * (v - 0.5) * Math.cos(pu / 2);
        t.set(R * Math.cos(pu), R * Math.sin(pu), b * (v - 0.5) * Math.sin(pu / 2) * c);
      },
      (u, v, t) => {
        const x = (u - 0.5) * a * 4,
          z = (v - 0.5) * c * 4;
        t.set(x, b * Math.sin(x * d) * Math.cos(z * d), z);
      },
      (u, v, t) => {
        const pu = u * Math.PI * 2,
          pv = v * Math.PI * 2;
        const r = a + b * Math.cos(c * pu);
        t.set(r * Math.cos(pu), r * Math.sin(pu), d * Math.sin(c * pu) + b * Math.sin(pv));
      },
    ];
    const fn = fns[mode] || fns[0],
      su = Math.round(p.pm_su),
      sv = Math.round(p.pm_sv);
    const positions = [],
      indices = [],
      tv = new THREE.Vector3();
    for (let j = 0; j <= sv; j++)
      for (let i = 0; i <= su; i++) {
        fn(i / su, j / sv, tv);
        positions.push(tv.x, tv.y, tv.z);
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
    return `Parametric — mode:${Math.round(p.pm_mode)} a:${p.pm_a}`;
  },
};
