import { el } from '../scripts/utils/dom.js';

/* The library: a tab per shelf, a search across all of them, and a picture of every entry.
   shelves: [{ id, label, groups: [{ label, items }] }]. onPick(shelfId, entryId) runs on a click. */
const pictureOf = (shelf, id) => new URL(`../assets/images/library/${shelf}/${id}.webp`, import.meta.url).href;

export class LibraryMenu {
  constructor({ shelves, onPick }) {
    this.shelves = shelves;
    this.onPick = onPick;
    this.active = {}; // shelf -> entry on the stage
    this.shelf = shelves[0].id;
    this.tabs = shelves.map((s) =>
      el('button', { type: 'button', class: 'tab', role: 'tab', id: `tab-${s.id}`, 'aria-controls': 'shelf', onclick: () => this.open(s.id), text: s.label }),
    );
    this.search = el('input', { type: 'search', class: 'search', placeholder: 'Search the library', 'aria-label': 'Search the library', oninput: () => this.draw() });
    this.list = el('div', { class: 'shelf', id: 'shelf', role: 'tabpanel', tabIndex: -1 });
    const bar = el('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Shelves' }, this.tabs);
    bar.addEventListener('keydown', (e) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!step) return;
      const i = (this.shelves.findIndex((s) => s.id === this.shelf) + step + shelves.length) % shelves.length;
      this.open(shelves[i].id);
      this.tabs[i].focus();
    });
    this.el = el('div', { class: 'library' }, this.search, bar, this.list);
    this.tiles = new Map();
    shelves.forEach((s) => s.groups.forEach((g) => g.items.forEach((entry) => this.tiles.set(`${s.id}/${entry.id}`, this.tile(s.id, entry)))));
    this.draw();
  }
  tile(shelf, entry) {
    const frame = el('span', { class: 'tile-picture' });
    if (entry.id === 'custom') frame.append(el('span', { class: 'icon icon-upload', 'aria-hidden': 'true' }));
    else {
      const img = el('img', { src: pictureOf(shelf, entry.id), alt: '', width: 320, height: 240, loading: 'lazy', decoding: 'async' });
      img.addEventListener('error', () => img.remove()); // no picture yet: the name is enough
      frame.append(img);
    }
    return el(
      'button',
      { type: 'button', class: 'tile', title: entry.about, onclick: () => this.onPick(shelf, entry.id) },
      frame,
      el('span', { class: 'tile-name', text: entry.menuLabel || entry.label }),
    );
  }
  open(shelf, focus = false) {
    this.shelf = shelf;
    this.search.value = '';
    this.draw();
    const tile = this.tiles.get(`${shelf}/${this.active[shelf]}`);
    if (tile) tile.scrollIntoView({ block: 'nearest' });
    else this.list.scrollTop = 0;
    if (focus) (tile || this.list).focus({ preventScroll: true });
  }
  mark(active) {
    this.active = active;
    this.tiles.forEach((tile, key) => {
      const [shelf, id] = key.split('/');
      tile.setAttribute('aria-pressed', String(active[shelf] === id));
    });
  }
  draw() {
    const words = this.search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    this.tabs.forEach((tab, i) => {
      const on = !words.length && this.shelves[i].id === this.shelf;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on || (words.length && i === 0) ? 0 : -1;
    });
    const blocks = [];
    const add = (title, shelf, items) => {
      if (items.length) blocks.push(el('section', { class: 'shelf-group' }, title && el('h2', { class: 'shelf-title', text: title }), el('div', { class: 'tiles' }, items.map((e) => this.tiles.get(`${shelf}/${e.id}`)))));
    };
    if (words.length) {
      const found = (group) => (e) => {
        const text = [e.label, e.menuLabel, e.phrase, e.about, group.label].join(' ').toLowerCase();
        return words.every((w) => text.includes(w));
      };
      this.shelves.forEach((s) => add(s.label, s.id, s.groups.flatMap((g) => g.items.filter(found(g)))));
      if (!blocks.length) blocks.push(el('p', { class: 'shelf-empty', text: `Nothing in the library matches “${this.search.value.trim()}”. Try a shape, a material or a look.` }));
    } else {
      const { groups } = this.shelves.find((s) => s.id === this.shelf);
      groups.forEach((g) => add(groups.length > 1 ? g.label : '', this.shelf, g.items));
    }
    this.list.replaceChildren(...blocks);
    this.list.setAttribute('aria-labelledby', `tab-${this.shelf}`);
  }
}
