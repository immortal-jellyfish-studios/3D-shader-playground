import * as THREE from 'three';
import { BLOCK_VS, BLOCK_FS } from './glsl/blocks.glsl.js';
import { roundedBox } from '../../utils/geometry.js';
import { lampSchema, parallaxSchema } from '../shared/touch-settings.js';
import { finish } from './finish-settings.js';
import { SceneBase } from './scene-base.js';
import { V3, clamp, lerp, smooth, damp, spring } from '../../utils/math.js';
import { range, color } from '../../utils/schema.js';

/* ---------------- 04 CAMERA PARALLAX ---------------- */
export class ParallaxScene extends SceneBase {
  build() {
    const COUNT = 35;
    Object.assign(this.U, {
      u_occ: { value: Array.from({ length: COUNT }, () => new THREE.Vector4()) },
      u_baseColor: { value: new THREE.Color() },
      u_accent: { value: new THREE.Color() },
      u_bgColor: { value: new THREE.Color() },
      u_gloss: { value: 0.6 },
      u_shadow: { value: 1 },
      u_ao: { value: 1 },
      u_hoverGlow: { value: 1 },
    });
    this.blockMat = this.material(BLOCK_VS, BLOCK_FS);
    const g = roundedBox(1, 0.13, 8);
    g.setAttribute('a_info', new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 3), 3));
    this.mesh = new THREE.InstancedMesh(g, this.blockMat, COUNT);
    this.mesh.frustumCulled = false;
    this.mesh.layers.set(2);
    this.scene.add(this.mesh);
    this.wall = new THREE.Mesh(new THREE.PlaneGeometry(44, 26, 150, 90), this.blockMat);
    this.wall.position.z = -7;
    this.wall.layers.set(2);
    this.scene.add(this.wall);
    this.blocks = [];
    for (let x = -3; x <= 3; x++)
      for (let y = -2; y <= 2; y++)
        this.blocks.push({
          gx: x,
          gy: y,
          depth: Math.random(),
          rx: Math.random(),
          ry: Math.random(),
          q: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random(), Math.random(), 0)),
          off: [0, 1, 2].map(() => ({ x: 0, v: 0 })),
          glow: 0,
        });
    this.passes.push({
      name: 'blocks (instanced) and back wall (plane 44x26, 150x90 segments, at z = -7)',
      material: this.blockMat,
      geometry: g.userData.desc + ' x 35 instances',
      into: 'scene (HDR, 4x MSAA)',
    });
  }
  home(b, out) {
    return out.set(b.gx * this.params.spacing, b.gy * this.params.spacing, lerp(-4, 2, b.depth) * this.params.depth);
  }
  onDown(ray) {
    const at = ray.o.clone().addScaledVector(ray.d, -ray.o.z / ray.d.z),
      h = V3();
    this.blocks.forEach((b) => {
      const d = this.home(b, h).sub(at);
      d.z = 0;
      const l = d.length(),
        f = 9 * Math.exp((-l * l) / 9) * this.params.push;
      if (l > 0.01) d.divideScalar(l);
      b.off[0].v += d.x * f;
      b.off[1].v += d.y * f;
      b.off[2].v -= f * 0.9;
      b.glow = Math.max(b.glow, Math.exp((-l * l) / 5));
    });
  }
  tick(dt) {
    const P = this.params,
      ray = this.pointer.ray(),
      a = this.pointer.active,
      h = V3(),
      n = V3(),
      e = new THREE.Euler(),
      rest = new THREE.Quaternion(),
      face = new THREE.Quaternion(),
      m = new THREE.Matrix4(),
      up = V3(0, 1, 0),
      t = this.time * 0.00016 * P.drift;
    this.blocks.forEach((b) => {
      this.home(b, h);
      n.copy(h).sub(ray.o);
      const k = n.dot(ray.d);
      n.addScaledVector(ray.d, -k);
      const d = n.length(),
        f = Math.exp((-d * d) / (P.reach * P.reach)) * a;
      if (d > 0.001) n.divideScalar(d);
      const away = f * smooth(0, 0.5, d) * 0.75 * P.push;
      spring(b.off[0], n.x * away, 60, 7, dt);
      spring(b.off[1], n.y * away, 60, 7, dt);
      spring(b.off[2], f * 1.25 * P.push, 60, 7, dt);
      b.p = b.p || V3();
      b.p.set(h.x + b.off[0].x, h.y + b.off[1].x, h.z + b.off[2].x);
      rest.setFromEuler(e.set(b.rx + t * (1 + b.ry), b.ry + t * (1.4 + b.rx), 0));
      m.lookAt(this.U.u_light.value, b.p, up);
      face.setFromRotationMatrix(m); // turn a face toward the lamp
      rest.slerp(face, clamp(f * 1.15 * P.turn, 0, 1));
      b.q.slerp(rest, 1 - Math.exp(-7 * dt));
      b.glow = damp(b.glow, f, f > b.glow ? 12 : 3, dt);
    });
    this.write();
  }
  write() {
    const m = new THREE.Matrix4(),
      s = V3(),
      info = this.mesh.geometry.attributes.a_info;
    this.blocks.forEach((b, i) => {
      const k = this.params.size * (1 + b.glow * 0.08);
      this.mesh.setMatrixAt(i, m.compose(b.p, b.q, s.set(k, k, k)));
      info.setXYZ(i, i === 17 ? 1 : 0, b.glow, i);
      this.U.u_occ.value[i].set(b.p.x, b.p.y, b.p.z, k * 0.62);
    });
    this.mesh.instanceMatrix.needsUpdate = info.needsUpdate = true;
  }
  draw() {
    this.drawMain();
  }
  getState() {
    return {
      ...super.getState(),
      blocks: this.blocks.map((b) => [
        b.gx,
        b.gy,
        b.depth,
        b.rx,
        b.ry,
        ...b.q.toArray(),
        ...(b.p || V3()).toArray(),
        ...b.off.map((o) => o.x),
        ...b.off.map((o) => o.v),
        b.glow,
      ]),
    };
  }
  setState(s) {
    super.setState(s);
    this.blocks = s.blocks.map((a) => ({
      gx: a[0],
      gy: a[1],
      depth: a[2],
      rx: a[3],
      ry: a[4],
      q: new THREE.Quaternion(a[5], a[6], a[7], a[8]),
      p: V3(a[9], a[10], a[11]),
      off: [0, 1, 2].map((i) => ({ x: a[12 + i], v: a[15 + i] })),
      glow: a[18],
    }));
    this.write();
  }
}
Object.assign(ParallaxScene, {
  id: 'parallax',
  title: 'Camera Parallax',
  cameraZ: 16,
  lampZ: 5,
  interaction:
    'The camera eases toward the cursor and always looks at the origin. A lamp under the cursor casts soft shadows on the blocks and the wall. Blocks near the cursor rise, part and turn to face it; click sends a shockwave through the grid.',
  schema: [
    { section: 'camera' },
    ...parallaxSchema(3.2, 0.04),
    { section: 'grid' },
    range('size', 'block size', 0.2, 1.8, 0.01, 0.95),
    range('spacing', 'spacing', 1, 3.5, 0.01, 2),
    range('depth', 'depth spread', 0, 2, 0.01, 1),
    range('drift', 'idle rotation', 0, 6, 0.01, 1),
    { section: 'material' },
    color('accent', 'centre block', '#e8a33d'),
    color('baseColor', 'blocks', '#3a3b48'),
    color('bgColor', 'background', '#121217'),
    range('gloss', 'gloss', 0, 1, 0.01, 0.72),
    range('shadow', 'shadows', 0, 1, 0.01, 0.9),
    range('ao', 'ambient occlusion', 0, 1, 0.01, 0.8),
    { section: 'cursor' },
    range('push', 'push', 0, 3, 0.01, 1),
    range('reach', 'reach', 0.5, 6, 0.01, 2.1),
    range('turn', 'turn to cursor', 0, 1, 0.01, 0.9),
    range('hoverGlow', 'hover glow', 0, 3, 0.01, 0.8),
    ...lampSchema(1.3),
    ...finish({ bloom: 0.5 }),
  ],
});
