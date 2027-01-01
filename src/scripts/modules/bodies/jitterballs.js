import * as THREE from 'three';
import { range, toggle } from '../../utils/schema.js';
import { V3, mulberry32 } from '../../utils/math.js';
import { toBase64, fromBase64 } from '../../utils/bytes.js';

/* Shape Lab's elastic physics: every corner of the model becomes a ball on a spring. */
const STEP = 1 / 60; // the springs were tuned per frame at 60 frames a second

export default {
  id: 'jitterballs',
  label: 'Jitterballs',
  phrase: 'as jitterballs',
  points: true,
  about: 'Every corner of the model becomes a ball on a spring. Sweep the cursor through them to push them away.',
  schema: [
    range('j_size', 'ball size', 0.02, 1.5, 0.01, 0.25),
    range('j_radius', 'cursor reach', 0.1, 5, 0.1, 2),
    range('j_push', 'push', 0, 1, 0.01, 0.15),
    range('j_spring', 'spring', 0.01, 0.5, 0.01, 0.08),
    range('j_fric', 'friction', 0.7, 0.99, 0.01, 0.92),
    toggle('j_mouseTest', 'show cursor reach', false),
    { section: 'Wandering' },
    range('j_amp', 'amplitude', 0, 3, 0.05, 0.2),
    range('j_freq', 'frequency', 0.1, 6, 0.05, 0.5),
    range('j_nd', 'noise density', 0.1, 4, 0.05, 0.5),
    range('j_ns', 'noise strength', 0, 2, 0.05, 0),
    { section: 'Second cluster' },
    toggle('j_cluster2', 'second cluster', false),
    range('j_clusterOffset', 'offset', 0.5, 6, 0.1, 2.5, { when: (p) => p.j_cluster2 }),
  ],
  create(stage, params) {
    const eased = { amp: 0, freq: 0.1, nd: 0.1, ns: 0 };
    let phase = 0;
    let left = 0; // time not yet simulated
    let clusters = []; // { cur, vel, offsets, geometry, mesh }
    let rest = null;
    let second = null;

    const wander = (length, seed) => {
      const random = mulberry32(seed);
      return Float32Array.from({ length }, () => random() * 100);
    };
    const newCluster = (geometry) => {
      const at = geometry.attributes.position.array;
      const seed = Math.floor(Math.random() * 1e9);
      return { geometry, seed, cur: new Float32Array(at), vel: new Float32Array(at.length), offsets: wander(at.length, seed) };
    };
    function clear() {
      if (second) {
        stage.scene.remove(second);
        stage.twins = [];
        second.geometry.dispose();
        second = null;
      }
    }
    function addSecond() {
      clear();
      if (!params.j_cluster2 || !stage.meshes.length) return;
      const geometry = stage.corners(stage.geometry.clone());
      second = new THREE.Points(geometry, stage.meshes[0].material);
      second.frustumCulled = false;
      second.castShadow = stage.meshes[0].castShadow;
      second.customDepthMaterial = stage.meshes[0].customDepthMaterial;
      stage.scene.add(second);
      stage.twins = [second];
      clusters[1] = clusters[1] && clusters[1].cur.length === rest.length ? { ...clusters[1], geometry } : newCluster(geometry);
    }
    function model() {
      rest = new Float32Array(stage.geometry.attributes.position ? stage.geometry.attributes.position.array : []);
      clusters = rest.length ? [newCluster(stage.geometry)] : [];
    }

    /* Move one cluster on by one step. `cursor` is in the cluster's own space, or null. */
    function move(c, cursor) {
      const { cur, vel, offsets } = c;
      const { j_spring: k, j_fric: friction, j_radius: reach, j_push: push } = params;
      const amp = params.j_amp * eased.amp;
      const density = params.j_nd * eased.nd;
      const spread = params.j_ns > 0 ? params.j_ns : 1;
      const reachSq = reach * reach;
      for (let i = 0; i < cur.length; i += 3) {
        const ox = offsets[i];
        const oy = offsets[i + 1];
        const oz = offsets[i + 2];
        let vx = vel[i] + (rest[i] + Math.sin(phase + ox * density) * amp * (1 + (ox % spread)) - cur[i]) * k;
        let vy = vel[i + 1] + (rest[i + 1] + Math.cos(phase + oy * density) * amp * (1 + (oy % spread)) - cur[i + 1]) * k;
        let vz = vel[i + 2] + (rest[i + 2] + Math.sin(phase + oz * density) * amp * (1 + (oz % spread)) - cur[i + 2]) * k;
        if (cursor) {
          const dx = cur[i] - cursor.x;
          const dy = cur[i + 1] - cursor.y;
          const dz = cur[i + 2] - cursor.z;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 < reachSq && d2 > 0) {
            const d = Math.sqrt(d2);
            const f = ((1 - d / reach) * push) / d;
            vx += dx * f;
            vy += dy * f;
            vz += dz * f;
          }
        }
        cur[i] += vel[i] = vx * friction;
        cur[i + 1] += vel[i + 1] = vy * friction;
        cur[i + 2] += vel[i + 2] = vz * friction;
      }
    }
    /* The cursor on the plane through the model that faces the camera. */
    function cursorIn(object) {
      const { pointer, camera } = stage;
      if (!pointer.inside || params.j_push === 0) return null;
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(camera.position.clone().sub(stage.rig.position).normalize(), stage.rig.position);
      const { o, d } = pointer.ray(pointer.raw);
      const at = new THREE.Ray(o, d).intersectPlane(plane, V3());
      return at && object.worldToLocal(at);
    }
    const write = () =>
      clusters.forEach((c) => {
        c.geometry.attributes.position.array.set(c.cur);
        c.geometry.attributes.position.needsUpdate = true;
      });
    const placeSecond = () => {
      if (!second) return;
      second.quaternion.copy(stage.rig.quaternion);
      second.position.copy(stage.rig.position);
      second.position.x += params.j_clusterOffset;
      second.updateMatrixWorld(true);
    };

    model();
    return {
      points: true,
      model,
      meshes: addSecond,
      clear,
      get rest() {
        return rest;
      },
      set(p, key) {
        stage.U.u_ballSize.value = p.j_size;
        if (key === 'j_cluster2') addSecond();
      },
      tick(dt) {
        placeSecond();
        const cursors = [cursorIn(stage.rig), second && cursorIn(second)];
        left = Math.min(left + dt, STEP * 3);
        while (left >= STEP * 0.999) {
          left -= STEP;
          eased.amp += (params.j_amp - eased.amp) * 0.05;
          eased.freq += (params.j_freq - eased.freq) * 0.05;
          eased.nd += (params.j_nd - eased.nd) * 0.05;
          eased.ns += (params.j_ns - eased.ns) * 0.05;
          phase += STEP * params.j_freq * eased.freq;
          clusters.forEach((c, i) => (i === 0 || second) && move(c, cursors[i]));
        }
        write();
      },
      /* Every ball's place and speed (x y z each, 32-bit floats as base64), so an export comes back mid-swing. */
      capture: () => ({ phase, eased: { ...eased }, clusters: clusters.map((c) => ({ seed: c.seed, places: toBase64(c.cur), speeds: toBase64(c.vel) })) }),
      restore(s) {
        phase = s.phase;
        Object.assign(eased, s.eased);
        s.clusters.forEach((c, i) => {
          const cur = new Float32Array(fromBase64(c.places));
          if (!clusters[i] || clusters[i].cur.length !== cur.length) return;
          Object.assign(clusters[i], { seed: c.seed, cur, vel: new Float32Array(fromBase64(c.speeds)), offsets: wander(cur.length, c.seed) });
        });
        write();
        placeSecond();
      },
      dispose() {
        clear();
        stage.U.u_ballSize.value = 0.25;
      },
    };
  },
};
