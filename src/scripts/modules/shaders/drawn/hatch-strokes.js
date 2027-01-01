import * as THREE from 'three';
import { BufferGeometryUtils } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { V3, mulberry32 } from '../../../utils/math.js';

/* The outline is drawn as three passes of wobbly strokes along every hard edge. */
export const STROKE_LAYERS = [
  { width: 1, opacity: 1, wobble: 1, overshoot: [0.03, 0.13] },
  { width: 0.85, opacity: 0.85, wobble: 1.3, overshoot: [0, 0.09] },
  { width: 0.75, opacity: 0.7, wobble: 1.6, overshoot: [-0.02, 0.07] },
];
const POINTS = 28;
const MOST_TRIANGLES = 60000; // beyond this a model is smooth enough to do without edge strokes
const MOST_EDGES = 2500;

/* The model with shared, smoothed normals, so the outline does not split along its hard edges. */
export function smoothCopy(geometry) {
  const g = geometry.clone();
  Object.keys(g.attributes).forEach((name) => name !== 'position' && g.deleteAttribute(name));
  const merged = BufferGeometryUtils.mergeVertices(g, 1e-4);
  merged.computeVertexNormals();
  return merged;
}

export function hardEdges(geometry) {
  const triangles = (geometry.index ? geometry.index.count : geometry.attributes.position.count) / 3;
  if (triangles > MOST_TRIANGLES) return [];
  const edges = new THREE.EdgesGeometry(geometry, 30).attributes.position.array;
  return edges.length / 6 > MOST_EDGES ? [] : edges;
}

/* Overshoot, wobble, a few passes: one list of segment ends per stroke layer. */
export function strokes(edges, { center, radius }, jitter, seed) {
  const random = mulberry32(seed * 9973 + 17);
  const between = ([a, b]) => a + (b - a) * random();
  return STROKE_LAYERS.map((layer) => {
    const out = [];
    for (let c = 0; c < edges.length; c += 6) {
      const from = V3().fromArray(edges, c);
      const to = V3().fromArray(edges, c + 3);
      const length = from.distanceTo(to);
      const along = to.clone().sub(from).normalize();
      const outward = from.clone().add(to).multiplyScalar(0.5).sub(center);
      outward.addScaledVector(along, -outward.dot(along)).normalize();
      const aside = V3().crossVectors(along, outward);
      const start = from.clone().addScaledVector(along, -between(layer.overshoot) * length);
      const end = to.clone().addScaledVector(along, between(layer.overshoot) * length);
      const amp = jitter * Math.min(length, radius) * 0.8 * layer.wobble;
      const phase = [random(), random(), random()].map((v) => v * Math.PI * 2);
      const bow = (random() - 0.5) * 1.2;
      const shift = random() - 0.5;
      let before = null;
      for (let i = 0; i < POINTS; i++) {
        const t = i / (POINTS - 1);
        const r = bow * Math.sin(Math.PI * t) + 0.3 * Math.sin(t * 8.2 + phase[0]) + 0.12 * Math.sin(t * 19 + phase[1]) + shift;
        const lift = 0.2 + 0.15 * Math.sin(t * 7.1 + phase[2]);
        const at = start.clone().lerp(end, t).addScaledVector(aside, r * amp).addScaledVector(outward, (Math.abs(r) + lift) * amp);
        if (before) out.push(...before, at.x, at.y, at.z);
        before = [at.x, at.y, at.z];
      }
    }
    return out;
  });
}
