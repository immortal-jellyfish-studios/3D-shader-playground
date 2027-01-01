import { range, color, toggle, select } from '../../../utils/schema.js';

/* Pens and their inks, from the original sketch material. Each pen is an entry of its own in the library. */
const INK_BLUE = '#101a91';
const PAPER_WHITE = '#f3f1ec';
const PEN_INKS = { blue: INK_BLUE, red: '#b0132b', green: '#0e6b3a', black: '#1c1c24', yellow: '#c99a00' };

export const PENS = {
  ballpoint: {
    ink: 'blue',
    inks: PEN_INKS,
    style: { width: 1, density: 22, loops: 0.55, tooth: 0.25, pressure: 0.7, outlineWidth: 1.7, outlineOpacity: 0.85, jitter: 0.018 },
  },
  marker: {
    ink: 'yellow',
    inks: { blue: '#1d4ed8', red: '#e0283a', green: '#16a34a', black: '#232326', yellow: '#e8b400' },
    style: { width: 2.6, density: 9, loops: 0.2, tooth: 0.06, pressure: 0.45, outlineWidth: 3.4, outlineOpacity: 0.8, jitter: 0.013 },
  },
  pencil: {
    ink: 'black',
    inks: { blue: '#35549e', red: '#b23a44', green: '#3f7a4a', black: '#2a2a2e', yellow: '#b8922a' },
    style: { width: 1.5, density: 27, loops: 0.08, tooth: 0.7, pressure: 0.56, outlineWidth: 1.5, outlineOpacity: 0.8, jitter: 0.023 },
  },
  thinpen: {
    ink: 'blue',
    inks: PEN_INKS,
    style: { width: 0.6, density: 26, loops: 0.45, tooth: 0.2, pressure: 0.65, outlineWidth: 0.99, outlineOpacity: 0.9, jitter: 0.012 },
  },
};

export const EASINGS = {
  'ease in-out': (e) => (e < 0.5 ? 4 * e * e * e : 1 - (-2 * e + 2) ** 3 / 2),
  'ease out': (e) => 1 - (1 - e) ** 3,
  linear: (e) => e,
};

/* The keys are those of the original tester. */
export function hatchSchema(pen) {
  const { style, inks, ink } = PENS[pen];
  return [
    color('ink', 'ink', inks[ink], { hue: true }),
    color('paper', 'paper', PAPER_WHITE),
    { section: 'Hatching' },
    range('density', 'density', 5, 40, 1, style.density),
    range('pressure', 'pressure', 0.1, 1.5, 0.01, style.pressure),
    range('loops', 'loops', 0, 1, 0.01, style.loops),
    range('width', 'stroke width', 0.3, 4, 0.1, style.width),
    range('tooth', 'paper tooth', 0, 1, 0.01, style.tooth),
    range('angle', 'hatch angle (°)', 0, 180, 1, 34),
    range('seed', 'seed', 1, 100, 1, 1, { integer: true, help: 'another number draws other strokes' }),
    { section: 'Outline' },
    toggle('outline', 'outline', true),
    range('outlineWidth', 'line width', 0.5, 5, 0.01, style.outlineWidth, { when: (p) => p.outline }),
    range('outlineOpacity', 'line opacity', 0, 1, 0.01, style.outlineOpacity, { when: (p) => p.outline }),
    range('jitter', 'jitter', 0, 0.06, 0.001, style.jitter, { when: (p) => p.outline }),
    { section: 'Light and shadow' },
    range('lightAngle', 'light angle (°)', 0, 360, 1, 138),
    range('lightHeight', 'light height', 0.2, 3, 0.05, 1),
    toggle('shadow', 'shadow', true),
    color('shadowInk', 'shadow ink', inks[ink], { when: (p) => p.shadow }),
    range('shadowDensity', 'shadow density', 5, 40, 1, 22, { when: (p) => p.shadow }),
    range('shadowLoops', 'shadow loops', 0, 1, 0.01, 0.33, { when: (p) => p.shadow }),
    range('shadowWidth', 'shadow stroke', 0.3, 4, 0.1, 0.9, { when: (p) => p.shadow }),
    range('shadowOpacity', 'shadow opacity', 0, 1, 0.01, 0.7, { when: (p) => p.shadow }),
    range('groundGap', 'gap to the ground', 0, 3, 0.01, 0.05),
    { section: 'Paper sheet' },
    toggle('sheet', 'paper sheet', true),
    color('sheetTint', 'tint', PAPER_WHITE, { when: (p) => p.sheet }),
    range('sheetStrength', 'texture', 0, 1, 0.01, 1, { when: (p) => p.sheet }),
    range('sheetContrast', 'creases', 0, 4, 0.05, 1, { when: (p) => p.sheet }),
    range('sheetRepeat', 'tiling', 0.25, 6, 0.05, 1, { when: (p) => p.sheet }),
    range('sheetRotation', 'rotation (°)', 0, 360, 1, 0, { when: (p) => p.sheet }),
    range('sheetSize', 'size', 4, 40, 0.5, 12, { when: (p) => p.sheet }),
    range('sheetFade', 'edge fade', 0, 1, 0.01, 0.35, { when: (p) => p.sheet }),
    { section: 'Wash' },
    range('effectDuration', 'duration (s)', 0.2, 10, 0.1, 2),
    select('effectEasing', 'easing', Object.keys(EASINGS), 'ease in-out'),
    range('effectSweep', 'blotches to rise', 0, 1, 0.01, 0.35),
    range('effectScale', 'pattern scale', 0.2, 5, 0.05, 1.2),
    range('effectEdge', 'edge softness', 0.01, 0.6, 0.01, 0.15),
    range('effectWet', 'wet edge', 0, 2, 0.05, 0.6),
    toggle('effectShadow', 'wash the shadow', true),
    toggle('effectPaper', 'wash the paper', true),
    toggle('effectLines', 'wash the lines', true),
    range('toolSwitchDuration', 'pen change (s)', 0, 3, 0.05, 0.8),
  ];
}
