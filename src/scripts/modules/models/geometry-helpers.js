import * as THREE from 'three';
import { smooth } from '../../utils/math.js';

/* Shared builders for the equation-driven models. */

// A (su × sv) grid of quads from fn(u, v, target), with u and v running 0..1.
export function gridSurface(su, sv, fn) {
  const positions = new Float32Array((su + 1) * (sv + 1) * 3),
    indices = [],
    tv = new THREE.Vector3();
  let k = 0;
  for (let j = 0; j <= sv; j++)
    for (let i = 0; i <= su; i++) {
      fn(i / su, j / sv, tv);
      positions[k++] = isFinite(tv.x) ? tv.x : 0;
      positions[k++] = isFinite(tv.y) ? tv.y : 0;
      positions[k++] = isFinite(tv.z) ? tv.z : 0;
    }
  for (let j = 0; j < sv; j++)
    for (let i = 0; i < su; i++) {
      const a = j * (su + 1) + i;
      indices.push(a, a + 1, a + su + 1, a + 1, a + su + 2, a + su + 1);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// A tube along an open list of points (the path an attractor traces).
export function tubeFromPoints(pts, radius, radialSegs) {
  const curve = new THREE.CatmullRomCurve3(pts, false);
  curve.arcLengthDivisions = Math.max(200, pts.length); // the default 200 bunches a long path into uneven rings
  return new THREE.TubeGeometry(curve, pts.length - 1, radius, radialSegs, false);
}

// Mesh of the surface field(x, y, z) = 0 inside the cube [-half, half]³, sampled on n³ cells ("surface nets").
// Negative is inside. One vertex goes in every cell the surface crosses, and one quad goes round every grid
// edge whose ends are on opposite sides, so the wireframe comes out as tidy quads with shared vertices.
export function surfaceNets(n, half, field) {
  const m = n + 1,
    mm = m * m,
    step = (2 * half) / n,
    vals = new Float32Array(m * mm);
  let q = 0;
  for (let k = 0; k < m; k++) {
    const z = -half + k * step;
    for (let j = 0; j < m; j++) {
      const y = -half + j * step;
      for (let i = 0; i < m; i++) {
        const v = field(-half + i * step, y, z);
        vals[q++] = isFinite(v) ? v : 1;
      }
    }
  }

  const EDGES = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7]; // corner = x + 2y + 4z
  const cell = new Int32Array(n * n * n).fill(-1),
    positions = [],
    c = new Float32Array(8);
  for (let k = 0; k < n; k++)
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const b = i + m * j + mm * k;
        c[0] = vals[b];
        c[1] = vals[b + 1];
        c[2] = vals[b + m];
        c[3] = vals[b + m + 1];
        c[4] = vals[b + mm];
        c[5] = vals[b + mm + 1];
        c[6] = vals[b + mm + m];
        c[7] = vals[b + mm + m + 1];
        let neg = 0;
        for (let e = 0; e < 8; e++) if (c[e] < 0) neg++;
        if (neg === 0 || neg === 8) continue;
        let sx = 0,
          sy = 0,
          sz = 0,
          cnt = 0;
        for (let e = 0; e < 24; e += 2) {
          const a = EDGES[e],
            d = EDGES[e + 1],
            va = c[a],
            vd = c[d];
          if (va < 0 === vd < 0) continue;
          const t = va / (va - vd);
          sx += (a & 1) + ((d & 1) - (a & 1)) * t;
          sy += ((a >> 1) & 1) + (((d >> 1) & 1) - ((a >> 1) & 1)) * t;
          sz += (a >> 2) + ((d >> 2) - (a >> 2)) * t;
          cnt++;
        }
        cell[i + n * (j + n * k)] = positions.length / 3;
        positions.push(-half + (i + sx / cnt) * step, -half + (j + sy / cnt) * step, -half + (k + sz / cnt) * step);
      }

  const indices = [],
    at = (i, j, k) => cell[i + n * (j + n * k)];
  const quad = (a, b, d, e, keep) => {
    if (keep) indices.push(a, b, d, a, d, e);
    else indices.push(a, d, b, a, e, d);
  };
  for (let k = 0; k < n; k++)
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const b = i + m * j + mm * k,
          inside = vals[b] < 0;
        if (j > 0 && k > 0 && inside !== vals[b + 1] < 0) quad(at(i, j - 1, k - 1), at(i, j, k - 1), at(i, j, k), at(i, j - 1, k), inside);
        if (i > 0 && k > 0 && inside !== vals[b + m] < 0) quad(at(i - 1, j, k - 1), at(i, j, k - 1), at(i, j, k), at(i - 1, j, k), !inside);
        if (i > 0 && j > 0 && inside !== vals[b + mm] < 0) quad(at(i - 1, j - 1, k), at(i, j - 1, k), at(i, j, k), at(i - 1, j, k), inside);
      }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Ease every vertex towards the average of its neighbours, `passes` times. Takes the grid's stair-steps out of a surfaceNets mesh.
export function relaxMesh(geo, passes) {
  const pos = geo.attributes.position.array,
    idx = geo.index.array,
    n = pos.length / 3;
  const sum = new Float32Array(n * 3),
    cnt = new Uint32Array(n);
  for (let pass = 0; pass < passes; pass++) {
    sum.fill(0);
    cnt.fill(0);
    for (let t = 0; t < idx.length; t += 3) {
      for (let e = 0; e < 3; e++) {
        const a = idx[t + e] * 3,
          b = idx[t + ((e + 1) % 3)] * 3,
          c = idx[t + ((e + 2) % 3)] * 3;
        sum[a] += pos[b] + pos[c];
        sum[a + 1] += pos[b + 1] + pos[c + 1];
        sum[a + 2] += pos[b + 2] + pos[c + 2];
        cnt[a / 3] += 2;
      }
    }
    for (let v = 0; v < n; v++) {
      if (!cnt[v]) continue;
      for (let e = 0; e < 3; e++) pos[v * 3 + e] = 0.5 * pos[v * 3 + e] + (0.5 * sum[v * 3 + e]) / cnt[v];
    }
  }
  if (passes > 0) geo.computeVertexNormals();
  return geo;
}

// Cut a mesh back to the cube [-half, half]³: triangles wholly outside go, and the rest have their outside
// corners pulled onto the faces, so an open sheet ends in a clean flat rim. Returns a new geometry.
export function clipToCube(geo, half) {
  const pos = geo.attributes.position.array,
    idx = geo.index.array,
    n = pos.length / 3;
  const outside = new Uint8Array(n);
  for (let v = 0; v < n; v++)
    outside[v] = Math.max(Math.abs(pos[v * 3]), Math.abs(pos[v * 3 + 1]), Math.abs(pos[v * 3 + 2])) > half ? 1 : 0;
  const remap = new Int32Array(n).fill(-1),
    positions = [],
    indices = [];
  for (let t = 0; t < idx.length; t += 3) {
    if (outside[idx[t]] && outside[idx[t + 1]] && outside[idx[t + 2]]) continue;
    for (let e = 0; e < 3; e++) {
      const v = idx[t + e];
      if (remap[v] < 0) {
        remap[v] = positions.length / 3;
        for (let c = 0; c < 3; c++) positions.push(Math.max(-half, Math.min(half, pos[v * 3 + c])));
      }
      indices.push(remap[v]);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  out.setIndex(indices);
  out.computeVertexNormals();
  return out;
}

/* For closed surfaces with only one side. There is no outward on them, so the normals have to turn over somewhere:
   along the join, where `pairs` of vertices share a place and face opposite ways. The normals shrink to almost
   nothing on the way there (distance(vertex) runs from 0 at the join to 1 where they are whole again), so a body
   that pushes the surface along them leaves both edges in place and the join stays shut. Shading only uses their
   direction. */
export function joinNormals(normal, pairs, distance) {
  const a = new THREE.Vector3(),
    b = new THREE.Vector3();
  for (const [i, j] of pairs) {
    a.fromBufferAttribute(normal, i).sub(b.fromBufferAttribute(normal, j)).normalize();
    normal.setXYZ(i, a.x, a.y, a.z);
    normal.setXYZ(j, -a.x, -a.y, -a.z);
  }
  for (let k = 0; k < normal.count; k++) {
    a.fromBufferAttribute(normal, k).multiplyScalar(Math.max(smooth(0, 1, distance(k)), 1e-3));
    normal.setXYZ(k, a.x, a.y, a.z);
  }
}
