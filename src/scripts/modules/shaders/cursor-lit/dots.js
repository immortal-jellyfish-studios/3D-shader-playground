import { range } from '../../../utils/schema.js';
import { cursorLit } from './cursor-lit.js';

export default cursorLit({
  id: 'dots',
  label: 'Dots',
  phrase: 'in dots',
  about: 'A dot screen at 20 degrees: the darker the surface, the larger the holes.',
  colour: '#ffb400',
  schema: [range('dotGrid', 'grid step', 2, 30, 0.5, 6), range('dotSize', 'dot size', 0.1, 2, 0.05, 0.6)],
  fragment: `
float circle(vec2 pixel, vec2 centre, float radius){ return 1. - smoothstep(radius - 1., radius + 1., length(pixel - centre)); }
void main(){
  vec3 n = sp_viewNormal();
  float lit = sp_cursorLight(n, .5), c = cos(radians(20.)), s = sin(radians(20.));
  vec2 cell = mod(mat2(c, -s, s, c) * (gl_FragCoord.xy - .5 * u_resolution) / u_dpr, u_dotGrid);
  float shade = 1. - circle(cell, vec2(u_dotGrid * .5), u_dotSize * u_dotGrid * pow(1. - lit, 2.));
  sp_out(u_colour * v_tint * clamp(shade, .05, 1.), n);
}`,
});
