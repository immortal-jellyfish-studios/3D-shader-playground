import toon from './cursor-lit/toon.js';
import dots from './cursor-lit/dots.js';
import pencil from './cursor-lit/pencil.js';
import wave from './cursor-lit/wave.js';
import stripes from './cursor-lit/stripes.js';
import deform from './cursor-lit/deform.js';
import attraction from './cursor-lit/attraction.js';
import palette from './cursor-lit/palette.js';
import wire from './cursor-lit/wire.js';
import { sketchCloud, sketchGrain } from './drawn/sketch.js';
import etch from './drawn/etch.js';
import { hatchPens } from './drawn/hatch.js';
import honey from './studio-lit/honey.js';
import soap from './studio-lit/soap.js';
import metal from './studio-lit/metal.js';
import clay from './studio-lit/clay.js';

/* The shader shelf. To add one, write a file like toon.js and list it here. */
export const SHADER_GROUPS = [
  { id: 'cursor-lit', label: 'Lit by the cursor', items: [toon, dots, pencil, wave, stripes, deform, attraction, palette, wire] },
  { id: 'drawn', label: 'Drawn by hand', items: [...hatchPens, sketchCloud, sketchGrain, etch] },
  { id: 'studio-lit', label: 'Lit in the studio', items: [honey, soap, metal, clay] },
];
