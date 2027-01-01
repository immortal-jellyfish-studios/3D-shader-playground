import { sceneById } from '../scenes/index.js';
import { defaults, sanitise } from '../../utils/schema.js';
import { fromBase64 } from '../../utils/bytes.js';
import { FORMAT, VERSION, readMix } from './mix.js';

/* Check an exported file and turn it into something the page can show:
   { view: 'mix', mix, state, paused, file } or { view: 'scene', id, params, state }. */
export function readExport(text) {
  let data;
  try {
    data = typeof text === 'string' ? JSON.parse(text) : text;
  } catch {
    throw new Error('This file is not valid JSON.');
  }
  if (!data || data.format !== FORMAT) throw new Error('This JSON was not exported from the playground.');
  if (data.version > VERSION) throw new Error('This file comes from a newer version of the playground.');
  if (data.view === 'scene') {
    const entry = sceneById(data.scene && data.scene.id);
    if (!entry) throw new Error(`There is no scene called "${data.scene && data.scene.id}".`);
    const params = defaults(entry.schema);
    entry.schema.forEach((d) => {
      if (d.key && d.key in (data.scene.params || {})) params[d.key] = sanitise(d, data.scene.params[d.key]);
    });
    return { view: 'scene', id: entry.id, params, state: data.state };
  }
  const mix = readMix(data);
  const { file } = data.model;
  if (mix.model.id === 'custom' && !(file && file.base64))
    throw new Error(`This export was saved without its model${file ? ` (${file.name})` : ''}. Upload the model, then rebuild the mix, or export it again with the model included.`);
  return { view: 'mix', mix, state: data.state, paused: !!data.paused, file: file ? { name: file.name, buffer: fromBase64(file.base64) } : null };
}
