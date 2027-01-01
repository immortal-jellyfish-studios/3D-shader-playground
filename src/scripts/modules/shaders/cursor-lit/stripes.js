import { range } from '../../../utils/schema.js';
import { cursorLit } from './cursor-lit.js';

export default cursorLit({
  id: 'stripes',
  label: 'Stripes',
  phrase: 'cut into stripes',
  about: 'Travelling stripes are cut out of the surface, so the inside shows.',
  colour: '#c4ff7f',
  keepsBehind: true,
  schema: [range('bands', 'bands', 0.2, 12, 0.1, 2), range('bandSpeed', 'speed', -10, 10, 0.1, 3), range('cut', 'cut', -1, 1, 0.01, 0)],
  fragment: `
void main(){
  if (cos(u_bands * v_position.y + u_bandSpeed * u_time) < u_cut) discard;
  vec3 n = sp_viewNormal();
  sp_out(u_colour * v_tint * sp_cursorLight(n, .5), n);
}`,
});
