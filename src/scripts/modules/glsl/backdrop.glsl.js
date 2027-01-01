/* Backdrops: the liquid gradient, the halo, and a plain copy. */
import { GLSL_COMMON } from './common.glsl.js';
import { GLSL_COLOUR } from './colour.glsl.js';

export const FIELD_FS = `
// slow-moving liquid gradient built from a five-colour palette; ripples bend it
varying vec2 vUv;
uniform vec3 u_palDeep, u_palMid, u_palLight, u_palHi, u_palLow;
uniform float u_time, u_aspect, u_flow, u_rippleAmt;
uniform sampler2D u_waterTex;
uniform vec2 u_ptr;
uniform float u_ptrGlow;
${GLSL_COMMON}
void main(){
  vec2 g = vec2(0.);
  if (u_rippleAmt > 0.) {
    vec2 e = 1. / vec2(textureSize(u_waterTex, 0));
    g = vec2(texture2D(u_waterTex, vUv + vec2(e.x,0.)).r - texture2D(u_waterTex, vUv - vec2(e.x,0.)).r,
             texture2D(u_waterTex, vUv + vec2(0.,e.y)).r - texture2D(u_waterTex, vUv - vec2(0.,e.y)).r) * u_rippleAmt;
  }
  vec2 uv = vUv - g * .22;
  vec2 p = (uv - .5) * vec2(u_aspect, 1.) * 1.7;
  float t = u_time * .00006 * u_flow;
  vec2 q = vec2(fbm(p * .9 + vec2(t, 0.)), fbm(p * .9 + vec2(5.2, 1.3 - t)));
  float f = fbm(p * .8 + q * 1.7 + vec2(t * .7, 2.));
  float s = clamp((uv.x * .55 + uv.y * .75) * .62 - .02 + (f - .47) * 1.25, 0., 1.);
  float strand = pow(1. - abs(2. * fbm(p * 1.5 + q * 2.6 - t) - .94), 7.);
  vec3 c = mix(u_palDeep, u_palMid, smoothstep(0., .5, s));
  c = mix(c, u_palLight, smoothstep(.45, 1., s));
  c = mix(c, u_palLow, smoothstep(.52, .78, q.y) * .65);
  c = mix(c, u_palHi, pow(smoothstep(.54, .90, q.x + (f - .5) * .5), 2.) * .6);
  c += u_palLight * strand * .16 * (.25 + s);
  vec2 d = (vUv - u_ptr) * vec2(u_aspect, 1.);
  c += u_palLight * exp(-dot(d,d) * 9.) * u_ptrGlow * .22;
  float glint = dot(normalize(vec3(-g * 5., 1.)), normalize(vec3(d * -1.6, .9))) - dot(vec3(0,0,1), normalize(vec3(d * -1.6, .9)));
  c += (u_palHi * .7 + .15) * clamp(glint, 0., 1.) * 1.6;
  c *= 1. - clamp(-glint, 0., 1.) * .55;
  gl_FragColor = vec4(c, 0.);
}
`;

export const COPY_FS = `
varying vec2 vUv;
uniform sampler2D u_tex;
uniform float u_display;      // 1: the scene is drawn in display colours, so encode the backdrop to match
${GLSL_COLOUR}
void main(){ vec3 c = textureLod(u_tex, vUv, 0.).rgb; gl_FragColor = vec4(u_display > .5 ? toSRGB(c) : c, 0.); }
`;

export const HALO_FS = `
varying vec2 vUv;
uniform vec3 u_bgColor, u_halo;
uniform float u_haloAmt, u_aspect;
uniform vec2 u_ptr;
uniform vec2 u_centerUv;
void main(){
  vec2 a = vec2(u_aspect, 1.);
  vec2 d = (vUv - mix(u_centerUv, u_ptr, .22)) * a, e = (vUv - u_ptr) * a;
  float h = exp(-dot(d,d) * 4.2) * .20 + exp(-dot(e,e) * 9.) * .05;
  gl_FragColor = vec4(u_bgColor + u_halo * h * u_haloAmt, 0.);
}
`;
