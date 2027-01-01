import { range, color } from '../../../utils/schema.js';
import { GLSL_COMMON } from '../../glsl/common.glsl.js';
import { lampSchema } from '../../shared/touch-settings.js';
import { studioLit } from './studio-lit.js';

/* The Bubble Field's film on any model: it bends whatever backdrop is on the stage. */
export default studioLit({
  id: 'soap',
  label: 'Soap film',
  phrase: 'blown in soap film',
  about: 'A thin film that bends the backdrop and shimmers where it thins out. Try it on the Liquid backdrop.',
  schema: [
    range('ior', 'refraction', 1, 1.6, 0.001, 1.12, { help: 'index of refraction' }),
    range('blur', 'blur', 0, 0.6, 0.005, 0.02),
    range('dispersion', 'dispersion', 0, 0.06, 0.001, 0.012),
    range('film', 'iridescence', 0, 1, 0.01, 0.75),
    range('filmFlow', 'film flow', 0, 6, 0.05, 1),
    range('rim', 'rim', 0, 1.5, 0.01, 0.6),
    color('refColor', 'rim colour', '#ffffff'),
    color('palLight', 'light inside', '#7fd4ff'),
    ...lampSchema(1, '#f4f8ff'),
  ],
  refracts: true,
  fragment: `
${GLSL_COMMON}
void main(){
  vec3 N = sp_viewNormal(), W = sp_worldNormal(N), V = normalize(v_view), wV = normalize(v_world - cameraPosition);
  float ndv = clamp(dot(N, -V), 0., 1.);
  vec3 o = sp_objectPoint(N) / u_modelRadius;
  vec3 col = refracted(u_behind, v_view, V, N, u_thickness, u_ior, 3., u_dispersion, u_blur * 9.);
  col *= mix(.80, 1.06, smoothstep(0., .75, ndv));           // slightly darker shell gives volume

  // thin-film interference: thickness drains downward and swirls
  float swirl = vnoise(o.xy * 1.6 + vec2(o.z * 1.3, u_time * .12 * u_filmFlow)) * .65 + vnoise(o.xy * 3.7 + o.zx * 2.1) * .35 - .5;
  float thick = 1.25 + o.y * -.55 + swirl * 1.5 + v_distort * 2.;
  float cosT = sqrt(1. - (1. - ndv * ndv) / 1.77);
  vec3 film = .5 + .5 * cos(2. * PI * (thick * 2.66 * cosT / vec3(.65, .54, .45) + .5));
  float F = schlick(ndv, .035);

  vec3 R = reflect(wV, W);
  vec3 front = studioEnv(R, v_world, .0);
  vec3 back = vec3(6.) * windowBox(vec3(-R.xy, R.z), .05);   // far wall mirrors the studio upside-down
  vec3 tint = mix(vec3(1.), film * 1.7, u_film);
  col += front * tint * (F * 1.3 + .10) + back * tint * .055;
  col += film * u_film * pow(1. - ndv, 1.7) * (.12 + .5 * u_palLight);
  col = mix(col, u_refColor, clamp(pow(1. - ndv, 3.4) * u_rim, 0., 1.) * (.45 + .55 * smoothstep(-.8, .7, W.y)));

  // lamp caustic: focused spot opposite the cursor light
  vec3 L = normalize(mat3(viewMatrix) * (u_light - v_world));
  col += u_palLight * u_lightCol * pow(max(dot(N, normalize(vec3(-L.xy, .5))), 0.), 16.) * .40;
  sp_out(min(col * v_tint, 14.), N);
}`,
});
