import * as THREE from 'three';
import { range, select } from '../../../utils/schema.js';
import { BODIES, globeParts } from './planets-data.js';

// ── The planets one at a time: each globe with its real flattening, axial tilt and rings ──
export default {
  id: 'planet',
  label: 'Planets',
  equation: (p) => {
    const b = BODIES[Math.round(p.pl_body)];
    return (
      `x²⁄a² + y²⁄b² + z²⁄a² = 1     b = a(1 − f),   f = ${b.flat}` +
      (b.rings ? `     rings from ${b.rings[0][0]}a to ${b.rings[b.rings.length - 1][1]}a` : '')
    );
  },
  schema: [
    select(
      'pl_body',
      'body',
      BODIES.map((b, n) => [n, b.name]),
      6,
    ),
    range('pl_size', 'size', 0.4, 3, 0.05, 1.15, { detail: true }),
    range('pl_tint', 'planet colour', 0, 1, 0.01, 0.75),
    range('pl_view', 'view tilt', -1.57, 1.57, 0.01, 0.3),
    range('pl_w', 'longitude segs', 8, 96, 2, 36, { detail: true }),
    range('pl_h', 'latitude segs', 6, 64, 2, 20, { detail: true }),
  ],
  about: 'Spin Y, under Motion, turns it on its own tilted axis. Spin X and Z have no effect on it.',
  pose(p) {
    return { x: p.pl_view, z: (-BODIES[Math.round(p.pl_body)].tilt * Math.PI) / 180 };
  },
  build(p) {
    const body = BODIES[Math.round(p.pl_body)],
      part = globeParts(body, Math.round(p.pl_w), Math.round(p.pl_h), 96);
    const c = new THREE.Color(1, 1, 1).lerp(new THREE.Color(body.colour), p.pl_tint),
      colours = new Float32Array(part.local.length);
    for (let i = 0; i < colours.length; i += 3) {
      colours[i] = c.r;
      colours[i + 1] = c.g;
      colours[i + 2] = c.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(part.local, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    geo.setIndex(part.indices);
    geo.scale(p.pl_size, p.pl_size, p.pl_size);
    geo.computeVertexNormals();
    return geo;
  },
  describe(p) {
    const b = BODIES[Math.round(p.pl_body)],
      day = b.day >= 48 ? `${(b.day / 24).toFixed(1)} days` : `${b.day.toFixed(1)} h`;
    return `${b.name} — radius ${b.km.toLocaleString('en-US')} km, axial tilt ${b.tilt.toFixed(1)}°, one turn in ${day}${b.tilt > 90 ? ' (backwards)' : ''}`;
  },
};
