import * as THREE from 'three';

/* The cloud texture sketch and etch wobble their lines with. Starts as plain noise and is swapped for the
   picture once that has loaded, so nothing waits for it. */
const CLOUD_URL = new URL('../../../assets/images/cloud-noise.png', import.meta.url).href;
let shared = null;

function plainNoise() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const cx = cv.getContext('2d');
  const img = cx.createImageData(256, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.floor(Math.random() * 255);
    img.data[i + 3] = 255;
  }
  cx.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(cv);
}

export function cloudTexture() {
  if (shared) return shared;
  const repeat = (t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.name = 'cloud-noise.png';
    return t;
  };
  shared = { value: repeat(plainNoise()), ready: null };
  shared.ready = new Promise((done) => {
    new THREE.TextureLoader().load(
      CLOUD_URL,
      (t) => {
        shared.value = repeat(t);
        done(true);
      },
      undefined,
      () => {
        console.warn('cloud-noise.png could not be loaded; using plain noise instead.');
        done(false);
      },
    );
  });
  return shared;
}
