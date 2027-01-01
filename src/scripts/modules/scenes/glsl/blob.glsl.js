/* Honey ball and noise lab: the displaced sphere and its two surfaces. */
import { GLSL_NOISE4 } from '../../glsl/noise4.glsl.js';
import { GLSL_STUDIO } from '../../glsl/studio.glsl.js';
import { GLSL_REFRACT } from '../../glsl/refract.glsl.js';

export const BLOB_VS = `
varying vec3 vWorldPos;
varying vec3 vWorldN;
varying float vHeight;

uniform float u_time;
uniform float u_speed1;
uniform float u_freq1;
uniform float u_amp1;
uniform vec3  u_hit;         // object-space direction under the cursor
uniform float u_press;       // + = finger pushes in, - = surface reaches out to the cursor
uniform float u_touchSize;   // radius of the contact patch (chord length on a unit sphere)
uniform vec3  u_smear;        // object-space smear, follows cursor velocity
uniform vec4  u_stretch;     // xyz axis, w amount (volume-preserving squash & stretch)
uniform float u_excite;      // extra fine noise under the cursor
uniform vec4  u_ripples[8];  // xyz origin direction, w age in seconds (< 0 = free slot)
uniform float u_rippleAmp[8];
#ifdef STRETCH
uniform vec4  u_grabA[3];    // xyz grabbed spot (unit direction), w 1 = in use; several so a new grab can start while the last one still wobbles
uniform vec3  u_grabP[3];    // how far the grabbed point has been pulled
uniform vec3  u_grabB[3];    // the rest of the body, following late
uniform float u_grabSize;    // how much skin comes along (chord length on a unit sphere)
uniform float u_wrinkle;
#endif
float g_height;              // noise height of the last distorted() call, before stretching
${GLSL_NOISE4}

vec3 orthogonal(vec3 v){
  return normalize(abs(v.x) > abs(v.z) ? vec3(-v.y, v.x, 0.) : vec3(0., -v.z, v.y));
}

vec3 distorted(vec3 p){
  vec3 d = normalize(p);
  float t = u_time * .0001 * u_speed1;
  float n = snoise(vec4(p * u_freq1, t)) * .05 * u_amp1;

  // contact patch: a dent with a raised collar, like a finger in something thick
  float c = length(d - u_hit), s = u_touchSize;
  float patch_ = exp(-c * c / (s * s));
  float collar = exp(-pow((c - s * 1.7) / (s * .7), 2.));
  n += u_press > 0. ? u_press * (-.20 * patch_ + .055 * collar) : -u_press * .20 * patch_;
  if (u_excite > .001) n += u_excite * patch_ * snoise(vec4(p * u_freq1 * 2.6, t * 3. + 9.)) * .05;

  // ripples travel over the surface and die out
  for (int i = 0; i < 8; i++) {
    float age = u_ripples[i].w;
    if (age < 0.) continue;
    float x = length(d - u_ripples[i].xyz) - age * 1.15;
    n += u_rippleAmp[i] * .055 * sin(x * 15.) * exp(-x * x * 16.) * exp(-age * 1.5) * smoothstep(0., .12, age);
  }

  vec3 q = p * (1. + n) + u_smear * patch_;
  g_height = n;
#ifdef STRETCH
  for (int i = 0; i < 3; i++) {
    if (u_grabA[i].w < .5) continue;
    vec3 a = u_grabA[i].xyz, P = u_grabP[i], B = u_grabB[i];
    P -= a * min(dot(P, a) + .25, 0.) * .65;                 // recoil may dimple the surface, not punch a crater
    float g = length(d - a), len = length(P), tension = len / (length(p) + len * .5);
    // skin runs in a taut cone to the grabbed point; a longer pull recruits more of it
    float k = 1. - (sqrt(g * g + .0035) - .0592) / min(u_grabSize * (1. + .55 * tension), 1.95);
    k = pow(max(k, 0.), 1.9 + .5 * tension);
    float body = exp(-g * g * .55) - .12;                    // far side gives way the other way
    q += B * body + (P - B * .88) * k;
    // folds fan out from the grabbed point, deepest on the side being dragged taut
    vec3 e = d - a * dot(d, a); float el = length(e);
    if (tension > .02 && el > .02) {
      e /= el;
      float trail = 1. - .75 * smoothstep(-.7, .6, dot(e, P / len));
      float zone = smoothstep(.10, .55, g) * (1. - smoothstep(1.05, 1.8, g));
      float f = snoise(vec4(e * 3.1 + a * 5., g * .6));
      float fold = 1.1 - 2.2 * sqrt(f * f + .03);              // rounded ridges
      q += p * fold * zone * trail * tension * u_wrinkle * .042;
    }
    g_height += tension * k * .07;
  }
#endif
  float along = dot(q, u_stretch.xyz), k = u_stretch.w;
  return q * (1. - k * .5) + u_stretch.xyz * along * k * 1.5;
}

void main(){
  vec3 n = normalize(position);
  vec3 p = distorted(position);
  vHeight = g_height;
  vec3 t1 = orthogonal(n), t2 = normalize(cross(n, t1));
  const float e = .02;
  vec3 a = distorted(position + t1 * e), b = distorted(position + t2 * e);
  vWorldN = mat3(modelMatrix) * normalize(cross(a - p, b - p));
  vec4 w = modelMatrix * vec4(p, 1.);
  vWorldPos = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const HONEY_FS = `
varying vec3 vWorldPos;
varying vec3 vWorldN;
varying float vHeight;
uniform sampler2D u_behind;     // backdrop + bubbles, mip-mapped (mips = blur levels)
uniform vec3  u_center;
uniform float u_radius;
uniform float u_trans;          // 0..1 palette swap progress, wobbles the ior
uniform float u_ior;
uniform float u_blur;
uniform float u_dispersion;
uniform float u_density;        // how much honey the light has to cross
uniform float u_glow;           // light carried inside the body
uniform float u_gloss;
uniform float u_rim;
uniform float u_tintInt;
uniform float u_lightfac;
uniform vec3  u_targColor;
uniform vec3  u_refColor;
uniform vec3  u_palMid;
uniform vec3  u_palLight;
uniform vec3  u_palHi;
${GLSL_STUDIO}
${GLSL_REFRACT}

void main(){
  vec3 N = normalize(vWorldN), V = normalize(vWorldPos - cameraPosition);
  float ndv = clamp(dot(N, -V), 0., 1.);
  float ior = u_ior + (1. - cos(u_trans * 6.2831853)) * .1;
  float lod = u_blur * 10.;

  // body: refracted scene, split per channel for dispersion
  vec3 body = refracted(u_behind, vWorldPos, V, N, u_radius, ior, 5., u_dispersion, lod);

  // Beer-Lambert absorption: thick middle goes deep amber, thin edges stay bright
  float thick = clamp(ndv * (1. + vHeight * 2.), 0., 1.3);
  vec3 sigma = 1.02 - pow(u_palLight / max(max(u_palLight.r, u_palLight.g), max(u_palLight.b, .001)), vec3(.42));
  body *= exp(-sigma * thick * u_density * 2.3) * mix(1., .62, thick * min(u_density, 1.5) * .6);
  body = mix(body, u_targColor * (.35 + dot(body, vec3(.6))), u_tintInt);

  // lamp light entering near the cursor and pooling on the far side of the body
  vec3 Lc = normalize(u_light - u_center), L = normalize(u_light - vWorldPos);
  float facing = max(dot(N, L), 0.);
  float pool = pow(max(dot(N, normalize(vec3(-Lc.xy * 1.25, .55))), 0.), 6.);
  float skin = pow(1. - ndv, 1.6) * (.35 + .65 * facing);
  body += u_glow * u_lightCol * (u_palLight * pool * .62 + u_palLight * skin * .20 + u_palMid * pow(facing, 5.) * .10);

  // coat
  float rough = (1. - u_gloss) * .5;
  vec3 R = reflect(V, N);
  float F = schlick(ndv, .045);
  vec3 refl = studioEnv(R, vWorldPos, rough);
  vec3 col = body * (1. - F) + refl * F * 2.6;
  float rim = pow(1. - ndv, 3.);
  vec3 rimCol = u_refColor * mix(u_palLight, vec3(1.), .45) * (.45 + .75 * smoothstep(-.5, .8, N.y + N.x * .3));
  col = mix(col, rimCol, clamp(rim * u_rim, 0., 1.));

  gl_FragColor = vec4(min(col * u_lightfac, 14.), .4 + .6 * ndv);   // alpha = surface id for the outline styles
}
`;

export const NOISE_FS = `
varying vec3 vWorldPos;
varying vec3 vWorldN;
varying float vHeight;
uniform vec3  u_baseColor;     // valleys
uniform vec3  u_refColor;      // crests + rim
uniform float u_metal;
uniform float u_gloss;
uniform float u_rim;
uniform float u_contour;
uniform float u_amp1;
${GLSL_STUDIO}
void main(){
  vec3 N = normalize(vWorldN), V = normalize(vWorldPos - cameraPosition);
  float ndv = clamp(dot(N, -V), 0., 1.);
  float h = vHeight / (.05 * max(u_amp1, .6));              // -1 valley .. +1 crest
  float crest = smoothstep(-.35, .95, h);
  vec3 base = mix(u_baseColor, u_refColor, crest * crest);
  float cavity = mix(.35, 1., smoothstep(-.9, .25, h));

  vec3 L = normalize(u_light - vWorldPos);
  float rough = (1. - u_gloss) * .5;
  vec3 refl = studioEnv(reflect(V, N), vWorldPos, rough);
  vec3 F0 = mix(vec3(.04), mix(vec3(.42), base * 2.2, .7), u_metal);
  vec3 F = F0 + (1. - F0) * pow(1. - ndv, 5.);
  float wrap = max(dot(N, L) * .75 + .25, 0.);
  vec3 col = base * (1. - u_metal * .55) * (.12 + wrap * u_lightCol * .95) + refl * F * cavity;
  col += u_refColor * pow(1. - ndv, 3.) * u_rim * (.35 + .65 * smoothstep(-.6, .8, N.y));

  if (u_contour > .001) {                                    // topographic lines of the displacement field
    float f = vHeight * 44.;
    float w = fwidth(f);
    float line = 1. - smoothstep(0., 1.4, abs(fract(f - .5) - .5) / max(w, 1e-4));
    col += u_refColor * line * u_contour * (1. - smoothstep(.35, .8, w)) * (.4 + crest);
  }
  gl_FragColor = vec4(min(col, 14.), .4 + .6 * ndv);
}
`;
