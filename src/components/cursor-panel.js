import { el } from '../scripts/utils/dom.js';
import { createControl } from './control.js';

/* What the cursor drives: two targets for each axis, each across a part of its range. */
const AXES = [
  ['x', 'Cursor left to right', ['cursorX', 'cursorX2']],
  ['y', 'Cursor bottom to top', ['cursorY', 'cursorY2']],
];
const short = (n) => String(Number(n.toPrecision(4)));

export class CursorPanel {
  constructor({ stage, onChange }) {
    this.stage = stage;
    this.onChange = onChange;
    this.el = el('div', { class: 'cursor-panel' });
  }
  draw() {
    const { bindings } = this.stage;
    const { data } = bindings;
    const targets = bindings.targets();
    const groups = {};
    Object.entries(targets).forEach(([key, t]) => (groups[t.group] ||= []).push([key, t.label]));
    const changed = () => {
      this.onChange();
      this.draw();
    };
    this.el.replaceChildren(
      ...AXES.map(([axis, title, slots]) =>
        el(
          'fieldset',
          { class: 'axis' },
          el('legend', { class: 'axis-title', text: title }),
          slots.map((slot, i) => {
            const now = data.slots[slot];
            const target = now && targets[now.target];
            const list = el(
              'select',
              { class: 'select', 'aria-label': `${title}, target ${i + 1}` },
              el('option', { value: '', text: i ? 'and nothing else' : 'drives nothing' }),
              Object.entries(groups).map(([label, items]) => el('optgroup', { label }, items.map(([value, text]) => el('option', { value, text })))),
            );
            if (now && !target) list.append(el('option', { value: now.target, text: `${now.target} (not in this mix)` }));
            list.value = now ? now.target : '';
            list.addEventListener('input', () => {
              bindings.bind(slot, list.value);
              changed();
            });
            if (!target) return el('div', { class: 'slot' }, list);
            const end = (name, words) => {
              const span = target.max - target.min;
              const box = el('input', { type: 'number', class: 'number', step: 'any', value: short(target.min + now[name] * span), 'aria-label': `${target.label}, ${words}` });
              box.addEventListener('change', () => {
                if (box.value === '' || !Number.isFinite(Number(box.value))) return;
                now[name] = (Number(box.value) - target.min) / span;
                this.onChange();
              });
              return box;
            };
            return el('div', { class: 'slot' }, list, el('div', { class: 'slot-range' }, el('span', { text: 'from' }), end('lo', 'from'), el('span', { text: 'to' }), end('hi', 'to')));
          }),
          slots.some((s) => data.slots[s]) &&
            createControl(
              { key: axis, label: 'ease', type: 'range', min: 0.02, max: 1, step: 0.01, default: 0.81, help: 'lower follows the cursor more slowly' },
              { value: data.ease[axis], onInput: (v) => ((data.ease[axis] = v), this.onChange()) },
            ).el,
        ),
      ),
      createControl({ key: 'rest', label: 'return to rest when the cursor leaves', type: 'toggle' }, { value: data.rest, onInput: (v) => ((data.rest = v), this.onChange()) }).el,
    );
  }
}
