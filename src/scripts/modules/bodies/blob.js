import { range, toggle } from '../../utils/schema.js';

/* Shape Lab's reactive blob: Perlin noise swells the surface and a twist runs up it. */
export default {
  id: 'blob',
  label: 'Blob',
  phrase: 'swelling like a blob',
  about: 'Noise swells the surface and a twist runs up it. Move the cursor across the stage to stir it.',
  schema: [
    range('blobReact', 'reactivity', 0, 5, 0.05, 1),
    range('blobBaseAmp', 'twist', 0, 3, 0.05, 0.4),
    range('blobBaseFreq', 'twist frequency', 0.1, 6, 0.05, 2),
    range('blobNoiseDensity', 'noise density', 0.1, 4, 0.05, 1),
    range('blobNoiseStrength', 'noise strength', 0, 2, 0.05, 0.6),
    range('blobSpeed', 'speed', 0, 1, 0.01, 0.15),
    range('blobLerp', 'ease', 0.001, 0.05, 0.001, 0.008, { help: 'how quickly it follows a change' }),
    toggle('blobCursor', 'cursor stirs it', true),
  ],
  create(stage, params) {
    const U = {
      u_blobTime: { value: 0 }, u_blobDensity: { value: params.blobNoiseDensity * params.blobReact }, u_blobStrength: { value: params.blobNoiseStrength * params.blobReact },
      u_blobFrequency: { value: params.blobBaseFreq * params.blobReact }, u_blobAmplitude: { value: params.blobBaseAmp * params.blobReact },
    };
    const keys = Object.keys(U);
    return {
      define: 'SP_BLOB',
      uniforms: U,
      tick(dt) {
        const p = params;
        const { pointer } = stage;
        const follow = p.blobCursor && pointer.inside;
        const x = follow ? pointer.raw.x * 0.5 + 0.5 : 0;
        const y = follow ? 0.5 - pointer.raw.y * 0.5 : 0;
        const k = 1 - Math.pow(1 - p.blobLerp, dt * 60);
        const ease = (u, goal) => (U[u].value += (goal * p.blobReact - U[u].value) * k);
        ease('u_blobAmplitude', p.blobBaseAmp * (1 + y * 0.5));
        ease('u_blobFrequency', p.blobBaseFreq * (1 + y * 0.3));
        ease('u_blobDensity', p.blobNoiseDensity * (1 + x * 0.4));
        ease('u_blobStrength', p.blobNoiseStrength * (1 + x * 0.3));
        U.u_blobTime.value += dt * p.blobSpeed;
      },
      capture: () => Object.fromEntries(keys.map((k) => [k, U[k].value])),
      restore: (s) => keys.forEach((k) => k in s && (U[k].value = s[k])),
    };
  },
};
