/* A quad that covers the whole target. */

export const FULLSCREEN_VS = `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }
`;
