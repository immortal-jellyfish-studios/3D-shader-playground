import { range, color } from '../../../utils/schema.js';
import { GLSL_NOISE4 } from '../../glsl/noise4.glsl.js';
import { lampSchema } from '../../shared/touch-settings.js';
import { studioLit } from './studio-lit.js';

/* The Noise Lab's metal on any model. There the colours and contour lines follow the noise that bends the
   surface; here a pattern is added to it, so a model that keeps its shape gets them as well. */
export default studioLit({
  id: 'metal',
  label: 'Contour metal',
  phrase: 'in contour metal',
  about: 'Polished metal in two colours, valley and crest, with contour lines like a map. Follows the swell of the body.',
  schema: [
    color('refColor', 'crest', '#e8a33d', { hue: true }),
    color('baseColor', 'valley', '#1d2140', { hue: true }),
    range('metal', 'metal', 0, 1, 0.01, 0.9),
    range('gloss', 'gloss', 0, 1, 0.01, 0.86),
    range('contour', 'contour lines', 0, 1.5, 0.01, 0.3),
    range('rim', 'rim', 0, 1.5, 0.01, 0.55),
    { section: 'Pattern' },
    range('pattern', 'pattern', 0, 6, 0.05, 1.8, { help: 'the hills and valleys that are painted on' }),
    range('patternFreq', 'frequency', 0.05, 4, 0.01, 0.7),
    range('patternSpeed', 'speed', 0, 10, 0.05, 1),
    ...lampSchema(1),
  ],
  fragment: `
${GLSL_NOISE4}
void main(){
  vec3 N = sp_viewNormal(), W = sp_worldNormal(N), V = normalize(v_world - cameraPosition);
  float ndv = clamp(dot(W, -V), 0., 1.);
  float height = v_distort + .05 * u_pattern * snoise(vec4(sp_objectPoint(N) / u_modelRadius * 2.5 * u_patternFreq, u_time * .1 * u_patternSpeed));
  float h = height / (.05 * max(u_pattern, .6));             // -1 valley .. +1 crest
  float crest = smoothstep(-.35, .95, h);
  vec3 base = mix(u_baseColor, u_refColor, crest * crest) * v_tint;
  float cavity = mix(.35, 1., smoothstep(-.9, .25, h));

  vec3 L = normalize(u_light - v_world);
  vec3 refl = studioEnv(reflect(V, W), v_world, (1. - u_gloss) * .5);
  vec3 F0 = mix(vec3(.04), mix(vec3(.42), base * 2.2, .7), u_metal);
  vec3 F = F0 + (1. - F0) * pow(1. - ndv, 5.);
  float wrap = max(dot(W, L) * .75 + .25, 0.);
  vec3 col = base * (1. - u_metal * .55) * (.12 + wrap * u_lightCol * .95) + refl * F * cavity;
  col += u_refColor * pow(1. - ndv, 3.) * u_rim * (.35 + .65 * smoothstep(-.6, .8, W.y));

  if (u_contour > .001) {                                    // topographic lines
    float f = height * 44.;
    float w = fwidth(f);
    float line = 1. - smoothstep(0., 1.4, abs(fract(f - .5) - .5) / max(w, 1e-4));
    col += u_refColor * line * u_contour * (1. - smoothstep(.35, .8, w)) * (.4 + crest);
  }
  sp_out(min(col, 14.), N);
}`,
});
