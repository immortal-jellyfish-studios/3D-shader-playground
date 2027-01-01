import { range, color, toggle, select } from '../../utils/schema.js';

/* Settings that belong to the stage itself, whatever is on it. */
export const MOTION_SCHEMA = [
  toggle('spinning', 'spin and bob', true),
  range('rotX', 'spin X', -2, 2, 0.01, 0, { help: 'radians per second' }),
  range('rotY', 'spin Y', -2, 2, 0.01, 0.2, { help: 'radians per second' }),
  range('rotZ', 'spin Z', -2, 2, 0.01, 0, { help: 'radians per second' }),
  range('bobAmt', 'bob amount', 0, 2, 0.01, 0),
  range('bobSpd', 'bob speed', 0, 4, 0.01, 0.4),
  range('meshX', 'move X', -20, 20, 0.1, 0),
  range('meshY', 'move Y', -20, 20, 0.1, 0),
  range('meshZ', 'move Z', -20, 20, 0.1, 0),
];

export const BACKDROP_SCHEMA = [
  select('backdrop', 'backdrop', [['plain', 'Plain colour'], ['halo', 'Halo'], ['liquid', 'Liquid']], 'plain'),
  color('bgColour', 'background', '#101114'),
  color('haloColour', 'halo', '#8a6a3a', { when: (p) => p.backdrop === 'halo' }),
  range('haloAmt', 'halo strength', 0, 3, 0.01, 1, { when: (p) => p.backdrop === 'halo' }),
  range('flow', 'flow', 0, 5, 0.01, 1, { when: (p) => p.backdrop === 'liquid' }),
  ...['deep|#050b18', 'mid|#123a5a', 'light|#7fd4ff', 'highlight|#bfeaff', 'shadow|#02121f'].map((s, i) => {
    const [label, hex] = s.split('|');
    return color('liquid' + ['Deep', 'Mid', 'Light', 'Hi', 'Low'][i], label, hex, { when: (p) => p.backdrop === 'liquid' });
  }),
  select('quality', 'resolution', [['auto', 'Automatic'], [1, 'Full'], [0.75, 'Three quarters'], [0.5, 'Half']], 'auto', {
    help: 'Automatic lowers the resolution when the graphics card cannot keep up',
  }),
];

export const CAMERA_SCHEMA = [
  range('camX', 'camera X', -20, 20, 0.1, 0),
  range('camY', 'camera Y', -20, 20, 0.1, 2),
  range('camZ', 'camera Z', -20, 20, 0.1, 10),
  range('tarX', 'target X', -20, 20, 0.1, 0),
  range('tarY', 'target Y', -20, 20, 0.1, -0.5),
  range('tarZ', 'target Z', -20, 20, 0.1, 0),
  range('fov', 'field of view', 15, 100, 1, 45),
];
