/* The model shelf. To add a model: write a file like the ones beside this one, import it here
   and put it in a group. Its sliders, its place in the menu and its JSON export follow from the file. */

import sphere from './solids/sphere.js';
import icosa from './solids/icosa.js';
import octa from './solids/octa.js';
import cone from './solids/cone.js';
import torus from './solids/torus.js';
import blob from './solids/blob.js';
import torusknot from './curves/torusknot.js';
import lissajous from './curves/lissajous.js';
import rhodonea from './curves/rhodonea.js';
import droste from './curves/droste.js';
import parametric from './surfaces/parametric.js';
import supershape from './surfaces/supershape.js';
import hyperboloid from './surfaces/hyperboloid.js';
import enneper from './minimal/enneper.js';
import catenoid from './minimal/catenoid.js';
import gyroid from './minimal/gyroid.js';
import klein from './topology/klein.js';
import boy from './topology/boy.js';
import sierpinski from './fractals/sierpinski.js';
import menger from './fractals/menger.js';
import julia from './fractals/julia.js';
import mandelbulb from './fractals/mandelbulb.js';
import lorenz from './attractors/lorenz.js';
import aizawa from './attractors/aizawa.js';
import solar from './space/solar.js';
import planet from './space/planet.js';
import custom from './custom/custom.js';

export const MODEL_GROUPS = [
  { id: 'solids', label: 'Solids', items: [sphere, icosa, octa, cone, torus, blob] },
  { id: 'curves', label: 'Curves & knots', items: [torusknot, lissajous, rhodonea, droste] },
  { id: 'surfaces', label: 'Surfaces', items: [parametric, supershape, hyperboloid] },
  { id: 'minimal', label: 'Minimal', items: [enneper, catenoid, gyroid] },
  { id: 'topology', label: 'Topology', items: [klein, boy] },
  { id: 'fractals', label: 'Fractals', items: [sierpinski, menger, julia, mandelbulb] },
  { id: 'attractors', label: 'Attractors', items: [lorenz, aizawa] },
  { id: 'space', label: 'Space', items: [solar, planet] },
  { id: 'custom', label: 'Your own', items: [custom] },
];
