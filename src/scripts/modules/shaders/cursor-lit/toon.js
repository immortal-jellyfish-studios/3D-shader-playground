import { range } from '../../../utils/schema.js';
import { cursorLit } from './cursor-lit.js';

export default cursorLit({
  id: 'toon',
  label: 'Toon',
  phrase: 'in toon',
  about: 'Light falls into flat steps. The cursor holds the light.',
  schema: [range('toonSteps', 'steps', 1, 10, 1, 4)],
  fragment: `
void main(){
  vec3 n = sp_viewNormal();
  float lit = sqrt(sp_cursorLight(n, .5)) * u_toonSteps;
  lit = (floor(lit) + smoothstep(.48, .52, fract(lit))) / u_toonSteps;
  sp_out(u_colour * v_tint * lit * lit, n);
}`,
});
