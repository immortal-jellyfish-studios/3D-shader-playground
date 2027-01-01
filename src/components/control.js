import { el } from '../scripts/utils/dom.js';
import { optionPairs, decimalsOf } from '../scripts/utils/schema.js';
import { clamp } from '../scripts/utils/math.js';

/* One setting: a slider with a number box, a colour, a switch or a list, whichever its schema asks for.
   onInput(value) runs while it changes. Double-clicking a slider puts it back to its default. */
let count = 0;

export function createControl(def, { value, onInput }) {
  const id = `c${++count}`;
  const label = el('label', { class: 'control-label', htmlFor: id, text: def.label, title: def.help });
  const row = el('div', { class: `control control-${def.type}` });
  let show;

  if (def.type === 'range') {
    const digits = decimalsOf(def.step);
    const slider = el('input', { type: 'range', id, min: def.min, max: def.max, step: def.step, class: 'slider' });
    const box = el('input', { type: 'number', class: 'number', min: def.min, max: def.max, step: 'any', 'aria-label': `${def.label}, value` });
    show = (v) => {
      slider.value = v;
      if (document.activeElement !== box) box.value = Number(v).toFixed(digits);
      row.style.setProperty('--at', clamp((v - def.min) / (def.max - def.min), 0, 1));
    };
    const send = (v) => {
      show(v);
      onInput(v);
    };
    slider.addEventListener('input', () => send(Number(slider.value)));
    slider.addEventListener('dblclick', () => send(def.default));
    box.addEventListener('change', () => {
      const typed = Number(box.value);
      const v = box.value === '' || !Number.isFinite(typed) ? def.default : clamp(typed, def.min, def.max);
      send(def.integer ? Math.round(v) : v);
      box.value = v.toFixed(digits);
    });
    row.append(label, box, slider);
  } else if (def.type === 'color') {
    const input = el('input', { type: 'color', id, class: 'swatch' });
    const hex = el('output', { class: 'hex', htmlFor: id });
    show = (v) => {
      input.value = v;
      hex.textContent = v;
    };
    input.addEventListener('input', () => {
      hex.textContent = input.value;
      onInput(input.value);
    });
    row.append(label, hex, input);
  } else if (def.type === 'toggle') {
    const input = el('input', { type: 'checkbox', id, class: 'switch', role: 'switch' });
    show = (v) => (input.checked = !!v);
    input.addEventListener('input', () => onInput(input.checked));
    row.append(label, input);
  } else {
    const pairs = optionPairs(def.options);
    const input = el('select', { id, class: 'select' }, pairs.map(([v, text]) => el('option', { value: v, text })));
    show = (v) => (input.value = v);
    input.addEventListener('input', () => onInput(pairs[input.selectedIndex][0])); // keeps numbers numbers
    row.append(label, input);
  }
  show(value);
  return { el: row, def, update: show, driven: (on) => row.classList.toggle('is-driven', on) };
}
