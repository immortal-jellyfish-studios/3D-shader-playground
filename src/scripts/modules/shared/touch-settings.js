/* Settings shared by everything that answers the cursor. */
import { range, color, toggle } from '../../utils/schema.js';

export const lampSchema = (k = 1, c = '#fff1dc') => [
  range('lampInt', 'cursor light', 0, 4, 0.01, k, { help: 'brightness of the lamp that follows the cursor' }),
  color('lampColor', 'cursor light colour', c),
];
export const touchSchema = (o = {}) => [
  range('touch', 'touch depth', 0, 2.5, 0.01, o.touch || 1, { help: 'how far the cursor pushes in / the surface reaches out to it' }),
  range('touchSize', 'touch size', 0.15, 1.1, 0.01, o.size || 0.42),
  range('pull', 'smear + lean', 0, 3, 0.01, 1, { help: 'surface dragged along by fast cursor strokes' }),
  range('ripple', 'ripples', 0, 3, 0.01, 1, { help: 'waves from clicks and fast strokes' }),
  range('viscosity', 'viscosity', 0, 1, 0.01, o.visc === undefined ? 0.55 : o.visc, { help: '0 = water, 1 = cold honey' }),
];
export const parallaxSchema = (reach, ease = 0.05) => [
  toggle('parallax', 'camera parallax', true),
  range('parallaxInt', 'parallax reach', 0, 10, 0.05, reach, { help: 'world units the camera moves when the cursor is at the edge' }),
  range('parallaxEase', 'parallax ease', 0.005, 0.3, 0.001, ease, { help: 'fraction of the gap closed per 1/60 s' }),
];
