import { range } from '../../../utils/schema.js';
import { cursorLit, FLAT_NORMAL } from './cursor-lit.js';

export default cursorLit({
  id: 'deform',
  label: 'Deform',
  phrase: 'swollen by the cursor',
  about: 'The surface swells in a travelling wave. The further right the cursor, the stronger it gets.',
  colour: '#ff9f6b',
  schema: [range('swell', 'swell', 0, 4, 0.05, 1), range('swellSpeed', 'speed', 0, 12, 0.1, 4), range('swellWaves', 'waves', 0.2, 8, 0.1, 1)],
  hook: 'p += 2. * u_swell * (u_mouse.x / u_resolution.x) * (.5 + .5 * cos(p.x * u_swellWaves + u_swellSpeed * u_time)) * n;',
  fragment: `${FLAT_NORMAL}
void main(){
  vec3 n = sp_flatNormal();
  sp_out(u_colour * v_tint * sp_cursorLight(n, .25), n);
}`,
});
