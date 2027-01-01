import { mountScene, sceneById } from '../scripts/modules/scenes/index.js';
import { settingsGroup } from '../components/settings-group.js';
import { defaults } from '../scripts/utils/schema.js';

const light = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.5;
};

/* Plays one of the finished scenes and keeps its settings between visits. */
export class ScenePlayer {
  constructor(holder) {
    this.holder = holder;
    this.memory = {};
    this.onChange = () => {};
  }
  open(id, { params, state } = {}) {
    this.close();
    this.id = id;
    this.fx = mountScene(this.holder, id, { params: params || this.memory[id], state });
    this.memory[id] = this.fx.params;
  }
  close() {
    if (!this.fx) return;
    this.fx.dispose();
    this.fx = null;
    this.holder.style.cursor = '';
  }
  group() {
    const { fx } = this;
    const entry = sceneById(this.id);
    const sync = () => {
      entry.schema.forEach((d) => d.key && group.update(d.key, fx.params[d.key]));
      this.onChange();
    };
    const setAll = (values) => {
      Object.entries(values).forEach(([key, value]) => fx.params[key] !== value && fx.set(key, value));
      sync();
    };
    const group = settingsGroup({
      title: entry.label,
      kind: 'scene',
      about: entry.about,
      schema: entry.schema,
      params: fx.params,
      set: (key, value) => {
        fx.set(key, value);
        this.onChange();
      },
      actions: entry.actions.map((a) => ({ label: a.label, run: () => (a.run(fx), sync()) })),
      onReset: () => setAll(defaults(entry.schema)),
      open: true,
    });
    return group;
  }
  isLight() {
    const { style, paper, bgColor, palDeep } = this.fx.params;
    return ['etch', 'hatch'].includes(style) ? light(paper) : light(bgColor || palDeep || '#000000');
  }
  togglePause() {
    this.fx.setVisible(!this.fx.visible);
    return !this.fx.visible;
  }
  picture() {
    this.fx.step(0);
    return new Promise((resolve) => this.fx.renderer.domElement.toBlob(resolve, 'image/png'));
  }
}
