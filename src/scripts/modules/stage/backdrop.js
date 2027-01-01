import * as THREE from 'three';
import { FIELD_FS, HALO_FS, COPY_FS } from '../glsl/backdrop.glsl.js';
import { linear } from '../../utils/math.js';

/* What stands behind the model: a plain colour, a halo that leans toward the cursor, or the liquid gradient.
   It is drawn small into a mip-mapped texture, which glass-like shaders also refract. */
export class Backdrop {
  constructor(stage) {
    this.stage = stage;
    const vec = () => ({ value: new THREE.Color() });
    this.U = {
      u_time: { value: 0 }, u_aspect: { value: 1 }, u_flow: { value: 1 }, u_rippleAmt: { value: 0 }, u_waterTex: { value: null },
      u_ptr: { value: new THREE.Vector2(0.5, 0.5) }, u_ptrGlow: { value: 0 }, u_centerUv: { value: new THREE.Vector2(0.5, 0.5) },
      u_palDeep: vec(), u_palMid: vec(), u_palLight: vec(), u_palHi: vec(), u_palLow: vec(),
      u_bgColor: vec(), u_halo: vec(), u_haloAmt: { value: 1 },
    };
    this.field = stage.fullscreenMaterial(FIELD_FS, this.U);
    this.halo = stage.fullscreenMaterial(HALO_FS, this.U);
    this.rt = null;
    this.copy = stage.fullscreenMaterial(COPY_FS, { u_tex: { value: null }, u_display: stage.U.u_display });
  }
  /* The backdrop as a texture in linear light. */
  texture() {
    if (!this.rt) {
      this.rt = this.stage.createTarget({ scale: 0.25, mips: true });
      this.copy.uniforms.u_tex.value = this.rt.texture;
    }
    return this.rt.texture;
  }
  update(params, colour, needed) {
    const { stage, U } = this;
    this.kind = params.backdrop;
    if (this.kind === 'plain' && !needed) return;
    this.texture();
    U.u_bgColor.value.copy(linear(colour));
    if (this.kind === 'plain') {
      stage.renderer.setRenderTarget(this.rt);
      stage.renderer.setClearColor(U.u_bgColor.value, 0);
      stage.renderer.clear();
      return;
    }
    U.u_time.value = stage.time * 1000;
    U.u_aspect.value = stage.camera.aspect;
    U.u_ptr.value.set(stage.pointer.pos.x * 0.5 + 0.5, stage.pointer.pos.y * 0.5 + 0.5);
    U.u_ptrGlow.value = stage.pointer.active;
    U.u_halo.value.copy(linear(params.haloColour));
    U.u_haloAmt.value = params.haloAmt;
    U.u_flow.value = params.flow;
    [['Deep', 'liquidDeep'], ['Mid', 'liquidMid'], ['Light', 'liquidLight'], ['Hi', 'liquidHi'], ['Low', 'liquidLow']].forEach(([u, k]) =>
      U['u_pal' + u].value.copy(linear(params[k])),
    );
    const c = stage.rig.position.clone().project(stage.camera);
    U.u_centerUv.value.set(c.x * 0.5 + 0.5, c.y * 0.5 + 0.5);
    stage.blit(this.kind === 'halo' ? this.halo : this.field, this.rt);
  }
  /* Paint it into the current picture, behind everything. */
  paint(target) {
    if (this.kind !== 'plain') this.stage.blit(this.copy, target);
  }
}
