import { SK_GLSL, REVEAL_GLSL } from './scribble.glsl.js';

/* Paper sheet under the model: a textured plane whose creases wash out with the ink. */
export const SHEET_VS = `
  varying vec2 vUv;
  varying vec3 vWorld;
  void main() {
    vUv = uv;
    vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
export const SHEET_FS = `
  uniform sampler2D uMap;
  uniform vec3 uTint;
  uniform float uStrength, uContrast, uRepeat, uRotation, uFade, uWhite, uAspect;
  varying vec2 vUv;
  varying vec3 vWorld;
  ` + SK_GLSL + REVEAL_GLSL + `
  void main() {
    float c = cos(uRotation), s = sin(uRotation);
    vec2 uv = mat2(c, -s, s, c) * (vUv - 0.5) * vec2(1.0, uAspect) * uRepeat + 0.5;   // keep the texture's proportions
    // the texture's creases and grain as a brightness multiplier around 1.0, relative to its average
    float l = dot(texture2D(uMap, uv).rgb, vec3(0.2126, 0.7152, 0.0722)) / uWhite;
    float strength = uStrength * mix(1.0, sk_reveal(vWorld).x, uRevealPaper);   // the creases wash out with the ink
    float shade = mix(1.0, (l - 1.0) * uContrast + 1.0, strength);
    // fade the sheet's edges into the background
    vec2 e = abs(vUv - 0.5) * 2.0;
    float alpha = 1.0 - smoothstep(1.0 - uFade, 1.0, max(e.x, e.y));
    gl_FragColor = LinearTosRGB(vec4(uTint * shade, alpha));
  }
`;
