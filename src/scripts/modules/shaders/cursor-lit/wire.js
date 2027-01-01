import { range, color, toggle } from '../../../utils/schema.js';
import { uniformsFor, pushUniforms } from '../uniforms.js';

/* Shape Lab's own look: the mesh as lines, over a faint solid. */
const schema = [
  color('colour', 'colour', '#eae9e1', { hue: true }),
  toggle('wireframe', 'lines', true, { help: 'off fills the triangles with flat colour' }),
  range('opacity', 'opacity', 0.05, 1, 0.01, 0.85),
  toggle('solidwire', 'solid underneath', true),
  range('solidOpacity', 'solid opacity', 0, 1, 0.01, 0.15, { when: (p) => p.solidwire }),
  range('fog', 'fog', 0, 0.2, 0.001, 0.03, { help: 'far parts fade into the background' }),
];
const FOG = `
uniform vec3 u_colour, u_fogColour;
uniform float u_fog, u_wireframe;
vec3 fogged(vec3 c){ float d = u_fog * -v_view.z; return mix(u_fogColour, c, exp(-d * d)); }`;

export default {
  id: 'wire',
  label: 'Wireframe',
  phrase: 'as a wireframe',
  about: 'The mesh itself, as lines over a faint solid. The one to read a shape by.',
  schema,
  create(stage) {
    const uniforms = uniformsFor(schema);
    uniforms.u_fogColour = { value: stage.colour.clone() };
    const lines = stage.surface({
      uniforms,
      transparent: true,
      fragment: `${FOG}
void main(){
#ifdef SP_POINTS
  if (sp_viewNormal().z > mix(1., .55, u_wireframe)) discard;   // a ring for each ball
#endif
  gl_FragColor = vec4(fogged(u_colour * v_tint), u_opacity);
}`,
    });
    const solid = stage.surface({
      uniforms: { ...uniforms, u_opacity: uniforms.u_solidOpacity },
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
      fragment: `${FOG}
void main(){
  vec3 n = sp_worldNormal(sp_viewNormal());
  float light = .3 + .8 * max(dot(n, normalize(vec3(2., 3., 4.))), 0.) + .8 * max(n.y, 0.);
  gl_FragColor = vec4(fogged(u_colour * v_tint * light), u_opacity);
}`,
    });
    return {
      output: 'display',
      layers: [lines, solid],
      set(params) {
        pushUniforms(uniforms, schema, params);
        lines.wireframe = params.wireframe && !stage.asPoints;
        solid.visible = params.solidwire;
      },
      tick: () => uniforms.u_fogColour.value.set(stage.background()),
    };
  },
};
