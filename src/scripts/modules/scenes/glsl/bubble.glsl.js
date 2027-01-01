/* Instanced bubbles and the spray from a popped one. */
import { GLSL_NOISE4 } from '../../glsl/noise4.glsl.js';
import { GLSL_COMMON } from '../../glsl/common.glsl.js';
import { GLSL_STUDIO } from '../../glsl/studio.glsl.js';
import { GLSL_REFRACT } from '../../glsl/refract.glsl.js';

export const BUBBLE_VS = `
attribute vec4 a_info;    // x seed, y pop 0..1, z world radius, w unused
attribute vec4 a_axis;    // xyz wobble axis, w signed wobble
varying vec3 vWorldPos;
varying vec3 vWorldN;
varying vec3 vObj;
varying vec4 vInfo;
uniform float u_time, u_speed1, u_freq1, u_amp1;
${GLSL_NOISE4}
vec3 orthogonal(vec3 v){
  return normalize(abs(v.x) > abs(v.z) ? vec3(-v.y, v.x, 0.) : vec3(0., -v.z, v.y));
}
vec3 distorted(vec3 p){
  vec3 d = normalize(p);
  float n = snoise(vec4(p * u_freq1 + a_info.x * 31., u_time * .0001 * u_speed1 + a_info.x * 7.)) * .05 * u_amp1;
  float m = dot(d, a_axis.xyz);
  n += a_axis.w * (1.5 * m * m - .5);                       // sphere's first ringing mode
  n += a_info.y * .16;
  return (instanceMatrix * vec4(p * (1. + n), 1.)).xyz;
}
void main(){
  vec3 n = normalize(position), p = distorted(position);
  vec3 t1 = orthogonal(n), t2 = normalize(cross(n, t1));
  const float e = .03;
  vWorldN = normalize(cross(distorted(position + t1 * e) - p, distorted(position + t2 * e) - p));
  vWorldPos = p; vObj = n; vInfo = a_info;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}
`;

export const BUBBLE_FS = `
varying vec3 vWorldPos;
varying vec3 vWorldN;
varying vec3 vObj;
varying vec4 vInfo;
uniform sampler2D u_behind;
uniform float u_time, u_ior, u_blur, u_film, u_rim, u_dispersion;
uniform vec3 u_refColor, u_palLight;
${GLSL_COMMON}
${GLSL_STUDIO}
${GLSL_REFRACT}
void main(){
  // popping: the film tears open along a noise front with a bright wet edge
  float tear = 0.;
  if (vInfo.y > 0.) {
    float n = vnoise(vObj.xy * 3.5 + vInfo.x * 50.) * .6 + vnoise(vObj.yz * 8. + vInfo.x * 20.) * .4;
    float k = n - vInfo.y * 1.15 + .08;
    if (k < 0.) discard;
    tear = 1. - smoothstep(0., .16, k);
  }
  vec3 N = normalize(vWorldN), V = normalize(vWorldPos - cameraPosition);
  float ndv = clamp(dot(N, -V), 0., 1.), R0 = vInfo.z;
  float lod = u_blur * 9.;
  vec3 col = refracted(u_behind, vWorldPos, V, N, R0, u_ior, 3., u_dispersion, lod);
  col *= mix(.80, 1.06, smoothstep(0., .75, ndv));           // slightly darker shell gives volume

  // thin-film interference: thickness drains downward and swirls
  float swirl = vnoise(vObj.xy * 1.6 + vec2(vInfo.x * 40., u_time * .00012)) * .65 + vnoise(vObj.xy * 3.7 + vInfo.x * 9.) * .35 - .5;
  float thick = 1.25 + vObj.y * -.55 + swirl * 1.5;
  float cosT = sqrt(1. - (1. - ndv * ndv) / 1.77);
  vec3 film = .5 + .5 * cos(2. * PI * (thick * 2.66 * cosT / vec3(.65, .54, .45) + .5));
  float F = schlick(ndv, .035);

  vec3 R = reflect(V, N);
  vec3 front = studioEnv(R, vWorldPos, .0);
  vec3 back = vec3(6.) * windowBox(vec3(-R.xy, R.z), .05);   // far wall mirrors the studio upside-down
  vec3 tint = mix(vec3(1.), film * 1.7, u_film);
  col += front * tint * (F * 1.3 + .10) + back * tint * .055;
  col += film * u_film * pow(1. - ndv, 1.7) * (.12 + .5 * u_palLight);
  col = mix(col, u_refColor, clamp(pow(1. - ndv, 3.4) * u_rim, 0., 1.) * (.45 + .55 * smoothstep(-.8, .7, N.y)));

  // lamp caustic: focused spot opposite the cursor light
  vec3 L = normalize(u_light - vWorldPos);
  col += u_palLight * u_lightCol * pow(max(dot(N, normalize(vec3(-L.xy, .5))), 0.), 16.) * .40;
  col += (u_refColor + film * .5) * tear * 1.8;
  gl_FragColor = vec4(min(col, 14.), .4 + .6 * ndv);
}
`;

export const DROPLET_VS = `
attribute vec2 a_life;     // x 0..1 remaining, y world size
varying float vLife;
uniform float u_pxPerUnit;
void main(){
  vLife = a_life.x;
  vec4 mv = modelViewMatrix * vec4(position, 1.);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = a_life.x > 0. ? max(a_life.y * u_pxPerUnit / -mv.z * (.4 + .6 * a_life.x), 1.5) : 0.;
}
`;
export const DROPLET_FS = `
varying float vLife;
uniform vec3 u_refColor;
void main(){
  vec2 p = gl_PointCoord * 2. - 1.;
  float r = dot(p, p);
  if (r > 1. || vLife <= 0.) discard;
  float rim = smoothstep(.35, 1., r), glint = exp(-dot(p - vec2(-.35, -.4), p - vec2(-.35, -.4)) * 14.);
  gl_FragColor = vec4(u_refColor * (rim * .7 + glint * 3. + .08) * smoothstep(0., .35, vLife), (1. - smoothstep(.8, 1., r)) * (.25 + rim * .6 + glint));
}
`;
