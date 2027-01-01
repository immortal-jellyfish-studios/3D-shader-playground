import { el } from '../scripts/utils/dom.js';
import { SENTENCE, equationOf, phraseOf } from '../scripts/modules/mix/mix.js';

/* What is on the stage, said as a sentence. Each part opens the shelf it came from. */
export class MixSentence {
  constructor({ onOpen }) {
    this.onOpen = onOpen;
    this.equation = el('p', { class: 'equation' });
    this.words = el('p', { class: 'sentence' });
    this.el = el('div', { class: 'caption' }, this.equation, this.words);
  }
  part(shelf, text, plain) {
    return el('button', { type: 'button', class: `sentence-part${plain ? ' is-plain' : ''}`, title: `Choose another ${shelf}`, onclick: () => this.onOpen(shelf), text });
  }
  showMix(mix) {
    this.equation.textContent = equationOf(mix.model) || '';
    this.words.replaceChildren(
      ...SENTENCE.flatMap(([kind, after]) => [el('span', { class: 'sentence-run' }, this.part(kind, phraseOf(kind, mix[kind].id), ['solid', 'none'].includes(mix[kind].id)), after), ' ']),
    );
  }
  showScene(entry) {
    this.equation.textContent = '';
    this.words.replaceChildren(this.part('scene', entry.label), ', a finished scene.');
  }
}
