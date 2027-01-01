/* 2-channel wave equation: r = height, g = velocity. The cursor and popped bubbles push on it. */
export const RIPPLE_FS = `
varying vec2 vUv;
uniform sampler2D u_prev;
uniform float u_aspect, u_damp;
uniform vec4 u_seg;        // previous xy, current xy of the cursor (uv)
uniform float u_segAmt;
uniform vec4 u_drops[4];   // xy uv, z radius, w strength
void main(){
  vec2 e = 1. / vec2(textureSize(u_prev, 0));
  vec2 c = texture2D(u_prev, vUv).rg;
  float avg = .25 * (texture2D(u_prev, vUv + vec2(e.x,0.)).r + texture2D(u_prev, vUv - vec2(e.x,0.)).r
                   + texture2D(u_prev, vUv + vec2(0.,e.y)).r + texture2D(u_prev, vUv - vec2(0.,e.y)).r);
  float v = (c.g + (avg - c.r) * 1.25) * u_damp;
  float h = (c.r + v) * .998;
  vec2 a = vec2(u_aspect, 1.), pa = (vUv - u_seg.xy) * a, ba = (u_seg.zw - u_seg.xy) * a;
  float d = length(pa - ba * clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0., 1.));
  h -= u_segAmt * exp(-d * d * 900.);
  for (int i = 0; i < 4; i++) {
    float r = length((vUv - u_drops[i].xy) * a) / max(u_drops[i].z, .001);
    h += u_drops[i].w * exp(-r * r);
  }
  gl_FragColor = vec4(clamp(h, -2., 2.), clamp(v, -2., 2.), 0., 1.);
}
`;
