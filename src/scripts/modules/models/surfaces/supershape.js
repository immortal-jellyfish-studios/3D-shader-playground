import { range } from '../../../utils/schema.js';
import { gridSurface } from '../geometry-helpers.js';

// ── Supershape: two Gielis superformulas, one round the equator and one pole to pole ──
export default {
  id: 'supershape',
  label: 'Supershape',
  equation: 'r(φ) = ( |cos(mφ⁄4)|ⁿ² + |sin(mφ⁄4)|ⁿ³ )^(−1⁄n₁)     p = r₁(θ) r₂(φ) · (cos θ cos φ, sin φ, sin θ cos φ)',
  schema: [
    range('ss_scale', 'size', 0.5, 3, 0.05, 1.9, { detail: true }),
    range('ss_m1', 'm₁ (around)', 0, 20, 1, 7),
    range('ss_n11', 'n₁ around', 0.1, 20, 0.1, 0.2),
    range('ss_n12', 'n₂ around', 0.1, 20, 0.1, 1.7),
    range('ss_n13', 'n₃ around', 0.1, 20, 0.1, 1.7),
    range('ss_m2', 'm₂ (up)', 0, 20, 1, 7),
    range('ss_n21', 'n₁ up', 0.1, 20, 0.1, 0.2),
    range('ss_n22', 'n₂ up', 0.1, 20, 0.1, 1.7),
    range('ss_n23', 'n₃ up', 0.1, 20, 0.1, 1.7),
    range('ss_su', 'u segs', 16, 200, 4, 120, { detail: true }),
    range('ss_sv', 'v segs', 8, 100, 2, 60, { detail: true }),
  ],
  build(p) {
    const sf = (ang, m, n1, n2, n3) =>
      Math.min(Math.pow(Math.pow(Math.abs(Math.cos((m * ang) / 4)), n2) + Math.pow(Math.abs(Math.sin((m * ang) / 4)), n3), -1 / n1), 50);
    const geo = gridSurface(Math.round(p.ss_su), Math.round(p.ss_sv), (u, v, t) => {
      const th = -Math.PI + u * Math.PI * 2,
        ph = -Math.PI / 2 + v * Math.PI;
      const r1 = sf(th, p.ss_m1, p.ss_n11, p.ss_n12, p.ss_n13),
        r2 = sf(ph, p.ss_m2, p.ss_n21, p.ss_n22, p.ss_n23);
      t.set(r1 * Math.cos(th) * r2 * Math.cos(ph), r2 * Math.sin(ph), r1 * Math.sin(th) * r2 * Math.cos(ph));
    });
    // The formula's radius swings from near 0 to very large as the exponents move, so fit the result to "size".
    const pos = geo.attributes.position.array;
    let far = 0;
    for (let i = 0; i < pos.length; i += 3) far = Math.max(far, pos[i] * pos[i] + pos[i + 1] * pos[i + 1] + pos[i + 2] * pos[i + 2]);
    const fit = far > 0 ? p.ss_scale / Math.sqrt(far) : 1;
    for (let i = 0; i < pos.length; i++) pos[i] *= fit;
    return geo;
  },
  describe(p) {
    return `Supershape — m:${p.ss_m1}/${p.ss_m2} n₁:${p.ss_n11}/${p.ss_n21}`;
  },
};
