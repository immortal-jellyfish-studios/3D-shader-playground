import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { surfaceVertex, surfaceFragment } from '../glsl/surface.glsl.js';
import { FULLSCREEN_VS } from '../glsl/fullscreen.glsl.js';
import { entryOf } from '../library.js';
import { Pointer } from '../scenes/pointer.js';
import { Emitter } from '../../utils/emitter.js';
import { V3, clamp, linear } from '../../utils/math.js';
import { closeSeams, faceted, thicknessOf } from '../../utils/geometry.js';
import { Backdrop } from './backdrop.js';
import { Bindings } from './bindings.js';
import { Lamp } from './lamp.js';
import { FinishPass } from './finish-pass.js';

const RAD = Math.PI / 180;
const AXES = { x: V3(1, 0, 0), y: V3(0, 1, 0), z: V3(0, 0, 1) };

/* The stage holds one mix: a model, wearing a shader, with a body, seen through a finish.
   Each of the four is a separate entry from the library and can be swapped while it runs.
   There is no interface code in here: the page drives it through use() and set(), and an exported
   JSON file drives it through load(). */
export class Stage extends Emitter {
  constructor(holder, { maxPixelRatio = 2 } = {}) {
    super();
    this.holder = holder;
    this.maxPixelRatio = maxPixelRatio;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, premultipliedAlpha: false, powerPreference: 'high-performance' });
    if (!this.renderer.capabilities.isWebGL2) throw new Error('The stage needs WebGL2, which this browser or graphics card did not provide.');
    this.renderer.autoClear = false;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.canvas = this.renderer.domElement;
    this.canvas.className = 'stage-canvas';
    holder.appendChild(this.canvas);
    this.hdr = this.renderer.extensions.has('EXT_color_buffer_float') ? THREE.HalfFloatType : THREE.UnsignedByteType;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 1000);
    this.rig = new THREE.Group(); // carries the model; shaders may add outlines and the like to it
    this.scene.add(this.rig);
    this.colour = new THREE.Color();

    /* shared by every surface on the stage */
    this.U = {
      u_time: { value: 0 }, u_dpr: { value: 1 }, u_opacity: { value: 1 }, u_display: { value: 1 },
      u_resolution: { value: new THREE.Vector2(1, 1) }, u_mouse: { value: new THREE.Vector2(0, 0) },
      u_modelRadius: { value: 1 }, u_thickness: { value: 1 }, u_outward: { value: 1 }, u_viewProj: { value: this.camera.projectionMatrix },
      u_light: { value: V3() }, u_lightCol: { value: V3(1, 1, 1) },
      u_envLow: { value: linear('#0c0b10') }, u_envHigh: { value: linear('#3a3d4c') },
      u_centre: { value: this.rig.position }, u_ballSize: { value: 0.25 },
    };
    this.surfaces = new Set();
    this.targets = [];
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.quadScene = new THREE.Scene().add(this.quad);
    this.quadCamera = new THREE.Camera();

    /* before OrbitControls, so a body that wants the drag (rubber skin) can claim it first */
    this.canvas.addEventListener('pointerdown', (e) => this.claimDrag(e), true);
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.pointer = new Pointer(this);
    this.raycaster = new THREE.Raycaster();

    this.time = 0;
    this.spin = V3();
    this.bobPhase = 0;
    this.sway = V3(); // a body may lean the model
    this.nudge = { rotX: 0, rotY: 0, posX: 0, posY: 0, posZ: 0 }; // what the cursor bindings move
    this.orient = new THREE.Quaternion();
    this.meshes = [];
    this.twins = []; // further copies of the model that a body put on the stage
    this.geometry = null;
    this.stats = { vertices: 0, triangles: 0 };
    this.layers = {};
    this.scaleDown = 1;
    this.slow = [];
    this.running = false;
    this.paused = false;

    this.backdrop = new Backdrop(this);
    this.lamp = new Lamp(this);
    this.bindings = new Bindings(this);
    this.finish = new FinishPass(this);
    this.loop = this.loop.bind(this);
    this.resizeWatch = new ResizeObserver(() => {
      this.resize();
      if (this.running && this.layers.finish) this.draw();
    });
    this.resizeWatch.observe(holder);
  }

  /* ---- the mix ---- */

  load(mix) {
    this.mix = mix;
    this.motion = mix.motion;
    this.setting = mix.stage;
    this.orient.fromArray(mix.pose);
    this.applyCamera();
    if (this.layers.shader) {
      this.dropShader(this.layers.shader.instance);
      this.layers.body.instance.dispose?.();
      this.layers = {};
    }
    ['model', 'body', 'shader', 'finish'].forEach((kind) => this.hold(kind, mix[kind].id, mix[kind].params));
    this.resize();
    this.rebuildModel();
    this.makeBody();
    this.makeShader();
    this.makeFinish();
    this.bindings.load(mix.bindings);
    this.emit('mix');
  }

  hold(kind, id, params) {
    const entry = entryOf(kind, id);
    if (!entry) throw new Error(`There is no ${kind} called "${id}".`);
    this.layers[kind] = { ...this.layers[kind], entry, params };
    this.mix[kind] = { id, params };
    return this.layers[kind];
  }

  /* Swap one layer for another entry of the library. */
  use(kind, id, params, bindings) {
    const before = this.layers[kind].entry;
    this.hold(kind, id, params);
    if (kind === 'model') {
      this.rebuildModel();
      this.frameIfNeeded();
    } else if (kind === 'body') {
      this.rebuildModel(); // jitterballs and planets move the vertices, so start from a fresh model
      this.makeBody();
      this.layers.shader.instance.set(this.layers.shader.params);
      this.buildMeshes();
    } else if (kind === 'shader') {
      const { instance, entry } = this.layers.shader;
      if (instance && instance.become && before.family && before.family === entry.family) instance.become(entry, params);
      else this.makeShader();
    } else this.makeFinish();
    if (bindings) this.mix.bindings = bindings;
    this.bindings.load(this.mix.bindings);
    this.emit('use', { kind, id });
  }

  /* Change one setting. `source` is 'panel' unless the cursor or a shader did it. */
  set(kind, key, value, source = 'panel') {
    if (kind === 'motion') this.motion[key] = value;
    else if (kind === 'stage') {
      this.setting[key] = value;
      if (key === 'quality') {
        this.scaleDown = 1;
        this.resize();
      }
    } else if (kind === 'camera') {
      this.mix.camera[key] = value;
      this.applyCamera();
    } else {
      const { params, instance } = this.layers[kind];
      params[key] = value;
      if (kind === 'model') this.scheduleRebuild();
      else if (instance && instance.set) instance.set(params, key);
      else if (kind === 'finish') this.finish.set(params);
    }
    this.emit('change', { kind, key, value, source });
  }

  makeBody() {
    const layer = this.layers.body;
    if (layer.instance && layer.instance.dispose) layer.instance.dispose();
    this.sway.set(0, 0, 0);
    this.holder.style.cursor = '';
    layer.instance = layer.entry.create(this, layer.params);
    if (layer.instance.set) layer.instance.set(layer.params);
    this.dressSurfaces();
  }
  makeShader() {
    const layer = this.layers.shader;
    if (layer.instance) this.dropShader(layer.instance);
    layer.instance = layer.entry.create(this, layer.params, layer.entry);
    layer.instance.set(layer.params);
    this.buildMeshes();
  }
  dropShader(instance) {
    this.clearMeshes();
    if (instance.dispose) instance.dispose();
    this.surfaces.forEach((m) => {
      if (m === this.normals) return;
      m.dispose();
      this.surfaces.delete(m);
    });
  }
  makeFinish() {
    const { entry, params } = this.layers.finish;
    this.finish.use(entry, params);
  }

  /* ---- the model ---- */

  scheduleRebuild() {
    clearTimeout(this.rebuildTimer);
    this.rebuildTimer = setTimeout(() => this.rebuildModel(), 60);
  }
  rebuildModel() {
    clearTimeout(this.rebuildTimer);
    const { entry, params } = this.layers.model;
    let geometry;
    try {
      geometry = entry.build(params);
      if (entry.flat && !this.layers.body?.entry.points) geometry = faceted(geometry);
      if (geometry.attributes.position && geometry.attributes.position.count && !geometry.attributes.normal) geometry.computeVertexNormals();
      this.problem = null;
    } catch (err) {
      console.warn(err);
      this.problem = 'These values do not make a shape. ' + err.message;
      this.emit('model');
      return;
    }
    const old = this.geometry;
    this.geometry = geometry;
    const n = geometry.attributes.position ? geometry.attributes.position.count : 0;
    this.stats = { vertices: n, triangles: Math.round((geometry.index ? geometry.index.count : n) / 3) };
    if (n) {
      geometry.computeBoundingSphere();
      if (!entry.flat && entry.id !== 'custom') closeSeams(geometry);
      const r = (this.U.u_modelRadius.value = Math.max(geometry.boundingSphere.radius, 0.01));
      const thickness = thicknessOf(geometry);
      this.U.u_thickness.value = clamp(Math.abs(thickness) * 1.3, r * 0.2, r);
      this.U.u_outward.value = thickness < 0 ? -1 : 1;
    } else this.problem = entry.id === 'custom' ? 'Drop an STL, OBJ, GLB or GLTF file here to bring it in.' : 'There is no surface at these values.';
    const { body, shader } = this.layers;
    if (body && body.instance) {
      if (body.instance.model) body.instance.model();
      this.dressSurfaces();
    }
    if (shader && shader.instance) this.buildMeshes();
    if (old) old.dispose();
    this.emit('model');
  }

  /* One mesh per layer of the shader, all sharing the model's geometry. */
  buildMeshes() {
    this.clearMeshes();
    const { instance } = this.layers.shader;
    if (!this.stats.vertices) return;
    const points = this.asPoints;
    const materials = points ? instance.layers.slice(0, 1) : instance.layers;
    this.meshes = materials.map((material, i) => {
      const mesh = points ? new THREE.Points(this.corners(this.geometry), material) : new THREE.Mesh(this.geometry, material);
      mesh.renderOrder = i;
      mesh.frustumCulled = false; // bodies push the surface outside its resting bounds
      this.rig.add(mesh);
      return mesh;
    });
    if (instance.meshes) instance.meshes(this.meshes);
    const { body } = this.layers;
    if (body.instance.meshes) body.instance.meshes(this.meshes);
  }
  /* The model without its triangles, so that each corner is drawn once. */
  corners(geometry) {
    const g = new THREE.BufferGeometry();
    Object.entries(geometry.attributes).forEach(([name, attribute]) => g.setAttribute(name, attribute));
    return g;
  }
  clearMeshes() {
    const { shader, body } = this.layers;
    if (body && body.instance && body.instance.clear) body.instance.clear();
    if (shader && shader.instance && shader.instance.clear) shader.instance.clear();
    this.meshes.forEach((m) => this.rig.remove(m));
    this.meshes = [];
  }
  get asPoints() {
    return !!(this.layers.body && this.layers.body.instance && this.layers.body.instance.points);
  }

  /* ---- materials ---- */

  /* A material that follows the model, the body and the jitterballs. See glsl/surface.glsl.js. */
  surface({ fragment, pars, hook, after, uniforms = {}, ...options }) {
    const m = new THREE.ShaderMaterial({
      vertexShader: surfaceVertex({ pars, hook, after }),
      fragmentShader: surfaceFragment(fragment),
      uniforms: { ...this.U, ...(this.layers.body.instance.uniforms || {}), ...uniforms },
      side: THREE.DoubleSide,
      ...options,
    });
    this.surfaces.add(m);
    this.dress(m);
    return m;
  }
  dress(m) {
    const { instance } = this.layers.body;
    const defines = {};
    if (instance.define) defines[instance.define] = '';
    if (instance.points) defines.SP_POINTS = '';
    const colours = !!(this.geometry && this.geometry.attributes.color);
    if (instance.uniforms) Object.assign(m.uniforms, instance.uniforms);
    if (JSON.stringify(m.defines) === JSON.stringify(defines) && m.vertexColors === colours) return;
    m.defines = defines;
    m.vertexColors = colours;
    m.needsUpdate = true;
  }
  dressSurfaces() {
    this.surfaces.forEach((m) => this.dress(m));
  }
  fullscreenMaterial(fragmentShader, uniforms) {
    return new THREE.ShaderMaterial({ vertexShader: FULLSCREEN_VS, fragmentShader, uniforms, depthTest: false, depthWrite: false });
  }
  /* The model's normals as colours: what the sketch and etch shaders find their edges in. */
  get normalMaterial() {
    this.normals ||= this.surface({ fragment: 'void main(){ gl_FragColor = vec4(sp_viewNormal() * .5 + .5, 1.); }' });
    return this.normals;
  }

  /* ---- targets ---- */

  createTarget({ scale = 1, mips = false, samples = 0, depth = false, type = this.hdr } = {}) {
    const o = {
      type, depthBuffer: depth, stencilBuffer: false, magFilter: THREE.LinearFilter,
      minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, generateMipmaps: mips,
      wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.MirroredRepeatWrapping,
    };
    const rt = samples ? new THREE.WebGLMultisampleRenderTarget(4, 4, o) : new THREE.WebGLRenderTarget(4, 4, o);
    if (samples) rt.samples = samples;
    rt.fraction = scale;
    this.targets.push(rt);
    this.sizeTarget(rt);
    return rt;
  }
  sizeTarget(rt) {
    const r = this.U.u_resolution.value;
    rt.setSize(Math.max(8, Math.round(r.x * rt.fraction)), Math.max(8, Math.round(r.y * rt.fraction)));
  }
  dropTarget(rt) {
    if (!rt) return;
    rt.dispose();
    this.targets = this.targets.filter((t) => t !== rt);
  }
  blit(material, target) {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.quadScene, this.quadCamera);
  }

  /* ---- size and speed ---- */

  resize() {
    const w = Math.max(1, this.holder.clientWidth);
    const h = Math.max(1, this.holder.clientHeight);
    const quality = this.setting ? this.setting.quality : 'auto';
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.maxPixelRatio) * (quality === 'auto' ? this.scaleDown : quality));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.applyLens();
    this.renderer.getDrawingBufferSize(this.U.u_resolution.value);
    this.U.u_dpr.value = this.renderer.getPixelRatio();
    this.targets.forEach((rt) => this.sizeTarget(rt));
    const { shader } = this.layers;
    if (shader && shader.instance && shader.instance.resize) shader.instance.resize(w, h);
  }
  /* Slow graphics card: lower the internal resolution a step at a time. */
  adapt(ms) {
    if (this.setting.quality !== 'auto' || this.scaleDown <= 0.5 || ms > 400) return;
    this.slow.push(ms);
    if (this.slow.length < 40) return;
    const mid = this.slow.sort((a, b) => a - b)[20];
    this.slow.length = 0;
    if (mid < 30) return;
    this.scaleDown = Math.max(0.5, this.scaleDown * 0.8);
    this.resize();
  }

  /* ---- camera ---- */

  /* The field of view is measured across the narrower side, so a tall window does not crop the model. */
  applyLens() {
    const half = Math.tan((((this.mix ? this.mix.camera.fov : 45) * RAD) / 2));
    this.camera.fov = (Math.atan(half / Math.min(1, this.camera.aspect)) * 2) / RAD;
    this.camera.updateProjectionMatrix();
  }
  applyCamera() {
    const c = this.mix.camera;
    this.camera.position.set(c.camX, c.camY, c.camZ);
    this.controls.target.set(c.tarX, c.tarY, c.tarZ);
    this.camera.lookAt(this.controls.target);
    this.applyLens();
    this.camera.updateMatrixWorld();
  }
  readCamera() {
    const c = this.mix.camera;
    const p = this.camera.position;
    const t = this.controls.target;
    return Object.assign(c, { camX: p.x, camY: p.y, camZ: p.z, tarX: t.x, tarY: t.y, tarZ: t.z });
  }
  cameraDistance() {
    return this.camera.position.distanceTo(this.controls.target);
  }
  setCameraDistance(d) {
    const out = this.camera.position.clone().sub(this.controls.target).normalize();
    this.camera.position.copy(this.controls.target).addScaledVector(out, d);
  }

  /* How far away the camera has to be to see the model whole, however it turns. */
  fittingDistance() {
    const { center, radius } = this.geometry.boundingSphere;
    return ((center.length() + radius) * 1.12) / Math.sin((this.mix.camera.fov * RAD) / 2);
  }
  /* Bring the whole model into view from the present angle. */
  frame() {
    if (!this.stats.vertices) return;
    const m = this.motion;
    const out = this.camera.position.clone().sub(this.controls.target).normalize();
    const distance = this.fittingDistance();
    this.controls.target.set(m.meshX, m.meshY - distance * 0.05, m.meshZ); // a little high, clear of the caption
    this.camera.position.copy(this.controls.target).addScaledVector(out, distance);
    this.readCamera();
    this.applyCamera();
  }
  /* After a change of model: step back only if it does not fit, and return for the next one that does. */
  frameIfNeeded() {
    if (!this.stats.vertices) return;
    const now = this.readCamera();
    const untouched = this.steppedBack && Object.entries(this.steppedBack.after).every(([key, value]) => Math.abs(now[key] - value) < 1e-3);
    if (untouched) {
      Object.assign(this.mix.camera, this.steppedBack.before);
      this.applyCamera();
    }
    this.steppedBack = null;
    if (this.cameraDistance() >= this.fittingDistance() / 1.1) return;
    const before = { ...this.readCamera() };
    this.frame();
    this.steppedBack = { before, after: { ...this.readCamera() } };
  }

  /* ---- pose ---- */

  /* Turn the model as it stands about one of the scene's axes. */
  turn(axis, degrees) {
    const nudge = this.nudgeTurn();
    const by = new THREE.Quaternion().setFromAxisAngle(AXES[axis], degrees * RAD);
    this.orient.premultiply(nudge).premultiply(by).premultiply(nudge.clone().invert()).normalize();
    this.keepPose();
  }
  resetPose() {
    this.orient.identity();
    this.spin.set(0, 0, 0);
    this.bobPhase = 0;
    this.keepPose();
  }
  keepPose() {
    this.mix.pose = this.orient.toArray();
    this.emit('change', { kind: 'pose', source: 'panel' });
  }
  nudgeTurn() {
    return new THREE.Quaternion().setFromEuler(new THREE.Euler(this.nudge.rotX * RAD, this.nudge.rotY * RAD, 0));
  }
  place() {
    const m = this.motion;
    const { entry, params } = this.layers.model;
    const own = new THREE.Euler();
    if (entry.pose) {
      const lean = entry.pose(params); // a model with an up axis turns about that axis only, then leans
      own.set(lean.x, this.spin.y, lean.z, 'XZY');
    } else own.set(this.spin.x, this.spin.y, this.spin.z);
    this.rig.quaternion.setFromEuler(own).premultiply(this.orient).premultiply(this.nudgeTurn());
    this.rig.position.set(m.meshX + this.nudge.posX, m.meshY + this.nudge.posY + (m.spinning ? Math.sin(this.bobPhase) * m.bobAmt : 0), m.meshZ + this.nudge.posZ);
    this.rig.position.add(this.sway);
    this.rig.updateMatrixWorld(true);
  }
  /* Height of the model's lowest point, for shaders that stand it on the ground. While it tumbles this is the
     lowest it can get, so the ground stays still. */
  lowest() {
    if (!this.stats.vertices) return -2;
    const m = this.motion;
    const tumbling = !this.paused && m.spinning && (m.rotX || m.rotZ || (m.rotY && Math.abs(this.orient.w) < 0.9999)) && !this.layers.model.entry.pose;
    const y = this.rig.position.y - this.sway.y - (m.spinning ? Math.sin(this.bobPhase) * m.bobAmt : 0);
    if (tumbling) {
      const s = this.geometry.boundingSphere;
      return y - s.radius - s.center.length() - m.bobAmt;
    }
    const p = this.geometry.attributes.position.array;
    const e = this.rig.matrixWorld.elements;
    let low = Infinity;
    for (let i = 0; i < p.length; i += 3) low = Math.min(low, e[1] * p[i] + e[5] * p[i + 1] + e[9] * p[i + 2]);
    return y + low - (m.spinning ? m.bobAmt : 0);
  }

  /* ---- cursor ---- */

  /* Where a ray meets the model, or null. */
  pick({ o, d }) {
    const mesh = this.meshes[0];
    if (!mesh || !mesh.isMesh) return null;
    this.raycaster.set(o, d);
    const hit = this.raycaster.intersectObject(mesh, false)[0];
    return hit ? { point: hit.point, distance: hit.distance } : null;
  }
  claimDrag(e) {
    const { instance } = this.layers.body;
    if (e.button || !instance.grab) return;
    const r = this.holder.getBoundingClientRect();
    const at = { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: 1 - ((e.clientY - r.top) / r.height) * 2 };
    this.grabbing = instance.grab(this.pointer.ray(at));
    this.controls.enabled = !this.grabbing;
  }
  get held() {
    return this.grabbing;
  }
  onUp() {
    if (!this.grabbing) return;
    this.grabbing = false;
    this.controls.enabled = true;
    const { instance } = this.layers.body;
    if (instance.release) instance.release();
  }

  /* ---- frame ---- */

  start() {
    if (this.running) return;
    this.running = true;
    this.then = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }
  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }
  loop() {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now();
    const ms = now - this.then;
    this.then = now;
    this.step(Math.min(ms, 100) / 1000);
    this.adapt(ms);
  }
  step(real) {
    const dt = this.paused ? 0 : real;
    const { model, body, shader } = this.layers;
    this.time += dt;
    this.U.u_time.value = this.time;
    this.pointer.update(dt);
    if (!this.paused && this.pointer.inside) {
      const r = this.U.u_resolution.value;
      this.U.u_mouse.value.set((this.pointer.raw.x * 0.5 + 0.5) * r.x, (this.pointer.raw.y * 0.5 + 0.5) * r.y);
      this.mouse = [this.pointer.raw.x, this.pointer.raw.y];
    }
    this.controls.update();
    this.camera.updateMatrixWorld();
    if (dt > 0) {
      this.bindings.apply(dt);
      const m = this.motion;
      if (m.spinning) {
        this.spin.x += dt * m.rotX;
        this.spin.y += dt * m.rotY;
        this.spin.z += dt * m.rotZ;
        this.bobPhase += dt * m.bobSpd;
      }
      if (model.entry.tick && this.stats.vertices) this.tickModel(dt);
      this.place();
      body.instance.tick?.(dt);
      this.lamp.update(dt);
    }
    this.place();
    shader.instance.tick?.(dt); // also while paused, with dt = 0
    this.draw();
    this.emit('frame', real); // the page goes on working while the picture is paused
  }
  /* A model that moves by itself (the solar system) rewrites its vertices. Jitterballs hand over their resting
     places instead, so the balls chase the planets round. */
  tickModel(dt) {
    const { entry, params } = this.layers.model;
    const { geometry } = this;
    const rest = this.layers.body.instance.rest;
    entry.tick(rest || geometry.attributes.position.array, geometry, params, dt);
    geometry.attributes.position.needsUpdate = true;
    if (!rest) geometry.computeVertexNormals();
    if (geometry.attributes.color) geometry.attributes.color.needsUpdate = true;
  }

  background() {
    const { instance, params } = this.layers.shader;
    return (instance.background && instance.background(params)) || this.setting.bgColour;
  }
  draw() {
    const { shader } = this.layers;
    const { instance } = shader;
    const linearLight = instance.output === 'linear';
    this.U.u_display.value = linearLight ? 0 : 1;
    const target = this.finish.begin(linearLight);
    const own = instance.background && instance.background(shader.params);
    this.backdrop.update(own ? { ...this.setting, backdrop: 'plain' } : this.setting, this.background(), instance.refracts);
    if (instance.draw) instance.draw(target);
    else this.drawScene(target);
    this.finish.end(target);
  }
  clear(target, hex, alpha = 0) {
    this.colour.set(hex);
    if (this.layers.shader.instance.output === 'linear') this.colour.convertSRGBToLinear();
    this.renderer.setRenderTarget(target);
    this.renderer.setClearColor(this.colour, alpha);
    this.renderer.clear();
  }
  drawScene(target) {
    this.clear(target, this.background());
    this.backdrop.paint(target);
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.scene, this.camera);
  }
  /* Draw only the model, in one material, on a flat colour. */
  drawModel(material, target, hex) {
    this.clear(target, hex);
    const drawn = [...this.meshes, ...this.twins];
    const kept = drawn.map((m) => [m.material, m.visible]);
    drawn.forEach((m, i) => {
      m.material = material;
      m.visible = i === 0 || i >= this.meshes.length;
    });
    this.renderer.render(this.scene, this.camera);
    drawn.forEach((m, i) => ([m.material, m.visible] = kept[i]));
  }

  /* ---- capture ---- */

  /* What is moving right now, so an export can be put back exactly where it was. */
  capture() {
    const { model, body, shader } = this.layers;
    return {
      time: this.time, spin: this.spin.toArray(), bobPhase: this.bobPhase, nudge: { ...this.nudge }, mouse: this.mouse || null,
      lamp: this.lamp.position.toArray(),
      pointer: { x: this.pointer.pos.x, y: this.pointer.pos.y, active: this.pointer.active },
      ...(model.entry.capture ? { model: model.entry.capture() } : {}),
      ...(body.instance.capture ? { body: body.instance.capture() } : {}),
      ...(shader.instance.capture ? { shader: shader.instance.capture() } : {}),
    };
  }
  restore(s) {
    if (!s) return;
    const { model, body, shader } = this.layers;
    this.time = s.time;
    this.spin.fromArray(s.spin);
    this.bobPhase = s.bobPhase;
    Object.assign(this.nudge, s.nudge);
    this.lamp.position.fromArray(s.lamp);
    Object.assign(this.pointer.pos, { x: s.pointer.x, y: s.pointer.y });
    Object.assign(this.pointer.raw, this.pointer.pos);
    this.pointer.active = s.pointer.active;
    if (s.mouse) {
      const r = this.U.u_resolution.value;
      this.mouse = s.mouse;
      this.U.u_mouse.value.set((s.mouse[0] * 0.5 + 0.5) * r.x, (s.mouse[1] * 0.5 + 0.5) * r.y);
    }
    if (s.model && model.entry.restore) {
      model.entry.restore(s.model);
      if (model.entry.tick) this.tickModel(0);
    }
    if (s.body && body.instance.restore) body.instance.restore(s.body);
    if (s.shader && shader.instance.restore) shader.instance.restore(s.shader);
    this.step(0);
  }
  /* The passes that make the picture, in drawing order. */
  passes() {
    const { shader, model } = this.layers;
    const own = shader.instance.passes
      ? shader.instance.passes()
      : (this.asPoints ? shader.instance.layers.slice(0, 1) : shader.instance.layers).map((material) => ({ name: shader.entry.label, material, geometry: `${model.entry.label}, as ${this.asPoints ? 'points' : 'triangles'}` }));
    return [...own, ...this.finish.passes()];
  }
  picture() {
    this.draw(); // the drawing buffer is only readable in the same task as the render that filled it
    return new Promise((resolve) => this.canvas.toBlob(resolve, 'image/png'));
  }

  dispose() {
    this.stop();
    clearTimeout(this.rebuildTimer);
    this.resizeWatch.disconnect();
    this.pointer.off.forEach((off) => off());
    this.controls.dispose();
    if (this.layers.shader) this.dropShader(this.layers.shader.instance);
    this.targets.slice().forEach((rt) => this.dropTarget(rt));
    this.renderer.dispose();
    this.canvas.remove();
  }
}
