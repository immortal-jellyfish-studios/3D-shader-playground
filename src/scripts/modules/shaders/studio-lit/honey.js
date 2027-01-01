import * as THREE from 'three';
import { range, color } from '../../../utils/schema.js';
import { linear } from '../../../utils/math.js';
import { lampSchema } from '../../shared/touch-settings.js';
import { paletteSchema } from '../../shared/palettes.js';
import { studioLit, palettePresets } from './studio-lit.js';
import { hiddenBubbles } from './hidden-bubbles.js';

/* The Honey Ball's material on any model. Refraction is worked out in camera space, so the view can turn. */
export default studioLit({
  id: 'honey',
  label: 'Honey',
  phrase: 'cast in honey',
  about: 'Thick amber with bubbles drifting inside. The cursor holds a lamp whose light pools on the far side.',
  presets: palettePresets,
  schema: [
    range('ior', 'refraction', 1, 1.6, 0.001, 1.13, { help: 'index of refraction' }),
    range('blur', 'blur', 0, 0.6, 0.005, 0),
    range('dispersion', 'dispersion', 0, 0.06, 0.001, 0.005),
    range('density', 'density', 0, 3, 0.01, 0.95, { help: 'how much light the thick middle swallows' }),
    range('glow', 'inner glow', 0, 3, 0.01, 1),
    range('gloss', 'gloss', 0, 1, 0.01, 0.96),
    range('rim', 'rim', 0, 1.5, 0.01, 0.8),
    range('tintInt', 'tint strength', 0, 1, 0.01, 0),
    range('lightfac', 'light', 0.2, 4, 0.01, 1),
    color('refColor', 'rim colour', '#edece2'),
    color('targColor', 'tint', '#323232', { when: (p) => p.tintInt > 0 }),
    ...lampSchema(1),
    { section: 'Bubbles inside' },
    range('bubbleCount', 'bubbles', 0, 120, 1, 34, { integer: true }),
    range('bubbleSpeed', 'bubble speed', -5, 5, 0.01, 0.5, { help: 'negative rises' }),
    ...paletteSchema(0),
  ],
  refracts: true,
  own(stage, uniforms) {
    const inside = hiddenBubbles(stage, Object.fromEntries(['Deep', 'Mid', 'Light', 'Hi', 'Low'].map((k) => ['u_pal' + k, uniforms['u_pal' + k]])));
    const high = { value: new THREE.Color() };
    const low = { value: new THREE.Color() };
    let speed = 0.5;
    return {
      uniforms: { u_behind: { value: inside.texture }, u_envHigh: high, u_envLow: low },
      set(p) {
        speed = p.bubbleSpeed;
        inside.setCount(p.bubbleCount);
        high.value.copy(linear('#3a3d4c')).lerp(uniforms.u_palLight.value, 0.28); // the room takes on the palette
        low.value.copy(linear('#0c0b10')).lerp(uniforms.u_palDeep.value, 0.6);
      },
      tick: (dt) => inside.step(dt, speed),
      draw(target) {
        inside.draw();
        stage.drawScene(target);
      },
      capture: () => ({ bubbles: inside.capture() }),
      restore: (s) => inside.restore(s.bubbles),
      passes: (material) => [...inside.passes(), { name: 'honey', material, geometry: 'model', into: 'u_scene (HDR, 4x MSAA)' }],
      dispose: inside.dispose,
    };
  },
  fragment: `
void main(){
  vec3 N = sp_viewNormal(), W = sp_worldNormal(N), V = normalize(v_view), wV = normalize(v_world - cameraPosition);
  float ndv = clamp(dot(N, -V), 0., 1.);
#ifdef SP_POINTS
  float radius = u_ballSize * .5;
#else
  float radius = u_thickness;
#endif

  // body: the refracted picture, split per channel for dispersion
  vec3 body = refracted(u_behind, v_view, V, N, radius, u_ior, 3., u_dispersion, u_blur * 10.);

  // Beer-Lambert absorption: thick middle goes deep amber, thin edges stay bright
  float thick = clamp(ndv * (1. + v_distort * 2.), 0., 1.3);
  vec3 sigma = 1.02 - pow(u_palLight / max(max(u_palLight.r, u_palLight.g), max(u_palLight.b, .001)), vec3(.42));
  body *= exp(-sigma * thick * u_density * 2.3) * mix(1., .62, thick * min(u_density, 1.5) * .6);
  body = mix(body, u_targColor * (.35 + dot(body, vec3(.6))), u_tintInt);

  // lamp light entering near the cursor and pooling on the far side of the body
  vec3 Lc = normalize(mat3(viewMatrix) * (u_light - u_centre)), L = normalize(u_light - v_world);
  float facing = max(dot(W, L), 0.);
  float pool = pow(max(dot(N, normalize(vec3(-Lc.xy * 1.25, .55))), 0.), 6.);
  float skin = pow(1. - ndv, 1.6) * (.35 + .65 * facing);
  body += u_glow * u_lightCol * (u_palLight * pool * .62 + u_palLight * skin * .20 + u_palMid * pow(facing, 5.) * .10);

  // coat
  float F = schlick(ndv, .045);
  vec3 refl = studioEnv(reflect(wV, W), v_world, (1. - u_gloss) * .5);
  vec3 col = body * (1. - F) + refl * F * 2.6;
  float rim = pow(1. - ndv, 3.);
  vec3 rimCol = u_refColor * mix(u_palLight, vec3(1.), .45) * (.45 + .75 * smoothstep(-.5, .8, W.y + N.x * .3));
  col = mix(col, rimCol, clamp(rim * u_rim, 0., 1.));
  sp_out(min(col * v_tint * u_lightfac, 14.), N);
}`,
});
