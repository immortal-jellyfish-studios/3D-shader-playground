/* The finish group every scene ends with. */
import { range, color, select } from '../../utils/schema.js';

export const STYLES = ['natural', 'toon', 'halftone', 'etch', 'hatch'];
export const finish = (o = {}) => [
  { section: 'finish' },
  select('style', 'render style', STYLES, 'natural', { help: 'final look; the drawn styles use ink, paper and style scale' }),
  range('styleScale', 'style scale', 0.4, 3, 0.01, 1, { uniform: 'u_styleScale' }),
  color('ink', 'ink', o.ink || '#14121a', { help: 'drawn styles only' }),
  color('paper', 'paper', o.paper || '#f3f1ec', { help: 'drawn styles only' }),
  range('exposure', 'exposure', 0.2, 3, 0.01, o.exposure || 1, { uniform: 'u_exposure' }),
  range('bloom', 'bloom', 0, 2, 0.01, o.bloom === undefined ? 0.6 : o.bloom, { uniform: 'u_bloom' }),
  range('vignette', 'vignette', 0, 1, 0.01, o.vignette === undefined ? 0.35 : o.vignette, { uniform: 'u_vignette' }),
  range('grain', 'film grain', 0, 1, 0.01, 0.15, { uniform: 'u_grain' }),
  range('aberration', 'lens fringe', 0, 3, 0.01, 0.5, { uniform: 'u_aberration' }),
];
