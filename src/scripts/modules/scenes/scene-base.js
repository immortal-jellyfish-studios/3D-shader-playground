import * as THREE from 'three';
import { FULLSCREEN_VS } from '../glsl/fullscreen.glsl.js';
import { BRIGHT_FS, GLOW_FS, POST_FS } from '../glsl/post.glsl.js';
import { PALETTES, PAL_KEYS } from '../shared/palettes.js';
import { STYLES } from './finish-settings.js';
import { Pointer } from './pointer.js';
import { V3, clamp, damp, linear } from '../../utils/math.js';

/* ================================================================
   SCENE BASE — renderer, HDR + MSAA target, bloom, finishing pass,
   parameters, state capture and adaptive resolution.
================================================================ */
export class SceneBase {
  constructor(holder, opts = {}) {
    const C = this.constructor;
    this.holder = holder;
    this.id = C.id;
    this.schema = C.schema;
    this.passes = [];
    this.params = {};
    C.schema.forEach((d) => {
      if (d.key) this.params[d.key] = opts.params && d.key in opts.params ? opts.params[d.key] : d.default;
    });
    this.quality = opts.quality || 'auto';
    this.scale = this.quality === 'auto' ? 1 : +this.quality;
    this.time = 0;
    this.visible = false;
    this.frames = 0;
    this.slow = [];

    this.renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!this.renderer.capabilities.isWebGL2)
      throw new Error('This scene needs WebGL2, which this browser or graphics card did not provide.');
    this.renderer.autoClear = false;
    this.renderer.setClearColor(0x000000, 0);
    const cv = this.renderer.domElement;
    cv.style.cssText = 'display:block;width:100%;height:100%';
    holder.appendChild(cv);
    this.hdr = this.renderer.extensions.has('EXT_color_buffer_float') ? THREE.HalfFloatType : THREE.UnsignedByteType;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
    this.camHome = V3(0, 0, C.cameraZ);
    this.camera.position.copy(this.camHome);
    this.camera.layers.enable(1);
    this.camera.layers.enable(2);

    /* one uniform dictionary shared by every material in the scene */
    this.U = {
      u_time: { value: 0 },
      u_res: { value: new THREE.Vector2(1, 1) },
      u_dpr: { value: 1 },
      u_aspect: { value: 1 },
      u_viewProj: { value: new THREE.Matrix4() },
      u_light: { value: V3(-2, 2, 5) },
      u_lightCol: { value: V3(1, 1, 1) },
      u_envLow: { value: linear('#0c0b10') },
      u_envHigh: { value: linear('#3a3d4c') },
      u_ptr: { value: new THREE.Vector2(0.5, 0.5) },
      u_ptrGlow: { value: 0 },
      u_scene: { value: null },
      u_bloomTex: { value: null },
      u_tex: { value: null },
      u_display: { value: 0 },
      u_style: { value: 0 },
      u_styleScale: { value: 1 },
      u_ink: { value: new THREE.Color() },
      u_paper: { value: new THREE.Color() },
      u_exposure: { value: 1 },
      u_bloom: { value: 0 },
      u_vignette: { value: 0 },
      u_grain: { value: 0 },
      u_aberration: { value: 0 },
    };
    this.pointer = new Pointer(this);
    this.targets = [];
    this.fsScene = new THREE.Scene();
    this.fsCam = new THREE.Camera();
    this.fsQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.fsQuad.frustumCulled = false;
    this.fsScene.add(this.fsQuad);

    this.sceneRT = this.target('scene', 1, { samples: 4, depth: true });
    this.build();
    this.brightRT = this.target('bright', 0.25, { mips: true });
    this.glowRT = this.target('glow', 0.25);
    this.glowMat = this.fullscreen(GLOW_FS, { u_tex: { value: this.brightRT.texture } });
    this.brightMat = this.fullscreen(BRIGHT_FS, { u_tex: { value: this.sceneRT.texture } });
    this.postMat = this.fullscreen(POST_FS, { u_scene: { value: this.sceneRT.texture }, u_bloomTex: { value: this.glowRT.texture } });
    this.passes.push(
      { name: 'bloom prefilter', material: this.brightMat, geometry: 'fullscreen quad', into: 'bright (1/4 size, mip-mapped)' },
      { name: 'glow', material: this.glowMat, geometry: 'fullscreen quad', into: 'glow (1/4 size)' },
      { name: 'finish', material: this.postMat, geometry: 'fullscreen quad', into: 'screen' },
    );

    this.schema.forEach((d) => {
      if (d.key) this.apply(d, true);
    });
    this.resize();
    this.ready = true;
    if (opts.state) this.setState(opts.state);
    this.update = this.update.bind(this);
  }

  /* ---- building blocks ---- */
  target(name, scale, { mips = false, samples = 0, depth = false } = {}) {
    const o = {
      type: this.hdr,
      depthBuffer: depth,
      stencilBuffer: false,
      magFilter: THREE.LinearFilter,
      minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter,
      generateMipmaps: mips,
      wrapS: THREE.MirroredRepeatWrapping,
      wrapT: THREE.MirroredRepeatWrapping,
    };
    const rt = samples ? new THREE.WebGLMultisampleRenderTarget(4, 4, o) : new THREE.WebGLRenderTarget(4, 4, o);
    if (samples) rt.samples = samples;
    rt.texture.name = name;
    this.targets.push({ rt, scale });
    return rt;
  }
  material(vertexShader, fragmentShader, own = {}, extra = {}) {
    return new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: Object.assign({}, this.U, own), ...extra });
  }
  fullscreen(fs, own) {
    return this.material(FULLSCREEN_VS, fs, own, { depthTest: false, depthWrite: false });
  }
  blit(material, target) {
    this.fsQuad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.fsScene, this.fsCam);
  }
  backdropMesh(material, layer) {
    // fullscreen quad that lives inside the 3D scene
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    m.frustumCulled = false;
    m.renderOrder = -1;
    m.layers.set(layer);
    this.scene.add(m);
    return m;
  }

  /* ---- parameters ---- */
  set(key, value) {
    const d = this.schema.find((s) => s.key === key);
    if (!d) throw new Error(`${this.id} has no parameter "${key}"`);
    this.params[key] = value;
    this.apply(d, false);
  }
  apply(d, initial) {
    const v = this.params[d.key],
      u = this.U['u_' + d.key];
    if (d.key === 'style') this.U.u_style.value = STYLES.indexOf(v);
    else if (d.key === 'ink' || d.key === 'paper')
      u.value.set(v); // finishing pass mixes these in sRGB
    else if (d.key === 'lampInt' || d.key === 'lampColor') {
      const c = linear(this.params.lampColor),
        k = this.params.lampInt;
      this.U.u_lightCol.value.set(c.r * k, c.g * k, c.b * k);
    } else if (d.type === 'color') {
      if (PAL_KEYS.includes(d.key) && !initial)
        this.palTarget[d.key] = linear(v); // tick() fades to it
      else {
        if (u) u.value.copy(linear(v));
        if (PAL_KEYS.includes(d.key)) (this.palTarget = this.palTarget || {})[d.key] = linear(v);
      }
    } else if (u && typeof u.value === 'number') u.value = d.type === 'toggle' ? +v : v;
    if (this.onParam) this.onParam(d.key, v, initial);
  }
  setPalette(i) {
    const p = PALETTES[i];
    PAL_KEYS.forEach((k) => this.set(k, p[k[3].toLowerCase() + k.slice(4)]));
  }
  fadePalette(dt) {
    if (this.palTarget) PAL_KEYS.forEach((k) => this.U['u_' + k].value.lerp(this.palTarget[k], 1 - Math.exp(-4.5 * dt)));
  }

  /* ---- frame ---- */
  resize() {
    const w = Math.max(1, this.holder.clientWidth),
      h = Math.max(1, this.holder.clientHeight),
      dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    // step back on narrow screens so the subject still fits
    this.camHome.z = Math.max(
      this.constructor.cameraZ,
      (this.constructor.fit || 0) / ((Math.tan((this.camera.fov * Math.PI) / 360) * w) / h),
    );
    this.camera.position.z = this.camHome.z;
    this.U.u_aspect.value = w / h;
    this.U.u_dpr.value = dpr;
    this.renderer.getDrawingBufferSize(this.U.u_res.value);
    this.sizeTargets();
    if (this.onResize) this.onResize(w, h);
  }
  sizeTargets() {
    const r = this.U.u_res.value;
    this.targets.forEach(({ rt, scale }) =>
      rt.setSize(Math.max(8, Math.round(r.x * scale * this.scale)), Math.max(8, Math.round(r.y * scale * this.scale))),
    );
  }
  setVisible(v) {
    if (v === this.visible) return;
    this.visible = v;
    this.slow.length = 0;
    this.warm = 0;
    if (v) {
      this.then = performance.now();
      this.rafId = requestAnimationFrame(this.update);
    } else cancelAnimationFrame(this.rafId);
  }
  update() {
    if (!this.visible) return;
    this.rafId = requestAnimationFrame(this.update);
    const now = performance.now(),
      ms = now - this.then;
    this.then = now;
    this.step(Math.min(ms, 100) / 1000);
    this.frames++;
    this.adapt(ms);
  }
  adapt(ms) {
    // slow GPU: drop to 2x MSAA first, then lower the internal resolution
    if (this.quality !== 'auto' || ++this.warm < 12 || ms > 250) return;
    this.slow.push(ms);
    if (this.slow.length < 24) return;
    const mid = this.slow.sort((a, b) => a - b)[12];
    this.slow.length = 0;
    if (mid < 19) return;
    if (this.sceneRT.samples > 2) {
      this.sceneRT.dispose();
      this.sceneRT.samples = 2;
    }
    if ((mid > 23 && this.scale > 0.5) || this.halved) {
      this.scale = Math.max(0.5, this.scale * (mid > 30 ? 0.75 : 0.87));
      this.sizeTargets();
    }
    this.halved = true;
    this.warm = 4;
  }
  step(dt) {
    this.time += dt * 1000;
    this.U.u_time.value = this.time;
    this.pointer.update(dt);
    if (dt > 0) {
      this.moveCamera(dt);
      this.camera.updateMatrixWorld();
      this.moveLamp(dt);
      this.fadePalette(dt);
    }
    this.camera.updateMatrixWorld();
    this.U.u_viewProj.value.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    this.U.u_ptr.value.set(this.pointer.pos.x * 0.5 + 0.5, this.pointer.pos.y * 0.5 + 0.5);
    this.U.u_ptrGlow.value = this.pointer.active;
    if (dt > 0) this.tick(dt);
    this.draw();
    if (this.params.bloom > 0 && this.params.style === 'natural') {
      this.blit(this.brightMat, this.brightRT);
      this.blit(this.glowMat, this.glowRT);
    }
    this.blit(this.postMat, null);
  }
  drawMain() {
    const r = this.renderer;
    r.setRenderTarget(this.sceneRT);
    r.clear();
    this.camera.layers.set(2);
    r.render(this.scene, this.camera);
  }
  moveCamera(dt) {
    const reach = this.params.parallax === false ? 0 : this.params.parallaxInt || 0,
      a = this.pointer.active;
    const k = 1 - Math.pow(1 - clamp(this.params.parallaxEase || 0.05, 0, 0.99), dt * 60),
      p = this.camera.position;
    p.x += (this.pointer.raw.x * a * reach - p.x) * k;
    p.y += (this.pointer.raw.y * a * reach * 0.6 - p.y) * k;
    p.z = this.camHome.z;
    this.camera.lookAt(0, 0, 0);
  }
  moveLamp(dt) {
    // lamp hangs in front of the scene under the cursor; wanders when idle
    const z = this.constructor.lampZ,
      { o, d } = this.pointer.ray(),
      hit = o.addScaledVector(d, (z - o.z) / d.z);
    const t = this.time * 0.00045,
      idle = V3(Math.cos(t) * 3.4, 1.4 + Math.sin(t * 1.7) * 1.3, z),
      l = this.U.u_light.value;
    const goal = idle.lerp(hit, this.pointer.active);
    l.x = damp(l.x, goal.x, 9, dt);
    l.y = damp(l.y, goal.y, 9, dt);
    l.z = z;
  }

  /* ---- capture: everything needed to put the scene back exactly as it is ---- */
  getState() {
    return {
      time: this.time,
      camera: this.camera.position.toArray(),
      lamp: this.U.u_light.value.toArray(),
      pointer: { x: this.pointer.pos.x, y: this.pointer.pos.y, active: this.pointer.active },
    };
  }
  setState(s) {
    this.time = s.time;
    this.camera.position.fromArray(s.camera);
    this.camera.lookAt(0, 0, 0);
    this.U.u_light.value.fromArray(s.lamp);
    this.pointer.pos.x = this.pointer.raw.x = s.pointer.x;
    this.pointer.pos.y = this.pointer.raw.y = s.pointer.y;
    this.pointer.active = s.pointer.active;
  }
  dispose() {
    this.setVisible(false);
    this.pointer.off.forEach((f) => f());
    this.targets.forEach((t) => t.rt.dispose());
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
