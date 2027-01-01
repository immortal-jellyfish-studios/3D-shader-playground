import { range } from '../../../utils/schema.js';
import { cursorLit, FLAT_NORMAL } from './cursor-lit.js';

export default cursorLit({
  id: 'attraction',
  label: 'Attraction',
  phrase: 'pulled by a passing mass',
  about: 'Something heavy circles the model out of sight and pulls the surface toward it.',
  colour: '#d6b3ff',
  schema: [range('pull', 'pull', 0, 120, 1, 30), range('orbit', 'orbit radius', 4, 30, 0.5, 15), range('orbitSpeed', 'orbit speed', 0, 4, 0.05, 1)],
  hook: `{
    float theta = .87 * u_time * u_orbitSpeed, phi = .63 * u_time * u_orbitSpeed;
    vec3 way = u_orbit * vec3(sin(theta) * cos(phi), sin(theta) * sin(phi), cos(theta)) - p;
    p += min(u_pull * pow(length(way), -2.), 1.) * way;
  }`,
  fragment: `${FLAT_NORMAL}
void main(){
  vec3 n = sp_flatNormal();
  sp_out(u_colour * v_tint * sp_cursorLight(n, .25), n);
}`,
});
