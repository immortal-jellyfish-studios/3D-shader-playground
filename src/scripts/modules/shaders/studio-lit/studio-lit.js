import { uniformsFor, pushUniforms } from '../uniforms.js';
import { GLSL_STUDIO } from '../../glsl/studio.glsl.js';
import { GLSL_REFRACT } from '../../glsl/refract.glsl.js';
import { PALETTES } from '../../shared/palettes.js';

/* What honey, soap film, contour metal and clay have in common: they work in linear light, reflect the same
   photo studio, and are lit by the lamp under the cursor. Each file adds its settings and its GLSL; `own`
   can add uniforms and extra work per frame. Settings are declared as uniforms by name (gloss -> u_gloss). */
export function studioLit({ schema, fragment, refracts = false, own, ...entry }) {
  const mine = schema.filter((d) => d.key && !['lampInt', 'lampColor'].includes(d.key));
  const declare = mine
    .filter((d) => d.type !== 'select')
    .map((d) => `uniform ${d.type === 'color' ? 'vec3' : 'float'} u_${d.key};`)
    .join('\n');
  return {
    ...entry,
    schema,
    create(stage) {
      const uniforms = uniformsFor(mine);
      const extra = own ? own(stage, uniforms) : {};
      if (refracts) uniforms.u_behind ||= { value: stage.backdrop.texture() };
      Object.assign(uniforms, extra.uniforms);
      const material = stage.surface({
        uniforms,
        fragment: `${declare}\nuniform vec3 u_centre;\nuniform float u_modelRadius, u_thickness;\n${GLSL_STUDIO}\n${refracts ? 'uniform sampler2D u_behind;\n' + GLSL_REFRACT : ''}\n${fragment}`,
      });
      return {
        output: 'linear',
        refracts: refracts && !extra.uniforms?.u_behind,
        layers: [material],
        set(params, key) {
          pushUniforms(uniforms, mine, params, true);
          stage.lamp.setColour(params.lampColor, params.lampInt);
          extra.set?.(params, key);
        },
        tick: extra.tick,
        draw: extra.draw,
        capture: extra.capture,
        restore: extra.restore,
        passes: extra.passes && (() => extra.passes(material)),
        dispose: extra.dispose,
      };
    },
  };
}

export const palettePresets = PALETTES.map((p) => ({
  label: p.name[0].toUpperCase() + p.name.slice(1),
  swatch: [p.mid, p.light, p.hi],
  values: { palDeep: p.deep, palMid: p.mid, palLight: p.light, palHi: p.hi, palLow: p.low },
}));
