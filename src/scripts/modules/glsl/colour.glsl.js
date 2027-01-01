/* Linear light <-> display colours. */
export const GLSL_COLOUR = `
vec3 toSRGB(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1./2.4)) - .055, step(.0031308, c)); }
vec3 toLinear(vec3 c){ return mix(c / 12.92, pow(max((c + .055) / 1.055, 1e-5), vec3(2.4)), step(.04045, c)); }
`;
