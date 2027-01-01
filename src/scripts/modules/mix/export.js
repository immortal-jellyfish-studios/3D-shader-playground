import { LAYERS, entryOf } from '../library.js';
import { getCustomModel } from '../models/custom/custom.js';
import { STATE_LAYOUT } from '../scenes/state-layout.js';
import { toBase64 } from '../../utils/bytes.js';
import { FORMAT, VERSION, STAGE_SCHEMAS, equationOf, inWords, writeBindings } from './mix.js';
import { describeControls, describePass } from './describe.js';

const THREE_URL = 'https://unpkg.com/three@0.128.0/build/three.min.js';

const NOTES = [
  'Colours in params are sRGB hex. Colour uniforms hold linear RGB in passes that work in linear light (honey, soap film, contour metal, clay and all scenes) and sRGB in the others.',
  'The alpha of a solid surface is not opacity: it stores how much the surface faces the camera, which the drawn finishes outline.',
  'The GLSL targets WebGL2 through THREE.ShaderMaterial (three.js r128), which supplies position, normal, uv, the matrices, cameraPosition, gl_FragColor and texture2D.',
];

function howToUse(kind) {
  return {
    openAgain: 'Open the playground and choose Open JSON. Everything comes back as it was at the moment of the export.',
    onYourOwnPage: [
      `Load three.js r128 (${THREE_URL}), then runtime/shader-playground.js from the playground${' '}(also in this file as runtime.source, if it was exported with the code).`,
      "Give an element a size and call ShaderPlayground.mount('#element', data) with this file's contents. It returns a handle with set(layer, key, value) and dispose().",
      'Edit any params before mounting; controls lists what each one is and can be. Delete state to start fresh instead of at the captured moment.',
    ],
    example: [
      '<!doctype html>', '<body style="margin:0">', '<div id="stage" style="width:100%;height:100vh"></div>', `<script src="${THREE_URL}"></script>`, '<script src="shader-playground.js"></script>',
      '<script type="module">', "  const data = await (await fetch('mix.json')).json();", "  ShaderPlayground.mount('#stage', data);", '</script>', '',
    ].join('\n'),
    portingToAnotherStack: 'passes holds the complete GLSL of every pass in drawing order, with uniform types and live values.' + (kind === 'mix' ? '' : ' Springs and bubble motion are JavaScript: see src/scripts/modules/scenes.'),
    notes: NOTES,
    ...(kind === 'scene' ? { stateLayout: STATE_LAYOUT } : {}),
  };
}
const envelope = (view, name) => ({ format: FORMAT, version: VERSION, view, name, exportedAt: new Date().toISOString() });

/* The runtime is only fetched when the export is to carry it. */
async function runtimeSource() {
  const base = (import.meta.env && import.meta.env.BASE_URL) || './public/';
  const res = await fetch(new URL(base + 'runtime/shader-playground.js', document.baseURI));
  if (!res.ok) throw new Error('The code that runs the export could not be loaded (runtime/shader-playground.js).');
  return { global: 'ShaderPlayground', dependencies: [{ name: 'three', revision: '128', url: THREE_URL }], source: await res.text() };
}

/* A mix, exactly as it stands. */
export async function exportMix(stage, { withCode = false, withModel = true } = {}) {
  const state = stage.capture(); // first: it may finish a pen change
  const { mix } = stage;
  stage.readCamera();
  const file = mix.model.id === 'custom' ? getCustomModel() : null;
  const layers = {};
  const controls = {};
  LAYERS.forEach((kind) => {
    const { id, params } = mix[kind];
    const entry = entryOf(kind, id);
    layers[kind] = { id, label: entry.label, params: { ...params } };
    controls[kind] = describeControls(entry.schema);
  });
  const model = entryOf('model', mix.model.id);
  layers.model.description = model.describe(mix.model.params);
  if (model.equation) layers.model.equation = equationOf(mix.model);
  if (file) layers.model.file = { name: file.name, bytes: file.buffer.byteLength, ...(withModel ? { base64: toBase64(file.buffer) } : {}) };
  Object.entries(STAGE_SCHEMAS).forEach(([name, schema]) => (controls[name] = describeControls(schema)));
  stage.draw(); // so that every uniform holds what was last on the screen
  return {
    ...envelope('mix', inWords(mix)),
    ...layers,
    motion: { ...mix.motion },
    stage: { ...mix.stage },
    camera: { ...mix.camera },
    pose: [...mix.pose],
    cursor: writeBindings(mix.bindings),
    paused: stage.paused,
    state,
    viewport: { width: stage.holder.clientWidth, height: stage.holder.clientHeight, pixelRatio: stage.renderer.getPixelRatio() },
    stats: { ...stage.stats },
    controls,
    passes: stage.passes().map(describePass),
    howToUse: howToUse('mix'),
    ...(withCode ? { runtime: await runtimeSource() } : {}),
  };
}

/* One of the four finished scenes. */
export async function exportScene(fx, entry, { withCode = false } = {}) {
  return {
    ...envelope('scene', entry.label),
    scene: { id: entry.id, about: entry.about, interaction: fx.constructor.interaction, params: { ...fx.params } },
    state: fx.getState(),
    camera: { fov: fx.camera.fov, near: fx.camera.near, far: fx.camera.far, restPosition: fx.camHome.toArray(), lookAt: [0, 0, 0] },
    viewport: { width: fx.holder.clientWidth, height: fx.holder.clientHeight, pixelRatio: fx.renderer.getPixelRatio() },
    controls: { scene: describeControls(entry.schema) },
    passes: fx.passes.map(describePass),
    howToUse: howToUse('scene'),
    ...(withCode ? { runtime: await runtimeSource() } : {}),
  };
}

/* Indented like JSON.stringify, but short lists of plain values stay on one line. */
export const stringify = (data) =>
  JSON.stringify(data, null, 2).replace(/\[\n\s+(?:(?:-?[\d.e+-]+|"(?:[^"\\]|\\.)*"|null|true|false),?\n\s+)+\]/g, (m) => (m.length < 400 ? m.replace(/\n\s+/g, ' ') : m));

export const fileNameOf = (data) => {
  const parts = data.view === 'scene' ? ['scene', data.scene.id] : [data.model.id, data.shader.id, data.body.id === 'solid' ? '' : data.body.id, data.finish.id === 'none' ? '' : data.finish.id];
  return parts.filter(Boolean).join('-') + '.json';
};
