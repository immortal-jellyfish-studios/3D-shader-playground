import { el } from '../scripts/utils/dom.js';
import { createControl } from './control.js';

/* A folding group of settings built from a schema: the panel is made of these.
   { title, kind, about, schema, params, set(key, value), presets, actions, onReset, onRandom, open } */
export function settingsGroup({ title, kind, about, schema, params, set, presets, actions, onReset, onRandom, open = false, extra }) {
  const controls = new Map();
  const body = el('div', { class: 'group-body' });
  const group = el(
    'details',
    { class: 'group', open },
    el('summary', { class: 'group-head' }, el('h2', { class: 'group-title', text: title }), kind && el('span', { class: 'group-kind', text: kind })),
    body,
  );
  const choose = (values) =>
    Object.entries(values).forEach(([key, value]) => {
      set(key, value);
      controls.get(key)?.update(value);
    });
  if (about) body.append(el('p', { class: 'group-about', text: about }));

  if (presets && presets.length) {
    body.append(
      el(
        'div',
        { class: 'presets', role: 'group', 'aria-label': 'Ready-made colours' },
        presets.map((p) =>
          el(
            'button',
            { type: 'button', class: 'preset', onclick: () => choose(p.values) },
            el('span', { class: 'preset-swatch', 'aria-hidden': 'true' }, p.swatch.map((c) => el('i', { style: `background:${c}` }))),
            p.label,
          ),
        ),
      ),
    );
  }
  const buttons = [];
  (actions || []).forEach((a) => {
    const text = () => (typeof a.label === 'function' ? a.label() : a.label);
    const button = el('button', { type: 'button', class: 'button', text: text() });
    button.addEventListener('click', () => {
      a.run();
      button.textContent = text();
    });
    buttons.push([button, text]);
  });
  if (buttons.length) body.append(el('div', { class: 'actions' }, buttons.map(([b]) => b)));

  let into = body;
  schema.forEach((d, i) => {
    if (d.section) {
      into = el('div', { class: 'section-body' });
      body.append(el('details', { class: 'section', open: i === 0 }, el('summary', { class: 'section-head' }, el('span', { text: d.section })), into));
      return;
    }
    const control = createControl(d, { value: params[d.key], onInput: (v) => (set(d.key, v), arrange()) });
    controls.set(d.key, control);
    into.append(control.el);
  });
  if (extra) body.append(extra);
  if (onReset || onRandom) {
    body.append(
      el(
        'div',
        { class: 'group-foot' },
        onReset && el('button', { type: 'button', class: 'text-button', text: 'Reset', onclick: onReset }),
        onRandom && el('button', { type: 'button', class: 'text-button', text: 'Randomise', onclick: onRandom }),
      ),
    );
  }

  /* Settings that make no difference right now are left out. */
  const conditional = [...controls.values()].filter((c) => c.def.when);
  const arrange = () => {
    conditional.forEach((c) => (c.el.hidden = !c.def.when(params)));
    buttons.forEach(([b, text]) => (b.textContent = text()));
  };
  arrange();
  return {
    el: group,
    update(key, value) {
      controls.get(key)?.update(value);
      arrange();
    },
    markDriven: (test) => controls.forEach((c, key) => c.driven(test(key))),
  };
}
