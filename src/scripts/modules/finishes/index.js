import { range, color } from '../../utils/schema.js';

/* The finish shelf: the last pass over the whole picture. All five share one GLSL pass (glsl/post.glsl.js);
   `style` picks the branch, the same numbering the scenes use. */
const exposure = range('exposure', 'exposure', 0.2, 3, 0.01, 1);
const grain = (def) => range('grain', 'film grain', 0, 1, 0.01, def);
const scale = (label, def) => range('styleScale', label, 0.4, 3, 0.01, def);
const ink = color('ink', 'ink', '#14121a');
const paper = color('paper', 'paper', '#f3f1ec');

const none = {
  id: 'none',
  label: 'No finish',
  phrase: 'with no finish',
  style: 0,
  about: 'The shader as it is.',
  schema: [],
};
const natural = {
  id: 'natural',
  label: 'Film',
  phrase: 'shot on film',
  style: 0,
  about: 'Glow around the highlights, a darkened edge, grain and a slight lens fringe.',
  schema: [
    exposure,
    range('bloom', 'bloom', 0, 2, 0.01, 0.6),
    range('vignette', 'vignette', 0, 1, 0.01, 0.35),
    grain(0.25),
    range('aberration', 'lens fringe', 0, 3, 0.01, 0.5),
  ],
};
const toon = {
  id: 'toon',
  label: 'Comic',
  phrase: 'inked as a comic',
  style: 1,
  about: 'Colours fall into soft-edged bands with an ink outline.',
  schema: [scale('band size', 1), ink, exposure, grain(0)],
};
const halftone = {
  id: 'halftone',
  label: 'Halftone',
  phrase: 'printed in halftone',
  style: 2,
  about: 'A grid of dots at 20 degrees whose size follows the brightness.',
  schema: [scale('dot size', 1), ink, paper, exposure, grain(0)],
};
const etch = {
  id: 'etch',
  label: 'Engraving',
  phrase: 'engraved on paper',
  style: 3,
  about: 'Fine parallel lines whose weight carries the tone.',
  schema: [scale('line spacing', 1), ink, paper, exposure, grain(0)],
};
const hatch = {
  id: 'hatch',
  label: 'Crosshatch',
  phrase: 'crosshatched on paper',
  style: 4,
  about: 'Layers of pen strokes, added as it gets darker.',
  schema: [scale('stroke spacing', 1), ink, paper, exposure, grain(0)],
};

export const FINISH_GROUPS = [{ id: 'finishes', label: 'Finishes', items: [none, natural, toon, halftone, etch, hatch] }];
