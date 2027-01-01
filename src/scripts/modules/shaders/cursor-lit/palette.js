import { range, color, toggle } from '../../../utils/schema.js';
import { uniformsFor, pushUniforms } from '../uniforms.js';

/* The colours of Shape Lab's blob: a cosine palette that runs with how far the surface has been pushed out.
   "Spread" also runs it with the angle of the surface, so models with a solid body are coloured too. */
const schema = [
  color('colour', 'palette from', '#0059b3', { hue: true }),
  range('intensity', 'intensity', 0, 6, 0.05, 1.5),
  range('spread', 'spread', 0, 2, 0.01, 0.55, { help: '0 colours only what the body pushes out' }),
  range('opacity', 'opacity', 0.05, 1, 0.01, 1),
  toggle('wireframe', 'wireframe', false),
];

export default {
  id: 'palette',
  label: 'Cosine palette',
  phrase: 'in a running palette',
  about: 'Colours that run with the swell of the surface. At its best on a Blob or Rubber skin body.',
  schema,
  create(stage) {
    const uniforms = uniformsFor(schema);
    const material = stage.surface({
      uniforms,
      fragment: `
uniform vec3 u_colour;
uniform float u_intensity, u_spread;
void main(){
  vec3 n = sp_viewNormal();
  float t = v_distort * u_intensity + (1. - n.z) * u_spread;
  sp_out((.5 + .5 * cos(6.28318 * (t + u_colour * .5))) * v_tint, n);
}`,
    });
    return {
      output: 'display',
      layers: [material],
      set(params) {
        pushUniforms(uniforms, schema, params);
        material.wireframe = params.wireframe && !stage.asPoints;
        material.transparent = params.opacity < 0.999;
      },
    };
  },
};
