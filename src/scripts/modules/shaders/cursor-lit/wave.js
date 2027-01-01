import { range } from '../../../utils/schema.js';
import { cursorLit } from './cursor-lit.js';

export default cursorLit({
  id: 'wave',
  label: 'Wave',
  phrase: 'in a wave of light',
  about: 'Bands of light travel up the model.',
  colour: '#8fd3ff',
  schema: [range('bands', 'bands', 0.2, 12, 0.1, 2), range('bandSpeed', 'speed', -10, 10, 0.1, 3)],
  fragment: `
void main(){
  vec3 n = sp_viewNormal();
  float wave = .5 + .5 * cos(u_bands * v_position.y + u_bandSpeed * u_time);
  sp_out(u_colour * v_tint * wave * sp_cursorLight(n, .25), n);
}`,
});
