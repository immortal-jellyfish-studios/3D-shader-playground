import * as THREE from 'three';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export const MODEL_TYPES = ['stl', 'obj', 'glb', 'gltf'];
export const extensionOf = (name) => name.split('.').pop().toLowerCase();

/* Every mesh of a loaded file, moved to where the file places it and joined into one geometry.
   Normals and texture coordinates come along when every part has them. */
function joinMeshes(root) {
  root.updateMatrixWorld(true);
  const parts = [];
  root.traverse((child) => {
    if (!child.isMesh || !child.geometry || !child.geometry.attributes.position) return;
    let g = child.geometry.clone();
    g.applyMatrix4(child.matrixWorld);
    if (g.index) g = g.toNonIndexed();
    parts.push(g);
  });
  if (!parts.length) return null;
  const out = new THREE.BufferGeometry();
  [
    ['position', 3],
    ['normal', 3],
    ['uv', 2],
  ].forEach(([name, size]) => {
    if (!parts.every((g) => g.attributes[name])) return;
    const total = parts.reduce((n, g) => n + g.attributes[name].count * size, 0);
    const all = new Float32Array(total);
    let o = 0;
    parts.forEach((g) => {
      const a = g.attributes[name];
      for (let i = 0; i < a.count; i++) {
        all[o++] = a.getX(i);
        all[o++] = a.getY(i);
        if (size === 3) all[o++] = a.getZ(i);
      }
    });
    out.setAttribute(name, new THREE.BufferAttribute(all, size));
  });
  return out;
}

/* Read a model from its bytes. Returns { name, buffer, geometry } with the geometry centred on the origin
   at its own size, or throws an Error whose message can be shown as it is. */
export async function readModel(name, buffer) {
  const ext = extensionOf(name);
  if (!MODEL_TYPES.includes(ext)) throw new Error(`.${ext} files cannot be read here. Use STL, OBJ, GLB or GLTF.`);
  let geometry;
  try {
    if (ext === 'stl') geometry = new STLLoader().parse(buffer);
    else if (ext === 'obj') geometry = joinMeshes(new OBJLoader().parse(new TextDecoder().decode(buffer)));
    else {
      const gltf = await new Promise((resolve, reject) => new GLTFLoader().parse(buffer, '', resolve, reject));
      geometry = joinMeshes(gltf.scene);
    }
  } catch (err) {
    console.error(err);
    const hint = ext === 'gltf' ? ' A .gltf that points to separate files has to be saved as a single .glb.' : '';
    throw new Error(`${name} could not be read. The file may be damaged or in another format.${hint}`);
  }
  if (!geometry || !geometry.attributes.position || geometry.attributes.position.count === 0) throw new Error(`${name} has no mesh in it.`);
  geometry.computeBoundingBox();
  const c = geometry.boundingBox.getCenter(new THREE.Vector3());
  geometry.translate(-c.x, -c.y, -c.z);
  geometry.computeBoundingBox();
  if (!geometry.attributes.normal) geometry.computeVertexNormals();
  return { name, buffer, geometry };
}
