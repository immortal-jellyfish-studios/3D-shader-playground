/* Real two-interface refraction through a sphere-ish body, landing in a screen-space buffer. */
export const GLSL_REFRACT = `
uniform mat4 u_viewProj;
vec2 refractUV(vec3 P, vec3 V, vec3 N, float radius, float ior, float depth){
  vec3 r = refract(V, N, 1. / ior);
  vec3 Q = P + r * max(-dot(N, r), 0.) * 2. * radius;   // where the ray leaves the body
  vec3 n2 = normalize(Q - (P - N * radius));
  vec3 r2 = refract(r, -n2, ior);
  if (dot(r2, r2) < .01) r2 = r;                         // total internal reflection
  r2.z = min(r2.z, -.25);
  vec4 c = u_viewProj * vec4(Q + r2 * depth, 1.);
  return c.xy / c.w * .5 + .5;
}
/* refract once, then slide red and blue along the bend: same look as three refractions */
vec3 refracted(sampler2D behind, vec3 P, vec3 V, vec3 N, float radius, float ior, float depth, float dispersion, float lod){
  vec4 c = u_viewProj * vec4(P, 1.);
  vec2 straight = c.xy / c.w * .5 + .5, bent = refractUV(P, V, N, radius, ior, depth);
  vec2 split = (bent - straight) * min(dispersion * ior / max(ior - 1., .02), .6);
  return vec3(textureLod(behind, bent - split, lod).r, textureLod(behind, bent, lod).g, textureLod(behind, bent + split, lod).b);
}
`;
