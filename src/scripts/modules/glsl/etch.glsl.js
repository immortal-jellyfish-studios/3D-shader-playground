/* Etch: one Sobel pass over the normals, its sample point pushed around by a cloud texture and by grain. */
export const ETCH_FS = `
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D tDiffuse;
    uniform sampler2D uNoiseTex;
    uniform vec2 uResolution;
    uniform vec3 uLineColor;
    uniform vec3 uBgColor;
    uniform float uEdgeThreshold;
    uniform float uLineThickness;
    uniform float uFuzz;
    uniform float uNoiseScale;
    uniform vec2 uNoiseScroll;
    uniform float uGrain;
    uniform float uFill;
    uniform float uCloudOn;
    uniform float uGrainOn;

    float rand(vec2 st){ return fract(sin(dot(st, vec2(12.9898,78.233))) * 43758.5453123); }
    float luma(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
    float lumaAt(vec2 uv, vec2 off){ return luma(texture2D(tDiffuse, uv + off).rgb); }

    void main(){
        vec2 texel = vec2(uLineThickness) / uResolution;
        // both on = merged, one on = that effect alone, both off = clean Sobel
        float n = texture2D(uNoiseTex, vUv * uNoiseScale + uNoiseScroll).r;
        vec2 d = (vec2(n) - 0.5) * uFuzz * 0.03 * uCloudOn;
        d += (vec2(rand(vUv * 131.7), rand(vUv * 517.3)) - 0.5) * uGrain * 0.01 * uGrainOn;
        vec2 uv = vUv + d;

        float tl=lumaAt(uv,texel*vec2(-1.,1.)),  tt=lumaAt(uv,texel*vec2(0.,1.)),  tr=lumaAt(uv,texel*vec2(1.,1.));
        float ll=lumaAt(uv,texel*vec2(-1.,0.)),                                     rr=lumaAt(uv,texel*vec2(1.,0.));
        float bl=lumaAt(uv,texel*vec2(-1.,-1.)), bb=lumaAt(uv,texel*vec2(0.,-1.)), br=lumaAt(uv,texel*vec2(1.,-1.));
        float gx = -tl - 2.0*ll - bl + tr + 2.0*rr + br;
        float gy =  tl + 2.0*tt + tr - bl - 2.0*bb - br;
        float edge = sqrt(gx*gx + gy*gy);
        edge = smoothstep(0.01, uEdgeThreshold, edge);

        vec3 fill = mix(uBgColor, texture2D(tDiffuse, vUv).rgb, uFill);
        gl_FragColor = vec4(mix(fill, uLineColor, edge), 1.0);
    }`;
