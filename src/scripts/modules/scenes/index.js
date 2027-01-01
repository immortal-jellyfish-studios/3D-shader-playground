import { BallScene } from './ball.js';
import { BubblesScene } from './bubbles.js';
import { NoiseScene } from './noise.js';
import { ParallaxScene } from './parallax.js';
import { PALETTES } from '../shared/palettes.js';

/* The scene shelf: finished pieces with their own model, shader, camera and cursor behaviour. */
const palette = (fx, step) => {
  fx.paletteIndex = ((fx.paletteIndex || 0) + step + PALETTES.length) % PALETTES.length;
  return fx.paletteIndex;
};

export const SCENES = [
  {
    id: 'ball',
    label: 'Honey Ball',
    about:
      'A thick, refracting body with real absorption, so the middle runs deep and the edges glow. Press into it, stroke it, or drag to spin.',
    Scene: BallScene,
    actions: [
      { label: 'Pulse clockwise', run: (fx) => fx.pulse(true) },
      { label: 'Pulse back', run: (fx) => fx.pulse(false) },
      {
        label: 'Next palette',
        run: (fx) => {
          fx.swapPalette(palette(fx, 1));
          fx.pulse(true);
        },
      },
    ],
  },
  {
    id: 'bubbles',
    label: 'Bubble Field',
    about:
      'Soap-film bubbles that refract each other and the water behind them. Sweep the cursor to part them, click one to pop it, or hold on empty space to gather them and let go.',
    Scene: BubblesScene,
    actions: PALETTES.map((p, i) => ({ label: p.name[0].toUpperCase() + p.name.slice(1), run: (fx) => fx.setPalette(i) })),
  },
  {
    id: 'noise',
    label: 'Noise Lab',
    about:
      '4D simplex displacement with recomputed normals and contour lines that trace its height. Click and drag to stretch it like rubber skin, then let go and watch it snap back.',
    Scene: NoiseScene,
    actions: [],
  },
  {
    id: 'parallax',
    label: 'Camera Parallax',
    about:
      'Eased camera drift toward the cursor. A lamp follows the cursor and throws soft shadows, and blocks turn to face it. Click to send a shockwave through the grid.',
    Scene: ParallaxScene,
    actions: [],
  },
].map((s) => ({ ...s, schema: s.Scene.schema }));

export const sceneById = (id) => SCENES.find((s) => s.id === id);

/* Put a scene in an element. options: { params, state, quality: 'auto' | 0.5..1, onVisible } */
export function mountScene(holder, id, options = {}) {
  const entry = sceneById(id);
  if (!entry) throw new Error(`There is no scene called "${id}".`);
  const fx = new entry.Scene(holder, options);
  const io = new IntersectionObserver(
    (entries) => {
      const visible = entries[entries.length - 1].isIntersecting;
      fx.setVisible(visible);
      if (options.onVisible) options.onVisible(visible);
    },
    { threshold: 0.05 },
  );
  io.observe(holder);
  const ro = new ResizeObserver(() => {
    fx.resize();
    if (fx.visible) fx.step(0);
  });
  ro.observe(holder);
  const dispose = fx.dispose.bind(fx);
  fx.dispose = () => {
    io.disconnect();
    ro.disconnect();
    dispose();
  };
  return fx;
}

/* What each number in an exported scene state stands for. */
export { STATE_LAYOUT } from './state-layout.js';
