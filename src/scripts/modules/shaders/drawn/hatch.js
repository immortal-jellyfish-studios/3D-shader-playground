import * as THREE from 'three';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { SK_GLSL, REVEAL_GLSL } from '../../glsl/scribble.glsl.js';
import { SHEET_VS, SHEET_FS } from '../../glsl/hatch.glsl.js';
import { paperTexture } from '../../stage/paper.js';
import { smooth } from '../../../utils/math.js';
import { PENS, EASINGS, hatchSchema } from './hatch-settings.js';
import { STROKE_LAYERS, smoothCopy, hardEdges, strokes } from './hatch-strokes.js';

const RAD = Math.PI / 180;

const HATCH = `
uniform vec3 uInk, uPaper, uLight;
uniform float uDensity, uPressure, uLoops, uWidth, uTooth, uAngle, uSeed;
${SK_GLSL}${REVEAL_GLSL}
float faceHatch(vec2 p, float dark, float seed) {
  float angle = uAngle + (sk_hash(vec2(seed, 7.0)) - 0.5) * 0.9;
  return sk_hatch(p, dark, uDensity, angle, uLoops, uWidth * u_dpr, uPressure, seed);
}
void main() {
  vec3 view = sp_viewNormal(), n = sp_objectNormal(view), at = sp_objectPoint(view);
  vec3 tw = pow(abs(n), vec3(8.0)); tw /= dot(tw, vec3(1.0));     // strokes are laid on from three sides
  float dark = clamp(1.0 - max(dot(sp_worldNormal(view), uLight), 0.0) * 1.05 + 0.08, 0.0, 1.0);
  float ink = tw.x * faceHatch(at.zy, dark, uSeed)
            + tw.y * faceHatch(at.xz, dark, uSeed + 7.0)
            + tw.z * faceHatch(at.xy, dark, uSeed + 13.0);
  ink *= sk_tooth(gl_FragCoord.xy, u_dpr, uTooth);
  vec2 reveal = sk_reveal(v_world);
  ink *= reveal.x * reveal.y;
  sp_out(LinearTosRGB(vec4(uPaper * v_tint * mix(vec3(1.0), uInk, clamp(ink, 0.0, 1.0)), 1.0)).rgb, view);
}`;

/* Outline hull: the back faces, pushed outwards on the screen. */
const HULL_PUSH = `
  vec2 way = normalize((projectionMatrix * vec4(v_normal, 0.)).xy + 1e-6);
  float press = .75 + .25 * sin(dot(position, vec3(13.1, 17.7, 11.3)));     // uneven pen pressure
  gl_Position.xy += way * uHullWidth * u_dpr * press / u_resolution * 2. * gl_Position.w;`;

const SHADOW_INK = `float shade = 1.0 - getShadowMask();
  float ink = sk_scribble(vWorld.xz, -0.26, 0.6 / uShDensity, 0.55, uShLoops, uShWidth * u_dpr, uShSeed);
  ink *= sk_tooth(gl_FragCoord.xy, u_dpr, 0.25);
  vec2 reveal = sk_reveal(vWorld);
  ink *= mix(1.0, reveal.x * reveal.y, uRevealShadow);
  gl_FragColor = vec4(color, opacity * ink * shade);`;

function create(stage, first) {
  let p = first;
  let waiting = null; // settings of the next pen, while the ink of this one washes out
  const wash = { t: 1, washed: false, duration: 2, then: null }; // t: 0 bare paper .. 1 fully inked

  const R = {
    uReveal: { value: 1 }, uRevealScale: { value: 1 }, uRevealEdge: { value: 0 }, uRevealSweep: { value: 0 }, uRevealWet: { value: 0 },
    uRevealShadow: { value: 1 }, uRevealPaper: { value: 1 },
  };
  const U = {
    uInk: { value: new THREE.Color() }, uPaper: { value: new THREE.Color() }, uLight: { value: new THREE.Vector3() }, uDensity: { value: 0 },
    uPressure: { value: 0 }, uLoops: { value: 0 }, uWidth: { value: 0 }, uTooth: { value: 0 }, uAngle: { value: 0 }, uSeed: { value: 1 },
  };
  const surface = stage.surface({ uniforms: { ...U, ...R }, fragment: HATCH, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const hullU = { uHullInk: { value: new THREE.Color() }, uHullWidth: { value: 1 }, uHullOpacity: { value: 1 } };
  const hull = stage.surface({
    uniforms: hullU,
    pars: 'uniform float uHullWidth;',
    after: HULL_PUSH,
    fragment: 'uniform vec3 uHullInk; uniform float uHullOpacity;\nvoid main(){ gl_FragColor = vec4(uHullInk, uHullOpacity); }',
    side: THREE.BackSide,
    transparent: true,
    polygonOffset: true, // behind the surface where the two meet, so sheets seen from behind keep their hatching
    polygonOffsetFactor: 3,
    polygonOffsetUnits: 12,
  });
  const depth = stage.surface({ fragment: '#include <packing>\nvoid main(){\n#ifdef SP_POINTS\n  sp_viewNormal();\n#endif\n  gl_FragColor = packDepthToRGBA(gl_FragCoord.z); }' });
  const pens = STROKE_LAYERS.map(() => new LineMaterial({ transparent: true }));
  const outline = new THREE.Group();
  let edges = [];
  let hullCopy = null;

  /* ground: the paper sheet and the hatched shadow on it */
  const paper = paperTexture(stage.renderer.capabilities.getMaxAnisotropy());
  const sheetU = {
    uMap: { value: paper.texture }, uTint: { value: new THREE.Color() }, uStrength: { value: 1 }, uContrast: { value: 1 }, uRepeat: { value: 1 },
    uRotation: { value: 0 }, uFade: { value: 0 }, uWhite: { value: paper.white }, uAspect: { value: 1 }, ...R,
  };
  const sheet = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: sheetU, vertexShader: SHEET_VS, fragmentShader: SHEET_FS }),
  );
  sheet.renderOrder = -1;
  const shadowU = { uShDensity: { value: 0 }, uShLoops: { value: 0 }, uShWidth: { value: 0 }, uShSeed: { value: 0 }, u_dpr: stage.U.u_dpr };
  const shadowMaterial = new THREE.ShadowMaterial({ transparent: true });
  shadowMaterial.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, R, shadowU);
    shader.vertexShader =
      'varying vec3 vWorld;\n' +
      shader.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader =
      'varying vec3 vWorld;\nuniform float uShDensity, uShLoops, uShWidth, uShSeed, u_dpr;\n' +
      SK_GLSL +
      REVEAL_GLSL +
      shader.fragmentShader.replace('gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );', SHADOW_INK);
  };
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), shadowMaterial);
  shadow.position.y = 0.01;
  shadow.receiveShadow = true;
  sheet.rotation.x = shadow.rotation.x = -Math.PI / 2;
  const ground = new THREE.Group().add(sheet, shadow);
  const light = new THREE.DirectionalLight(0xffffff, 1);
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 2048);
  Object.assign(light.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 });
  stage.scene.add(ground, light, light.target);

  function drawStrokes() {
    const lines = outline.children.filter((c) => c.isLineSegments2);
    const layers = edges.length ? strokes(edges, stage.geometry.boundingSphere, p.jitter, p.seed) : [];
    lines.forEach((line, i) => {
      line.geometry.dispose();
      line.geometry = new LineSegmentsGeometry();
      line.visible = !!layers[i];
      if (layers[i]) line.geometry.setPositions(layers[i]);
    });
  }
  function fadeLines() {
    const k = p.effectLines ? smooth(0, 0.5, R.uReveal.value) : 1;
    hullU.uHullOpacity.value = p.outlineOpacity * k;
    pens.forEach((m, i) => (m.opacity = p.outlineOpacity * STROKE_LAYERS[i].opacity * k));
    outline.visible = p.outline && k > 0.001;
  }
  function apply(key) {
    U.uInk.value.set(p.ink).convertSRGBToLinear();
    U.uPaper.value.set(p.paper).convertSRGBToLinear();
    ['Density', 'Pressure', 'Loops', 'Width', 'Tooth', 'Seed'].forEach((k) => (U['u' + k].value = p[k.toLowerCase()]));
    U.uAngle.value = p.angle * RAD;
    U.uLight.value.set(Math.cos(p.lightAngle * RAD) * 0.85, p.lightHeight, Math.sin(p.lightAngle * RAD) * 0.85).normalize();
    ['Scale', 'Edge', 'Sweep', 'Wet', 'Shadow', 'Paper'].forEach((k) => (R['uReveal' + k].value = +p['effect' + k]));
    R.uReveal.value = EASINGS[p.effectEasing](wash.t);
    hullU.uHullInk.value.set(p.ink);
    hullU.uHullWidth.value = p.outlineWidth;
    pens.forEach((m, i) => {
      m.color.set(p.ink);
      m.linewidth = p.outlineWidth * STROKE_LAYERS[i].width;
    });
    shadowMaterial.color.set(p.shadowInk);
    shadowMaterial.opacity = p.shadowOpacity;
    shadow.visible = p.shadow;
    shadowU.uShDensity.value = p.shadowDensity;
    shadowU.uShLoops.value = p.shadowLoops;
    shadowU.uShWidth.value = p.shadowWidth;
    shadowU.uShSeed.value = p.seed;
    sheetU.uTint.value.set(p.sheetTint).convertSRGBToLinear();
    sheetU.uStrength.value = p.sheetStrength;
    sheetU.uContrast.value = p.sheetContrast;
    sheetU.uRepeat.value = p.sheetRepeat;
    sheetU.uRotation.value = p.sheetRotation * RAD;
    sheetU.uFade.value = p.sheetFade;
    sheet.scale.setScalar(p.sheetSize);
    sheet.visible = p.sheet;
    fadeLines();
    if (key === 'jitter' || key === 'seed') drawStrokes();
  }
  const clear = () => {
    stage.rig.remove(outline);
    outline.children.filter((c) => c.isLineSegments2).forEach((line) => line.geometry.dispose());
    outline.clear();
    if (hullCopy) hullCopy.dispose();
    hullCopy = null;
  };
  const takeNextPen = () => {
    p = waiting;
    waiting = null;
    apply('seed');
  };
  function settle() {
    R.uReveal.value = EASINGS[p.effectEasing](wash.t);
    fadeLines();
  }

  return {
    output: 'display',
    layers: [surface],
    background: () => p.paper,
    set(params, key) {
      if (waiting) return; // applied together when the next pen starts drawing
      p = params;
      apply(key);
    },
    resize: (w, h) => pens.forEach((m) => m.resolution.set(w, h)),
    meshes([mesh]) {
      clear();
      mesh.castShadow = true;
      mesh.customDepthMaterial = depth;
      if (mesh.isPoints) return;
      const { body, model } = stage.layers;
      const moves = body.instance.define || model.entry.tick; // strokes cannot follow a surface that bends
      if (!moves && !stage.geometry.index) hullCopy = smoothCopy(stage.geometry);
      hull.side = stage.U.u_outward.value > 0 ? THREE.BackSide : THREE.FrontSide;
      const shell = new THREE.Mesh(hullCopy || stage.geometry, hull);
      shell.frustumCulled = false;
      outline.add(shell);
      edges = moves ? [] : hardEdges(stage.geometry);
      pens.forEach((m) => {
        m.resolution.set(stage.holder.clientWidth, stage.holder.clientHeight);
        const line = new LineSegments2(new LineSegmentsGeometry(), m);
        line.frustumCulled = false;
        outline.add(line);
      });
      drawStrokes();
      stage.rig.add(outline);
    },
    clear,
    tick(dt) {
      const base = stage.rig.position;
      ground.position.set(base.x, stage.lowest() - p.groundGap, base.z);
      light.target.position.copy(base);
      light.position.copy(base).addScaledVector(U.uLight.value, 8);
      const goal = wash.washed ? 0 : 1;
      if (wash.t === goal) return;
      const step = Math.min(dt, 1 / 30) / Math.max(wash.duration, 1e-3);
      wash.t = goal > wash.t ? Math.min(wash.t + step, 1) : Math.max(wash.t - step, 0);
      settle();
      if (wash.t === goal && wash.then) {
        const next = wash.then;
        wash.then = null;
        next();
      }
    },
    /* Another pen: the ink washes out, the pen changes, and the drawing comes back. */
    become(entry, params) {
      waiting = params;
      if (wash.washed || !p.toolSwitchDuration) return takeNextPen();
      wash.duration = p.toolSwitchDuration / 2;
      wash.washed = true;
      wash.then = () => {
        takeNextPen();
        wash.washed = false;
        wash.then = () => (wash.duration = p.effectDuration);
      };
    },
    get washed() {
      return wash.washed && !waiting; // a pen change is not a wash
    },
    washOut(on) {
      if (waiting) takeNextPen();
      wash.duration = p.effectDuration;
      wash.washed = on;
      wash.then = null;
    },
    capture() {
      if (waiting) {
        takeNextPen();
        wash.washed = false;
      }
      return { inked: wash.t, washed: wash.washed };
    },
    restore(s) {
      Object.assign(wash, { t: s.inked, washed: s.washed, then: null, duration: p.effectDuration });
      settle();
    },
    passes: () => [
      ...(p.shadow ? [{ name: 'shadow map', material: depth, geometry: 'model, seen from the light', into: 'shadow map (2048 px)' }] : []),
      ...(p.sheet ? [{ name: 'paper sheet', material: sheet.material, geometry: 'plane under the model' }] : []),
      ...(p.shadow ? [{ name: 'hatched shadow', material: shadowMaterial, geometry: 'plane under the model' }] : []),
      { name: 'hatching', material: surface, geometry: 'model' },
      ...(p.outline && !stage.asPoints ? [{ name: 'outline', material: hull, geometry: 'model, back faces' }] : []),
      ...(p.outline && edges.length ? pens.map((material, i) => ({ name: 'edge strokes ' + (i + 1), material, geometry: 'wobbly strokes along the hard edges' })) : []),
    ],
    dispose() {
      clear();
      stage.scene.remove(ground, light, light.target);
      light.shadow.map?.dispose();
      [sheet.geometry, shadow.geometry, sheet.material, shadowMaterial, ...pens].forEach((x) => x.dispose());
    },
  };
}

const pen = (id, label, phrase, about) => ({
  id: 'hatch-' + id,
  family: 'hatch',
  label,
  phrase,
  about,
  schema: hatchSchema(id),
  presets: Object.entries(PENS[id].inks).map(([name, hex]) => ({ label: name[0].toUpperCase() + name.slice(1), swatch: [hex], values: { ink: hex, shadowInk: hex } })),
  actions: [
    { label: (instance) => (instance.washed ? 'Draw it back in' : 'Wash the ink out'), run: (stage, instance) => instance.washOut(!instance.washed) },
    { label: 'Redraw the strokes', run: (stage, instance, params) => stage.set('shader', 'seed', (params.seed % 100) + 1, 'action') },
  ],
  create,
});

export const hatchPens = [
  pen('ballpoint', 'Ballpoint', 'hatched in ballpoint', 'Loose, loopy ballpoint hatching on a creased sheet of paper, with a hatched shadow.'),
  pen('marker', 'Marker', 'hatched in marker', 'Broad, wet strokes with a heavy outline.'),
  pen('pencil', 'Pencil', 'hatched in pencil', 'Tight, straight hatching that catches the tooth of the paper.'),
  pen('thinpen', 'Thin pen', 'hatched in thin pen', 'Fine lines, close together.'),
];
