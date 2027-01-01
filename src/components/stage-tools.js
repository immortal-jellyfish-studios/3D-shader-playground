import { el, icon } from '../scripts/utils/dom.js';

/* The buttons on the stage. */
export class StageTools {
  constructor({ onFrame, onPause, onPicture, onFull }) {
    const button = (name, label, run) => el('button', { type: 'button', class: 'tool', title: label, 'aria-label': label, onclick: run }, icon(name));
    this.frame = button('frame', 'Fit the model to the view', onFrame);
    this.pause = button('pause', 'Pause', () => this.showPaused(onPause()));
    this.picture = button('picture', 'Save a PNG', onPicture);
    this.full = button('full', 'Hide the panels', () => this.showFull(onFull()));
    this.el = el('div', { class: 'stage-tools' }, this.frame, this.pause, this.picture, this.full);
  }
  label(button, name, label) {
    button.firstChild.className = `icon icon-${name}`;
    button.title = label;
    button.setAttribute('aria-label', label);
  }
  showPaused(on) {
    this.label(this.pause, on ? 'play' : 'pause', on ? 'Play' : 'Pause');
  }
  showFull(on) {
    this.label(this.full, on ? 'unfull' : 'full', on ? 'Show the panels' : 'Hide the panels');
  }
}
