import * as THREE from 'three';
import { range, color } from '../../../utils/schema.js';
import { PENCIL_FS } from '../../glsl/pencil.glsl.js';
import { cloudTexture } from '../../stage/textures.js';

/* Pencil sketch: the lit model and its normals are drawn into two textures, and the lines are the edges
   found in both. Two entries share it: the wobble comes from a cloud texture or from grain. */
const LIT = `
uniform vec3 u_colour;
void main(){
  vec3 n = sp_viewNormal();
  gl_FragColor = vec4(u_colour * v_tint * (.75 + .7 * max(dot(sp_worldNormal(n), normalize(vec3(5., 10., 7.))), 0.)), .4 + .6 * n.z);
}`;

function sketch({ cloud, ...entry }) {
  const schema = [
    color('colour', 'colour', cloud ? '#fd5457' : '#e9c46a', { hue: true }),
    color('lineColour', 'line colour', '#090104'),
    range('edgeThreshold', 'edge threshold', 0.01, 1, 0.01, 0.1),
    range('lineThickness', 'line thickness', 0.5, 8, 0.1, 4.1),
    ...(cloud ? [] : [range('grain', 'grain', 0, 10, 0.1, 1.1)]),
  ];
  return {
    ...entry,
    schema,
    create(stage) {
      const colour = { value: new THREE.Color() };
      const lit = stage.surface({ uniforms: { u_colour: colour }, fragment: LIT });
      const picture = stage.createTarget({ depth: true, samples: 4 });
      const normals = stage.createTarget({ depth: true });
      const lines = stage.fullscreenMaterial(PENCIL_FS, {
        tDiffuse: { value: picture.texture }, uSurfaceBuffer: { value: normals.texture }, uCloudTexture: cloudTexture(),
        uResolution: { value: new THREE.Vector2(1, 1) }, uLineColor: { value: new THREE.Color() }, uUseCloudNoise: { value: cloud },
        uProceduralGrain: { value: 0 }, uEdgeThreshold: { value: 0 }, uLineThickness: { value: 0 },
      });
      const U = lines.uniforms;
      return {
        output: 'display',
        layers: [lit],
        set(p) {
          colour.value.set(p.colour);
          U.uLineColor.value.set(p.lineColour);
          U.uEdgeThreshold.value = p.edgeThreshold;
          U.uLineThickness.value = p.lineThickness;
          U.uProceduralGrain.value = p.grain || 0;
        },
        draw(target) {
          U.uResolution.value.set(stage.holder.clientWidth, stage.holder.clientHeight);
          stage.drawModel(stage.normalMaterial, normals, '#222222');
          stage.drawScene(picture);
          stage.blit(lines, target);
        },
        passes: () => [
          { name: 'normals', material: stage.normalMaterial, geometry: 'model', into: 'uSurfaceBuffer' },
          { name: 'lit model', material: lit, geometry: 'model', into: 'tDiffuse (4x MSAA)' },
          { name: 'pencil lines', material: lines, geometry: 'fullscreen quad', into: 'screen, or the finish' },
        ],
        dispose() {
          stage.dropTarget(picture);
          stage.dropTarget(normals);
          lines.dispose();
        },
      };
    },
  };
}

export const sketchCloud = sketch({
  id: 'sketch-cloud',
  label: 'Sketch, cloudy',
  phrase: 'sketched with a loose hand',
  about: 'Pencil edges over flat light, wobbling with a cloud texture.',
  cloud: true,
});
export const sketchGrain = sketch({
  id: 'sketch-grain',
  label: 'Sketch, grainy',
  phrase: 'sketched on rough paper',
  about: 'Pencil edges over flat light, broken up by grain.',
  cloud: false,
});
