import { Stage } from './stage/stage.js';
import { cloudTexture } from './stage/textures.js';
import { mountScene } from './scenes/index.js';
import { readExport } from './mix/import.js';
import { setCustomModel } from './models/custom/custom.js';
import { readModel } from '../utils/model-loader.js';

/* Everything needed to play an exported file on another page, without the interface.
   Built into public/runtime/shader-playground.js by `npm run build:runtime`. */
export async function mount(target, data) {
  const holder = typeof target === 'string' ? document.querySelector(target) : target;
  if (!holder) throw new Error(`mount(): nothing on this page matches "${target}".`);
  const read = readExport(data);
  if (read.view === 'scene') {
    const fx = mountScene(holder, read.id, { params: read.params, state: read.state });
    return { kind: 'scene', scene: fx, set: (layer, key, value) => fx.set(key, value), dispose: () => fx.dispose() };
  }
  if (read.file) setCustomModel(await readModel(read.file.name, read.file.buffer));
  await cloudTexture().ready;
  const stage = new Stage(holder);
  stage.load(read.mix);
  stage.restore(read.state);
  stage.paused = read.paused;
  stage.start();
  return { kind: 'mix', stage, set: (layer, key, value) => stage.set(layer, key, value), dispose: () => stage.dispose() };
}
export { readExport };
