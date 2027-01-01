import * as THREE from 'three';
import { range, toggle } from '../../../utils/schema.js';

/* The model brought in from a file. `loaded` holds it between visits to other models. */
let loaded = null;
const FIT = 3.6; // longest side, in stage units, when the model is fitted

export const setCustomModel = (model) => {
  loaded = model;
};
export const getCustomModel = () => loaded;

export default {
  id: 'custom',
  label: 'Uploaded model',
  menuLabel: 'Upload a model',
  about: 'STL, OBJ, GLB or GLTF. The file stays on this computer.',
  equation: '',
  schema: [toggle('cu_fit', 'fit to the stage', true, { detail: true }), range('cu_scale', 'scale', 0.01, 10, 0.01, 1, { detail: true })],
  build(p) {
    if (!loaded) return new THREE.BufferGeometry();
    const size = loaded.geometry.boundingBox.getSize(new THREE.Vector3());
    const longest = Math.max(size.x, size.y, size.z);
    const s = (p.cu_fit && longest > 0 ? FIT / longest : 1) * p.cu_scale;
    return loaded.geometry.clone().scale(s, s, s);
  },
  describe() {
    return loaded ? loaded.name : 'No model loaded yet';
  },
};
