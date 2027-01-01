import { GLSL_DEFORM } from './deform.glsl.js';

/* The interface between the models, the bodies and the shaders. A shader only writes a fragment that starts
   from sp_viewNormal() (or sp_worldNormal()) and ends in sp_out(). Geometry, bending, vertex colours,
   opacity and drawing as jitterballs are handled here, the same way for all of them. */
const VARYINGS = `
varying vec3 v_position;         // on the model, after bending
varying vec3 v_objectNormal;
varying vec3 v_view;             // in camera space
varying vec3 v_normal;           // in camera space
varying vec3 v_world;
varying vec3 v_worldNormal;
varying vec2 v_uv;
varying vec3 v_tint;             // the model's own colours (planets); white for the rest
uniform vec2 u_resolution;       // drawing buffer, in pixels
uniform vec2 u_mouse;            // cursor, in the same pixels, from the bottom left
uniform float u_time;            // seconds
uniform float u_dpr;
uniform float u_outward;         // -1 for a model that is wound inside out
`;

/* `pars` adds declarations; `hook` can move p (position) and n (normal) after the body has bent them;
   `after` can move gl_Position. */
export const surfaceVertex = ({ pars = '', hook = '', after = '' } = {}) => `
${VARYINGS}
#ifdef SP_POINTS
uniform float u_ballSize;
#endif
${GLSL_DEFORM}
${pars}
void main(){
  vec3 p = position, n = normal * u_outward;
  v_distort = 0.;
#if defined(SP_BLOB) || defined(SP_SKIN)
  sp_deform(p, n, uv);
#endif
  ${hook}
#ifdef USE_COLOR
  v_tint = color;
#else
  v_tint = vec3(1.);
#endif
  v_uv = uv; v_position = p; v_objectNormal = n;
  vec4 world = modelMatrix * vec4(p, 1.), view = viewMatrix * world;
  v_world = world.xyz; v_view = view.xyz;
  v_worldNormal = normalize(mat3(modelMatrix) * n);
  v_normal = normalize(normalMatrix * n);
  gl_Position = projectionMatrix * view;
#ifdef SP_POINTS
  gl_PointSize = projectionMatrix[2][3] == 0.
    ? u_ballSize * 1024. * projectionMatrix[1][1]           // into the 2048 px shadow map
    : max(u_ballSize * .5 * u_resolution.y * projectionMatrix[1][1] / -view.z, 1.);
#endif
  ${after}
}
`;

export const surfaceFragment = (body) => `
${VARYINGS}
varying float v_distort;
uniform float u_opacity;
vec3 sp_worldNormal(vec3 viewNormal){ return viewNormal * mat3(viewMatrix); }
#ifdef SP_POINTS
uniform float u_ballSize;
vec3 sp_viewNormal(){            // each jitterball is drawn as a little sphere
  vec2 q = gl_PointCoord * 2. - 1.; q.y = -q.y;
  float r = dot(q, q);
  if (r > 1.) discard;
  return vec3(q, sqrt(1. - r));
}
vec3 sp_objectNormal(vec3 n){ return sp_worldNormal(n); }
vec3 sp_objectPoint(vec3 n){ return v_position + sp_worldNormal(n) * u_ballSize * .5; }
#else
bool sp_front(){ return gl_FrontFacing == (u_outward > 0.); }
vec3 sp_viewNormal(){ vec3 n = normalize(v_normal); return sp_front() ? n : -n; }
vec3 sp_objectNormal(vec3 n){ vec3 o = normalize(v_objectNormal); return sp_front() ? o : -o; }
vec3 sp_objectPoint(vec3 n){ return v_position; }
#endif
// light held by the cursor, "depth" in front of the picture
float sp_cursorLight(vec3 n, float depth){
  vec2 m = (u_mouse - .5 * u_resolution) / min(u_resolution.x, u_resolution.y);
  return max(dot(n, normalize(vec3(m, depth))), 0.);
}
// alpha of a solid surface carries how much it faces the camera, which the drawn finishes outline
void sp_out(vec3 rgb, vec3 n){ gl_FragColor = vec4(rgb, u_opacity < .999 ? u_opacity : .4 + .6 * clamp(n.z, 0., 1.)); }
${body}
`;
