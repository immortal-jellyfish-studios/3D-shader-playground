import { range, color, toggle } from '../../../utils/schema.js';
import { uniformsFor, pushUniforms } from '../uniforms.js';

/* What toon, dots, wave, pencil, stripes, deform and attraction have in common: one colour, one fragment,
   lit by the cursor. Each file only adds its own settings and its own few lines of GLSL. */
export function cursorLit({ schema = [], fragment, pars, hook, colour = '#fd5457', keepsBehind = false, ...entry }) {
  const full = [
    color('colour', 'colour', colour, { hue: true }),
    ...schema,
    range('opacity', 'opacity', 0.05, 1, 0.01, 1),
    toggle('wireframe', 'wireframe', false),
  ];
  const declare = schema.filter((d) => d.key).map((d) => `uniform float u_${d.key};`).join('\n');
  return {
    ...entry,
    schema: full,
    create(stage) {
      const uniforms = uniformsFor(full);
      const material = stage.surface({
        uniforms,
        fragment: `uniform vec3 u_colour;\n${declare}\n${fragment}`,
        pars: `${declare}\n${pars || ''}`,
        hook,
      });
      return {
        output: 'display',
        layers: [material],
        set(params) {
          pushUniforms(uniforms, full, params);
          material.wireframe = params.wireframe && !stage.asPoints;
          material.transparent = params.opacity < 0.999;
          material.depthWrite = !keepsBehind || !material.transparent;
        },
      };
    },
  };
}

/* The face normal, worked out per pixel: for shaders that move the surface without knowing its new slope. */
export const FLAT_NORMAL = `
vec3 sp_flatNormal(){
#ifdef SP_POINTS
  return sp_viewNormal();
#else
  return normalize(cross(dFdx(v_view), dFdy(v_view)));
#endif
}`;
