import { V3, damp } from '../../utils/math.js';

/* ================================================================
   POINTER — one per scene. Tracks mouse / pen / touch in NDC with
   smoothing, velocity and an eased 0..1 "active" weight, so effects
   fade in and out instead of snapping at the section edge.
================================================================ */
export class Pointer {
  constructor(scene) {
    this.scene = scene;
    this.raw = { x: 0, y: 0 };
    this.pos = { x: 0, y: 0 };
    this.vel = { x: 0, y: 0 };
    this.client = null;
    this.inside = false;
    this.down = false;
    this.active = 0;
    this.held = 0;
    const on = (type, fn) => {
      window.addEventListener(type, fn, { passive: false });
      this.off.push(() => window.removeEventListener(type, fn));
    };
    this.off = [];
    on('pointermove', (e) => {
      this.client = [e.clientX, e.clientY];
      this.blocked = !!(e.target.closest && e.target.closest('[data-no-pointer]'));
    });
    on('pointerdown', (e) => {
      if (e.button || !e.target.closest || e.target.closest('button,a,input,select,label,[data-no-pointer]')) return;
      const fresh = !this.inside;
      this.client = [e.clientX, e.clientY];
      this.blocked = false;
      this.locate();
      if (!this.inside) return;
      if (fresh || e.pointerType === 'touch') {
        Object.assign(this.pos, this.raw);
        this.vel.x = this.vel.y = 0;
      }
      this.down = true;
      this.held = 0;
      if (e.pointerType === 'mouse') e.preventDefault(); // no text selection while dragging
      scene.onDown && scene.onDown(this.ray(this.raw)); // exact spot, not the smoothed one
    });
    const up = (e) => {
      if (this.down) {
        this.down = false;
        scene.onUp && scene.onUp(this.ray());
      }
      if (e.pointerType === 'touch') this.client = null;
    };
    const own = (e) => {
      if (this.down && scene.held && e.cancelable) e.preventDefault();
    };
    scene.holder.addEventListener('touchmove', own, { passive: false });
    this.off.push(() => scene.holder.removeEventListener('touchmove', own));
    on('pointerup', up);
    on('pointercancel', up);
    const leave = () => {
      this.client = null;
    };
    document.documentElement.addEventListener('pointerleave', leave);
    this.off.push(() => document.documentElement.removeEventListener('pointerleave', leave));
  }
  locate() {
    // re-read every frame: the page may have scrolled
    if (!this.client || this.blocked) {
      this.inside = false;
      return;
    }
    const r = this.scene.holder.getBoundingClientRect();
    const x = ((this.client[0] - r.left) / r.width) * 2 - 1,
      y = 1 - ((this.client[1] - r.top) / r.height) * 2;
    this.inside = Math.abs(x) <= 1 && Math.abs(y) <= 1;
    if (this.inside) {
      this.raw.x = x;
      this.raw.y = y;
    }
  }
  update(dt) {
    this.locate();
    if (dt <= 0) return;
    if (this.inside && this.active < 0.02 && !this.down) Object.assign(this.pos, this.raw);
    this.active = damp(this.active, this.inside || this.down ? 1 : 0, this.inside ? 7 : 2.5, dt);
    if (this.down) this.held += dt;
    const px = this.pos.x,
      py = this.pos.y;
    this.pos.x = damp(px, this.raw.x, 22, dt);
    this.pos.y = damp(py, this.raw.y, 22, dt);
    this.vel.x = damp(this.vel.x, (this.pos.x - px) / dt, 18, dt);
    this.vel.y = damp(this.vel.y, (this.pos.y - py) / dt, 18, dt);
  }
  ray(at = this.pos) {
    const cam = this.scene.camera,
      d = V3(at.x, at.y, 0.5).unproject(cam).sub(cam.position).normalize();
    return { o: cam.position.clone(), d };
  }
}
