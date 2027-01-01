import '../components/ijs-colour-picker.js';
import { StudioPage } from '../pages/studio.js';

const root = document.getElementById('app');
try {
  root.replaceChildren();
  window.studio = new StudioPage(root); // also handy in the console: studio.stage, studio.mixer
} catch (err) {
  console.error(err);
  const p = document.createElement('p');
  p.className = 'cannot-run';
  p.textContent = err.message;
  root.replaceChildren(p);
}
