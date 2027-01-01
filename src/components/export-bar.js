import { el } from '../scripts/utils/dom.js';

/* Export and open, with what an export can carry along. */
export class ExportBar {
  constructor({ onExport, onCopy, onOpen }) {
    const check = (text, checked) => {
      const input = el('input', { type: 'checkbox', class: 'switch', role: 'switch', checked });
      return [el('label', { class: 'export-option' }, el('span', { text }), input), input];
    };
    const [codeRow, code] = check('with the code that runs it', false);
    const [modelRow, model] = check('with the uploaded model inside', true);
    this.modelRow = modelRow;
    const options = () => ({ withCode: code.checked, withModel: model.checked });
    this.el = el(
      'div',
      { class: 'export-bar' },
      modelRow,
      codeRow,
      el(
        'div',
        { class: 'export-buttons' },
        el('button', { type: 'button', class: 'button button-main', text: 'Export JSON', onclick: () => onExport(options()) }),
        el('button', { type: 'button', class: 'button', text: 'Copy', title: 'Copy the JSON to the clipboard', onclick: () => onCopy(options()) }),
        el('button', { type: 'button', class: 'button', text: 'Open JSON', onclick: onOpen }),
      ),
    );
    this.uploaded(false);
  }
  uploaded(on) {
    this.modelRow.hidden = !on;
  }
}
