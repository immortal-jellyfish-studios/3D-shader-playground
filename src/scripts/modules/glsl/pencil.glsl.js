/* Pencil sketch: Sobel over the lit picture and its normals, with a cloud-noise or grain wobble. */
export const PENCIL_FS = `
    varying vec2 vUv;
    uniform sampler2D tDiffuse; uniform sampler2D uSurfaceBuffer; uniform sampler2D uCloudTexture;
    uniform vec2 uResolution; uniform vec3 uLineColor; uniform bool uUseCloudNoise;
    uniform float uProceduralGrain; uniform float uEdgeThreshold; uniform float uLineThickness;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453123); }
    float noise(in vec2 p){ vec2 i=floor(p); vec2 f=fract(p); vec2 u=f*f*(3.0-2.0*f);
      return mix(mix(hash(i+vec2(0.0,0.0)),hash(i+vec2(1.0,0.0)),u.x), mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),u.x), u.y); }
    float random(vec2 st){ return fract(sin(dot(st.xy, vec2(12.9898,78.233)))*43758.5453123); }
    float valueAtPoint(sampler2D image, vec2 coord, vec2 texel, vec2 point){ vec3 luma=vec3(0.299,0.587,0.114); return dot(texture2D(image, coord+texel*point).xyz, luma); }
    float getDistortion(vec2 uv){ if(uUseCloudNoise){ float cutoff=40.0; float offset=0.5/cutoff; return clamp(texture2D(uCloudTexture, uv).r,0.0,cutoff)/cutoff - offset; } else { return (random(uv*100.0)-0.5)*uProceduralGrain*0.005; } }
    float diffuseValue(int x, int y){ float n=getDistortion(vUv); return valueAtPoint(tDiffuse, vUv+n, vec2(uLineThickness/uResolution.x, uLineThickness/uResolution.y), vec2(float(x),float(y)))*0.6; }
    float normalValue(int x, int y){ float n=getDistortion(vUv); return valueAtPoint(uSurfaceBuffer, vUv+n, vec2(uLineThickness/uResolution.x, uLineThickness/uResolution.y), vec2(float(x),float(y)))*0.3; }
    float getValue(int x, int y){ float nv=noise(gl_FragCoord.xy); nv=(nv*2.0-1.0)*10.0; return diffuseValue(x,y)+normalValue(x,y)*nv; }
    float sobelFloat(){
      float a=getValue(-1,-1); float b=getValue(-1,0); float c=getValue(-1,1);
      float d=getValue(0,-1);  float e=getValue(0,0);  float f=getValue(0,1);
      float g=getValue(1,-1);  float h=getValue(1,0);  float i=getValue(1,1);
      float gx = -1.0*a + 1.0*g + -2.0*b + 2.0*h + -1.0*c + 1.0*i;
      float gy = -1.0*a + -2.0*d + -1.0*g + 1.0*c + 2.0*f + 1.0*i;
      return clamp((gx*gx)+(gy*gy),0.0,1.0);
    }
    void main(){ vec4 texel=texture2D(tDiffuse, vUv); float s=sobelFloat(); s=smoothstep(0.01, uEdgeThreshold, s);
      if(s>0.1){ gl_FragColor=vec4(uLineColor,1.0); } else { gl_FragColor=texel; } }
`;
