/* Parallax blocks and the wall behind them. */
import { GLSL_STUDIO } from '../../glsl/studio.glsl.js';

export const BLOCK_VS = `
#define COUNT 35
varying vec3 vWorldPos;
varying vec3 vWorldN;
varying vec3 vInfo;
varying vec3 vShade;           // x ambient occlusion, y lamp shadow, z colour bleed from the centre block
uniform vec4 u_occ[COUNT];     // every block as a sphere: xyz centre, w radius
uniform vec3 u_light;
uniform float u_shadow, u_ao;
#ifdef USE_INSTANCING
attribute vec3 a_info;         // x accent 0/1, y hover 0..1, z own index
#endif
void main(){
#ifdef USE_INSTANCING
  vInfo = a_info;
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.);
  vWorldN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
#else
  vInfo = vec3(0., 0., -1.);
  vec4 w = modelMatrix * vec4(position, 1.);
  vWorldN = normalize(mat3(modelMatrix) * normal);
#endif
  vWorldPos = w.xyz;
  // soft enough to be worked out per vertex, which is far cheaper than per pixel
  vec3 toL = u_light - w.xyz; float dist = length(toL); vec3 L = toL / dist;
  vShade = vec3(1., 1., 0.);
  for (int i = 0; i < COUNT; i++) {
    if (abs(float(i) - vInfo.z) < .5) continue;
    vec3 d = u_occ[i].xyz - w.xyz;
    float r = u_occ[i].w, l2 = dot(d, d), t = dot(d, L);
    float nd = max(dot(vWorldN, d), 0.) / sqrt(l2) * min(r * r / l2, 1.);
    vShade.x *= 1. - nd * u_ao;
    if (i == 17) vShade.z = nd * 1.1;
    if (t > 0. && t < dist) vShade.y *= mix(1., smoothstep(r * .80 - t * .03, r * 1.12 + t * .10, length(d - L * t)), u_shadow);
  }
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
export const BLOCK_FS = `
varying vec3 vWorldPos;
varying vec3 vWorldN;
varying vec3 vInfo;
varying vec3 vShade;
uniform vec3 u_baseColor, u_accent, u_bgColor;
uniform float u_gloss, u_hoverGlow;
${GLSL_STUDIO}
void main(){
  bool wall = vInfo.z < 0.;
  vec3 N = normalize(vWorldN), V = normalize(vWorldPos - cameraPosition);
  float ndv = clamp(dot(N, -V), 0., 1.);
  vec3 toL = u_light - vWorldPos; float dist = length(toL); vec3 L = toL / dist;
  float ao = vShade.x, sh = vShade.y; vec3 bounce = u_accent * vShade.z;

  vec3 albedo = wall ? u_bgColor * 4. + .006 : mix(u_baseColor, u_accent, vInfo.x);
  float gloss = wall ? .25 : u_gloss, rough = (1. - gloss) * .5;
  float att = wall ? 75. / (45. + dist * dist * .55) : 34. / (13. + dist * dist);
  float diff = max(dot(N, L), 0.) * att * sh;
  vec3 col = albedo * (u_lightCol * diff * 1.5 + mix(u_envLow, u_envHigh, N.y * .5 + .5) * 1.6 * ao + bounce);
  vec3 H = normalize(L - V);
  float sp = pow(max(dot(N, H), 0.), mix(12., 420., gloss * gloss));
  float F = schlick(ndv, .045);
  col += u_lightCol * sp * sh * att * mix(.05, 1.2, gloss) * (wall ? .15 : 1.);
  if (!wall) {
    col += studioEnv(reflect(V, N), vWorldPos, rough) * F * mix(.5, 1.6, gloss) * ao;
    col += mix(u_accent, albedo, vInfo.x) * vInfo.y * u_hoverGlow * (vInfo.x > .5 ? .22 : .05 + .75 * pow(1. - ndv, 2.5));
  }
  float fog = wall ? 0. : smoothstep(-1., -6.5, vWorldPos.z) * .55;
  col = mix(col, u_bgColor, fog);
  gl_FragColor = vec4(min(col, 14.), wall ? 0. : .4 + .6 * ndv);
}
`;
