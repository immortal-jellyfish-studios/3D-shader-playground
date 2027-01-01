import * as THREE from 'three';

/* A setting called "bands" in a schema is the uniform u_bands in the shader. */
const isUniform = (d) => d.key && d.type !== 'select';

export function uniformsFor(schema) {
  const out = {};
  schema.filter(isUniform).forEach((d) => (out['u_' + d.key] = { value: d.type === 'color' ? new THREE.Color(d.default) : +d.default }));
  return out;
}

/* linearLight: colours are converted for shaders that work in linear light. */
export function pushUniforms(uniforms, schema, params, linearLight = false) {
  schema.filter(isUniform).forEach((d) => {
    const u = uniforms['u_' + d.key];
    if (d.type === 'color') {
      u.value.set(params[d.key]);
      if (linearLight) u.value.convertSRGBToLinear();
    } else u.value = +params[d.key];
  });
}
