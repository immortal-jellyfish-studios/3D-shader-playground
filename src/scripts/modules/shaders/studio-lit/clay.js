import { range, color } from '../../../utils/schema.js';
import { lampSchema } from '../../shared/touch-settings.js';
import { studioLit } from './studio-lit.js';

/* The Camera Parallax blocks' glazed clay on any model. */
export default studioLit({
  id: 'clay',
  label: 'Glazed clay',
  phrase: 'in glazed clay',
  about: 'Matt clay under a soft glaze, lit by the lamp under the cursor.',
  schema: [
    color('baseColor', 'clay', '#e8a33d', { hue: true }),
    color('accent', 'glow colour', '#ffd9a0'),
    range('gloss', 'gloss', 0, 1, 0.01, 0.72),
    range('hoverGlow', 'glow under the cursor', 0, 3, 0.01, 0.8),
    range('ao', 'dark hollows', 0, 1, 0.01, 0.8, { help: 'shades the dents of a Blob or Rubber skin body' }),
    ...lampSchema(1.3),
  ],
  own(stage) {
    const active = { value: 0 };
    return { uniforms: { u_active: active }, tick: () => (active.value = stage.pointer.active) };
  },
  fragment: `
uniform float u_active;
void main(){
  vec3 N = sp_viewNormal(), W = sp_worldNormal(N), V = normalize(v_world - cameraPosition);
  float ndv = clamp(dot(W, -V), 0., 1.);
  vec3 toL = u_light - v_world; float dist = length(toL); vec3 L = toL / dist;
  float ao = mix(1., mix(.45, 1., smoothstep(-.12, .04, v_distort)), u_ao);
  vec3 albedo = u_baseColor * v_tint;
  float att = 34. / (13. + dist * dist);
  vec3 col = albedo * (u_lightCol * max(dot(W, L), 0.) * att * 1.5 + mix(u_envLow, u_envHigh, W.y * .5 + .5) * 1.6 * ao);
  vec3 H = normalize(L - V);
  float sp = pow(max(dot(W, H), 0.), mix(12., 420., u_gloss * u_gloss));
  col += u_lightCol * sp * att * mix(.05, 1.2, u_gloss);
  col += studioEnv(reflect(V, W), v_world, (1. - u_gloss) * .5) * schlick(ndv, .045) * mix(.5, 1.6, u_gloss) * ao;
  vec2 m = (gl_FragCoord.xy - u_mouse) / min(u_resolution.x, u_resolution.y);
  float hover = exp(-dot(m, m) * 30.) * u_active;
  col += u_accent * hover * u_hoverGlow * (.05 + .75 * pow(1. - ndv, 2.5));
  sp_out(min(col, 14.), N);
}`,
});
