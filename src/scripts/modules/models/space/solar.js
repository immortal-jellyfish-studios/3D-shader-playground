import * as THREE from 'three';
import { range, toggle } from '../../../utils/schema.js';
import { BODIES, globeParts, solarLayout, SOLAR_STATE } from './planets-data.js';

// ── Solar system: the Sun and eight planets orbiting between two sheets of space-time ──
// The sheets are flat far from any mass and pinch together towards each body, deepest at the Sun.
// Each planet carries its own dimple round with it and sends ripples out through both sheets.
export default {
  id: 'solar',
  label: 'Solar System',
  equation: 'y = ± g ( 1 − depth · tanh Σᵢ mᵢ ⁄ (1 + |p − pᵢ|² ⁄ wᵢ²) ) + ripples     orbits: T² ∝ a³',
  schema: [
    range('so_size', 'size', 1.5, 5, 0.05, 2.6, { detail: true }),
    range('so_gap', 'sheet gap', 0.3, 3, 0.05, 1.1),
    range('so_depth', 'well depth', 0, 1, 0.01, 0.8, { detail: true }),
    range('so_ripple', 'ripples', 0, 1, 0.01, 0.4),
    range('so_wave', 'ripple length', 0.25, 1.5, 0.01, 0.55),
    range('so_speed', 'orbit speed', 0, 5, 0.05, 1),
    range('so_true', 'true distances', 0, 1, 0.01, 0),
    range('so_psize', 'planet size', 0.5, 3, 0.05, 1.2, { detail: true }),
    range('so_tint', 'planet colour', 0, 1, 0.01, 0.75),
    range('so_tilt', 'view tilt', 0, 1.57, 0.01, 0.4),
    toggle('so_paths', 'orbit paths', true),
    range('so_grid', 'grid lines', 16, 96, 4, 56),
  ],
  about: 'Spin Y, under Motion, turns it about the Sun’s axis. Spin X and Z have no effect on it.',
  pose(p) {
    return { x: p.so_tilt, z: 0 };
  },
  build(p) {
    const L = solarLayout(p),
      H = L.H,
      N = Math.round(p.so_grid),
      row = N + 1;
    const positions = [],
      colours = [],
      indices = [];

    // One sheet: a square grid cut to a disc. Grid points past the rim are drawn in onto it, and
    // triangles wholly outside are left out, so the edge is a clean circle round the orbits.
    const gx = new Float32Array(row * row),
      gz = new Float32Array(row * row),
      past = new Uint8Array(row * row);
    for (let j = 0; j <= N; j++)
      for (let i = 0; i <= N; i++) {
        let x = -H + (2 * H * i) / N,
          z = -H + (2 * H * j) / N;
        const r = Math.sqrt(x * x + z * z),
          q = j * row + i;
        if (r > H) {
          past[q] = 1;
          x *= H / r;
          z *= H / r;
        }
        gx[q] = x;
        gz[q] = z;
      }
    const slot = new Int32Array(row * row).fill(-1),
      sheetXZ = [],
      sheetTris = [];
    const corner = (q) => {
      if (slot[q] < 0) {
        slot[q] = sheetXZ.length / 2;
        sheetXZ.push(gx[q], gz[q]);
      }
      return slot[q];
    };
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const a = j * row + i;
        [
          [a, a + 1, a + row],
          [a + 1, a + row + 1, a + row],
        ].forEach((t) => {
          if (!(past[t[0]] && past[t[1]] && past[t[2]])) sheetTris.push(corner(t[0]), corner(t[1]), corner(t[2]));
        });
      }
    // Two copies of it. x and z are fixed here; tick() sets every height, every frame.
    const sheetVerts = sheetXZ.length / 2;
    for (let sheet = 0; sheet < 2; sheet++) {
      for (let v = 0; v < sheetVerts; v++) {
        positions.push(sheetXZ[v * 2], 0, sheetXZ[v * 2 + 1]);
        colours.push(1, 1, 1);
      }
      sheetTris.forEach((q) => indices.push(q + sheet * sheetVerts));
    }

    // The Sun and planets. Their vertices are placed by tick() too.
    const white = new THREE.Color(1, 1, 1),
      tints = BODIES.map((b) => white.clone().lerp(new THREE.Color(b.colour), p.so_tint));
    const bodies = BODIES.map((b, n) => {
      const part = globeParts(b, n === 0 ? 20 : 12, n === 0 ? 12 : 8, 40),
        offset = positions.length / 3;
      for (let v = 0; v < part.local.length / 3; v++) {
        positions.push(0, 0, 0);
        colours.push(tints[n].r, tints[n].g, tints[n].b);
      }
      part.indices.forEach((q) => indices.push(offset + q));
      return { offset, local: part.local, tilt: (b.tilt * Math.PI) / 180 };
    });

    // Orbit paths: triangles with two corners on the same point, which the wireframe draws as plain lines
    if (p.so_paths > 0.5)
      for (let n = 1; n < BODIES.length; n++) {
        const base = positions.length / 3,
          SEG = 96;
        for (let i = 0; i < SEG; i++) {
          const u = (i / SEG) * Math.PI * 2;
          positions.push(L.orbit[n] * Math.cos(u), 0, L.orbit[n] * Math.sin(u));
          colours.push(tints[n].r * 0.5, tints[n].g * 0.5, tints[n].b * 0.5);
        }
        for (let i = 0; i < SEG; i++) {
          const a = base + i,
            b = base + ((i + 1) % SEG);
          indices.push(a, b, b);
        }
      }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
    geo.setIndex(indices);
    geo.userData.solar = { L, sheetVerts, bodies, cx: new Float32Array(BODIES.length), cz: new Float32Array(BODIES.length) };
    this.tick(geo.attributes.position.array, geo, p, 0);
    geo.computeVertexNormals();
    return geo;
  },
  // Move the planets on by dt seconds and reshape the sheets round them. `out` is the position array to write.
  tick(out, geo, p, dt) {
    const D = geo.userData.solar,
      L = D.L,
      st = SOLAR_STATE,
      count = BODIES.length,
      step = dt * p.so_speed;
    st.time += step;
    for (let n = 0; n < count; n++) {
      st.angle[n] += step * L.omega[n];
      st.turn[n] += step * L.spin[n];
      D.cx[n] = L.orbit[n] * Math.cos(st.angle[n]);
      D.cz[n] = L.orbit[n] * Math.sin(st.angle[n]);
    }

    // Sheets: height = half the gap, pulled in by every body's well, plus the ripples. The lower sheet mirrors the upper.
    const g = p.so_gap / 2,
      depth = p.so_depth,
      amp = p.so_ripple * 0.14 * g,
      k = (Math.PI * 2) / p.so_wave,
      reach = 0.25 * L.H;
    const col = geo.attributes.color.array,
      lower = D.sheetVerts * 3,
      e0 = 0.12 * L.H,
      e1 = 0.4 * L.H;
    for (let v = 0, o = 0; v < D.sheetVerts; v++, o += 3) {
      const x = out[o],
        z = out[o + 2];
      let pull = 0,
        ripple = 0,
        floor = 0.02 * g;
      for (let n = 0; n < count; n++) {
        const dx = x - D.cx[n],
          dz = z - D.cz[n],
          d2 = dx * dx + dz * dz,
          w = L.width[n],
          clear = 1.3 * L.radius[n];
        pull += L.mass[n] / (1 + d2 / (w * w));
        if (d2 < clear * clear) floor = Math.max(floor, Math.sqrt(clear * clear - d2)); // a sheet drapes over a body, never through it
        if (n > 0 && amp > 0) {
          const d = Math.sqrt(d2);
          ripple += L.mass[n] * Math.sin(k * d - 4 * st.time) * Math.exp(-d / reach);
        }
      }
      const well = Math.tanh(pull);
      if (amp > 0) {
        // a two-armed spiral wave running outwards, turning with Jupiter (the heaviest thing in orbit)
        const r = Math.sqrt(x * x + z * z),
          e = Math.min(1, Math.max(0, (r - e0) / (e1 - e0)));
        ripple += e * e * (3 - 2 * e) * Math.sin(k * r + 2 * Math.atan2(z, x) - 2 * st.angle[5]);
      }
      const y = Math.max(g * (1 - depth * well) + amp * ripple, floor);
      out[o + 1] = y;
      out[lower + o] = x;
      out[lower + o + 1] = -y;
      out[lower + o + 2] = z;
      const bright = 0.3 + 0.7 * well; // the sheets brighten where space is most curved
      col[o] = col[o + 1] = col[o + 2] = col[lower + o] = col[lower + o + 1] = col[lower + o + 2] = bright;
    }

    // Bodies: turn each on its own axis, lean it over by its axial tilt, and set it on its orbit
    for (let n = 0; n < count; n++) {
      const B = D.bodies[n],
        r = L.radius[n],
        c = Math.cos(st.turn[n]),
        sn = Math.sin(st.turn[n]),
        ct = Math.cos(B.tilt),
        stl = Math.sin(B.tilt);
      for (let v = 0, o = B.offset * 3; v < B.local.length; v += 3, o += 3) {
        const lx = B.local[v],
          ly = B.local[v + 1],
          lz = B.local[v + 2],
          x1 = lx * c + lz * sn,
          z1 = -lx * sn + lz * c;
        out[o] = D.cx[n] + r * (x1 * ct - ly * stl);
        out[o + 1] = r * (x1 * stl + ly * ct);
        out[o + 2] = D.cz[n] + r * z1;
      }
    }
  },
  // where the planets are, for the JSON export
  capture() {
    return { time: SOLAR_STATE.time, angle: [...SOLAR_STATE.angle], turn: [...SOLAR_STATE.turn] };
  },
  restore(state) {
    Object.assign(SOLAR_STATE, { time: state.time, angle: [...state.angle], turn: [...state.turn] });
  },
  describe(p) {
    return `Solar System — sheets ${p.so_gap} apart, wells ${Math.round(p.so_depth * 100)}% deep`;
  },
};
