import { V3, damp, linear } from '../../utils/math.js';

/* The lamp that hangs between the camera and the model, under the cursor. It wanders when the cursor is away.
   Honey, soap film, contour metal and clay are lit by it. */
export class Lamp {
  constructor(stage) {
    this.stage = stage;
    this.position = stage.U.u_light.value.set(-2, 2, 4.5);
  }
  setColour(hex, strength) {
    const c = linear(hex);
    this.stage.U.u_lightCol.value.set(c.r * strength, c.g * strength, c.b * strength);
  }
  update(dt) {
    const { stage } = this;
    const { camera, controls, pointer, time } = stage;
    const target = controls.target;
    const out = camera.position.clone().sub(target);
    const distance = out.length();
    out.divideScalar(distance);
    const depth = Math.min(4.6, distance * 0.55); // in front of the target, on the camera's side
    const right = V3().setFromMatrixColumn(camera.matrixWorld, 0);
    const up = V3().setFromMatrixColumn(camera.matrixWorld, 1);
    const centre = target.clone().addScaledVector(out, depth);
    const goal = centre.clone().addScaledVector(right, Math.cos(time * 0.45) * 3).addScaledVector(up, 1.3 + Math.sin(time * 0.77) * 1.1);
    if (pointer.active > 0.001) {
      const { o, d } = pointer.ray();
      const under = o.addScaledVector(d, (distance - depth) / Math.max(-d.dot(out), 0.05));
      goal.lerp(under, pointer.active);
    }
    ['x', 'y', 'z'].forEach((a) => (this.position[a] = damp(this.position[a], goal[a], 9, dt)));
  }
}
