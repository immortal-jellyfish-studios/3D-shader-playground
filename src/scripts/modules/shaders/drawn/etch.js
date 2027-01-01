import * as THREE from 'three';
import { range, color, toggle } from '../../../utils/schema.js';
import { ETCH_FS } from '../../glsl/etch.glsl.js';
import { cloudTexture } from '../../stage/textures.js';

/* Only the edges are drawn. Cloud noise fuzzes them, grain breaks them up, each with its own switch.
   The keys and defaults are those of the starving-noble-etch-hero preset. */
const schema = [
  color('texTint', 'line colour', '#707070', { hue: true }),
  color('bgColour', 'background', '#000000'),
  range('texEdge', 'edge threshold', 0.01, 1, 0.01, 0.67),
  range('texThickness', 'line thickness', 0.5, 8, 0.1, 0.5),
  range('texFill', 'fill', 0, 1, 0.01, 0, { help: 'lets the surface show through' }),
  { section: 'Cloud noise' },
  toggle('cloudOn', 'cloud noise', true),
  range('texFuzz', 'fuzz', 0, 4, 0.02, 0.86, { when: (p) => p.cloudOn }),
  range('texScale', 'noise scale', 0.5, 20, 0.1, 8.4, { when: (p) => p.cloudOn }),
  range('texFlow', 'drift', 0, 1.5, 0.01, 0.31, { when: (p) => p.cloudOn }),
  { section: 'Grain' },
  toggle('grainOn', 'grain', true),
  range('texGrain', 'grain amount', 0, 10, 0.05, 0.15, { when: (p) => p.grainOn }),
];

export default {
  id: 'etch',
  label: 'Etch',
  phrase: 'etched',
  about: 'Nothing but edges, fuzzed by drifting cloud and broken up by grain. The cursor starts out driving both.',
  schema,
  bindings: () => ({
    rest: false,
    ease: { x: 0.27, y: 0.27 },
    slots: {
      cursorX: { target: 'texGrain', lo: 0, hi: 0.1 },
      cursorX2: { target: 'posX', lo: 0.4, hi: 0.6 },
      cursorY: { target: 'texFuzz', lo: 0, hi: 0.25 },
      cursorY2: { target: 'posY', lo: 0.4, hi: 0.6 },
    },
  }),
  create(stage, live) {
    const normals = stage.createTarget({ depth: true, samples: 4 });
    const lines = stage.fullscreenMaterial(ETCH_FS, {
      tDiffuse: { value: normals.texture }, uNoiseTex: cloudTexture(), uResolution: stage.U.u_resolution,
      uLineColor: { value: new THREE.Color() }, uBgColor: { value: new THREE.Color() }, uEdgeThreshold: { value: 0 }, uLineThickness: { value: 0 },
      uFuzz: { value: 0 }, uNoiseScale: { value: 0 }, uNoiseScroll: { value: new THREE.Vector2() }, uGrain: { value: 0 }, uFill: { value: 0 },
      uCloudOn: { value: 1 }, uGrainOn: { value: 1 },
    });
    const U = lines.uniforms;
    let p = live;
    return {
      output: 'display',
      layers: [stage.normalMaterial],
      background: (params) => params.bgColour,
      set(params) {
        p = params;
        U.uLineColor.value.set(p.texTint);
        U.uBgColor.value.set(p.bgColour);
        U.uEdgeThreshold.value = p.texEdge;
        U.uLineThickness.value = p.texThickness;
        U.uFuzz.value = p.texFuzz;
        U.uNoiseScale.value = p.texScale;
        U.uGrain.value = p.texGrain;
        U.uFill.value = p.texFill;
        U.uCloudOn.value = +p.cloudOn;
        U.uGrainOn.value = +p.grainOn;
      },
      tick(dt) {
        U.uNoiseScroll.value.x += p.texFlow * dt * 0.6;
        U.uNoiseScroll.value.y += p.texFlow * dt;
      },
      draw(target) {
        stage.drawModel(stage.normalMaterial, normals, '#000000');
        stage.blit(lines, target);
      },
      capture: () => ({ scroll: U.uNoiseScroll.value.toArray() }),
      restore: (s) => U.uNoiseScroll.value.fromArray(s.scroll),
      passes: () => [
        { name: 'normals', material: stage.normalMaterial, geometry: 'model', into: 'tDiffuse (4x MSAA)' },
        { name: 'etched lines', material: lines, geometry: 'fullscreen quad', into: 'screen, or the finish' },
      ],
      dispose() {
        stage.dropTarget(normals);
        lines.dispose();
      },
    };
  },
};
