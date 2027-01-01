import * as THREE from 'three';
import { BRIGHT_FS, GLOW_FS, POST_FS } from '../glsl/post.glsl.js';

const NEUTRAL = { styleScale: 1, ink: '#14121a', paper: '#f3f1ec', exposure: 1, bloom: 0, vignette: 0, grain: 0, aberration: 0 };

/* The last thing between the shader and the screen. Shaders that work in linear light (honey, soap film,
   contour metal, clay) always pass through its tone curve; the others skip it while the finish is "none". */
export class FinishPass {
  constructor(stage) {
    this.stage = stage;
    this.U = {
      u_scene: { value: null }, u_bloomTex: { value: null }, u_res: stage.U.u_resolution, u_dpr: stage.U.u_dpr, u_display: stage.U.u_display,
      u_time: { value: 0 }, u_style: { value: 0 }, u_ink: { value: new THREE.Color() }, u_paper: { value: new THREE.Color() },
      u_styleScale: { value: 1 }, u_exposure: { value: 1 }, u_bloom: { value: 0 }, u_vignette: { value: 0 }, u_grain: { value: 0 }, u_aberration: { value: 0 },
    };
  }
  /* The targets are only made once something needs them. */
  make() {
    if (this.scene) return;
    const { stage } = this;
    this.scene = stage.createTarget({ samples: 4, depth: true });
    this.bright = stage.createTarget({ scale: 0.25, mips: true });
    this.glow = stage.createTarget({ scale: 0.25 });
    this.U.u_scene.value = this.scene.texture;
    this.U.u_bloomTex.value = this.glow.texture;
    this.brightMaterial = stage.fullscreenMaterial(BRIGHT_FS, { u_tex: { value: this.scene.texture }, u_display: stage.U.u_display });
    this.glowMaterial = stage.fullscreenMaterial(GLOW_FS, { u_tex: { value: this.bright.texture } });
    this.postMaterial = stage.fullscreenMaterial(POST_FS, this.U);
  }
  use(entry, params) {
    this.entry = entry;
    this.set(params);
  }
  set(params) {
    const p = { ...NEUTRAL, ...params };
    const { U } = this;
    U.u_style.value = this.entry.style;
    U.u_ink.value.set(p.ink);
    U.u_paper.value.set(p.paper);
    ['styleScale', 'exposure', 'bloom', 'vignette', 'grain', 'aberration'].forEach((k) => (U['u_' + k].value = p[k]));
  }
  begin(linearLight) {
    this.active = linearLight || this.entry.id !== 'none';
    if (this.active) this.make();
    return this.active ? this.scene : null;
  }
  get glowing() {
    return this.U.u_bloom.value > 0 && this.U.u_style.value === 0;
  }
  end() {
    if (!this.active) return;
    this.U.u_time.value = this.stage.time * 1000;
    if (this.glowing) {
      this.stage.blit(this.brightMaterial, this.bright);
      this.stage.blit(this.glowMaterial, this.glow);
    }
    this.stage.blit(this.postMaterial, null);
  }
  passes() {
    if (!this.active) return [];
    return [
      ...(this.glowing
        ? [
            { name: 'bloom prefilter', material: this.brightMaterial, geometry: 'fullscreen quad', into: 'bright (1/4 size, mip-mapped)' },
            { name: 'glow', material: this.glowMaterial, geometry: 'fullscreen quad', into: 'glow (1/4 size)' },
          ]
        : []),
      { name: 'finish: ' + this.entry.label, material: this.postMaterial, geometry: 'fullscreen quad', into: 'screen' },
    ];
  }
}
