import { GLSL_NOISE4 } from './noise4.glsl.js';
import { GLSL_PERLIN3 } from './perlin3.glsl.js';

/* How a body bends the model, in the vertex shader. Every shader includes this, so every body works with
   every shader. SP_BLOB and SP_SKIN are switched on by the body that is in use. */
export const GLSL_DEFORM = `
varying float v_distort;         // how far the surface has been pushed out here
uniform float u_modelRadius;
uniform float u_thickness;       // about half as thick as the model is: a ball's radius, a little over a tube's

#ifdef SP_BLOB
uniform float u_blobTime, u_blobDensity, u_blobStrength, u_blobFrequency, u_blobAmplitude;
${GLSL_PERLIN3}
void sp_deform(inout vec3 p, inout vec3 n, vec2 st){
  float d = pnoise((n + u_blobTime) * u_blobDensity, vec3(10.)) * u_blobStrength;
  mat3 twist = rot3Y(sin(mod(st.y * u_blobFrequency + u_blobTime, 6.2831853)) * u_blobAmplitude);
  p = twist * (p + n * d);
  n = twist * n;
  v_distort = d;
}
#endif

#ifdef SP_SKIN
// The honey ball's and noise lab's skin, rewritten for any mesh: positions are measured in model radii
// and the surface moves along its own normal instead of away from the centre of a sphere.
uniform float u_skinTime, u_skinFreq, u_skinAmp, u_press, u_touchSize, u_excite, u_grabSize, u_wrinkle;
uniform vec3  u_hit;             // touched spot
uniform vec3  u_smear;           // surface dragged along by fast strokes
uniform vec4  u_stretch;         // xyz axis, w amount (keeps its volume)
uniform vec4  u_ripples[8];      // xyz origin, w age in seconds (< 0 = free slot)
uniform float u_rippleAmp[8];
uniform vec4  u_grabA[3];        // xyz grabbed spot, w 1 = in use
uniform vec3  u_grabP[3];        // how far the grabbed spot has been pulled
uniform vec3  u_grabB[3];        // the rest of the body, following late
${GLSL_NOISE4}
vec3 sp_skin(vec3 p, vec3 n){
  float R = u_modelRadius;
  vec3 d = p / R;
  float h = snoise(vec4(d * 2.5 * u_skinFreq, u_skinTime)) * .05 * u_skinAmp;

  // contact patch: a dent with a raised collar, like a finger in something thick
  float c = length(d - u_hit), s = u_touchSize, dent = exp(-c * c / (s * s));
  float collar = exp(-pow((c - s * 1.7) / (s * .7), 2.));
  h += u_press > 0. ? u_press * (-.20 * dent + .055 * collar) : -u_press * .20 * dent;
  if (u_excite > .001) h += u_excite * dent * snoise(vec4(d * 6.5 * u_skinFreq, u_skinTime * 3. + 9.)) * .05;

  // ripples travel over the surface and die out
  for (int i = 0; i < 8; i++) {
    float age = u_ripples[i].w;
    if (age < 0.) continue;
    float x = length(d - u_ripples[i].xyz) - age * 1.15;
    h += u_rippleAmp[i] * .055 * sin(x * 15.) * exp(-x * x * 16.) * exp(-age * 1.5) * smoothstep(0., .12, age);
  }
  vec3 q = p + n * h * u_thickness + u_smear * dent;
  v_distort = h;

  for (int i = 0; i < 3; i++) {
    if (u_grabA[i].w < .5) continue;
    vec3 a = u_grabA[i].xyz, axis = normalize(a + 1e-5), P = u_grabP[i], B = u_grabB[i];
    P -= axis * min(dot(P, axis) + .1 * R, 0.) * .65;        // recoil may dimple the surface, not punch a crater
    float g = length(d - a), len = length(P), tension = len / (R + len * .5);
    // skin runs in a taut cone to the grabbed spot; a longer pull recruits more of it
    float k = 1. - (sqrt(g * g + .0035) - .0592) / min(u_grabSize * (1. + .55 * tension), 1.95);
    k = pow(max(k, 0.), 1.9 + .5 * tension);
    float body = exp(-g * g * .55) - .12;                    // far side gives way the other way
    q += B * body + (P - B * .88) * k;
    // folds fan out from the grabbed spot, deepest on the side being dragged taut
    vec3 e = d - axis * dot(d, axis); float el = length(e);
    if (tension > .02 && el > .02) {
      e /= el;
      float trail = 1. - .75 * smoothstep(-.7, .6, dot(e, P / len));
      float zone = smoothstep(.10, .55, g) * (1. - smoothstep(1.05, 1.8, g));
      float f = snoise(vec4(e * 3.1 + a * 5., g * .6));
      q += n * u_thickness * (1.1 - 2.2 * sqrt(f * f + .03)) * zone * trail * tension * u_wrinkle * .042;
    }
    v_distort += tension * k * .07;
  }
  float along = dot(q, u_stretch.xyz), k = u_stretch.w;
  return q * (1. - k * .5) + u_stretch.xyz * along * k * 1.5;
}
void sp_deform(inout vec3 p, inout vec3 n, vec2 st){
  // two short steps along the surface show which way it faces after bending
  vec3 t1 = normalize(abs(n.x) > abs(n.z) ? vec3(-n.y, n.x, 0.) : vec3(0., -n.z, n.y)), t2 = normalize(cross(n, t1));
  float e = .008 * u_modelRadius;
  vec3 a = sp_skin(p + t1 * e, n), b = sp_skin(p + t2 * e, n), q = sp_skin(p, n);
  p = q;
  n = normalize(cross(a - q, b - q));
}
#endif
`;
