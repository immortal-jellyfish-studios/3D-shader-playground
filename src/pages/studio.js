import { el } from '../scripts/utils/dom.js';
import { download, sizeInWords, askForFile } from '../scripts/utils/files.js';
import { MODEL_TYPES, extensionOf, readModel } from '../scripts/utils/model-loader.js';
import { SHELVES, LAYERS, entryOf } from '../scripts/modules/library.js';
import { SCENES, sceneById } from '../scripts/modules/scenes/index.js';
import { setCustomModel, getCustomModel } from '../scripts/modules/models/custom/custom.js';
import { Stage } from '../scripts/modules/stage/stage.js';
import { MOTION_SCHEMA, BACKDROP_SCHEMA, CAMERA_SCHEMA } from '../scripts/modules/stage/settings.js';
import { cloudTexture } from '../scripts/modules/stage/textures.js';
import { Mixer } from '../scripts/modules/mix/mixer.js';
import { newMix } from '../scripts/modules/mix/mix.js';
import { exportMix, exportScene, stringify, fileNameOf } from '../scripts/modules/mix/export.js';
import { readExport } from '../scripts/modules/mix/import.js';
import { LibraryMenu } from '../components/library-menu.js';
import { MixSentence } from '../components/mix-sentence.js';
import { StageTools } from '../components/stage-tools.js';
import { ExportBar } from '../components/export-bar.js';
import { CursorPanel } from '../components/cursor-panel.js';
import { poseButtons } from '../components/pose-buttons.js';
import { settingsGroup } from '../components/settings-group.js';
import { dropZone } from '../components/drop-zone.js';
import { ScenePlayer } from './scene-player.js';

/* The one page of the site: the library on the left, the stage in the middle, the settings of whatever is on
   the stage on the right. It wires the components to the stage and holds no drawing code of its own. */
export class StudioPage {
  constructor(root) {
    this.root = root;
    this.unfolded = { model: true, shader: true, scene: true };
    this.groups = {};

    this.library = new LibraryMenu({
      shelves: [...LAYERS.map((id) => ({ id, ...SHELVES[id] })), { id: 'scene', label: 'Scenes', groups: [{ label: 'Scenes', items: SCENES }] }],
      onPick: (shelf, id) => this.pick(shelf, id),
    });
    this.sentence = new MixSentence({ onOpen: (shelf) => this.openShelf(shelf) });
    this.tools = new StageTools({
      onFrame: () => this.stage.frame(),
      onPause: () => this.togglePause(),
      onPicture: () => this.savePicture(),
      onFull: () => this.toggleFull(),
    });
    this.exportBar = new ExportBar({ onExport: (o) => this.exportFile(o), onCopy: (o) => this.copyExport(o), onOpen: () => this.askToOpen() });
    this.settings = el('div', { class: 'settings', id: 'settings' });
    this.message = el('p', { class: 'message', role: 'status', 'aria-live': 'polite' });
    this.mixHolder = el('div', { class: 'stage-holder', id: 'stage-mix' });
    this.sceneHolder = el('div', { class: 'stage-holder', id: 'stage-scene' });
    this.side = el(
      'div',
      { class: 'side-switch', role: 'group', 'aria-label': 'Panel' },
      ['library', 'settings'].map((name) => el('button', { type: 'button', class: 'tab', text: name === 'library' ? 'Library' : 'Settings', onclick: () => this.showSide(name) })),
    );
    root.append(
      el(
        'aside',
        { class: 'panel panel-library', 'aria-label': 'Library' },
        el('header', { class: 'masthead' }, el('h1', { class: 'site-name', text: 'Shader playground' }), el('button', { type: 'button', class: 'button', text: 'Surprise me', onclick: () => this.surprise() })),
        this.library.el,
      ),
      el('main', { class: 'stage', 'aria-label': 'Stage' }, this.mixHolder, this.sceneHolder, this.sentence.el, this.tools.el, this.message),
      this.side,
      el('aside', { class: 'panel panel-settings', 'aria-label': 'Settings' }, this.settings, this.exportBar.el),
      dropZone((file) => this.take(file)),
    );
    this.showSide('library');
    this.scene = new ScenePlayer(this.sceneHolder);
    this.stage = new Stage(this.mixHolder);
    this.mixer = new Mixer(this.stage);
    this.cursor = new CursorPanel({ stage: this.stage, onChange: () => (this.markDriven(), this.keep()) });
    this.listen();
    this.begin();
  }

  /* ---- starting ---- */

  /* The address names what is on the stage: #model/shader/body/finish or #scene/name. */
  begin() {
    const parts = location.hash.slice(1).split('/').map(decodeURIComponent);
    const scene = parts[0] === 'scene' && sceneById(parts[1]);
    const ids = !scene && parts.length > 1 ? Object.fromEntries(['model', 'shader', 'body', 'finish'].map((kind, i) => [kind, parts[i]]).filter(([kind, id]) => id !== 'custom' && entryOf(kind, id))) : {};
    const saved = Mixer.saved();
    const same = saved && Object.entries(ids).every(([kind, id]) => saved[kind].id === id);
    const mix = same ? saved : newMix(ids);
    if (!same && matchMedia('(prefers-reduced-motion: reduce)').matches) mix.motion.spinning = false;
    this.mixer.load(mix);
    if (!same) this.stage.frameIfNeeded();
    if (scene) {
      this.openScene(scene.id);
      this.library.open('scene');
    }
    else this.stage.start();
  }
  listen() {
    const { stage } = this;
    stage.on('mix', () => this.showMix());
    stage.on('use', ({ kind }) => {
      this.drawGroup(kind);
      if (kind === 'model') this.drawGroup('camera');
      this.cursor.draw();
      this.markDriven();
      this.nameMix();
    });
    stage.on('change', ({ kind, key, value, source }) => {
      if (source !== 'panel') this.groups[kind]?.update(key, value);
      if (source !== 'cursor') this.keep();
    });
    stage.on('model', () => {
      if (stage.problem) this.say(stage.problem, true);
      this.showStats();
      if (stage.mix) this.sentence.showMix(stage.mix);
    });
    let since = 0;
    stage.on('frame', (dt) => {
      since += dt;
      if (this.checkInk && since > 0.15) this.readInk();
      if (since < 0.2) return;
      since = 0;
      if (this.groups.camera?.el.open) Object.entries(stage.readCamera()).forEach(([key, value]) => this.groups.camera.update(key, value));
    });
    [this.mixHolder, this.sceneHolder].forEach((h) => h.addEventListener('webglcontextlost', () => this.say('The graphics card stopped drawing. Reload the page to carry on; the mix is kept.', true), true));
    window.addEventListener('pagehide', () => this.save());
    window.addEventListener('keydown', (e) => e.key === 'Escape' && this.root.classList.contains('is-full') && this.tools.showFull(this.toggleFull()));
    window.addEventListener('hashchange', () => this.begin());
  }

  /* ---- choosing ---- */

  async pick(shelf, id) {
    if (shelf === 'scene') return this.openScene(id);
    if (id === 'custom') {
      const file = await askForFile(MODEL_TYPES.map((t) => '.' + t).join(','));
      return this.take(file);
    }
    this.unfolded[shelf] = true;
    this.leaveScene();
    this.mixer.choose(shelf, id);
    if (this.stage.mix[shelf].id === id) this.groups[shelf]?.el.scrollIntoView({ block: 'nearest' });
  }
  surprise() {
    this.leaveScene();
    this.mixer.surprise();
  }
  openShelf(shelf) {
    if (this.root.classList.contains('is-full')) this.tools.showFull(this.toggleFull());
    this.showSide('library');
    this.library.open(shelf, true);
  }
  openScene(id, options) {
    this.stage.stop();
    this.root.dataset.view = 'scene';
    try {
      this.scene.open(id, options);
    } catch (err) {
      this.leaveScene();
      return this.say(err.message, true);
    }
    this.library.mark({ scene: id });
    this.sentence.showScene(sceneById(id));
    this.exportBar.uploaded(false);
    this.tools.showPaused(false);
    this.groups = { scene: this.scene.group() };
    this.settings.replaceChildren(this.groups.scene.el);
    this.setInk(this.scene.isLight());
    this.scene.onChange = () => this.setInk(this.scene.isLight());
    this.address(`scene/${id}`);
  }
  leaveScene() {
    if (this.root.dataset.view !== 'scene') return;
    this.scene.close();
    this.root.dataset.view = 'mix';
    this.stage.resize();
    this.showMix();
    this.stage.start();
  }
  get inScene() {
    return this.root.dataset.view === 'scene';
  }

  /* ---- showing ---- */

  showMix() {
    if (this.inScene) return;
    this.root.dataset.view = 'mix';
    this.groups = {};
    this.settings.replaceChildren();
    [...LAYERS, 'motion', 'stage', 'camera', 'cursor'].forEach((kind) => this.drawGroup(kind));
    this.cursor.draw();
    this.markDriven();
    this.tools.showPaused(this.stage.paused);
    this.nameMix();
  }
  nameMix() {
    const { mix } = this.stage;
    const active = Object.fromEntries(LAYERS.map((kind) => [kind, mix[kind].id]));
    this.library.mark(active);
    this.sentence.showMix(mix);
    this.exportBar.uploaded(active.model === 'custom');
    this.address([active.model, active.shader, active.body, active.finish].join('/'));
    this.keep();
  }
  drawGroup(kind) {
    if (this.inScene) return;
    const { stage, mixer } = this;
    const set = (key, value) => stage.set(kind, key, value);
    const common = { set, open: !!this.unfolded[kind] };
    let group;
    if (LAYERS.includes(kind)) {
      const { id, params } = stage.mix[kind];
      const entry = entryOf(kind, id);
      const ranges = entry.schema.filter((d) => d.type === 'range' && !d.detail).length;
      group = settingsGroup({
        ...common,
        title: kind === 'model' && id === 'custom' ? entry.describe() : entry.label,
        kind: SHELVES[kind].one,
        about: entry.about,
        schema: entry.schema,
        params,
        presets: entry.presets,
        actions: entry.actions?.map((a) => ({
          label: typeof a.label === 'function' ? () => a.label(stage.layers[kind].instance) : a.label,
          run: () => a.run(stage, stage.layers[kind].instance, params),
        })),
        extra: kind === 'model' ? (this.stats = el('p', { class: 'stats' })) : null,
        onReset: entry.schema.length ? () => (mixer.reset(kind), this.cursor.draw(), this.markDriven()) : null,
        onRandom: ranges ? () => mixer.randomise(kind) : null,
      });
    } else if (kind === 'motion') group = settingsGroup({ ...common, title: 'Motion', schema: MOTION_SCHEMA, params: stage.mix.motion, extra: poseButtons(stage) });
    else if (kind === 'stage') group = settingsGroup({ ...common, title: 'Backdrop', schema: BACKDROP_SCHEMA, params: stage.mix.stage });
    else if (kind === 'camera') group = settingsGroup({ ...common, title: 'Camera', schema: CAMERA_SCHEMA, params: stage.mix.camera });
    else group = settingsGroup({ ...common, title: 'Cursor', about: 'Let the cursor move sliders as it crosses the stage.', schema: [], params: {}, extra: this.cursor.el });
    group.el.addEventListener('toggle', () => {
      if (group.el.open && !this.unfolded[kind]) group.el.scrollIntoView({ block: 'nearest' });
      this.unfolded[kind] = group.el.open;
    });
    const before = this.groups[kind];
    if (before) before.el.replaceWith(group.el);
    else this.settings.append(group.el);
    this.groups[kind] = group;
    if (kind === 'model') this.showStats();
  }
  showStats() {
    if (!this.stats) return;
    const { vertices, triangles } = this.stage.stats;
    this.stats.textContent = this.stage.problem || `${triangles.toLocaleString('en')} triangles, ${vertices.toLocaleString('en')} vertices`;
  }
  /* Sliders the cursor is moving are marked. */
  markDriven() {
    if (this.inScene) return;
    const driven = this.stage.bindings.drivenKeys();
    this.groups.shader?.markDriven((key) => driven.has(key) || driven.has(key + ':hue'));
    ['body', 'finish'].forEach((kind) => this.groups[kind]?.markDriven((key) => driven.has(`${kind}.${key}`) || driven.has(`${kind}.${key}:hue`)));
  }
  /* The caption turns dark on a light picture. */
  setInk(light) {
    this.root.dataset.ink = light ? 'dark' : 'light';
  }
  readInk() {
    this.checkInk = false;
    const gl = this.stage.renderer.getContext();
    const px = new Uint8Array(4);
    let sum = 0;
    const spots = [0.04, 0.12, 0.2, 0.3, 0.4];
    this.stage.renderer.setRenderTarget(null);
    spots.forEach((x) => {
      gl.readPixels(Math.floor(gl.drawingBufferWidth * x), Math.floor(gl.drawingBufferHeight * 0.1), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      sum += (0.2126 * px[0] + 0.7152 * px[1] + 0.0722 * px[2]) / 255;
    });
    this.setInk(sum / spots.length > 0.5);
  }
  showSide(name) {
    this.root.dataset.side = name;
    [...this.side.children].forEach((b, i) => b.setAttribute('aria-pressed', String(['library', 'settings'][i] === name)));
  }
  toggleFull() {
    return this.root.classList.toggle('is-full');
  }
  say(text, stays = false) {
    clearTimeout(this.quiet);
    this.message.textContent = text;
    this.message.classList.add('is-shown');
    this.quiet = setTimeout(() => this.message.classList.remove('is-shown'), stays ? 9000 : 4000);
  }

  /* ---- keeping ---- */

  address(name) {
    history.replaceState(null, '', '#' + name);
  }
  keep() {
    clearTimeout(this.keeping);
    this.keeping = setTimeout(() => {
      this.checkInk = true;
      this.save();
    }, 300);
  }
  save() {
    this.stage.readCamera();
    this.mixer.save();
  }

  /* ---- files ---- */

  togglePause() {
    if (this.inScene) return this.scene.togglePause();
    return (this.stage.paused = !this.stage.paused);
  }
  async savePicture() {
    const blob = await (this.inScene ? this.scene.picture() : this.stage.picture());
    const name = location.hash.slice(1).replace(/\//g, '-') + '.png';
    download(blob, name);
    this.say(`Saved ${name}`);
  }
  async build(options) {
    return this.inScene ? exportScene(this.scene.fx, sceneById(this.scene.id), options) : exportMix(this.stage, options);
  }
  async exportFile(options) {
    try {
      const data = await this.build(options);
      const blob = new Blob([stringify(data)], { type: 'application/json' });
      const name = fileNameOf(data);
      download(blob, name);
      this.say(`Saved ${name} (${sizeInWords(blob.size)})`);
    } catch (err) {
      console.error(err);
      this.say(`The export failed. ${err.message}`, true);
    }
  }
  async copyExport(options) {
    try {
      const text = stringify(await this.build(options));
      await navigator.clipboard.writeText(text);
      this.say(`Copied the JSON (${sizeInWords(text.length)})`);
    } catch (err) {
      this.say(`The JSON could not be copied. ${err.message}`, true);
    }
  }
  async askToOpen() {
    this.take(await askForFile('.json,application/json'));
  }
  async take(file) {
    try {
      if (extensionOf(file.name) === 'json') await this.openExport(readExport(await file.text()));
      else {
        setCustomModel(await readModel(file.name, await file.arrayBuffer()));
        this.unfolded.model = true;
        this.leaveScene();
        if (this.stage.mix.model.id === 'custom') {
          this.stage.rebuildModel();
          this.drawGroup('model');
          this.nameMix();
        } else this.mixer.choose('model', 'custom');
        this.say(`Loaded ${getCustomModel().name}`);
      }
    } catch (err) {
      this.say(err.message, true);
    }
  }
  async openExport(read) {
    if (read.view === 'scene') {
      this.openScene(read.id, read);
      return this.library.open('scene');
    }
    if (read.file) setCustomModel(await readModel(read.file.name, read.file.buffer));
    await cloudTexture().ready; // sketch and etch would start on stand-in noise otherwise
    this.leaveScene();
    this.mixer.load(read.mix);
    this.stage.restore(read.state);
    this.stage.paused = read.paused;
    this.tools.showPaused(read.paused);
    this.say('Opened. Everything is as it was exported.');
  }
}
