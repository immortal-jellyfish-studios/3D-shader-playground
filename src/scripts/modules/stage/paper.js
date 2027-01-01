import * as THREE from 'three';
import { mulberry32 } from '../../utils/math.js';

/* A tileable sheet of paper, drawn on a canvas: cloudy tone, fibres and a few soft creases.
   Seeded, so it is the same sheet every time. `white` is its average brightness. */
let shared = null;

export function paperTexture(anisotropy) {
  if (shared) return shared;
  const random = mulberry32(11);
  const S = 512;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  const img = cx.createImageData(S, S);
  const d = img.data;
  const sample = (g, n, x, y) => {
    const fx = x * n;
    const fy = y * n;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const tx = fx - x0;
    const ty = fy - y0;
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);
    const at = (i, j) => g[(j % n) * n + (i % n)];
    return (at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx) * (1 - sy) + (at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx) * sy;
  };
  const octaves = [[6, 0.5], [24, 0.3], [96, 0.2]].map(([n, w]) => [Float32Array.from({ length: n * n }, random), n, w]);
  for (let y = 0, p = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      let v = 0;
      for (const [g, n, w] of octaves) v += sample(g, n, x / S, y / S) * w;
      const fibre = (random() - 0.5) * 0.07;
      const b = Math.max(0, Math.min(255, Math.round((0.87 + (v - 0.5) * 0.16 + fibre) * 255)));
      d[p++] = b;
      d[p++] = b;
      d[p++] = b;
      d[p++] = 255;
    }
  cx.putImageData(img, 0, 0);

  // creases: a light and a dark line side by side, like a fold catching the light
  cx.filter = 'blur(1.2px)';
  cx.lineWidth = 1.5;
  const line = (style, ox, oy, dx, dy) => {
    cx.strokeStyle = style;
    cx.beginPath();
    cx.moveTo(ox - dx, oy - dy);
    cx.lineTo(ox + dx, oy + dy);
    cx.stroke();
  };
  for (let i = 0; i < 4; i++) {
    const a = random() * Math.PI;
    const ox = random() * S;
    const oy = random() * S;
    const dx = Math.cos(a) * S * 2;
    const dy = Math.sin(a) * S * 2;
    line('rgba(0,0,0,0.10)', ox, oy, dx, dy);
    line('rgba(255,255,255,0.12)', ox - Math.sin(a) * 1.5, oy + Math.cos(a) * 1.5, dx, dy);
  }
  cx.filter = 'none';

  const px = cx.getImageData(0, 0, S, S).data;
  let sum = 0;
  for (let i = 0; i < px.length; i += 4) sum += (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255;
  const texture = new THREE.CanvasTexture(cv);
  texture.name = 'paper, drawn at load';
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = anisotropy;
  shared = { texture, white: sum / (px.length / 4) };
  return shared;
}
