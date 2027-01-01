import * as THREE from 'three';
import { V3, clamp } from './math.js';

/* icosphere with shared vertices (three's version repeats every vertex up to 6 times) */
export function icosphere(radius, detail) {
  const src = new THREE.IcosahedronGeometry(radius, detail).attributes.position,
    seen = new Map(),
    pos = [],
    idx = [];
  for (let i = 0; i < src.count; i++) {
    const x = src.getX(i),
      y = src.getY(i),
      z = src.getZ(i);
    const key = Math.round((x / radius) * 1e4) + ',' + Math.round((y / radius) * 1e4) + ',' + Math.round((z / radius) * 1e4);
    let id = seen.get(key);
    if (id === undefined) {
      id = pos.length / 3;
      seen.set(key, id);
      pos.push(x, y, z);
    }
    idx.push(id);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.userData.desc = `icosphere(radius ${radius}, detail ${detail}), indexed, position attribute only`;
  return g;
}
export function roundedBox(size, radius, seg) {
  const g = new THREE.BoxGeometry(size, size, size, seg, seg, seg),
    p = g.attributes.position,
    n = g.attributes.normal;
  const inner = size / 2 - radius,
    v = V3(),
    c = V3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    c.set(clamp(v.x, -inner, inner), clamp(v.y, -inner, inner), clamp(v.z, -inner, inner));
    v.sub(c).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
    v.multiplyScalar(radius).add(c);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.userData.desc = `rounded box(size ${size}, corner radius ${radius}, ${seg} segments per side)`;
  return g;
}

/* Roughly how thick a shape is, from its volume and surface: the radius of a ball, one and a half times the
   radius of a tube, close to nothing for an open sheet. Negative when the shape is wound inside out. */
export function thicknessOf(geometry) {
  const p = geometry.attributes.position.array;
  const index = geometry.index ? geometry.index.array : null;
  const count = index ? index.length : p.length / 3;
  let volume = 0;
  let area = 0;
  for (let i = 0; i + 2 < count; i += 3) {
    const a = (index ? index[i] : i) * 3;
    const b = (index ? index[i + 1] : i + 1) * 3;
    const c = (index ? index[i + 2] : i + 2) * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
    const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    area += Math.hypot(nx, ny, nz);
    volume += p[a] * nx + p[a + 1] * ny + p[a + 2] * nz;
  }
  return area > 0 ? volume / area : 0; // 3 V / A, with V = volume / 6 and A = area / 2
}

/* The same shape with a normal of its own for every face, so its edges stay hard. */
export function faceted(geometry) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  g.computeVertexNormals();
  return g;
}

/* Where a grid wraps round to its own beginning, two vertices share a place with slightly different normals. Give
   them one normal, or a body that pushes the surface along it parts them. Hard edges keep both of theirs. */
export function closeSeams(geometry) {
  const p = geometry.attributes.position.array;
  const n = geometry.attributes.normal.array;
  const fine = 2e4 / (geometry.boundingSphere.radius || 1);
  const places = new Map();
  for (let k = 0; k < p.length; k += 3) {
    const key = `${Math.round(p[k] * fine)},${Math.round(p[k + 1] * fine)},${Math.round(p[k + 2] * fine)}`;
    const here = places.get(key);
    if (here) here.push(k);
    else places.set(key, [k]);
  }
  for (const here of places.values()) {
    while (here.length > 1) {
      const a = here.pop();
      const size = Math.hypot(n[a], n[a + 1], n[a + 2]);
      const alike = [a];
      for (let i = here.length - 1; i >= 0; i--) {
        const b = here[i];
        const dot = n[a] * n[b] + n[a + 1] * n[b + 1] + n[a + 2] * n[b + 2];
        if (dot > 0.8 * size * Math.hypot(n[b], n[b + 1], n[b + 2])) alike.push(...here.splice(i, 1));
      }
      if (alike.length < 2) continue;
      const mean = [0, 1, 2].map((i) => alike.reduce((sum, k) => sum + n[k + i], 0) / alike.length);
      alike.forEach((k) => n.set(mean, k));
    }
  }
}
