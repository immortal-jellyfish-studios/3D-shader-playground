import { el } from '../scripts/utils/dom.js';

/* Files can be dropped anywhere on the page. */
export function dropZone(onFile) {
  const hint = el('div', { class: 'drop-hint', hidden: true }, el('p', { text: 'Drop a model (STL, OBJ, GLB, GLTF) or an exported JSON file' }));
  let depth = 0;
  const hasFile = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  const show = (on) => (hint.hidden = !on);
  window.addEventListener('dragenter', (e) => {
    if (!hasFile(e)) return;
    depth++;
    show(true);
  });
  window.addEventListener('dragleave', (e) => {
    if (hasFile(e) && --depth <= 0) show(((depth = 0), false));
  });
  window.addEventListener('dragover', (e) => hasFile(e) && e.preventDefault());
  window.addEventListener('drop', (e) => {
    if (!hasFile(e)) return;
    e.preventDefault();
    depth = 0;
    show(false);
    if (e.dataTransfer.files[0]) onFile(e.dataTransfer.files[0]);
  });
  return hint;
}
