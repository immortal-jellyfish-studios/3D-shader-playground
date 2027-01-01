/* Finishing passes: bloom, tone curve, grain and the drawn looks. */
import { GLSL_COMMON } from './common.glsl.js';
import { GLSL_COLOUR } from './colour.glsl.js';

export const BRIGHT_FS = `
varying vec2 vUv;
uniform sampler2D u_tex;
uniform float u_display;
${GLSL_COLOUR}
void main(){
  vec2 e = .75 / vec2(textureSize(u_tex, 0)) * 2.;
  vec3 c = vec3(0.);
  for (int i = 0; i < 4; i++) {
    vec3 s = min(texture2D(u_tex, vUv + e * vec2(i < 2 ? -1. : 1., i == 0 || i == 2 ? -1. : 1.)).rgb, 8.);
    if (u_display > .5) s = toLinear(s);
    c += s / (1. + max(s.r, max(s.g, s.b)) * .25);             // tame fireflies
  }
  c *= .25;
  float b = max(c.r, max(c.g, c.b));
  gl_FragColor = vec4(c * smoothstep(.55, 1.3, b), 1.);
}
`;

export const GLOW_FS = `
// adds up the mip chain of the bright pass into one smooth glow
varying vec2 vUv;
uniform sampler2D u_tex;
vec4 cubic(float v){ vec4 n = vec4(1.,2.,3.,4.) - v, s = n*n*n; float x = s.x, y = s.y - 4.*s.x, z = s.z - 4.*s.y + 6.*s.x; return vec4(x, y, z, 6. - x - y - z) / 6.; }
vec3 bicubic(sampler2D t, vec2 uv, float lod){                  // smooth upsample of small mips
  vec2 size = vec2(textureSize(t, int(lod))), p = uv * size - .5, f = fract(p); p -= f;
  vec4 x = cubic(f.x), y = cubic(f.y), c = p.xxyy + vec2(-.5, 1.5).xyxy, s = vec4(x.xz + x.yw, y.xz + y.yw);
  vec4 o = (c + vec4(x.yw, y.yw) / s) / size.xxyy;
  float sx = s.x / (s.x + s.y), sy = s.z / (s.z + s.w);
  return mix(mix(textureLod(t, o.yw, lod).rgb, textureLod(t, o.xw, lod).rgb, sx),
             mix(textureLod(t, o.yz, lod).rgb, textureLod(t, o.xz, lod).rgb, sx), sy);
}
void main(){
  gl_FragColor = vec4(textureLod(u_tex, vUv, 0.).rgb * .30 + textureLod(u_tex, vUv, 1.).rgb * .26 + bicubic(u_tex, vUv, 2.) * .22
    + bicubic(u_tex, vUv, 3.) * .20 + bicubic(u_tex, vUv, 4.) * .18 + bicubic(u_tex, vUv, 5.) * .14, 1.);
}
`;

export const POST_FS = `
// bloom, tone curve, grain, and the drawn looks (toon / halftone / etch / hatch)
varying vec2 vUv;
uniform sampler2D u_scene, u_bloomTex;
uniform vec2 u_res;             // drawing-buffer pixels
uniform float u_dpr, u_time, u_exposure, u_bloom, u_vignette, u_grain, u_aberration;
uniform int u_style;            // 0 natural, 1 toon, 2 halftone, 3 etch, 4 hatch
uniform float u_styleScale;
uniform vec3 u_ink, u_paper;    // sRGB
uniform float u_display;        // 0: u_scene holds linear light, 1: it holds finished display colours
${GLSL_COMMON}
${GLSL_COLOUR}
vec3 tone(vec3 c){                                              // keeps authored colours, rolls off highlights
  float p = max(c.r, max(c.g, c.b)); const float s = .72;
  if (p < s) return c;
  float np = 1. - (1. - s) * (1. - s) / (p + 1. - 2. * s);
  return mix(vec3(np), c * np / p, 1. / (.18 * (p - np) + 1.));
}
// linear light goes through the tone curve; display colours are left as the shader drew them
vec3 grade(vec3 c){ return u_display > .5 ? clamp(toSRGB(c), 0., 1.) : toSRGB(tone(c)); }
vec3 light(vec3 c){ return u_display > .5 ? toLinear(c) : c; }
float luma(vec3 c){ return dot(c, vec3(.299, .587, .114)); }
vec3 look(vec2 uv){ return grade(light(texture2D(u_scene, uv).rgb) * u_exposure); }
vec2 tap(vec2 uv){ vec4 s = texture2D(u_scene, uv); return vec2(luma(grade(light(s.rgb) * u_exposure)), s.a); }
float edges(vec2 uv, float w){                                  // Sobel over brightness and over the surface id in alpha
  vec2 e = w * u_dpr / u_res;
  vec2 a = tap(uv + e*vec2(-1,-1)), b = tap(uv + e*vec2(0,-1)), c = tap(uv + e*vec2(1,-1)), d = tap(uv + e*vec2(-1,0)),
       f = tap(uv + e*vec2(1,0)), g = tap(uv + e*vec2(-1,1)), h = tap(uv + e*vec2(0,1)), i = tap(uv + e*vec2(1,1));
  vec2 gx = c + 2.*f + i - a - 2.*d - g, gy = g + 2.*h + i - a - 2.*b - c, m = sqrt(gx*gx + gy*gy);
  return max(smoothstep(.35, 1.1, m.x), smoothstep(.45, 1.2, m.y));
}
float stroke(vec2 p, float ang, float gap, float dark, float seed){
  float c = cos(ang), s = sin(ang); p = mat2(c, -s, s, c) * p;
  p.y += (vnoise(p * vec2(.012, .03) + seed) - .5) * gap * 1.6;
  float row = floor(p.y / gap), y = abs(fract(p.y / gap) - .5) * gap;
  float press = .55 + .6 * vnoise(vec2(p.x * .03 + row * 7.1, row + seed));
  return (1. - smoothstep(0., 1., y - dark * gap * .26 * press)) * smoothstep(0., .25, dark) * press;
}
void main(){
  vec2 fc = vUv * u_res / u_dpr;                                // css pixels
  vec2 c = vUv - .5;
  vec3 col;
  if (u_style == 0) {
    vec2 ca = c * dot(c, c) * u_aberration * .03;
    col = vec3(texture2D(u_scene, vUv + ca).r, texture2D(u_scene, vUv).g, texture2D(u_scene, vUv - ca).b);
    col = light(col);
    vec3 bl = texture2D(u_bloomTex, vUv).rgb;                   // glow, already combined at 1/4 size
    col = (col + bl * u_bloom) * u_exposure;
    col *= 1. - u_vignette * smoothstep(.15, .85, length(c * vec2(1., .9)) );
    col = grade(col);
  } else if (u_style == 1) {                                    // toon: soft-edged bands + ink outline
    vec3 s = look(vUv); float l = max(luma(s), .001), k = sqrt(l) * 4. / u_styleScale;
    k = (floor(k) + smoothstep(.44, .56, fract(k))) * u_styleScale / 4.;
    vec3 hue = mix(vec3(luma(s / l)), s / l, 1.25);
    col = mix(clamp(hue * k * k * 1.08, 0., 1.), u_ink, edges(vUv, 1.4));
  } else if (u_style == 2) {                                    // halftone: 20 degree grid, dot area follows brightness
    float g = 8. * u_styleScale; mat2 m = mat2(.9397, -.3420, .3420, .9397);
    vec2 q = m * fc, cell = (floor(q / g) + .5) * g;
    vec3 s = look(cell * m * u_dpr / u_res);
    float r = sqrt(clamp(luma(s) * 1.25, 0., 1.)) * g * .68;
    vec3 ink = s / max(max(s.r, max(s.g, s.b)), .02);
    col = mix(u_ink, mix(u_paper, ink, .8), (1. - smoothstep(r - .7, r + .7, length(q - cell))) * step(.6, r));
  } else {
    float grain = vnoise(fc * .9) * .6 + vnoise(fc * .28) * .4;
    vec2 wob = (vec2(vnoise(fc * .035), vnoise(fc * .035 + 40.)) - .5) * 3.4 * u_dpr / u_res * (u_style == 3 ? 2. : 1.);
    vec4 s = texture2D(u_scene, vUv + wob);
    float dark = 1. - luma(grade(light(s.rgb) * u_exposure));
    dark = s.a < .2 ? smoothstep(.35, 1.2, dark) * .13 : pow(dark, 1.25);
    float ink = edges(vUv + wob, 1.2);
    ink = max(ink, edges(vUv - wob * .8, 1.) * .6);
    float gap = 6.5 * u_styleScale;
    if (u_style == 3) {                                         // etch: fine parallel lines whose weight carries the tone
      ink = max(ink, stroke(fc, .55, gap * .72, dark * 1.25, 3.));
    } else {                                                    // hatch: pen layers added as it gets darker
      ink = max(ink, stroke(fc, .72, gap, clamp(dark * 1.3, 0., .8), 1.) * .85);
      ink = max(ink, stroke(fc, -.35, gap * 1.2, clamp((dark - .42) * 1.7, 0., .8), 9.) * .8);
      ink = max(ink, stroke(fc, 1.75, gap * 1.35, clamp((dark - .70) * 2.6, 0., .9), 17.) * .8);
    }
    ink *= smoothstep(.12, .42, grain + .12);
    col = mix(u_paper * (.965 + .05 * grain), u_ink, clamp(ink, 0., 1.));
  }
  col += (hash21(gl_FragCoord.xy + fract(u_time * .001) * 91.) - .5) * (u_grain * .12 + 1. / 255.);
  gl_FragColor = vec4(col, 1.);
}
`;
