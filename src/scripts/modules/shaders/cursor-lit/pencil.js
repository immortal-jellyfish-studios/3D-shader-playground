import { range } from '../../../utils/schema.js';
import { cursorLit } from './cursor-lit.js';

export default cursorLit({
  id: 'pencil',
  label: 'Pencil lines',
  phrase: 'in pencil lines',
  about: 'Four sets of ruled lines, laid down one after another as the light goes.',
  colour: '#f3f1ec',
  schema: [range('lineGap', 'line spacing', 6, 40, 0.5, 16), range('lineWeight', 'line weight', 1, 16, 0.1, 7)],
  fragment: `
float line(float y, float at, float width){ return 1. - smoothstep(-1., 1., abs(y - at) - .5 * width); }
mat2 turn(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
void main(){
  vec3 n = sp_viewNormal();
  float lit = sp_cursorLight(n, .5), width = u_lineWeight * (1. - smoothstep(0., .3, lit)) + .5, gap = u_lineGap;
  vec2 p = turn(radians(20.)) * (gl_FragCoord.xy - .5 * u_resolution) / u_dpr;
  float shade = 1.;
  shade -= .8 * line(mod(p.y, gap), gap * .5, width) * (1. - smoothstep(.5, .75, lit));
  shade -= .8 * line(mod(p.y + gap * .5, gap), gap * .5, width) * (1. - smoothstep(.4, .5, lit));
  p = turn(radians(-50.)) * p; gap *= .75;
  shade -= .8 * line(mod(p.y, gap), gap * .5, width) * (1. - smoothstep(.4, .65, lit));
  shade -= .8 * line(mod(p.y + gap * .5, gap), gap * .5, width) * (1. - smoothstep(.2, .4, lit));
  sp_out(u_colour * v_tint * clamp(shade, .05, 1.), n);
}`,
});
