// ── The Sun and planets ─────────────────────────────────────────────────────────────────────────────────
// km: equatorial radius.  au: mean distance from the Sun.  tilt: axial tilt in degrees (over 90 spins backwards).
// flat: how much shorter the polar radius is than the equatorial.  day: one rotation, in hours.
// rings: bands, in planet radii from the centre.
export const BODIES = [
  { name: 'Sun', km: 695700, au: 0, tilt: 7.25, flat: 0, day: 609.1, colour: '#ffb648' },
  { name: 'Mercury', km: 2440, au: 0.387, tilt: 0.03, flat: 0, day: 1407.6, colour: '#a9a39a' },
  { name: 'Venus', km: 6052, au: 0.723, tilt: 177.36, flat: 0, day: 5832.5, colour: '#e3c58b' },
  { name: 'Earth', km: 6378, au: 1, tilt: 23.44, flat: 0.00335, day: 23.93, colour: '#5b9bd5' },
  { name: 'Mars', km: 3396, au: 1.524, tilt: 25.19, flat: 0.00589, day: 24.62, colour: '#d9603b' },
  { name: 'Jupiter', km: 71492, au: 5.203, tilt: 3.13, flat: 0.06487, day: 9.93, colour: '#d8a878' },
  {
    name: 'Saturn',
    km: 60268,
    au: 9.537,
    tilt: 26.73,
    flat: 0.09796,
    day: 10.66,
    colour: '#e6cf9a',
    rings: [
      [1.24, 1.53],
      [1.53, 1.95],
      [2.02, 2.27],
    ],
  },
  { name: 'Uranus', km: 25559, au: 19.19, tilt: 97.77, flat: 0.02293, day: 17.24, colour: '#9fe0e0', rings: [[1.95, 2.0]] },
  { name: 'Neptune', km: 24764, au: 30.07, tilt: 28.32, flat: 0.01708, day: 16.11, colour: '#5577e0' },
];

// One body as a globe of radius 1: flattened at the poles by its real amount, axis along +Y, rings in its equator.
export function globeParts(body, segW, segH, ringSegs) {
  const local = [],
    indices = [],
    squash = 1 - body.flat;
  for (let j = 0; j <= segH; j++) {
    const v = (j / segH) * Math.PI;
    for (let i = 0; i <= segW; i++) {
      const u = (i / segW) * Math.PI * 2;
      local.push(Math.sin(v) * Math.cos(u), Math.cos(v) * squash, Math.sin(v) * Math.sin(u));
    }
  }
  for (let j = 0; j < segH; j++)
    for (let i = 0; i < segW; i++) {
      const a = j * (segW + 1) + i;
      indices.push(a, a + 1, a + segW + 1, a + 1, a + segW + 2, a + segW + 1);
    }
  (body.rings || []).forEach(([r0, r1]) => {
    const base = local.length / 3;
    for (let i = 0; i <= ringSegs; i++) {
      const u = (i / ringSegs) * Math.PI * 2,
        c = Math.cos(u),
        sn = Math.sin(u);
      local.push(r0 * c, 0, r0 * sn, r1 * c, 0, r1 * sn);
    }
    for (let i = 0; i < ringSegs; i++) {
      const a = base + i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  });
  return { local: new Float32Array(local), indices };
}

// Where everything in the solar system scene goes, from its sliders. Real sizes and distances cannot share a
// screen (the Sun is 109 Earths wide and Neptune is 30 times further out than Earth), so sizes are compressed
// and orbits start evenly spaced; "true distances" slides them towards their real proportions.
export function solarLayout(p) {
  const H = p.so_size,
    sunR = 0.075 * H,
    rIn = 0.165 * H,
    rOut = 0.92 * H,
    k = 0.016 * H * p.so_psize;
  const radius = BODIES.map((b, n) => (n === 0 ? sunR : k * Math.pow(b.km / 6378, 0.35)));
  const orbit = BODIES.map((b, n) => {
    if (n === 0) return 0;
    const even = rIn + ((rOut - rIn) * (n - 1)) / 7,
      real = Math.max((rOut * b.au) / 30.07, sunR * 1.25 + radius[n]);
    return even + (real - even) * p.so_true;
  });
  // Kepler's third law on the orbits as drawn: T² ∝ a³. Earth goes round in 12 seconds at speed 1.
  const omega = orbit.map((a, n) => (n === 0 ? 0 : ((Math.PI * 2) / 12) * Math.pow(orbit[3] / a, 1.5)));
  const spin = BODIES.map((b) => 1.2 * Math.pow(24 / b.day, 0.2));
  // How hard each body pulls on the sheets, and how wide its well is
  const mass = radius.map((r, n) => (n === 0 ? 1.8 : 0.15 + 0.6 * Math.pow(Math.min(r / radius[5], 1.2), 1.5)));
  const width = radius.map((r, n) => (n === 0 ? 0.13 * H : 2.2 * r + 0.02 * H));
  return { H, radius, orbit, omega, spin, mass, width };
}

// Where each planet is on its orbit and how far each body has turned. Kept outside the geometry so the
// planets carry on from where they are when a slider rebuilds the mesh.
export const SOLAR_STATE = { time: 0, angle: BODIES.map((b, n) => n * 2.39996), turn: BODIES.map(() => 0) };
