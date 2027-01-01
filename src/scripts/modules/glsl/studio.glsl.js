/* Procedural photo studio: softboxes + a lamp that follows the cursor.
   Every glossy surface on the page reflects this, so there is no cubemap to load. */
export const GLSL_STUDIO = `
uniform vec3 u_light;      // cursor lamp, world space
uniform vec3 u_lightCol;   // linear rgb * intensity
uniform vec3 u_envLow;     // studio floor colour
uniform vec3 u_envHigh;    // studio ceiling colour
float softbox(vec3 d, vec3 c, vec2 size, float blur){
  float z = dot(d, c);
  if (z < .05) return 0.;
  vec3 u = normalize(cross(vec3(0,1,0), c)), v = cross(c, u);
  vec2 p = abs(vec2(dot(d,u), dot(d,v)) / z);
  vec2 q = 1. - smoothstep(size - blur, size + blur, p);
  return q.x * q.y;
}
float windowBox(vec3 d, float blur){                         // key light: a two-pane window, up and to the left
  float b = .045 + blur;
  return softbox(d, normalize(vec3(-.74, .60, .44)), vec2(.125, .24), b) + softbox(d, normalize(vec3(-.52, .72, .52)), vec2(.125, .24), b);
}
vec3 studioEnv(vec3 d, vec3 pos, float blur){
  vec3 c = mix(u_envLow, u_envHigh, smoothstep(-.7, .9, d.y));
  c += vec3(1., .985, .96) * 6. * windowBox(d, blur) / (1. + blur * 2.);
  c += vec3(.80, .88, 1.) * 1.7 * softbox(d, normalize(vec3(.93, .10, .32)), vec2(.06, .80), .03 + blur) / (1. + blur * 2.);
  c += vec3(1., .92, .82) * .9 * softbox(d, normalize(vec3(.10, -.94, .34)), vec2(.65, .16), .14 + blur);
  float s = max(dot(d, normalize(u_light - pos)), 0.);
  float tight = mix(900., 24., clamp(blur * 2.5, 0., 1.));
  c += u_lightCol * (pow(s, tight) * mix(5., .8, clamp(blur * 2.5, 0., 1.)) + pow(s, 14.) * .16);
  return c;
}
float schlick(float ndv, float f0){ return f0 + (1. - f0) * pow(1. - ndv, 5.); }
`;
