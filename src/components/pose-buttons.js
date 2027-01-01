import { el } from '../scripts/utils/dom.js';

/* Turn the model by a fixed step about each axis. */
export function poseButtons(stage) {
  const step = el('select', { class: 'select', 'aria-label': 'Step in degrees' }, [90, 45, 15, 5, 180].map((n) => el('option', { value: n, text: `by ${n}°` })));
  const turn = (axis, sign) => el('button', { type: 'button', class: 'button', 'aria-label': `Turn about ${axis.toUpperCase()}, ${sign < 0 ? 'back' : 'forward'}`, text: sign < 0 ? '−' : '+', onclick: () => stage.turn(axis, sign * Number(step.value)) });
  return el(
    'div',
    { class: 'pose' },
    el('div', { class: 'pose-head' }, el('span', { text: 'turn the model' }), step),
    el('div', { class: 'pose-axes' }, ['x', 'y', 'z'].map((axis) => el('div', { class: 'pose-axis' }, turn(axis, -1), el('span', { text: axis.toUpperCase() }), turn(axis, 1)))),
    el('button', { type: 'button', class: 'text-button', text: 'Reset the pose', onclick: () => stage.resetPose() }),
  );
}
