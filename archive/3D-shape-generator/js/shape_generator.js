// ============================ // ============================ // ============================ //
// ============================ // ------ ORBIT CONTROLS ------ // ============================ //
// ============================ // ============================ // ============================ //

// Inline OrbitControls (r128 compatible) /* */
THREE.OrbitControls = function(camera, domElement) { /* */
    this.camera = camera; this.domElement = domElement || document; this.enabled = true; this.target = new THREE.Vector3();
    this.minDistance = 0.1; this.maxDistance = Infinity; this.enableDamping = true; this.dampingFactor = 0.08;
    this.rotateSpeed = 0.6; this.zoomSpeed = 1.0; this.panSpeed = 0.8; this.enableZoom = true; this.enablePan = true;

    let spherical = new THREE.Spherical(), sphericalDelta = new THREE.Spherical();
    let scale = 1, panOffset = new THREE.Vector3(), rotateStart = new THREE.Vector2(), rotateEnd = new THREE.Vector2(), rotateDelta = new THREE.Vector2();
    let STATE = { NONE:-1, ROTATE:0, DOLLY:1, PAN:2 }, state = STATE.NONE;
    const offset = new THREE.Vector3(), quat = new THREE.Quaternion().setFromUnitVectors(camera.up, new THREE.Vector3(0,1,0)), quatInverse = quat.clone().invert();

    this.update = () => {
        offset.copy(camera.position).sub(this.target); offset.applyQuaternion(quat);
        spherical.setFromVector3(offset); spherical.theta += sphericalDelta.theta; spherical.phi += sphericalDelta.phi;
        spherical.phi = Math.max(0.01, Math.min(Math.PI - 0.01, spherical.phi));
        spherical.radius *= scale; spherical.radius = Math.max(this.minDistance, Math.min(this.maxDistance, spherical.radius));
        this.target.add(panOffset); offset.setFromSpherical(spherical); offset.applyQuaternion(quatInverse);
        camera.position.copy(this.target).add(offset); camera.lookAt(this.target);
        if (this.enableDamping) { sphericalDelta.theta *= (1 - this.dampingFactor); sphericalDelta.phi *= (1 - this.dampingFactor); panOffset.multiplyScalar(1 - this.dampingFactor); }
        else { sphericalDelta.set(0,0,0); panOffset.set(0,0,0); }
        scale = 1;
    };
    const panLeft = (dist) => { const v = new THREE.Vector3(); v.setFromMatrixColumn(camera.matrix, 0); v.multiplyScalar(-dist); panOffset.add(v); };
    const panUp = (dist) => { const v = new THREE.Vector3(); v.setFromMatrixColumn(camera.matrix, 1); v.multiplyScalar(dist); panOffset.add(v); };
    // Pointer events, so a finger or pen drags the same way a mouse does. Middle button drags to zoom.
    const onMouseDown = (e) => { if (!this.enabled) return; if (e.button === 0) { state = STATE.ROTATE; } else if (e.button === 1) { state = STATE.DOLLY; e.preventDefault(); } else if (e.button === 2) { state = STATE.PAN; } else { return; } rotateStart.set(e.clientX, e.clientY); document.addEventListener('pointermove', onMouseMove); document.addEventListener('pointerup', onMouseUp); document.addEventListener('pointercancel', onMouseUp); };
    const onMouseMove = (e) => { if (!this.enabled) return; if (state === STATE.ROTATE) { rotateEnd.set(e.clientX, e.clientY); rotateDelta.subVectors(rotateEnd, rotateStart).multiplyScalar(this.rotateSpeed); const el = this.domElement; const h = el === document ? window.innerHeight : el.clientHeight; sphericalDelta.theta -= 2 * Math.PI * rotateDelta.x / h; sphericalDelta.phi -= 2 * Math.PI * rotateDelta.y / h; rotateStart.copy(rotateEnd); } else if (state === STATE.PAN) { rotateEnd.set(e.clientX, e.clientY); rotateDelta.subVectors(rotateEnd, rotateStart); const el = this.domElement; const h = el === document ? window.innerHeight : el.clientHeight; const dist = camera.position.distanceTo(this.target); const fovRad = camera.fov * Math.PI / 180; const targetH = 2 * Math.tan(fovRad / 2) * dist; panLeft(this.panSpeed * rotateDelta.x * targetH / h); panUp(this.panSpeed * rotateDelta.y * targetH / h); rotateStart.copy(rotateEnd); } else if (state === STATE.DOLLY) { rotateEnd.set(e.clientX, e.clientY); scale *= Math.pow(1.01, (rotateEnd.y - rotateStart.y) * this.zoomSpeed); rotateStart.copy(rotateEnd); } };
    const onMouseUp = () => { state = STATE.NONE; document.removeEventListener('pointermove', onMouseMove); document.removeEventListener('pointerup', onMouseUp); document.removeEventListener('pointercancel', onMouseUp); };
    // Wheel away from you (deltaY < 0) zooms in, towards you zooms out: the same way round as every other 3D viewer.
    const onWheel = (e) => { if (!this.enabled || !this.enableZoom) return; e.preventDefault(); scale *= e.deltaY > 0 ? Math.pow(1.05, this.zoomSpeed) : Math.pow(0.95, this.zoomSpeed); };
    const onContextMenu = (e) => e.preventDefault();
    (domElement || document).addEventListener('pointerdown', onMouseDown); (domElement || document).addEventListener('wheel', onWheel, { passive:false }); (domElement || document).addEventListener('contextmenu', onContextMenu);
};


// ============================ // ============================ // ============================ //
// ============================ // ------- MESH SHADERS ------- // ============================ //
// ============================ // ============================ // ============================ //
const SHADER_COLOR_PREAMBLE = `uniform vec3 u_shaderColor;\n`;
function injectShaderColor(frag) { return frag.replace(/^([\s\S]*?)(void\s+main\s*\(\s*\))/, `$1${SHADER_COLOR_PREAMBLE}$2`).replace(/gl_FragColor\s*=\s*vec4\(([^;]+),\s*([^;]+)\)\s*;/g, (_, rgb, a) => `gl_FragColor = vec4((${rgb}) * u_shaderColor, ${a});`); }

const SHADER_DEFS = {
    wave: { vert: `varying vec3 v_position; varying vec3 v_normal; void main() { v_position = position; v_normal = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`, frag: `uniform vec2 u_resolution; uniform vec2 u_mouse; uniform float u_time; varying vec3 v_position; varying vec3 v_normal; float diffuseFactor(vec3 normal, vec3 light_direction) { float df = dot(normalize(normal), normalize(light_direction)); if (gl_FrontFacing) { df = -df; } return max(0.0, df); } void main() { float min_resolution = min(u_resolution.x, u_resolution.y); vec3 light_direction = -vec3((u_mouse - 0.5 * u_resolution) / min_resolution, 0.25); vec3 surface_color = vec3(0.5 + 0.5 * cos(2.0 * v_position.y + 3.0 * u_time)); surface_color *= diffuseFactor(v_normal, light_direction); gl_FragColor = vec4(surface_color, 1.0); }` },
    pencil: { vert: `varying vec3 v_position; varying vec3 v_normal; void main() { v_position = position; v_normal = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`, frag: `uniform vec2 u_resolution; uniform vec2 u_mouse; varying vec3 v_position; varying vec3 v_normal; mat2 rotate(float angle) { return mat2(cos(angle), -sin(angle), sin(angle), cos(angle)); } float diffuseFactor(vec3 normal, vec3 light_direction) { float df = dot(normalize(normal), normalize(light_direction)); if (gl_FrontFacing) { df = -df; } return max(0.0, df); } float horizontalLine(vec2 pixel, float y_pos, float width) { return 1.0 - smoothstep(-1.0, 1.0, abs(pixel.y - y_pos) - 0.5 * width); } void main() { float min_resolution = min(u_resolution.x, u_resolution.y); vec3 light_direction = -vec3((u_mouse - 0.5 * u_resolution) / min_resolution, 0.5); float df = diffuseFactor(v_normal, light_direction); vec2 pos = gl_FragCoord.xy - 0.5 * u_resolution; pos = rotate(radians(20.0)) * pos; float line_width = 7.0 * (1.0 - smoothstep(0.0, 0.3, df)) + 0.5; float lines_sep = 16.0; vec2 grid_pos = vec2(pos.x, mod(pos.y, lines_sep)); float line_1 = horizontalLine(grid_pos, lines_sep / 2.0, line_width); grid_pos.y = mod(pos.y + lines_sep / 2.0, lines_sep); float line_2 = horizontalLine(grid_pos, lines_sep / 2.0, line_width); pos = rotate(radians(-50.0)) * pos; lines_sep = 12.0; grid_pos = vec2(pos.x, mod(pos.y, lines_sep)); float line_3 = horizontalLine(grid_pos, lines_sep / 2.0, line_width); grid_pos.y = mod(pos.y + lines_sep / 2.0, lines_sep); float line_4 = horizontalLine(grid_pos, lines_sep / 2.0, line_width); float surface_color = 1.0; surface_color -= 0.8 * line_1 * (1.0 - smoothstep(0.5, 0.75, df)); surface_color -= 0.8 * line_2 * (1.0 - smoothstep(0.4, 0.5, df)); surface_color -= 0.8 * line_3 * (1.0 - smoothstep(0.4, 0.65, df)); surface_color -= 0.8 * line_4 * (1.0 - smoothstep(0.2, 0.4, df)); surface_color = clamp(surface_color, 0.05, 1.0); gl_FragColor = vec4(vec3(surface_color), 1.0); }` },
    dots: { vert: `varying vec3 v_position; varying vec3 v_normal; void main() { v_position = position; v_normal = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`, frag: `uniform vec2 u_resolution; uniform vec2 u_mouse; varying vec3 v_position; varying vec3 v_normal; float circle(vec2 pixel, vec2 center, float radius) { return 1.0 - smoothstep(radius - 1.0, radius + 1.0, length(pixel - center)); } mat2 rotate(float angle) { return mat2(cos(angle), -sin(angle), sin(angle), cos(angle)); } float diffuseFactor(vec3 normal, vec3 light_direction) { float df = dot(normalize(normal), normalize(light_direction)); if (gl_FrontFacing) { df = -df; } return max(0.0, df); } void main() { float min_resolution = min(u_resolution.x, u_resolution.y); vec3 light_direction = -vec3((u_mouse - 0.5 * u_resolution) / min_resolution, 0.5); float df = diffuseFactor(v_normal, light_direction); vec2 pos = gl_FragCoord.xy - 0.5 * u_resolution; pos = rotate(radians(20.0)) * pos; float grid_step = 12.0; vec2 grid_pos = mod(pos, grid_step); float surface_color = 1.0; surface_color -= circle(grid_pos, vec2(grid_step / 2.0), 0.8 * grid_step * pow(1.0 - df, 2.0)); surface_color = clamp(surface_color, 0.05, 1.0); gl_FragColor = vec4(vec3(surface_color), 1.0); }` },
    toon: { vert: `varying vec3 v_position; varying vec3 v_normal; void main() { v_position = position; v_normal = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`, frag: `uniform vec2 u_resolution; uniform vec2 u_mouse; varying vec3 v_position; varying vec3 v_normal; float diffuseFactor(vec3 normal, vec3 light_direction) { float df = dot(normalize(normal), normalize(light_direction)); if (gl_FrontFacing) { df = -df; } return max(0.0, df); } void main() { float min_resolution = min(u_resolution.x, u_resolution.y); vec3 light_direction = -vec3((u_mouse - 0.5 * u_resolution) / min_resolution, 0.5); float df = diffuseFactor(v_normal, light_direction); float nSteps = 4.0; float step = sqrt(df) * nSteps; step = (floor(step) + smoothstep(0.48, 0.52, fract(step))) / nSteps; float surface_color = step * step; gl_FragColor = vec4(vec3(surface_color), 1.0); }` },
    stripes: { vert: `varying vec3 v_position; varying vec3 v_normal; void main() { v_position = position; v_normal = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`, frag: `uniform vec2 u_resolution; uniform vec2 u_mouse; uniform float u_time; varying vec3 v_position; varying vec3 v_normal; float diffuseFactor(vec3 normal, vec3 light_direction) { float df = dot(normalize(normal), normalize(light_direction)); if (gl_FrontFacing) { df = -df; } return max(0.0, df); } void main() { float min_resolution = min(u_resolution.x, u_resolution.y); vec3 light_direction = -vec3((u_mouse - 0.5 * u_resolution) / min_resolution, 0.5); float df = diffuseFactor(v_normal, light_direction); if (cos(2.0 * v_position.y + 3.0 * u_time) < 0.0) { discard; } gl_FragColor = vec4(vec3(df), 1.0); }` },
    deform: { vert: `uniform vec2 u_resolution; uniform vec2 u_mouse; uniform float u_time; varying vec3 v_position; varying vec3 v_normal; void main() { float effect_intensity = 2.0 * u_mouse.x / u_resolution.x; vec3 new_position = position + effect_intensity * (0.5 + 0.5 * cos(position.x + 4.0 * u_time)) * normal; vec4 mv_position = modelViewMatrix * vec4(new_position, 1.0); v_position = mv_position.xyz; v_normal = normalize(normalMatrix * normal); gl_Position = projectionMatrix * mv_position; }`, frag: `uniform vec2 u_resolution; uniform vec2 u_mouse; varying vec3 v_position; varying vec3 v_normal; vec3 calculateNormal(vec3 position) { vec3 fdx = vec3(dFdx(position.x), dFdx(position.y), dFdx(position.z)); vec3 fdy = vec3(dFdy(position.x), dFdy(position.y), dFdy(position.z)); vec3 normal = normalize(cross(fdx, fdy)); if (!gl_FrontFacing) { normal = -normal; } return normal; } float diffuseFactor(vec3 normal, vec3 light_direction) { float df = dot(normalize(normal), normalize(light_direction)); if (gl_FrontFacing) { df = -df; } return max(0.0, df); } void main() { vec3 new_normal = calculateNormal(v_position); float min_resolution = min(u_resolution.x, u_resolution.y); vec3 light_direction = -vec3((u_mouse - 0.5 * u_resolution) / min_resolution, 0.25); float df = diffuseFactor(new_normal, light_direction); gl_FragColor = vec4(vec3(df), 1.0); }` },
    attraction: { vert: `uniform float u_time; varying vec3 v_position; varying vec3 v_normal; void main() { float r = 15.0; float theta = 0.87 * u_time; float phi = 0.63 * u_time; vec3 attractor_position = r * vec3(sin(theta) * cos(phi), sin(theta) * sin(phi), cos(theta)); vec3 effect_direction = attractor_position - position; float effect_intensity = min(30.0 * pow(length(effect_direction), -2.0), 1.0); vec3 new_position = position + effect_intensity * effect_direction; vec4 mv_position = modelViewMatrix * vec4(new_position, 1.0); v_position = mv_position.xyz; v_normal = normalize(normalMatrix * normal); gl_Position = projectionMatrix * mv_position; }`, frag: `uniform vec2 u_resolution; uniform vec2 u_mouse; varying vec3 v_position; varying vec3 v_normal; vec3 calculateNormal(vec3 position) { vec3 fdx = vec3(dFdx(position.x), dFdx(position.y), dFdx(position.z)); vec3 fdy = vec3(dFdy(position.x), dFdy(position.y), dFdy(position.z)); vec3 normal = normalize(cross(fdx, fdy)); if (!gl_FrontFacing) { normal = -normal; } return normal; } float diffuseFactor(vec3 normal, vec3 light_direction) { float df = dot(normalize(normal), normalize(light_direction)); if (gl_FrontFacing) { df = -df; } return max(0.0, df); } void main() { vec3 new_normal = calculateNormal(v_position); float min_resolution = min(u_resolution.x, u_resolution.y); vec3 light_direction = -vec3((u_mouse - 0.5 * u_resolution) / min_resolution, 0.25); float df = diffuseFactor(new_normal, light_direction); gl_FragColor = vec4(vec3(df), 1.0); }` }
};

// ============================ // ============================ // ============================ //
// ============================ // - BLOB VERTEX DISPLACEMENT - // ============================ //
// ============================ // ============================ // ============================ //

const blobUniforms = {
    uTime:          { value: 0 },
    uSpeed:         { value: 0.15 },
    uNoiseDensity:  { value: 1.0 },
    uNoiseStrength: { value: 0.6 },
    uFrequency:     { value: 2.0 },
    uAmplitude:     { value: 0.4 },
    uIntensity:     { value: 1.5 },
    uAlpha:         { value: 1.0 },
    uColorPhase:    { value: new THREE.Vector3(0.0, 0.15, 0.20) },
};

function makeBlobMaterial() {
    const col = new THREE.Color(S.colour || '#fd5457');
    blobUniforms.uColorPhase.value.set(col.r * 0.5, col.g * 0.5, col.b * 0.5);

    const combinedVert = `
        precision highp float;
        varying float vDistort;
        varying vec3 v_position;
        varying vec3 v_normal;
        uniform float uTime; uniform float uSpeed;
        uniform float uNoiseDensity; uniform float uNoiseStrength;
        uniform float uFrequency;    uniform float uAmplitude;

        vec3 mod289v3(vec3 x){return x-floor(x*(1./289.))*289.;}
        vec4 mod289v4(vec4 x){return x-floor(x*(1./289.))*289.;}
        vec4 permute(vec4 x){return mod289v4(((x*34.)+1.)*x);}
        vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
        vec3 fade3(vec3 t){return t*t*t*(t*(t*6.-15.)+10.);}
        float pnoise(vec3 P, vec3 rep){
            P=mod(P,rep);
            vec3 Pi0=mod(floor(P),rep); vec3 Pi1=mod(Pi0+vec3(1.),rep);
            Pi0=mod289v3(Pi0); Pi1=mod289v3(Pi1);
            vec3 Pf0=fract(P); vec3 Pf1=Pf0-vec3(1.);
            vec4 ix=vec4(Pi0.x,Pi1.x,Pi0.x,Pi1.x);
            vec4 iy=vec4(Pi0.yy,Pi1.yy);
            vec4 iz0=Pi0.zzzz; vec4 iz1=Pi1.zzzz;
            vec4 ixy=permute(permute(ix)+iy);
            vec4 ixy0=permute(ixy+iz0); vec4 ixy1=permute(ixy+iz1);
            vec4 gx0=ixy0*(1./7.); vec4 gy0=fract(floor(gx0)*(1./7.))-.5;
            gx0=fract(gx0); vec4 gz0=vec4(.5)-abs(gx0)-abs(gy0);
            vec4 sz0=step(gz0,vec4(0.)); gx0-=sz0*(step(0.,gx0)-.5); gy0-=sz0*(step(0.,gy0)-.5);
            vec4 gx1=ixy1*(1./7.); vec4 gy1=fract(floor(gx1)*(1./7.))-.5;
            gx1=fract(gx1); vec4 gz1=vec4(.5)-abs(gx1)-abs(gy1);
            vec4 sz1=step(gz1,vec4(0.)); gx1-=sz1*(step(0.,gx1)-.5); gy1-=sz1*(step(0.,gy1)-.5);
            vec3 g000=vec3(gx0.x,gy0.x,gz0.x); vec3 g100=vec3(gx0.y,gy0.y,gz0.y);
            vec3 g010=vec3(gx0.z,gy0.z,gz0.z); vec3 g110=vec3(gx0.w,gy0.w,gz0.w);
            vec3 g001=vec3(gx1.x,gy1.x,gz1.x); vec3 g101=vec3(gx1.y,gy1.y,gz1.y);
            vec3 g011=vec3(gx1.z,gy1.z,gz1.z); vec3 g111=vec3(gx1.w,gy1.w,gz1.w);
            vec4 norm0=taylorInvSqrt(vec4(dot(g000,g000),dot(g010,g010),dot(g100,g100),dot(g110,g110)));
            g000*=norm0.x; g010*=norm0.y; g100*=norm0.z; g110*=norm0.w;
            vec4 norm1=taylorInvSqrt(vec4(dot(g001,g001),dot(g011,g011),dot(g101,g101),dot(g111,g111)));
            g001*=norm1.x; g011*=norm1.y; g101*=norm1.z; g111*=norm1.w;
            float n000=dot(g000,Pf0); float n100=dot(g100,vec3(Pf1.x,Pf0.yz));
            float n010=dot(g010,vec3(Pf0.x,Pf1.y,Pf0.z)); float n110=dot(g110,vec3(Pf1.xy,Pf0.z));
            float n001=dot(g001,vec3(Pf0.xy,Pf1.z)); float n101=dot(g101,vec3(Pf1.x,Pf0.y,Pf1.z));
            float n011=dot(g011,vec3(Pf0.x,Pf1.yz)); float n111=dot(g111,Pf1);
            vec3 fade_xyz=fade3(Pf0);
            vec4 n_z=mix(vec4(n000,n100,n010,n110),vec4(n001,n101,n011,n111),fade_xyz.z);
            vec2 n_yz=mix(n_z.xy,n_z.zw,fade_xyz.y);
            return 2.2*mix(n_yz.x,n_yz.y,fade_xyz.x);
        }
        mat3 rot3Y(float a){float s=sin(a),c=cos(a);return mat3(c,0.,-s,0.,1.,0.,s,0.,c);}

        void main(){
            float t = uTime * uSpeed;
            float d = pnoise((normal + t) * uNoiseDensity, vec3(10.)) * uNoiseStrength;
            vec3 pos = position + (normal * d);
            pos = rot3Y(sin(mod(uv.y * uFrequency + t, 6.2831853)) * uAmplitude) * pos;
            vDistort = d;
            v_normal = normalize(normalMatrix * normal);
            v_position = pos;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }
    `;

    const BLOB_FRAG = `
        precision highp float;
        varying float vDistort;
        uniform float uIntensity; uniform float uAlpha; uniform vec3 uColorPhase;
        vec3 cp(float t, vec3 a, vec3 b, vec3 c, vec3 d){ return a + b * cos(6.28318 * (c * t + d)); }
        void main(){
            vec3 col = cp(vDistort * uIntensity, vec3(0.5), vec3(0.5), vec3(1.0), uColorPhase);
            gl_FragColor = vec4(col, uAlpha);
        }
    `;

    const fragToUse = (activeShader !== 'none' && SHADER_DEFS[activeShader])
        ? injectShaderColor(SHADER_DEFS[activeShader].frag)
        : BLOB_FRAG;

    const mergedUniforms = Object.assign({}, shaderUniforms, blobUniforms);

    return new THREE.ShaderMaterial({
        vertexShader: combinedVert,
        fragmentShader: fragToUse,
        uniforms: mergedUniforms,
        wireframe: S.wireframe,
        transparent: true,
        side: THREE.DoubleSide,
        extensions: { derivatives: true },
    });
}

function updateBlobUniforms(t) {
    if (!blobEnabled || !mainMesh) return;
    const spd = S.blobLerp, m = S.blobReact;
    
    blobUniforms.uAmplitude.value    += (tMouse.amp  * m - blobUniforms.uAmplitude.value)    * spd;
    blobUniforms.uFrequency.value    += (tMouse.freq * m - blobUniforms.uFrequency.value)    * spd;
    blobUniforms.uNoiseDensity.value += (tMouse.nd   * m - blobUniforms.uNoiseDensity.value) * spd;
    blobUniforms.uNoiseStrength.value+= (tMouse.ns   * m - blobUniforms.uNoiseStrength.value)* spd;
    blobUniforms.uTime.value = t;
    blobUniforms.uAlpha.value = S.opacity;
    
    const col = new THREE.Color(S.colour || '#fd5457');
    blobUniforms.uColorPhase.value.set(col.r * 0.5, col.g * 0.5, col.b * 0.5);
}

// ============================ // ============================ // ============================ //
// ============================ // ---- SHAPE DEFINITIONS ----- // ============================ //
// ============================ // ============================ // ============================ //
// ── Shared builders for the equation-driven shapes ──────────────────────────────────────────────────────

// A (su × sv) grid of quads from fn(u, v, target), with u and v running 0..1.
function gridSurface(su, sv, fn) {
    const positions = new Float32Array((su + 1) * (sv + 1) * 3), indices = [], tv = new THREE.Vector3();
    let k = 0;
    for (let j = 0; j <= sv; j++) for (let i = 0; i <= su; i++) {
        fn(i / su, j / sv, tv);
        positions[k++] = isFinite(tv.x) ? tv.x : 0; positions[k++] = isFinite(tv.y) ? tv.y : 0; positions[k++] = isFinite(tv.z) ? tv.z : 0;
    }
    for (let j = 0; j < sv; j++) for (let i = 0; i < su; i++) { const a = j * (su + 1) + i; indices.push(a, a + 1, a + su + 1, a + 1, a + su + 2, a + su + 1); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setIndex(indices); geo.computeVertexNormals();
    return geo;
}

// A tube along an open list of points (the path an attractor traces).
function tubeFromPoints(pts, radius, radialSegs) {
    const curve = new THREE.CatmullRomCurve3(pts, false);
    curve.arcLengthDivisions = Math.max(200, pts.length); // the default 200 bunches a long path into uneven rings
    return new THREE.TubeGeometry(curve, pts.length - 1, radius, radialSegs, false);
}

// Mesh of the surface field(x, y, z) = 0 inside the cube [-half, half]³, sampled on n³ cells ("surface nets").
// Negative is inside. One vertex goes in every cell the surface crosses, and one quad goes round every grid
// edge whose ends are on opposite sides, so the wireframe comes out as tidy quads with shared vertices.
function surfaceNets(n, half, field) {
    const m = n + 1, mm = m * m, step = (2 * half) / n, vals = new Float32Array(m * mm);
    let q = 0;
    for (let k = 0; k < m; k++) { const z = -half + k * step;
        for (let j = 0; j < m; j++) { const y = -half + j * step;
            for (let i = 0; i < m; i++) { const v = field(-half + i * step, y, z); vals[q++] = isFinite(v) ? v : 1; } } }

    const EDGES = [0,1, 2,3, 4,5, 6,7,  0,2, 1,3, 4,6, 5,7,  0,4, 1,5, 2,6, 3,7]; // corner = x + 2y + 4z
    const cell = new Int32Array(n * n * n).fill(-1), positions = [], c = new Float32Array(8);
    for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const b = i + m * j + mm * k;
        c[0] = vals[b]; c[1] = vals[b + 1]; c[2] = vals[b + m]; c[3] = vals[b + m + 1];
        c[4] = vals[b + mm]; c[5] = vals[b + mm + 1]; c[6] = vals[b + mm + m]; c[7] = vals[b + mm + m + 1];
        let neg = 0; for (let e = 0; e < 8; e++) if (c[e] < 0) neg++;
        if (neg === 0 || neg === 8) continue;
        let sx = 0, sy = 0, sz = 0, cnt = 0;
        for (let e = 0; e < 24; e += 2) {
            const a = EDGES[e], d = EDGES[e + 1], va = c[a], vd = c[d];
            if ((va < 0) === (vd < 0)) continue;
            const t = va / (va - vd);
            sx += (a & 1) + ((d & 1) - (a & 1)) * t; sy += ((a >> 1) & 1) + (((d >> 1) & 1) - ((a >> 1) & 1)) * t; sz += (a >> 2) + ((d >> 2) - (a >> 2)) * t;
            cnt++;
        }
        cell[i + n * (j + n * k)] = positions.length / 3;
        positions.push(-half + (i + sx / cnt) * step, -half + (j + sy / cnt) * step, -half + (k + sz / cnt) * step);
    }

    const indices = [], at = (i, j, k) => cell[i + n * (j + n * k)];
    const quad = (a, b, d, e, keep) => { if (keep) indices.push(a, b, d, a, d, e); else indices.push(a, d, b, a, e, d); };
    for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const b = i + m * j + mm * k, inside = vals[b] < 0;
        if (j > 0 && k > 0 && inside !== (vals[b + 1]  < 0)) quad(at(i, j - 1, k - 1), at(i, j, k - 1), at(i, j, k), at(i, j - 1, k),  inside);
        if (i > 0 && k > 0 && inside !== (vals[b + m]  < 0)) quad(at(i - 1, j, k - 1), at(i, j, k - 1), at(i, j, k), at(i - 1, j, k), !inside);
        if (i > 0 && j > 0 && inside !== (vals[b + mm] < 0)) quad(at(i - 1, j - 1, k), at(i, j - 1, k), at(i, j, k), at(i - 1, j, k),  inside);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices); geo.computeVertexNormals();
    return geo;
}

// Ease every vertex towards the average of its neighbours, `passes` times. Takes the grid's stair-steps out of a surfaceNets mesh.
function relaxMesh(geo, passes) {
    const pos = geo.attributes.position.array, idx = geo.index.array, n = pos.length / 3;
    const sum = new Float32Array(n * 3), cnt = new Uint32Array(n);
    for (let pass = 0; pass < passes; pass++) {
        sum.fill(0); cnt.fill(0);
        for (let t = 0; t < idx.length; t += 3) {
            for (let e = 0; e < 3; e++) {
                const a = idx[t + e] * 3, b = idx[t + (e + 1) % 3] * 3, c = idx[t + (e + 2) % 3] * 3;
                sum[a] += pos[b] + pos[c]; sum[a + 1] += pos[b + 1] + pos[c + 1]; sum[a + 2] += pos[b + 2] + pos[c + 2]; cnt[a / 3] += 2;
            }
        }
        for (let v = 0; v < n; v++) { if (!cnt[v]) continue; for (let e = 0; e < 3; e++) pos[v * 3 + e] = 0.5 * pos[v * 3 + e] + 0.5 * sum[v * 3 + e] / cnt[v]; }
    }
    if (passes > 0) geo.computeVertexNormals();
    return geo;
}

// Cut a mesh back to the cube [-half, half]³: triangles wholly outside go, and the rest have their outside
// corners pulled onto the faces, so an open sheet ends in a clean flat rim. Returns a new geometry.
function clipToCube(geo, half) {
    const pos = geo.attributes.position.array, idx = geo.index.array, n = pos.length / 3;
    const outside = new Uint8Array(n);
    for (let v = 0; v < n; v++) outside[v] = Math.max(Math.abs(pos[v * 3]), Math.abs(pos[v * 3 + 1]), Math.abs(pos[v * 3 + 2])) > half ? 1 : 0;
    const remap = new Int32Array(n).fill(-1), positions = [], indices = [];
    for (let t = 0; t < idx.length; t += 3) {
        if (outside[idx[t]] && outside[idx[t + 1]] && outside[idx[t + 2]]) continue;
        for (let e = 0; e < 3; e++) {
            const v = idx[t + e];
            if (remap[v] < 0) { remap[v] = positions.length / 3; for (let c = 0; c < 3; c++) positions.push(Math.max(-half, Math.min(half, pos[v * 3 + c]))); }
            indices.push(remap[v]);
        }
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    out.setIndex(indices); out.computeVertexNormals();
    return out;
}

// ── The Sun and planets ─────────────────────────────────────────────────────────────────────────────────
// km: equatorial radius.  au: mean distance from the Sun.  tilt: axial tilt in degrees (over 90 spins backwards).
// flat: how much shorter the polar radius is than the equatorial.  day: one rotation, in hours.
// rings: bands, in planet radii from the centre.
const BODIES = [
    { name:'Sun',     km:695700, au:0,      tilt:7.25,   flat:0,       day:609.1,  colour:'#ffb648' },
    { name:'Mercury', km:2440,   au:0.387,  tilt:0.03,   flat:0,       day:1407.6, colour:'#a9a39a' },
    { name:'Venus',   km:6052,   au:0.723,  tilt:177.36, flat:0,       day:5832.5, colour:'#e3c58b' },
    { name:'Earth',   km:6378,   au:1,      tilt:23.44,  flat:0.00335, day:23.93,  colour:'#5b9bd5' },
    { name:'Mars',    km:3396,   au:1.524,  tilt:25.19,  flat:0.00589, day:24.62,  colour:'#d9603b' },
    { name:'Jupiter', km:71492,  au:5.203,  tilt:3.13,   flat:0.06487, day:9.93,   colour:'#d8a878' },
    { name:'Saturn',  km:60268,  au:9.537,  tilt:26.73,  flat:0.09796, day:10.66,  colour:'#e6cf9a', rings:[[1.24, 1.53], [1.53, 1.95], [2.02, 2.27]] },
    { name:'Uranus',  km:25559,  au:19.19,  tilt:97.77,  flat:0.02293, day:17.24,  colour:'#9fe0e0', rings:[[1.95, 2.0]] },
    { name:'Neptune', km:24764,  au:30.07,  tilt:28.32,  flat:0.01708, day:16.11,  colour:'#5577e0' },
];

// One body as a globe of radius 1: flattened at the poles by its real amount, axis along +Y, rings in its equator.
function globeParts(body, segW, segH, ringSegs) {
    const local = [], indices = [], squash = 1 - body.flat;
    for (let j = 0; j <= segH; j++) { const v = j / segH * Math.PI;
        for (let i = 0; i <= segW; i++) { const u = i / segW * Math.PI * 2; local.push(Math.sin(v) * Math.cos(u), Math.cos(v) * squash, Math.sin(v) * Math.sin(u)); } }
    for (let j = 0; j < segH; j++) for (let i = 0; i < segW; i++) { const a = j * (segW + 1) + i; indices.push(a, a + 1, a + segW + 1, a + 1, a + segW + 2, a + segW + 1); }
    (body.rings || []).forEach(([r0, r1]) => {
        const base = local.length / 3;
        for (let i = 0; i <= ringSegs; i++) { const u = i / ringSegs * Math.PI * 2, c = Math.cos(u), sn = Math.sin(u); local.push(r0 * c, 0, r0 * sn, r1 * c, 0, r1 * sn); }
        for (let i = 0; i < ringSegs; i++) { const a = base + i * 2; indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    });
    return { local: new Float32Array(local), indices };
}

// Where everything in the solar system scene goes, from its sliders. Real sizes and distances cannot share a
// screen (the Sun is 109 Earths wide and Neptune is 30 times further out than Earth), so sizes are compressed
// and orbits start evenly spaced; "true distances" slides them towards their real proportions.
function solarLayout(p) {
    const H = p.so_size, sunR = 0.075 * H, rIn = 0.165 * H, rOut = 0.92 * H, k = 0.016 * H * p.so_psize;
    const radius = BODIES.map((b, n) => n === 0 ? sunR : k * Math.pow(b.km / 6378, 0.35));
    const orbit = BODIES.map((b, n) => {
        if (n === 0) return 0;
        const even = rIn + (rOut - rIn) * (n - 1) / 7, real = Math.max(rOut * b.au / 30.07, sunR * 1.25 + radius[n]);
        return even + (real - even) * p.so_true;
    });
    // Kepler's third law on the orbits as drawn: T² ∝ a³. Earth goes round in 12 seconds at speed 1.
    const omega = orbit.map((a, n) => n === 0 ? 0 : (Math.PI * 2 / 12) * Math.pow(orbit[3] / a, 1.5));
    const spin  = BODIES.map(b => 1.2 * Math.pow(24 / b.day, 0.2));
    // How hard each body pulls on the sheets, and how wide its well is
    const mass  = radius.map((r, n) => n === 0 ? 1.8 : 0.15 + 0.6 * Math.pow(Math.min(r / radius[5], 1.2), 1.5));
    const width = radius.map((r, n) => n === 0 ? 0.13 * H : 2.2 * r + 0.02 * H);
    return { H, radius, orbit, omega, spin, mass, width };
}

// Where each planet is on its orbit and how far each body has turned. Kept outside the geometry so the
// planets carry on from where they are when a slider rebuilds the mesh.
const SOLAR_STATE = { time: 0, angle: BODIES.map((b, n) => n * 2.39996), turn: BODIES.map(() => 0) };

const SHAPES = {
    torusknot: {
        label: 'Torus Knot',
        params: [ { id:'tk_r', label:'radius', min:0.5, max:4, step:0.05, value:1.5 }, { id:'tk_tube', label:'tube', min:0.05,max:1.5, step:0.01, value:0.4 }, { id:'tk_p', label:'p (winds)', min:1, max:10, step:1, value:2 }, { id:'tk_q', label:'q (coils)', min:1, max:10, step:1, value:3 }, { id:'tk_rseg', label:'radial segs', min:32, max:300, step:4, value:100 }, { id:'tk_tseg', label:'tube segs', min:4, max:32, step:1, value:16 } ],
        build(p) { return new THREE.TorusKnotGeometry(p.tk_r, p.tk_tube, p.tk_rseg, p.tk_tseg, p.tk_p, p.tk_q); },
        label2(p) { return `Torus Knot — p:${p.tk_p} q:${p.tk_q} tube:${p.tk_tube}`; }
    },
    torus: {
        label: 'Torus',
        params: [ { id:'to_r', label:'radius', min:0.3, max:4, step:0.05, value:1.5 }, { id:'to_tube',label:'tube', min:0.05,max:2, step:0.01, value:0.5 }, { id:'to_rs', label:'radial segs', min:3, max:64, step:1, value:24 }, { id:'to_ts', label:'tube segs', min:3, max:64, step:1, value:80 }, { id:'to_arc', label:'arc (0–6.28)', min:0.1, max:6.28,step:0.01, value:6.28 } ],
        build(p) { return new THREE.TorusGeometry(p.to_r, p.to_tube, p.to_rs, p.to_ts, p.to_arc); },
        label2(p) { return `Torus — r:${p.to_r} tube:${p.to_tube}`; }
    },
    blob: {
        label: 'Blob',
        params: [ { id:'bl_r', label:'base radius', min:0.5, max:4, step:0.05, value:1.5 }, { id:'bl_w', label:'w segs', min:8, max:128, step:2, value:64 }, { id:'bl_h', label:'h segs', min:8, max:128, step:2, value:64 }, { id:'bl_amp', label:'noise amp', min:0, max:1.5, step:0.01, value:0.35 }, { id:'bl_freq', label:'noise freq', min:0.5, max:10, step:0.1, value:2.5 }, { id:'bl_oct', label:'octaves', min:1, max:6, step:1, value:3 }, { id:'bl_seed', label:'seed', min:0, max:200, step:1, value:42 } ],
        build(p) {
            const geo = new THREE.SphereGeometry(p.bl_r, p.bl_w, p.bl_h);
            const pos = geo.attributes.position; const seed = p.bl_seed * 7.391;
            for (let i = 0; i < pos.count; i++) {
                const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
                let n = 0, amp = p.bl_amp, freq = p.bl_freq;
                for (let o = 0; o < p.bl_oct; o++) { n += amp * (Math.sin(x*freq+seed) * Math.cos(y*freq*1.3+seed) + Math.sin(z*freq*0.9+seed+o)); amp *= 0.5; freq *= 2.1; }
                const len = Math.sqrt(x*x+y*y+z*z) || 1;
                pos.setXYZ(i, x+x/len*n, y+y/len*n, z+z/len*n);
            }
            geo.computeVertexNormals(); return geo;
        },
        label2(p) { return `Blob — amp:${p.bl_amp} freq:${p.bl_freq} seed:${p.bl_seed}`; }
    },
    sphere: {
        label: 'Sphere',
        params: [ { id:'sp_r', label:'radius', min:0.3, max:5, step:0.05, value:1.8 }, { id:'sp_w', label:'w segs', min:3, max:128, step:1, value:32 }, { id:'sp_h', label:'h segs', min:2, max:64, step:1, value:16 }, { id:'sp_pt', label:'phi start', min:0, max:6.28, step:0.05, value:0 }, { id:'sp_pl', label:'phi length', min:0.1, max:6.28, step:0.05, value:6.28 }, { id:'sp_tt', label:'theta start', min:0, max:3.14, step:0.05, value:0 }, { id:'sp_tl', label:'theta length', min:0.1, max:3.14, step:0.05, value:3.14 } ],
        build(p) { return new THREE.SphereGeometry(p.sp_r, p.sp_w, p.sp_h, p.sp_pt, p.sp_pl, p.sp_tt, p.sp_tl); },
        label2(p) { return `Sphere — r:${p.sp_r} w:${p.sp_w} h:${p.sp_h}`; }
    },
    icosa: {
        label: 'Icosahedron',
        params: [ { id:'ic_r', label:'radius', min:0.3, max:5, step:0.05, value:1.8 }, { id:'ic_det', label:'detail', min:0, max:5, step:1, value:1 } ],
        build(p) { return new THREE.IcosahedronGeometry(p.ic_r, Math.round(p.ic_det)); },
        label2(p) { return `Icosahedron — r:${p.ic_r} detail:${p.ic_det}`; }
    },
    octa: {
        label: 'Octahedron',
        params: [ { id:'oc_r', label:'radius', min:0.3, max:5, step:0.05, value:1.8 }, { id:'oc_det', label:'detail', min:0, max:5, step:1, value:0 } ],
        build(p) { return new THREE.OctahedronGeometry(p.oc_r, Math.round(p.oc_det)); },
        label2(p) { return `Octahedron — r:${p.oc_r} detail:${p.oc_det}`; }
    },
    cone: {
        label: 'Cone / Cylinder',
        params: [ { id:'cn_rt', label:'top radius', min:0, max:4, step:0.05, value:0 }, { id:'cn_rb', label:'bot radius', min:0, max:4, step:0.05, value:1.5 }, { id:'cn_h', label:'height', min:0.1, max:8, step:0.05, value:3 }, { id:'cn_rs', label:'radial segs', min:3, max:64, step:1, value:16 }, { id:'cn_hs', label:'height segs', min:1, max:32, step:1, value:4 }, { id:'cn_open',label:'open (0/1)', min:0, max:1, step:1, value:0 }, { id:'cn_arc', label:'arc', min:0.1, max:6.28, step:0.01, value:6.28 } ],
        build(p) { return new THREE.CylinderGeometry(p.cn_rt, p.cn_rb, p.cn_h, Math.round(p.cn_rs), Math.round(p.cn_hs), p.cn_open > 0.5, p.cn_arc); },
        label2(p) { return `Cone/Cyl — top:${p.cn_rt} bot:${p.cn_rb} h:${p.cn_h}`; }
    },
    parametric: {
        label: 'Parametric',
        params: [ { id:'pm_mode', label:'mode (0–4)', min:0, max:4, step:1, value:0 }, { id:'pm_a', label:'a', min:-4, max:4, step:0.05, value:1 }, { id:'pm_b', label:'b', min:-4, max:4, step:0.05, value:0.3 }, { id:'pm_c', label:'c', min:-4, max:4, step:0.05, value:2 }, { id:'pm_d', label:'d', min:-4, max:4, step:0.05, value:0.5 }, { id:'pm_su', label:'u segs', min:4, max:120, step:2, value:60 }, { id:'pm_sv', label:'v segs', min:4, max:120, step:2, value:60 } ],
        build(p) {
            const mode = Math.round(p.pm_mode), a=p.pm_a, b=p.pm_b, c=p.pm_c, d=p.pm_d;
            const fns = [
                (u,v,t) => { const pu=u*Math.PI*2, pv=v*Math.PI*2; t.set(a*Math.sin(pu+b), c*Math.sin(pv+d), (a+c)*0.5*Math.sin(pu*b+pv*d)); },
                (u,v,t) => { const pu=u*Math.PI*6, pv=v*Math.PI*2; const r=a*Math.exp(b*pu); t.set(r*Math.cos(pu)*(1+Math.cos(pv)*c), r*Math.sin(pu)*(1+Math.cos(pv)*c), r*Math.sin(pv)*d); },
                (u,v,t) => { const pu=u*Math.PI*2; const R=a+b*(v-0.5)*Math.cos(pu/2); t.set(R*Math.cos(pu), R*Math.sin(pu), b*(v-0.5)*Math.sin(pu/2)*c); },
                (u,v,t) => { const x=(u-0.5)*a*4, z=(v-0.5)*c*4; t.set(x, b*Math.sin(x*d)*Math.cos(z*d), z); },
                (u,v,t) => { const pu=u*Math.PI*2, pv=v*Math.PI*2; const r=a+b*Math.cos(c*pu); t.set(r*Math.cos(pu), r*Math.sin(pu), d*Math.sin(c*pu)+b*Math.sin(pv)); }
            ];
            const fn = fns[mode] || fns[0], su=Math.round(p.pm_su), sv=Math.round(p.pm_sv);
            const positions=[], indices=[], tv=new THREE.Vector3();
            for (let j=0;j<=sv;j++) for (let i=0;i<=su;i++) { fn(i/su,j/sv,tv); positions.push(tv.x,tv.y,tv.z); }
            for (let j=0;j<sv;j++) for (let i=0;i<su;i++) { const a2=j*(su+1)+i; indices.push(a2,a2+1,a2+su+1, a2+1,a2+su+2,a2+su+1); }
            const geo=new THREE.BufferGeometry();
            geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
            geo.setIndex(indices); geo.computeVertexNormals();
            return geo;
        },
        label2(p) { return `Parametric — mode:${Math.round(p.pm_mode)} a:${p.pm_a}`; }
    },
    lissajous: {
        label: 'Lissajous Knot',
        params: [ { id:'li_a', label:'freq A', min:1, max:8, step:1, value:3 }, { id:'li_b', label:'freq B', min:1, max:8, step:1, value:4 }, { id:'li_c', label:'freq C', min:1, max:8, step:1, value:5 }, { id:'li_pa', label:'phase A', min:0, max:6.28,step:0.01, value:0.1 }, { id:'li_pb', label:'phase B', min:0, max:6.28,step:0.01, value:0.7 }, { id:'li_r', label:'scale', min:0.5, max:4, step:0.05, value:1.8 }, { id:'li_tube',label:'tube radius', min:0.01,max:0.4, step:0.01, value:0.08}, { id:'li_seg', label:'path segs', min:64, max:800, step:8, value:400 }, { id:'li_tseg',label:'tube segs', min:3, max:16, step:1, value:8 } ],
        build(p) {
            const pts = [], N = Math.round(p.li_seg);
            for (let i = 0; i <= N; i++) {
                const t = (i / N) * Math.PI * 2;
                pts.push(new THREE.Vector3(p.li_r * Math.sin(p.li_a * t + p.li_pa), p.li_r * Math.sin(p.li_b * t + p.li_pb), p.li_r * Math.sin(p.li_c * t)));
            }
            return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), N, p.li_tube, Math.round(p.li_tseg), true);
        },
        label2(p) { return `Lissajous — ${p.li_a}:${p.li_b}:${p.li_c}`; }
    },
    rhodonea: {
        label: 'Rhodonea',
        params: [ { id:'rh_n', label:'petals (n)', min:1, max:12, step:1, value:5 }, { id:'rh_d', label:'divisor (d)', min:1, max:8, step:1, value:3 }, { id:'rh_r', label:'scale', min:0.5, max:3, step:0.05, value:1.8 }, { id:'rh_h', label:'height amp', min:0, max:2, step:0.05, value:0.6 }, { id:'rh_hf', label:'height freq', min:1, max:12, step:1, value:3 }, { id:'rh_tube',label:'tube radius', min:0.01,max:0.3, step:0.01, value:0.07}, { id:'rh_seg', label:'path segs', min:64, max:800, step:8, value:500 }, { id:'rh_ts', label:'tube segs', min:3, max:12, step:1, value:6 } ],
        build(p) {
            const pts = [], N = Math.round(p.rh_seg), k = p.rh_n / p.rh_d, loops = p.rh_d % 2 === 0 ? 2 : 1;
            for (let i = 0; i <= N; i++) {
                const t = (i / N) * Math.PI * 2 * loops, r = p.rh_r * Math.cos(k * t);
                pts.push(new THREE.Vector3(r * Math.cos(t), p.rh_h * Math.sin(p.rh_hf * t), r * Math.sin(t)));
            }
            return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), N, p.rh_tube, Math.round(p.rh_ts), true);
        },
        label2(p) { return `Rhodonea — n:${p.rh_n} d:${p.rh_d}`; }
    },
    enneper: {
        label: 'Enneper Surface',
        params: [ { id:'en_s', label:'scale', min:0.1, max:2, step:0.05, value:0.4 }, { id:'en_n', label:'n (order)', min:1, max:5, step:1, value:1 }, { id:'en_rmax',label:'r max', min:0.5, max:4, step:0.05, value:2 }, { id:'en_su', label:'u segs', min:8, max:120, step:2, value:60 }, { id:'en_sv', label:'v segs', min:8, max:120, step:2, value:60 } ],
        build(p) {
            const positions = [], indices = [], su = Math.round(p.en_su), sv = Math.round(p.en_sv), s = p.en_s, n = Math.round(p.en_n), rm = p.en_rmax;
            for (let j = 0; j <= sv; j++) {
                for (let i = 0; i <= su; i++) {
                    const r = (i / su) * rm, phi = (j / sv) * Math.PI * 2;
                    const x = s * (r*Math.cos(phi) - (Math.pow(r,2*n+1)/(2*n+1))*Math.cos((2*n+1)*phi)/(2*n+1));
                    const y = s * (r*Math.sin(phi) + (Math.pow(r,2*n+1)/(2*n+1))*Math.sin((2*n+1)*phi)/(2*n+1));
                    const z = s * (Math.pow(r,2)*Math.cos(2*phi)/2);
                    positions.push(x, z, y);
                }
            }
            for (let j=0;j<sv;j++) for (let i=0;i<su;i++) { const a=j*(su+1)+i; indices.push(a,a+1,a+su+1, a+1,a+su+2,a+su+1); }
            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
            geo.setIndex(indices); geo.computeVertexNormals();
            return geo;
        },
        label2(p) { return `Enneper — n:${p.en_n} scale:${p.en_s}`; }
    },
    catenoid: {
        label: 'Catenoid',
        params: [ { id:'ca_a', label:'a (waist)', min:0.1, max:3, step:0.05, value:1 }, { id:'ca_h', label:'height', min:0.5, max:6, step:0.05, value:3 }, { id:'ca_su', label:'u segs', min:4, max:150, step:1, value:40 }, { id:'ca_sv', label:'v segs', min:4, max:150, step:1, value:40 }, { id:'ca_blend',label:'→ helicoid', min:0, max:1, step:0.01, value:0 } ],
        build(p) {
            const positions=[], indices=[], su=Math.round(p.ca_su), sv=Math.round(p.ca_sv), a=p.ca_a, H=p.ca_h/2, bl=p.ca_blend;
            for (let j=0;j<=sv;j++) {
                for (let i=0;i<=su;i++) {
                    const u=(i/su)*Math.PI*2, v=-H+(j/sv)*H*2;
                    const cat_x=a*Math.cosh(v/a)*Math.cos(u), cat_y=a*Math.cosh(v/a)*Math.sin(u);
                    const hel_x=v*Math.cos(u), hel_y=v*Math.sin(u), hel_z=a*u/(Math.PI);
                    positions.push(cat_x*(1-bl)+hel_x*bl, cat_y*(1-bl)+hel_y*bl, v*(1-bl)+hel_z*bl);
                }
            }
            for (let j=0;j<sv;j++) for (let i=0;i<su;i++) { const a2=j*(su+1)+i; indices.push(a2,a2+1,a2+su+1, a2+1,a2+su+2,a2+su+1); }
            const geo=new THREE.BufferGeometry();
            geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
            geo.setIndex(indices); geo.computeVertexNormals();
            return geo;
        },
        label2(p) { return `Catenoid — a:${p.ca_a} blend:${p.ca_blend}`; }
    },
    sierpinski: {
        label: 'Sierpinski',
        params: [ { id:'si_depth', label:'depth', min:0, max:5, step:1, value:3 }, { id:'si_scale', label:'scale', min:0.5,max:4, step:0.05, value:2 }, { id:'si_shrink',label:'shrink', min:0.3,max:0.7,step:0.01,value:0.5 } ],
        build(p) {
            const depth = Math.round(p.si_depth), scale = p.si_scale, positions = [], indices = []; let idx = 0;
            const BASE = [new THREE.Vector3( 1, 1, 1), new THREE.Vector3(-1,-1, 1), new THREE.Vector3(-1, 1,-1), new THREE.Vector3( 1,-1,-1)];
            function addTet(pts, d) {
                if (d === 0) { const faces = [[0,1,2],[0,1,3],[0,2,3],[1,2,3]], base = idx; pts.forEach(pt => { positions.push(pt.x,pt.y,pt.z); idx++; }); faces.forEach(([a,b,c]) => indices.push(base+a, base+b, base+c)); return; }
                const m = (a,b) => a.clone().add(b).multiplyScalar(0.5), v = pts;
                const m01=m(v[0],v[1]), m02=m(v[0],v[2]), m03=m(v[0],v[3]), m12=m(v[1],v[2]), m13=m(v[1],v[3]), m23=m(v[2],v[3]);
                addTet([v[0], m01, m02, m03], d-1); addTet([m01, v[1], m12, m13], d-1); addTet([m02, m12, v[2], m23], d-1); addTet([m03, m13, m23, v[3]], d-1);
            }
            addTet(BASE.map(v => v.clone().multiplyScalar(scale)), depth);
            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
            geo.setIndex(indices); geo.computeVertexNormals();
            return geo;
        },
        label2(p) { return `Sierpinski — depth:${p.si_depth}`; }
    },
    menger: {
        label: 'Menger Sponge',
        params: [ { id:'mg_depth', label:'depth', min:0, max:3, step:1, value:2 }, { id:'mg_scale', label:'scale', min:0.5,max:4, step:0.05, value:2 } ],
        build(p) {
            const depth = Math.round(p.mg_depth), scale = p.mg_scale, positions = [], indices = []; let idx = 0;
            function addBox(cx,cy,cz,s) { const h=s/2, v=[[cx-h,cy-h,cz-h],[cx+h,cy-h,cz-h],[cx+h,cy+h,cz-h],[cx-h,cy+h,cz-h],[cx-h,cy-h,cz+h],[cx+h,cy-h,cz+h],[cx+h,cy+h,cz+h],[cx-h,cy+h,cz+h]]; const faces=[[0,1,2,3],[4,5,6,7],[0,1,5,4],[2,3,7,6],[0,3,7,4],[1,2,6,5]], base=idx; v.forEach(([x,y,z])=>{positions.push(x,y,z); idx++;}); faces.forEach(([a,b,c,d])=>{ indices.push(base+a,base+b,base+c, base+a,base+c,base+d); }); }
            function menger(cx,cy,cz,s,d) { if (d===0){ addBox(cx,cy,cz,s); return; } const ns=s/3; for(let x=-1;x<=1;x++) for(let y=-1;y<=1;y++) for(let z=-1;z<=1;z++){ if((x===0)+(y===0)+(z===0) >= 2) continue; menger(cx+x*ns, cy+y*ns, cz+z*ns, ns, d-1); } }
            menger(0,0,0,scale*2,depth);
            const geo=new THREE.BufferGeometry();
            geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
            geo.setIndex(indices); geo.computeVertexNormals();
            return geo;
        },
        label2(p) { return `Menger — depth:${p.mg_depth}`; }
    },
    lorenz: {
        label: 'Lorenz',
        params: [ { id:'lo_sigma', label:'sigma', min:1, max:20, step:0.1, value:10 }, { id:'lo_rho', label:'rho', min:1, max:50, step:0.1, value:28 }, { id:'lo_beta', label:'beta', min:0.1, max:5, step:0.05, value:2.667}, { id:'lo_dt', label:'dt', min:0.001,max:0.02,step:0.001,value:0.005}, { id:'lo_steps', label:'steps', min:500, max:15000,step:100, value:6000 }, { id:'lo_scale', label:'scale', min:0.02,max:0.2, step:0.005,value:0.08 }, { id:'lo_tube', label:'tube radius', min:0.01,max:0.2, step:0.005,value:0.04 }, { id:'lo_tseg', label:'tube segs', min:3, max:12, step:1, value:5 } ],
        build(p) {
            const pts=[]; let x=0.1,y=0,z=0; const steps=Math.round(p.lo_steps);
            for(let i=0;i<steps;i++){ x+=p.lo_sigma*(y-x)*p.lo_dt; y+=(x*(p.lo_rho-z)-y)*p.lo_dt; z+=(x*y-p.lo_beta*z)*p.lo_dt; pts.push(new THREE.Vector3(x*p.lo_scale, z*p.lo_scale-1.5, y*p.lo_scale)); }
            return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false), steps, p.lo_tube, Math.round(p.lo_tseg), false);
        },
        label2(p) { return `Lorenz — steps:${p.lo_steps}`; }
    },
    julia: {
        label: 'Julia Sphere',
        params: [ { id:'ju_cr', label:'c real', min:-2, max:2, step:0.01, value:-0.7 }, { id:'ju_ci', label:'c imag', min:-2, max:2, step:0.01, value:0.27 }, { id:'ju_iter', label:'max iter', min:8, max:64, step:1, value:24 }, { id:'ju_r', label:'radius', min:0.5, max:3, step:0.05, value:1.8 }, { id:'ju_w', label:'w segs', min:8, max:128, step:2, value:80 }, { id:'ju_h', label:'h segs', min:8, max:64, step:2, value:40 }, { id:'ju_amp', label:'disp amp', min:0, max:1, step:0.01, value:0.35 } ],
        build(p) {
            const geo=new THREE.SphereGeometry(p.ju_r, p.ju_w, p.ju_h), pos=geo.attributes.position, cr=p.ju_cr, ci=p.ju_ci, maxIter=Math.round(p.ju_iter);
            for(let i=0;i<pos.count;i++){
                const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i), len=Math.sqrt(x*x+y*y+z*z)||1, nx=x/len,ny=y/len,nz=z/len;
                let zr=nx*2, zi=ny*2, iter=0;
                while(iter<maxIter && zr*zr+zi*zi<4){ const tmp=zr*zr-zi*zi+cr; zi=2*zr*zi+ci; zr=tmp; iter++; }
                const disp=p.ju_amp*(1-iter/maxIter); pos.setXYZ(i, x+nx*disp, y+ny*disp, z+nz*disp);
            }
            geo.computeVertexNormals(); return geo;
        },
        label2(p) { return `Julia — c:(${p.ju_cr}, ${p.ju_ci}i)`; }
    },
    droste: {
        label: 'Spiral Tower',
        params: [ { id:'dr_turns', label:'turns', min:1, max:12, step:0.5, value:4 }, { id:'dr_r0', label:'inner r', min:0.1, max:2, step:0.05, value:0.3 }, { id:'dr_r1', label:'outer r', min:0.5, max:4, step:0.05, value:2 }, { id:'dr_height', label:'height', min:0.5, max:6, step:0.05, value:3 }, { id:'dr_tube', label:'tube radius', min:0.01,max:0.3, step:0.01, value:0.06 }, { id:'dr_seg', label:'segments', min:64, max:1000,step:8, value:600 }, { id:'dr_tseg', label:'tube segs', min:3, max:16, step:1, value:7 }, { id:'dr_twist', label:'twist', min:0, max:10, step:0.1, value:2 } ],
        build(p) {
            const N=Math.round(p.dr_seg), pts=[];
            for(let i=0;i<=N;i++){ const t=i/N, angle=t*Math.PI*2*p.dr_turns, r=p.dr_r0+(p.dr_r1-p.dr_r0)*t, twist=angle*p.dr_twist; pts.push(new THREE.Vector3(r*Math.cos(angle+twist), -p.dr_height/2+t*p.dr_height, r*Math.sin(angle+twist))); }
            return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts,false),N,p.dr_tube,Math.round(p.dr_tseg),false);
        },
        label2(p) { return `Spiral Tower — turns:${p.dr_turns}`; }
    },
    klein: {
        label: 'Klein Bottle',
        params: [ { id:'kl_scale', label:'scale', min:0.2, max:3, step:0.05, value:1.0 }, { id:'kl_su', label:'u segs', min:20, max:150, step:2, value:80 }, { id:'kl_sv', label:'v segs', min:20, max:150, step:2, value:80 }, { id:'kl_r1', label:'body r', min:0.5, max:4, step:0.05, value:2.6 }, { id:'kl_r2', label:'tube r', min:0.1, max:1.5, step:0.05, value:0.8 }, { id:'kl_loop', label:'loop', min:0.5, max:3, step:0.05, value:1.4 } ],
        build(p) {
            const su = Math.round(p.kl_su), sv = Math.round(p.kl_sv), sc = p.kl_scale, r1 = p.kl_r1, r2 = p.kl_r2, loop = p.kl_loop, positions = [], indices = [];
            function klein(u, v) {
                const cu = Math.cos(u), su2 = Math.sin(u), cv = Math.cos(v), sv2 = Math.sin(v), cu2 = cu*cu, cu3 = cu2*cu, cu4 = cu2*cu2, cu6 = cu4*cu2;
                let x, y, z;
                if (u < Math.PI) { x = -2/15 * cu * (3*cv - 30*su2 + 90*cu4*su2 - 60*cu6*su2 + 5*cu*cv*su2); y = -1/15 * su2 * (3*cv - 3*cu2*cv - 48*cu4*cv + 48*cu6*cv - 60*su2 + 5*cu*cv*su2 - 5*cu3*cv*su2 - 80*cu4*cv*su2*cu + 80*cu6*cv*su2*cu); z = 2/15 * (3 + 5*cu*su2) * sv2; }
                else { x = -2/15 * cu * (3*cv - 3*cu2*cv - 48*cu4*cv + 48*cu6*cv - 60*su2 + 5*cu*cv*su2 - 5*cu3*cv*su2 - 80*cu4*cv*su2*cu + 80*cu6*cv*su2*cu); y = -1/15 * su2 * (3*cv - 3*cu2*cv - 48*cu4*cv + 48*cu6*cv - 60*su2); z = 2/15 * (3 + 5*cu*su2) * sv2; }
                return [sc * r1 * 0.5 * x, sc * (r1 * 0.5 * y * loop - 1.5 * sc), sc * r1 * 0.5 * z * r2];
            }
            for (let j = 0; j <= sv; j++) { for (let i = 0; i <= su; i++) { const [x, y, z] = klein((i / su) * Math.PI * 2, (j / sv) * Math.PI * 2); positions.push(isFinite(x) ? x : 0, isFinite(y) ? y : 0, isFinite(z) ? z : 0); } }
            for (let j = 0; j < sv; j++) { for (let i = 0; i < su; i++) { const a2 = j*(su+1)+i; indices.push(a2, a2+1, a2+su+1, a2+1, a2+su+2, a2+su+1); } }
            const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); geo.setIndex(indices); geo.computeVertexNormals();
            return geo;
        },
        label2(p) { return `Klein Bottle — r1:${p.kl_r1}`; }
    },

    // ── Boy's surface: the projective plane in 3D, with no pinch points (Bryant–Kusner form) ──
    boy: {
        label: "Boy's Surface",
        params: [ { id:'bo_scale', label:'scale', min:0.3, max:3, step:0.05, value:1.5 }, { id:'bo_cut', label:'disk radius', min:0.05, max:1, step:0.01, value:1 }, { id:'bo_su', label:'radial segs', min:8, max:120, step:2, value:44 }, { id:'bo_sv', label:'angular segs', min:12, max:240, step:4, value:132 } ],
        build(p) {
            const sc = p.bo_scale, rmax = p.bo_cut, S5 = Math.sqrt(5);
            const div = (a, b, c, d) => { const q = c * c + d * d; return [(a * c + b * d) / q, (b * c - a * d) / q]; }; // (a+bi)/(c+di)
            return gridSurface(Math.round(p.bo_su), Math.round(p.bo_sv), (u, v, t) => {
                // w = r·e^(iθ) covers the unit disk; opposite points of its rim land on the same point of the surface.
                const r = Math.max(u * rmax, 1e-6), th = v * Math.PI * 2;
                const w = (k) => [Math.pow(r, k) * Math.cos(k * th), Math.pow(r, k) * Math.sin(k * th)];
                const w1 = w(1), w3 = w(3), w5 = w(5), w6 = w(6), Dr = w6[0] + S5 * w3[0] - 1, Di = w6[1] + S5 * w3[1];
                const A = div(w1[0] - w5[0], w1[1] - w5[1], Dr, Di), B = div(w1[0] + w5[0], w1[1] + w5[1], Dr, Di), C = div(1 + w6[0], w6[1], Dr, Di);
                const g1 = -1.5 * A[1], g2 = -1.5 * B[0], g3 = C[1] - 0.5, g = g1 * g1 + g2 * g2 + g3 * g3;
                t.set(sc * g1 / g, sc * (g3 / g + 0.78), sc * g2 / g); // three-fold axis upright, centred
            });
        },
        label2(p) { return p.bo_cut < 1 ? `Boy's Surface — opened at r:${p.bo_cut}` : `Boy's Surface — closed`; }
    },

    // ── Gyroid: the triply periodic minimal surface, meshed from its level-set equation ──
    gyroid: {
        label: 'Gyroid',
        params: [ { id:'gy_size', label:'size', min:0.5, max:3, step:0.05, value:1.7 }, { id:'gy_per', label:'periods', min:0.5, max:4, step:0.25, value:1.5 }, { id:'gy_level', label:'level (c)', min:-1.2, max:1.2, step:0.01, value:0 }, { id:'gy_wall', label:'wall thickness', min:0, max:1, step:0.01, value:0 }, { id:'gy_sphere', label:'sphere cut (0/1)', min:0, max:1, step:1, value:0 }, { id:'gy_res', label:'resolution', min:16, max:80, step:2, value:44 } ],
        build(p) {
            const half = p.gy_size, k = p.gy_per * Math.PI / half, level = p.gy_level, wall = p.gy_wall, sphere = p.gy_sphere > 0.5;
            const closed = wall > 0 || sphere; // a thick wall or a sphere cut makes a solid, so the grid gets a margin to close it in
            const res = Math.round(p.gy_res), margin = closed ? half * 0.07 : 2 * half / (res - 2);
            const geo = surfaceNets(res, half + margin, (x, y, z) => {
                const X = x * k, Y = y * k, Z = z * k;
                const g = Math.sin(X) * Math.cos(Y) + Math.sin(Y) * Math.cos(Z) + Math.sin(Z) * Math.cos(X) - level;
                const f = wall > 0 ? Math.abs(g) - wall : g;
                if (!closed) return f;
                const edge = sphere ? Math.sqrt(x * x + y * y + z * z) - half : Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) - half;
                return Math.max(f, edge * k);
            });
            // An open sheet was meshed one cell past the cube, and is trimmed back to it here
            return closed ? geo : clipToCube(geo, half);
        },
        label2(p) { return `Gyroid — periods:${p.gy_per} c:${p.gy_level}${p.gy_wall > 0 ? ' wall:' + p.gy_wall : ''}`; }
    },

    // ── Supershape: two Gielis superformulas, one round the equator and one pole to pole ──
    supershape: {
        label: 'Supershape',
        params: [ { id:'ss_scale', label:'size', min:0.5, max:3, step:0.05, value:1.9 }, { id:'ss_m1', label:'m₁ (around)', min:0, max:20, step:1, value:7 }, { id:'ss_n11', label:'n₁ around', min:0.1, max:20, step:0.1, value:0.2 }, { id:'ss_n12', label:'n₂ around', min:0.1, max:20, step:0.1, value:1.7 }, { id:'ss_n13', label:'n₃ around', min:0.1, max:20, step:0.1, value:1.7 }, { id:'ss_m2', label:'m₂ (up)', min:0, max:20, step:1, value:7 }, { id:'ss_n21', label:'n₁ up', min:0.1, max:20, step:0.1, value:0.2 }, { id:'ss_n22', label:'n₂ up', min:0.1, max:20, step:0.1, value:1.7 }, { id:'ss_n23', label:'n₃ up', min:0.1, max:20, step:0.1, value:1.7 }, { id:'ss_su', label:'u segs', min:16, max:200, step:4, value:120 }, { id:'ss_sv', label:'v segs', min:8, max:100, step:2, value:60 } ],
        build(p) {
            const sf = (ang, m, n1, n2, n3) => Math.min(Math.pow(Math.pow(Math.abs(Math.cos(m * ang / 4)), n2) + Math.pow(Math.abs(Math.sin(m * ang / 4)), n3), -1 / n1), 50);
            const geo = gridSurface(Math.round(p.ss_su), Math.round(p.ss_sv), (u, v, t) => {
                const th = -Math.PI + u * Math.PI * 2, ph = -Math.PI / 2 + v * Math.PI;
                const r1 = sf(th, p.ss_m1, p.ss_n11, p.ss_n12, p.ss_n13), r2 = sf(ph, p.ss_m2, p.ss_n21, p.ss_n22, p.ss_n23);
                t.set(r1 * Math.cos(th) * r2 * Math.cos(ph), r2 * Math.sin(ph), r1 * Math.sin(th) * r2 * Math.cos(ph));
            });
            // The formula's radius swings from near 0 to very large as the exponents move, so fit the result to "size".
            const pos = geo.attributes.position.array; let far = 0;
            for (let i = 0; i < pos.length; i += 3) far = Math.max(far, pos[i] * pos[i] + pos[i + 1] * pos[i + 1] + pos[i + 2] * pos[i + 2]);
            const fit = far > 0 ? p.ss_scale / Math.sqrt(far) : 1;
            for (let i = 0; i < pos.length; i++) pos[i] *= fit;
            return geo;
        },
        label2(p) { return `Supershape — m:${p.ss_m1}/${p.ss_m2} n₁:${p.ss_n11}/${p.ss_n21}`; }
    },

    // ── Aizawa attractor: a chaotic orbit that wraps a sphere and threads back down its own axis ──
    aizawa: {
        label: 'Aizawa',
        params: [ { id:'az_a', label:'a', min:0.5, max:1.2, step:0.01, value:0.95 }, { id:'az_b', label:'b', min:0.3, max:1.2, step:0.01, value:0.7 }, { id:'az_c', label:'c', min:0.2, max:1, step:0.01, value:0.6 }, { id:'az_d', label:'d (spin)', min:1, max:8, step:0.05, value:3.5 }, { id:'az_e', label:'e', min:0, max:0.6, step:0.01, value:0.25 }, { id:'az_f', label:'f (skew)', min:0, max:0.3, step:0.005, value:0.1 }, { id:'az_steps', label:'steps', min:500, max:15000, step:100, value:7000 }, { id:'az_scale', label:'scale', min:0.4, max:2.5, step:0.05, value:1.35 }, { id:'az_tube', label:'tube radius', min:0.004, max:0.1, step:0.002, value:0.014 }, { id:'az_tseg', label:'tube segs', min:3, max:10, step:1, value:4 } ],
        build(p) {
            const a = p.az_a, b = p.az_b, c = p.az_c, d = p.az_d, e = p.az_e, f = p.az_f, h = 0.01, sc = p.az_scale, steps = Math.round(p.az_steps);
            const F = (x, y, z) => [(z - b) * x - d * y, d * x + (z - b) * y, c + a * z - z * z * z / 3 - (x * x + y * y) * (1 + e * z) + f * z * x * x * x];
            const pts = []; let x = 0.1, y = 0, z = 0;
            for (let i = 0; i < steps; i++) { // fourth-order Runge–Kutta
                const k1 = F(x, y, z), k2 = F(x + h / 2 * k1[0], y + h / 2 * k1[1], z + h / 2 * k1[2]), k3 = F(x + h / 2 * k2[0], y + h / 2 * k2[1], z + h / 2 * k2[2]), k4 = F(x + h * k3[0], y + h * k3[1], z + h * k3[2]);
                x += h / 6 * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]); y += h / 6 * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]); z += h / 6 * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]);
                if (!isFinite(x + y + z) || Math.abs(x) + Math.abs(y) + Math.abs(z) > 50) break; // these constants let the orbit escape: keep what was traced
                pts.push(new THREE.Vector3(x * sc, (z - 0.7) * sc, y * sc));
            }
            if (pts.length < 4) throw new Error('Aizawa: the orbit left the attractor straight away with these constants');
            return tubeFromPoints(pts, p.az_tube, Math.round(p.az_tseg));
        },
        label2(p) { return `Aizawa — a:${p.az_a} d:${p.az_d} steps:${p.az_steps}`; }
    },

    // ── Mandelbulb: v → vⁿ + c in spherical coordinates, meshed where the distance estimate reaches zero ──
    mandelbulb: {
        label: 'Mandelbulb',
        params: [ { id:'mb_pow', label:'power (n)', min:2, max:12, step:0.1, value:8 }, { id:'mb_iter', label:'iterations', min:2, max:12, step:1, value:5 }, { id:'mb_scale', label:'size', min:0.5, max:3, step:0.05, value:1.9 }, { id:'mb_smooth', label:'smoothing', min:0, max:6, step:1, value:1 }, { id:'mb_res', label:'resolution', min:24, max:110, step:2, value:64 } ],
        build(p) {
            const n = p.mb_pow, iters = Math.round(p.mb_iter), res = Math.round(p.mb_res);
            const half = Math.min(2.1, Math.pow(2, 1 / (n - 1)) * 1.1), cellSize = 2 * half / res;
            const geo = surfaceNets(res, half, (cx, cy, cz) => {
                let x = cx, y = cy, z = cz, dr = 1, r = 0;
                for (let i = 0; i < iters; i++) {
                    r = Math.sqrt(x * x + y * y + z * z);
                    if (r > 4) return 0.5 * Math.log(r) * r / dr;       // escaped: estimated distance to the set
                    if (r < 1e-9) return -0.5 * cellSize;                 // the origin never moves: inside
                    const th = Math.acos(z / r) * n, ph = Math.atan2(y, x) * n, zr = Math.pow(r, n);
                    dr = n * Math.pow(r, n - 1) * dr + 1;
                    x = zr * Math.sin(th) * Math.cos(ph) + cx; y = zr * Math.sin(th) * Math.sin(ph) + cy; z = zr * Math.cos(th) + cz;
                }
                r = Math.sqrt(x * x + y * y + z * z);
                return r > 4 ? 0.5 * Math.log(r) * r / dr : -0.5 * cellSize;  // never escaped: inside
            });
            relaxMesh(geo, Math.round(p.mb_smooth));
            const fit = p.mb_scale / half; geo.scale(fit, fit, fit); geo.rotateX(-Math.PI / 2); // poles upright
            return geo.center(); // low powers grow off to one side
        },
        label2(p) { return `Mandelbulb — power:${p.mb_pow} iterations:${p.mb_iter}`; }
    },

    // ── Hyperboloid of one sheet, built the way it is ruled: straight lines between two twisted rings ──
    hyperboloid: {
        label: 'Hyperboloid',
        params: [ { id:'hy_r', label:'rim radius', min:0.3, max:3, step:0.05, value:1.6 }, { id:'hy_h', label:'height', min:0.5, max:6, step:0.05, value:3.2 }, { id:'hy_tw', label:'twist', min:-3.14, max:3.14, step:0.01, value:2.1 }, { id:'hy_su', label:'rulings', min:6, max:120, step:1, value:40 }, { id:'hy_sv', label:'height segs', min:1, max:40, step:1, value:10 } ],
        build(p) {
            const R = p.hy_r, H = p.hy_h, tw = p.hy_tw;
            return gridSurface(Math.round(p.hy_su), Math.round(p.hy_sv), (u, v, t) => {
                const a0 = u * Math.PI * 2, a1 = a0 + tw; // each ruling joins angle a0 on the bottom ring to a0 + twist on the top
                t.set(R * (Math.cos(a0) * (1 - v) + Math.cos(a1) * v), -H / 2 + v * H, R * (Math.sin(a0) * (1 - v) + Math.sin(a1) * v));
            });
        },
        label2(p) { return `Hyperboloid — twist:${p.hy_tw} waist:${(p.hy_r * Math.abs(Math.cos(p.hy_tw / 2))).toFixed(2)}`; }
    },

    // ── Solar system: the Sun and eight planets orbiting between two sheets of space-time ──
    // The sheets are flat far from any mass and pinch together towards each body, deepest at the Sun.
    // Each planet carries its own dimple round with it and sends ripples out through both sheets.
    solar: {
        label: 'Solar System',
        note: 'Turns about the Sun’s axis: Motion, rot speed Y sets how fast. Rot speed X and Z are not used here.',
        params: [ { id:'so_size', label:'size', min:1.5, max:5, step:0.05, value:2.6 }, { id:'so_gap', label:'sheet gap', min:0.3, max:3, step:0.05, value:1.1 }, { id:'so_depth', label:'well depth', min:0, max:1, step:0.01, value:0.8 }, { id:'so_ripple', label:'ripples', min:0, max:1, step:0.01, value:0.4 }, { id:'so_wave', label:'ripple length', min:0.25, max:1.5, step:0.01, value:0.55 }, { id:'so_speed', label:'orbit speed', min:0, max:5, step:0.05, value:1 }, { id:'so_true', label:'true distances', min:0, max:1, step:0.01, value:0 }, { id:'so_psize', label:'planet size', min:0.5, max:3, step:0.05, value:1.2 }, { id:'so_tint', label:'planet colour', min:0, max:1, step:0.01, value:0.75 }, { id:'so_tilt', label:'view tilt', min:0, max:1.57, step:0.01, value:0.4 }, { id:'so_paths', label:'orbit paths (0/1)', min:0, max:1, step:1, value:1 }, { id:'so_grid', label:'grid lines', min:16, max:96, step:4, value:56 } ],
        pose(p) { return { x: p.so_tilt, z: 0 }; },
        build(p) {
            const L = solarLayout(p), H = L.H, N = Math.round(p.so_grid), row = N + 1;
            const positions = [], colours = [], indices = [];

            // One sheet: a square grid cut to a disc. Grid points past the rim are drawn in onto it, and
            // triangles wholly outside are left out, so the edge is a clean circle round the orbits.
            const gx = new Float32Array(row * row), gz = new Float32Array(row * row), past = new Uint8Array(row * row);
            for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
                let x = -H + 2 * H * i / N, z = -H + 2 * H * j / N; const r = Math.sqrt(x * x + z * z), q = j * row + i;
                if (r > H) { past[q] = 1; x *= H / r; z *= H / r; }
                gx[q] = x; gz[q] = z;
            }
            const slot = new Int32Array(row * row).fill(-1), sheetXZ = [], sheetTris = [];
            const corner = (q) => { if (slot[q] < 0) { slot[q] = sheetXZ.length / 2; sheetXZ.push(gx[q], gz[q]); } return slot[q]; };
            for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
                const a = j * row + i;
                [[a, a + 1, a + row], [a + 1, a + row + 1, a + row]].forEach(t => { if (!(past[t[0]] && past[t[1]] && past[t[2]])) sheetTris.push(corner(t[0]), corner(t[1]), corner(t[2])); });
            }
            // Two copies of it. x and z are fixed here; tick() sets every height, every frame.
            const sheetVerts = sheetXZ.length / 2;
            for (let sheet = 0; sheet < 2; sheet++) {
                for (let v = 0; v < sheetVerts; v++) { positions.push(sheetXZ[v * 2], 0, sheetXZ[v * 2 + 1]); colours.push(1, 1, 1); }
                sheetTris.forEach(q => indices.push(q + sheet * sheetVerts));
            }

            // The Sun and planets. Their vertices are placed by tick() too.
            const white = new THREE.Color(1, 1, 1), tints = BODIES.map(b => white.clone().lerp(new THREE.Color(b.colour), p.so_tint));
            const bodies = BODIES.map((b, n) => {
                const part = globeParts(b, n === 0 ? 20 : 12, n === 0 ? 12 : 8, 40), offset = positions.length / 3;
                for (let v = 0; v < part.local.length / 3; v++) { positions.push(0, 0, 0); colours.push(tints[n].r, tints[n].g, tints[n].b); }
                part.indices.forEach(q => indices.push(offset + q));
                return { offset, local: part.local, tilt: b.tilt * Math.PI / 180 };
            });

            // Orbit paths: triangles with two corners on the same point, which the wireframe draws as plain lines
            if (p.so_paths > 0.5) for (let n = 1; n < BODIES.length; n++) {
                const base = positions.length / 3, SEG = 96;
                for (let i = 0; i < SEG; i++) { const u = i / SEG * Math.PI * 2; positions.push(L.orbit[n] * Math.cos(u), 0, L.orbit[n] * Math.sin(u)); colours.push(tints[n].r * 0.5, tints[n].g * 0.5, tints[n].b * 0.5); }
                for (let i = 0; i < SEG; i++) { const a = base + i, b = base + (i + 1) % SEG; indices.push(a, b, b); }
            }

            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
            geo.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
            geo.setIndex(indices);
            geo.userData.solar = { L, sheetVerts, bodies, cx: new Float32Array(BODIES.length), cz: new Float32Array(BODIES.length) };
            this.tick(geo.attributes.position.array, geo, p, 0);
            geo.computeVertexNormals();
            return geo;
        },
        // Move the planets on by dt seconds and reshape the sheets round them. `out` is the position array to write.
        tick(out, geo, p, dt) {
            const D = geo.userData.solar, L = D.L, st = SOLAR_STATE, count = BODIES.length, step = dt * p.so_speed;
            st.time += step;
            for (let n = 0; n < count; n++) {
                st.angle[n] += step * L.omega[n]; st.turn[n] += step * L.spin[n];
                D.cx[n] = L.orbit[n] * Math.cos(st.angle[n]); D.cz[n] = L.orbit[n] * Math.sin(st.angle[n]);
            }

            // Sheets: height = half the gap, pulled in by every body's well, plus the ripples. The lower sheet mirrors the upper.
            const g = p.so_gap / 2, depth = p.so_depth, amp = p.so_ripple * 0.14 * g, k = Math.PI * 2 / p.so_wave, reach = 0.25 * L.H;
            const col = geo.attributes.color.array, lower = D.sheetVerts * 3, e0 = 0.12 * L.H, e1 = 0.4 * L.H;
            for (let v = 0, o = 0; v < D.sheetVerts; v++, o += 3) {
                const x = out[o], z = out[o + 2];
                let pull = 0, ripple = 0, floor = 0.02 * g;
                for (let n = 0; n < count; n++) {
                    const dx = x - D.cx[n], dz = z - D.cz[n], d2 = dx * dx + dz * dz, w = L.width[n], clear = 1.3 * L.radius[n];
                    pull += L.mass[n] / (1 + d2 / (w * w));
                    if (d2 < clear * clear) floor = Math.max(floor, Math.sqrt(clear * clear - d2));   // a sheet drapes over a body, never through it
                    if (n > 0 && amp > 0) { const d = Math.sqrt(d2); ripple += L.mass[n] * Math.sin(k * d - 4 * st.time) * Math.exp(-d / reach); }
                }
                const well = Math.tanh(pull);
                if (amp > 0) {
                    // a two-armed spiral wave running outwards, turning with Jupiter (the heaviest thing in orbit)
                    const r = Math.sqrt(x * x + z * z), e = Math.min(1, Math.max(0, (r - e0) / (e1 - e0)));
                    ripple += e * e * (3 - 2 * e) * Math.sin(k * r + 2 * Math.atan2(z, x) - 2 * st.angle[5]);
                }
                const y = Math.max(g * (1 - depth * well) + amp * ripple, floor);
                out[o + 1] = y; out[lower + o] = x; out[lower + o + 1] = -y; out[lower + o + 2] = z;
                const bright = 0.3 + 0.7 * well;   // the sheets brighten where space is most curved
                col[o] = col[o + 1] = col[o + 2] = col[lower + o] = col[lower + o + 1] = col[lower + o + 2] = bright;
            }

            // Bodies: turn each on its own axis, lean it over by its axial tilt, and set it on its orbit
            for (let n = 0; n < count; n++) {
                const B = D.bodies[n], r = L.radius[n], c = Math.cos(st.turn[n]), sn = Math.sin(st.turn[n]), ct = Math.cos(B.tilt), stl = Math.sin(B.tilt);
                for (let v = 0, o = B.offset * 3; v < B.local.length; v += 3, o += 3) {
                    const lx = B.local[v], ly = B.local[v + 1], lz = B.local[v + 2], x1 = lx * c + lz * sn, z1 = -lx * sn + lz * c;
                    out[o] = D.cx[n] + r * (x1 * ct - ly * stl); out[o + 1] = r * (x1 * stl + ly * ct); out[o + 2] = D.cz[n] + r * z1;
                }
            }
        },
        label2(p) { return `Solar System — sheets ${p.so_gap} apart, wells ${Math.round(p.so_depth * 100)}% deep`; }
    },

    // ── The planets one at a time: each globe with its real flattening, axial tilt and rings ──
    planet: {
        label: 'Planets',
        note: 'Spins on its own tilted axis: Motion, rot speed Y sets how fast. Rot speed X and Z are not used here.',
        params: [ { id:'pl_body', label:'body (0 Sun – 8)', min:0, max:8, step:1, value:6 }, { id:'pl_size', label:'size', min:0.4, max:3, step:0.05, value:1.15 }, { id:'pl_tint', label:'planet colour', min:0, max:1, step:0.01, value:0.75 }, { id:'pl_view', label:'view tilt', min:-1.57, max:1.57, step:0.01, value:0.3 }, { id:'pl_w', label:'longitude segs', min:8, max:96, step:2, value:36 }, { id:'pl_h', label:'latitude segs', min:6, max:64, step:2, value:20 } ],
        pose(p) { return { x: p.pl_view, z: -BODIES[Math.round(p.pl_body)].tilt * Math.PI / 180 }; },
        build(p) {
            const body = BODIES[Math.round(p.pl_body)], part = globeParts(body, Math.round(p.pl_w), Math.round(p.pl_h), 96);
            const c = new THREE.Color(1, 1, 1).lerp(new THREE.Color(body.colour), p.pl_tint), colours = new Float32Array(part.local.length);
            for (let i = 0; i < colours.length; i += 3) { colours[i] = c.r; colours[i + 1] = c.g; colours[i + 2] = c.b; }
            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.BufferAttribute(part.local, 3));
            geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
            geo.setIndex(part.indices); geo.scale(p.pl_size, p.pl_size, p.pl_size); geo.computeVertexNormals();
            return geo;
        },
        label2(p) {
            const b = BODIES[Math.round(p.pl_body)], day = b.day >= 48 ? `${(b.day / 24).toFixed(1)} days` : `${b.day.toFixed(1)} h`;
            return `${b.name} — radius ${b.km.toLocaleString('en-US')} km, axial tilt ${b.tilt.toFixed(1)}°, one turn in ${day}${b.tilt > 90 ? ' (backwards)' : ''}`;
        }
    },
};

// The equation each shape is drawn from, shown under its name on the stage. A function gets the live parameters.
const SHAPE_EQ = {
    torusknot:  'x = (2 + cos qφ) cos pφ    y = (2 + cos qφ) sin pφ    z = sin qφ',
    torus:      '(√(x² + y²) − R)² + z² = r²',
    blob:       'r(p) = R + Σₖ a·2⁻ᵏ [ sin(fₖx) cos(1.3 fₖy) + sin(0.9 fₖz) ],   fₖ = 2.1ᵏ f',
    sphere:     'x² + y² + z² = r²',
    icosa:      'vertices (0, ±1, ±φ) and cyclic shifts,   φ = (1 + √5) / 2',
    octa:       '|x| + |y| + |z| = r',
    cone:       'x² + z² = r(y)²,   r running straight from the bottom radius to the top',
    parametric: (p) => ['x = a sin(u + b)    y = c sin(v + d)    z = ½(a + c) sin(bu + dv)',
                        'r = a·e^(bu)    x = r cos u (1 + c cos v)    y = r sin u (1 + c cos v)    z = d·r sin v',
                        'R = a + b(v − ½) cos(u/2)    x = R cos u    y = R sin u    z = bc(v − ½) sin(u/2)',
                        'y = b sin(dx) cos(dz)',
                        'r = a + b cos(cu)    x = r cos u    y = r sin u    z = d sin(cu) + b sin v'][Math.round(p.pm_mode)] || '',
    lissajous:  'x = sin(at + φa)    y = sin(bt + φb)    z = sin(ct)',
    rhodonea:   'r = cos(n⁄d · θ)    y = h sin(fθ)',
    enneper:    'x = r cos φ − r^(2n+1) cos((2n+1)φ) ⁄ (2n+1)    z = r² cos 2φ ⁄ 2',
    catenoid:   'x² + y² = a² cosh²(z ⁄ a)',
    sierpinski: 'T → four copies of ½T, n times     dimension = log 4 ⁄ log 2 = 2',
    menger:     'cube → 20 copies of ⅓ cube, n times     dimension = log 20 ⁄ log 3 ≈ 2.727',
    lorenz:     'ẋ = σ(y − x)    ẏ = x(ρ − z) − y    ż = xy − βz',
    julia:      'z → z² + c,   escape time pushed out along the sphere’s normal',
    droste:     'r = r₀ + (r₁ − r₀)t    θ = 2π·turns·(1 + twist)·t    y = h·t',
    klein:      'a closed surface with one side: its neck passes through its own wall to join the base from inside',
    boy:        'g = ( −3⁄2 Im[w(1 − w⁴)⁄D],  −3⁄2 Re[w(1 + w⁴)⁄D],  Im[(1 + w⁶)⁄D] − ½ ) ⁄ |g|²     D = w⁶ + √5 w³ − 1,  |w| ≤ 1',
    gyroid:     'sin x cos y + sin y cos z + sin z cos x = c',
    supershape: 'r(φ) = ( |cos(mφ⁄4)|ⁿ² + |sin(mφ⁄4)|ⁿ³ )^(−1⁄n₁)     p = r₁(θ) r₂(φ) · (cos θ cos φ, sin φ, sin θ cos φ)',
    aizawa:     'ẋ = (z − b)x − dy    ẏ = dx + (z − b)y    ż = c + az − z³⁄3 − (x² + y²)(1 + ez) + f z x³',
    mandelbulb: 'v → vⁿ + c     vⁿ = rⁿ (sin nθ cos nφ, sin nθ sin nφ, cos nθ)',
    hyperboloid:'x²⁄a² + z²⁄a² − y²⁄c² = 1     twist 0 is a cylinder, ±π a double cone',
    solar:      'y = ± g ( 1 − depth · tanh Σᵢ mᵢ ⁄ (1 + |p − pᵢ|² ⁄ wᵢ²) ) + ripples     orbits: T² ∝ a³',
    planet:     (p) => { const b = BODIES[Math.round(p.pl_body)]; return `x²⁄a² + y²⁄b² + z²⁄a² = 1     b = a(1 − f),   f = ${b.flat}` + (b.rings ? `     rings from ${b.rings[0][0]}a to ${b.rings[b.rings.length - 1][1]}a` : ''); },
};

// How the shapes are grouped in the picker above the stage.
const CATEGORIES = [
    { id:'solids',     label:'Solids',         shapes:['sphere','icosa','octa','cone','torus','blob'] },
    { id:'curves',     label:'Curves & knots', shapes:['torusknot','lissajous','rhodonea','droste'] },
    { id:'surfaces',   label:'Surfaces',       shapes:['parametric','supershape','hyperboloid'] },
    { id:'minimal',    label:'Minimal',        shapes:['enneper','catenoid','gyroid'] },
    { id:'topology',   label:'Topology',       shapes:['klein','boy'] },
    { id:'fractals',   label:'Fractals',       shapes:['sierpinski','menger','julia','mandelbulb'] },
    { id:'attractors', label:'Attractors',     shapes:['lorenz','aizawa'] },
    { id:'space',      label:'Space',          shapes:['solar','planet'] },
];

// ============================ // ============================ // ============================ //
// ============================ // ----- THREE.JS SET UP ------ // ============================ //
// ============================ // ============================ // ============================ //
const canvas = document.getElementById('c');
const stage = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias:true, alpha:true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x000000, 0.04);

const HOME_CAMERA = new THREE.Vector3(0, 0, 5);
const camera = new THREE.PerspectiveCamera(75, 1, 0.1, 1000);
camera.position.copy(HOME_CAMERA);

const controls = new THREE.OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08;

const dirLight1 = new THREE.DirectionalLight(0xffffff, 0.8); dirLight1.position.set(2,3,4); scene.add(dirLight1);
scene.add(new THREE.DirectionalLight(0xffffff, 0.8));
scene.add(new THREE.AmbientLight(0xffffff, 0.3));

let mainMesh = null;
let solidMesh = null;
let cluster2Mesh = null;
let cluster2BasePos = null, cluster2CurPos = null, cluster2Vel = null, cluster2Offsets = null;
let activeShader = 'none';
let blobEnabled = false;

const shaderUniforms = {
    u_time: { value: 0.0 }, u_frame: { value: 0.0 },
    u_resolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
    u_mouse: { value: new THREE.Vector2(window.innerWidth / 2, window.innerHeight / 2) },
    u_shaderColor: { value: new THREE.Color(1.0, 1.0, 1.0) },
};

// tMouse: blob-reactivity target. The cursor only moves it in Shade / Morph mode.
let tMouse = { amp: 0.4, freq: 2.0, nd: 1.0, ns: 0.6, x: 0.5, y: 0.5 };

// tJitter: jitterball chaos target — reads from jitter sliders only, never from blob sliders
let tJitter = { amp: 0.20, freq: 0.50, nd: 0.50, ns: 0.00 };

// Cursor position over the stage, kept in the three forms the effects need.
const mouseNDC = new THREE.Vector2(-1000, -1000);
let mouseScreenX = -9999, mouseScreenY = -9999;

// ============================ // ============================ // ============================ //
// ============================ // -- GLOBAL STATE & EVENTS --- // ============================ //
// ============================ // ============================ // ============================ //

// The controls in the page are the single source of these values: everything below is read from them at
// start-up, so what a control shows and what the scene does cannot drift apart.
const S = {
    colour: '#eae9e1', wireframe: true, solidwire: true, opacity: 0.85,
    rotX: 0.15, rotY: 0.1, rotZ: 0, fog: 0.04, bobSpd: 0.4, bobAmt: 0.3,
    camX: 0, camY: 0, camZ: 5, tarX: 0, tarY: 0, tarZ: 0,
    meshX: 0, meshY: 0, meshZ: 0, stopRotation: false,

    // Jitterballs Physics
    jitterEnabled: false, j_size: 0.25, j_radius: 2.0, j_push: 0.15, j_spring: 0.08, j_fric: 0.92,
    j_amp: 0.20, j_freq: 0.50, j_nd: 0.50, j_ns: 0.00,
    j_cluster2: false, j_clusterOffset: 2.5, j_mouseTest: false,

    // Blob reactivity
    blobReact: 1, blobBaseAmp: 0.4, blobBaseFreq: 2, blobNoiseDensity: 1, blobNoiseStrength: 0.6, blobLerp: 0.008,

    cursorMode: 'splash'
};

const $ = (id) => document.getElementById(id);

// Decimals a slider's readout needs: as many as its step has, and never fewer than two.
function decimalsFor(el) { const s = String(el.step || '1'); return Math.max(2, s.includes('.') ? s.split('.')[1].length : 0); }

function wireRange(id) {
    const el = $(id); if (!el) return;
    const ve = $('v_' + id), dec = decimalsFor(el);
    const sync = () => { S[id] = parseFloat(el.value); if (ve) ve.textContent = S[id].toFixed(dec); };
    el.addEventListener('input', sync); sync();
}
['opacity','rotX','rotY','rotZ','fog','bobSpd','bobAmt','meshX','meshY','meshZ',
 'j_size','j_radius','j_push','j_spring','j_fric', 'j_amp', 'j_freq', 'j_nd', 'j_ns', 'j_clusterOffset',
 'blobReact','blobBaseAmp','blobBaseFreq','blobNoiseDensity','blobNoiseStrength','blobLerp'].forEach(wireRange);

function wireCheck(id, onChange) {
    const el = $(id); if (!el) return;
    S[id] = el.checked;
    el.addEventListener('change', () => { S[id] = el.checked; if (onChange) onChange(el.checked); });
}

function syncJitterTarget() { tJitter.amp = S.j_amp; tJitter.freq = S.j_freq; tJitter.nd = S.j_nd; tJitter.ns = S.j_ns; }

// Where the blob settles: its base sliders, pushed up by the cursor position (0..1 across the stage) in Shade / Morph.
function setBlobTarget(x, y) {
    const react = S.cursorMode === 'shade' && x !== undefined;
    tMouse.amp  = S.blobBaseAmp       * (react ? 1 + y * 0.5 : 1);
    tMouse.freq = S.blobBaseFreq      * (react ? 1 + y * 0.3 : 1);
    tMouse.nd   = S.blobNoiseDensity  * (react ? 1 + x * 0.4 : 1);
    tMouse.ns   = S.blobNoiseStrength * (react ? 1 + x * 0.3 : 1);
    if (react) { tMouse.x = x; tMouse.y = y; }
}

// Keep the physics and blob targets in step with their sliders — no mouse move required
['j_amp','j_freq','j_nd','j_ns'].forEach(id => $(id).addEventListener('input', syncJitterTarget));
['blobBaseAmp','blobBaseFreq','blobNoiseDensity','blobNoiseStrength'].forEach(id => $(id).addEventListener('input', () => setBlobTarget()));
syncJitterTarget(); setBlobTarget();

function clearPointer() { mouseNDC.set(-1000, -1000); mouseScreenX = -9999; mouseScreenY = -9999; }

window.addEventListener('pointermove', (e) => {
    const r = stage.getBoundingClientRect();
    const px = e.clientX - r.left, py = e.clientY - r.top;
    if (px < 0 || py < 0 || px > r.width || py > r.height) { clearPointer(); if (blobEnabled) setBlobTarget(); return; }
    const x = px / r.width, y = py / r.height;

    mouseNDC.set(x * 2 - 1, -(y * 2 - 1));   // for raycasting
    mouseScreenX = px; mouseScreenY = py;    // for the test ring

    // Shaders and Blob follow the cursor only in Shade / Morph
    if (S.cursorMode === 'shade') shaderUniforms.u_mouse.value.set(px, r.height - py);
    if (blobEnabled) setBlobTarget(x, y);
});
document.documentElement.addEventListener('pointerleave', clearPointer);
window.addEventListener('blur', clearPointer);

document.querySelectorAll('#cursor-tabs .tab').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('#cursor-tabs .tab').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        S.cursorMode = btn.dataset.mode;
        if (S.cursorMode !== 'shade') setBlobTarget();
    });
});

const CAM_IDS = ['camX','camY','camZ','tarX','tarY','tarZ'];
CAM_IDS.forEach(id => {
    const el = $(id); if (!el) return;
    el.addEventListener('input', () => {
        S[id] = parseFloat(el.value); $('v_' + id).textContent = S[id].toFixed(1);
        if (id === 'camX') camera.position.x = S.camX; if (id === 'camY') camera.position.y = S.camY; if (id === 'camZ') camera.position.z = S.camZ;
        if (id === 'tarX') controls.target.x = S.tarX; if (id === 'tarY') controls.target.y = S.tarY; if (id === 'tarZ') controls.target.z = S.tarZ;
    });
});

wireCheck('wireframe', () => rebuildMesh());
wireCheck('solidwire', () => rebuildMesh());
wireCheck('stopRotation');
wireCheck('jitterEnabled', (on) => { if (on) syncJitterTarget(); rebuildMesh(); });
wireCheck('j_cluster2', () => rebuildMesh());
wireCheck('j_mouseTest');
$('blobReactOn').addEventListener('change', e => { blobEnabled = e.target.checked; setBlobTarget(); rebuildMesh(); });
blobEnabled = $('blobReactOn').checked;

function wireColour(id, apply) {
    const el = $(id), ve = $('v_' + id);
    const sync = () => { ve.textContent = el.value; apply(el.value); };
    el.addEventListener('input', sync); sync();
}
wireColour('colour', v => { S.colour = v; });
wireColour('shaderColour', v => { shaderUniforms.u_shaderColor.value.set(v); });
wireColour('bgColour', v => {
    const c = new THREE.Color(v); scene.background = c; scene.fog.color.copy(c);
    // The stage's own text and buttons sit on this colour, so they switch to dark ink on a light background
    document.documentElement.style.setProperty('--stage-bg', v);
    stage.classList.toggle('light', 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b > 0.45);
});

// ============================ // ============================ // ============================ //
// ============================ // ------- UI & PANELS -------- // ============================ //
// ============================ // ============================ // ============================ //
let currentShape = 'torusknot';
Object.values(SHAPES).forEach(shape => { shape.params.forEach(p => { S[p.id] = parseFloat(p.value); }); });

// Parameters that set mesh density or iteration depth. Randomize leaves them alone, so a lucky roll cannot stall the page.
// Size and placement are left alone too, so the result stays in frame.
const DETAIL_PARAM = /(_su|_sv|_rs|_ts|_hs|_w|_h|_res|_steps|_depth|_det|_iter|_oct|_dt|_open|_mode)$|^sp_/;
const isDetailParam = (p) => DETAIL_PARAM.test(p.id) || /seg|scale|size|radius|height|resolution|smoothing/.test(p.label);

function setParam(p, value) {
    const dec = String(p.step).includes('.') ? String(p.step).split('.')[1].length : 0;
    const v = parseFloat(Math.min(p.max, Math.max(p.min, value)).toFixed(dec));
    S[p.id] = v;
    const el = $(p.id), ve = $('v_' + p.id);
    if (el) el.value = v; if (ve) ve.textContent = v;
}

function buildShapePanel(shapeKey) {
    const shape = SHAPES[shapeKey], container = $('shape-params-body');
    $('params-title').textContent = shape.label;
    container.innerHTML = '';
    shape.params.forEach(p => {
        const currentVal = S[p.id] !== undefined ? S[p.id] : parseFloat(p.value);
        const row = document.createElement('div'); row.className = 'row';
        row.innerHTML = `<label for="${p.id}">${p.label}</label><input type="range" id="${p.id}" min="${p.min}" max="${p.max}" step="${p.step}" value="${currentVal}" title="Double-click to reset"><span class="val" id="v_${p.id}">${currentVal}</span>`;
        container.appendChild(row);
        const el = row.querySelector('input'), ve = row.querySelector('.val');
        el.addEventListener('input', () => { S[p.id] = parseFloat(el.value); ve.textContent = el.value; scheduleRebuild(); });
        el.addEventListener('dblclick', () => { setParam(p, parseFloat(p.value)); scheduleRebuild(); });
    });
    $('params-note').textContent = shape.note || ''; $('params-note').hidden = !shape.note;
    const hasParams = shape.params.length > 0;
    $('param-actions').hidden = !hasParams;
    $('params-empty').hidden = hasParams;
    $('upload-group').hidden = shapeKey !== 'custom';
}

$('rand-btn').addEventListener('click', () => {
    SHAPES[currentShape].params.forEach(p => {
        if (isDetailParam(p)) return;
        setParam(p, p.min + Math.random() * (p.max - p.min));
    });
    rebuildMesh();
});
$('reset-btn').addEventListener('click', () => {
    SHAPES[currentShape].params.forEach(p => setParam(p, parseFloat(p.value)));
    rebuildMesh();
});

// Collapsible panel groups
document.querySelectorAll('#panel .group-title').forEach(btn => {
    btn.addEventListener('click', () => {
        const open = btn.parentElement.classList.toggle('collapsed') === false;
        btn.setAttribute('aria-expanded', open);
    });
});

document.querySelectorAll('#shader-tabs .tab').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('#shader-tabs .tab').forEach(b => b.classList.remove('active'));
        btn.classList.add('active'); activeShader = btn.dataset.shader; rebuildMesh();
    });
});

// ── Shape picker: a row of categories, and under it the shapes of the open one ──
const catTabs = $('cat-tabs'), shapeTabs = $('shape-tabs');
const categoryOf = (key) => CATEGORIES.find(c => c.shapes.includes(key));
const lastInCategory = {};   // the shape last used in each category, so coming back to one returns to it
let activeCategory = categoryOf(currentShape);

function renderNav() {
    catTabs.innerHTML = '';
    CATEGORIES.forEach(cat => {
        const b = document.createElement('button');
        b.className = 'cat' + (cat === activeCategory && currentShape !== 'custom' ? ' active' : '');
        b.textContent = cat.label; b.type = 'button';
        b.addEventListener('click', () => selectShape(lastInCategory[cat.id] || cat.shapes[0]));
        catTabs.appendChild(b);
    });
    const up = document.createElement('button');
    up.className = 'cat upload' + (currentShape === 'custom' ? ' active' : '');
    up.id = 'custom-tab'; up.type = 'button'; up.textContent = '↑ Upload 3D';
    up.addEventListener('click', () => selectShape('custom'));
    catTabs.appendChild(up);

    shapeTabs.innerHTML = '';
    if (currentShape === 'custom') return;
    activeCategory.shapes.forEach(key => {
        const b = document.createElement('button');
        b.className = 'tab' + (key === currentShape ? ' active' : '');
        b.dataset.shape = key; b.type = 'button'; b.textContent = SHAPES[key].label;
        b.addEventListener('click', () => selectShape(key));
        shapeTabs.appendChild(b);
    });
}

function selectShape(key) {
    currentShape = key;
    const cat = categoryOf(key);
    if (cat) { activeCategory = cat; lastInCategory[cat.id] = key; }
    renderNav(); buildShapePanel(key); rebuildMesh();
    if (key === 'custom') { const g = $('upload-group'); g.classList.remove('collapsed'); g.scrollIntoView({ block: 'nearest' }); }
}

// ═══════════════════════════════════════════════════════
// EXPORT JSON
// ═══════════════════════════════════════════════════════
function exportJSON() {
    const data = {
        shape: currentShape,
        activeShader: activeShader,
        jitterballsEnabled: S.jitterEnabled,
        params: S,
        camera: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
        target: { x: controls.target.x, y: controls.target.y, z: controls.target.z },
        colors: { shape: S.colour, bg: $('bgColour').value, shaderTint: $('shaderColour').value }
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `IJS_Shape_${currentShape}_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);

    const btn = $('export-json-btn');
    btn.textContent = 'Downloaded ✓';
    setTimeout(() => btn.textContent = '↓ Export JSON', 2000);
}

// ============================ // ============================ // ============================ //
// ============================ // -- MESH, REBUILD, JITTER --- // ============================ //
// ============================ // ============================ // ============================ //
let basePos, curPos, vel, randomOffsets;
let meshStats = { verts: 0, tris: 0 };

function createCircleTexture() {
  const cvs = document.createElement('canvas'); cvs.width = 64; cvs.height = 64;
  const ctx = cvs.getContext('2d'); ctx.beginPath(); ctx.arc(32, 32, 30, 0, Math.PI * 2);
  ctx.fillStyle = 'white'; ctx.fill(); return new THREE.CanvasTexture(cvs);
}
const particleTexture = createCircleTexture();

// Take the current meshes off the scene and free their GPU buffers and shader programs.
function clearMeshes() {
    [mainMesh, solidMesh, cluster2Mesh].forEach(m => { if (!m) return; scene.remove(m); m.geometry.dispose(); m.material.dispose(); });
    mainMesh = solidMesh = cluster2Mesh = null;
}

function setStageText(title, equation) {
    $('shape-label').textContent = title;
    $('shape-eq').textContent = equation || '';
}

function rebuildMesh() {
    const shape = SHAPES[currentShape]; let geo;
    try { geo = shape.build(S); }
    catch(e) { console.warn('build error:', e); setStageText(`${shape.label} — these values do not make a shape`, e.message); return; }

    clearMeshes();

    const eq = SHAPE_EQ[currentShape];
    const pos = geo.attributes.position;
    if (!pos || pos.count === 0) {
        // Nothing to draw: the Upload tab before a file is loaded, or an equation with no surface in range
        meshStats = { verts: 0, tris: 0 };
        setStageText(currentShape === 'custom' ? 'Upload — no model loaded yet' : `${shape.label} — no surface at these values`,
                     currentShape === 'custom' ? 'Drop an STL, OBJ, GLB or GLTF file on the panel to bring it in.' : (typeof eq === 'function' ? eq(S) : eq));
        return;
    }
    meshStats = { verts: pos.count, tris: Math.round((geo.index ? geo.index.count : pos.count) / 3) };

    const col = new THREE.Color(S.colour || '#fd5457');
    const vc = !!geo.attributes.color;   // a shape that colours its own vertices (the planets); the shape colour tints them

    if (S.jitterEnabled) {
        // ---- JITTERBALLS: build as THREE.Points ---- //
        const basePosRaw = pos.array;
        const count = basePosRaw.length / 3;
        basePos = new Float32Array(basePosRaw);
        curPos  = new Float32Array(basePosRaw.slice());
        vel     = new Float32Array(count * 3);
        randomOffsets = new Float32Array(count * 3);
        for (let i = 0; i < count * 3; i++) { randomOffsets[i] = Math.random() * 100; }

        const mat = new THREE.PointsMaterial({
            color: col, size: S.j_size, map: particleTexture,
            transparent: true, opacity: S.opacity, depthWrite: false,
            sizeAttenuation: true, vertexColors: vc
        });
        mainMesh = new THREE.Points(geo, mat);
        scene.add(mainMesh);

        // Optional 2nd cluster (mirrored offset)
        if (S.j_cluster2) {
            const geo2 = geo.clone();
            const raw2 = geo2.attributes.position.array;
            const count2 = raw2.length / 3;
            cluster2BasePos = new Float32Array(raw2);
            cluster2CurPos  = new Float32Array(raw2.slice());
            cluster2Vel     = new Float32Array(count2 * 3);
            cluster2Offsets = new Float32Array(count2 * 3);
            for (let i = 0; i < count2 * 3; i++) { cluster2Offsets[i] = Math.random() * 100; }
            const mat2 = new THREE.PointsMaterial({
                color: col, size: S.j_size, map: particleTexture,
                transparent: true, opacity: S.opacity * 0.7, depthWrite: false,
                sizeAttenuation: true, vertexColors: vc
            });
            cluster2Mesh = new THREE.Points(geo2, mat2);
            cluster2Mesh.position.x = S.j_clusterOffset;
            scene.add(cluster2Mesh);
        }
    } else {
        // ---- STANDARD MESH ---- //
        const useDepthWrite = activeShader !== 'stripes';
        let matToUse;

        if (blobEnabled) {
            matToUse = makeBlobMaterial();
        } else if (activeShader === 'none') {
            matToUse = new THREE.MeshBasicMaterial({ color: col, wireframe: S.wireframe, transparent: true, opacity: S.opacity, side: THREE.DoubleSide, vertexColors: vc });
        } else {
            const def = SHADER_DEFS[activeShader];
            matToUse = new THREE.ShaderMaterial({ vertexShader: def.vert, fragmentShader: injectShaderColor(def.frag), uniforms: shaderUniforms, wireframe: S.wireframe, transparent: true, opacity: S.opacity, side: THREE.DoubleSide, depthWrite: useDepthWrite, extensions: { derivatives: true } });
        }

        mainMesh = new THREE.Mesh(geo, matToUse);
        scene.add(mainMesh);

        // solid+wire overlay uses the SAME geo reference so it follows jitter
        if (S.solidwire && !blobEnabled) {
            const solidMat = new THREE.MeshPhongMaterial({ color: col, transparent: true, opacity: 0.15, side: THREE.DoubleSide, vertexColors: vc });
            solidMesh = new THREE.Mesh(geo, solidMat);
            scene.add(solidMesh);
        }
    }

    placeMeshes();
    setStageText(shape.label2 ? shape.label2(S) : shape.label, typeof eq === 'function' ? eq(S) : eq);
}

let rebuildTimer = null;
function scheduleRebuild() { clearTimeout(rebuildTimer); rebuildTimer = setTimeout(rebuildMesh, 80); }

// ============================ // ============================ // ============================ //
// ============================ // --ANIMATION & RENDER LOOP -- // ============================ //
// ============================ // ============================ // ============================ //
let lastOutput = '';
function updateOutput() {
    const lines = [`shape: ${currentShape}`, `jitterballs: ${S.jitterEnabled}`, `mesh: ${meshStats.verts} vertices  ${meshStats.tris} triangles`];
    SHAPES[currentShape].params.forEach(p => lines.push(`  ${p.id}: ${S[p.id]}`));
    lines.push(`colour: ${S.colour}  opacity: ${S.opacity}`);
    lines.push(`cam X: ${camera.position.x.toFixed(2)}  Y: ${camera.position.y.toFixed(2)}  Z: ${camera.position.z.toFixed(2)}`);
    // Written only when something changed, so the text can be selected and scrolled while the scene runs
    const text = lines.join('\n');
    if (text !== lastOutput) { lastOutput = text; $('output-text').textContent = text; }
}
function copyOut() { navigator.clipboard.writeText($('output-text').textContent); const b = $('copy-btn'); b.textContent = 'Copied ✓'; setTimeout(() => b.textContent = 'Copy TXT', 1500); }

function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); shaderUniforms.u_resolution.value.set(w, h);
}
resize(); window.addEventListener('resize', resize);
if (window.ResizeObserver) new ResizeObserver(() => { resize(); resizeOverlay(); }).observe(stage);

const clock = new THREE.Clock();
const raycaster = new THREE.Raycaster();
const mouse3D = new THREE.Vector3();
const cChaos = { amp: 0.00, freq: 0.10, nd: 0.10, ns: 0.00 };

// Spin and bob are added up frame by frame, so changing a speed (or pausing) carries on from where the
// shape is instead of jumping to where it would have been at that speed since the page loaded.
const spin = new THREE.Vector3();
let bobPhase = 0, lastTime = 0;

function placeMeshes() {
    if (!mainMesh) return;
    const shape = SHAPES[currentShape];
    if (shape.pose) {
        // A shape with an up axis: it turns about that axis only, then leans by the angles it asks for
        const lean = shape.pose(S);
        mainMesh.rotation.order = 'XZY'; mainMesh.rotation.set(lean.x, spin.y, lean.z);
    } else {
        mainMesh.rotation.set(spin.x, spin.y, spin.z);
    }
    mainMesh.position.set(S.meshX, S.meshY + (S.stopRotation ? 0 : Math.sin(bobPhase) * S.bobAmt), S.meshZ);
    if (solidMesh) { solidMesh.rotation.copy(mainMesh.rotation); solidMesh.position.copy(mainMesh.position); }
    if (cluster2Mesh) { cluster2Mesh.rotation.copy(mainMesh.rotation); cluster2Mesh.position.copy(mainMesh.position); cluster2Mesh.position.x += S.j_clusterOffset; }
}

function syncCameraSliders() {
    if (document.querySelector('.cam-slider:active')) return;
    const live = { camX: camera.position.x, camY: camera.position.y, camZ: camera.position.z, tarX: controls.target.x, tarY: controls.target.y, tarZ: controls.target.z };
    CAM_IDS.forEach(id => {
        if (Math.abs(S[id] - live[id]) <= 0.01) return;
        S[id] = live[id]; $(id).value = S[id]; $('v_' + id).textContent = S[id].toFixed(1);
    });
}

function animate() {
    requestAnimationFrame(animate);
    const t = clock.getElapsedTime();
    const dt = Math.min(t - lastTime, 0.1); lastTime = t;
    shaderUniforms.u_time.value = t; shaderUniforms.u_frame.value += 1.0;
    controls.update();
    syncCameraSliders();   // 2-way sync: dragging the view moves the sliders

    if (!S.stopRotation) {
        spin.x += dt * S.rotX; spin.y += dt * S.rotY; spin.z += dt * S.rotZ;
        bobPhase += dt * S.bobSpd;
    }

    if (mainMesh) {
        placeMeshes();

        // A shape that moves by itself (the solar system) rewrites its vertices here. With Jitterballs on it
        // moves the balls' rest positions instead, so they chase the planets round.
        const shape = SHAPES[currentShape];
        if (shape.tick) {
            const geo = mainMesh.geometry;
            if (S.jitterEnabled) {
                shape.tick(basePos, geo, S, dt);
                if (cluster2Mesh && cluster2BasePos) cluster2BasePos.set(basePos);
            } else {
                shape.tick(geo.attributes.position.array, geo, S, dt);
                geo.attributes.position.needsUpdate = true; geo.computeVertexNormals();
            }
            if (geo.attributes.color) geo.attributes.color.needsUpdate = true;
        }

        // ======================================== //
        // ------- JITTERBALLS PHYSICS LOOP ------- //
        // ======================================== //
        if (S.jitterEnabled) {
            cChaos.amp  += (tJitter.amp  - cChaos.amp)  * 0.05;
            cChaos.freq += (tJitter.freq - cChaos.freq) * 0.05;
            cChaos.nd   += (tJitter.nd   - cChaos.nd)   * 0.05;
            cChaos.ns   += (tJitter.ns   - cChaos.ns)   * 0.05;

            let validMouse = false;
            let localMouse = new THREE.Vector3();
            // - ONLY execute Splash physics if cursorMode allows it - //
            if (S.cursorMode === 'splash' && mouseNDC.x > -2) {
                raycaster.setFromCamera(mouseNDC, camera);
                const plane = new THREE.Plane();
                const normal = new THREE.Vector3().subVectors(camera.position, mainMesh.position).normalize();
                plane.setFromNormalAndCoplanarPoint(normal, mainMesh.position);
                if (raycaster.ray.intersectPlane(plane, mouse3D)) {
                    validMouse = true;
                    mainMesh.updateMatrixWorld();
                    localMouse.copy(mouse3D);
                    mainMesh.worldToLocal(localMouse);
                }
            }

            function tickPoints(positions, base, cur, velocity, offsets, count) {
                const dTime = t * S.j_freq * cChaos.freq;
                const amp = S.j_amp * cChaos.amp;
                const density = S.j_nd * cChaos.nd;
                const safeStr = S.j_ns > 0 ? S.j_ns : 1;
                const radiusSq = S.j_radius * S.j_radius;

                for (let i = 0; i < count; i++) {
                    let i3 = i * 3;
                    let phaseX = offsets[i3] * density, phaseY = offsets[i3+1] * density, phaseZ = offsets[i3+2] * density;
                    let wanderX = amp * (1 + (offsets[i3] % safeStr));
                    let wanderY = amp * (1 + (offsets[i3+1] % safeStr));
                    let wanderZ = amp * (1 + (offsets[i3+2] % safeStr));

                    const sx = base[i3]   + Math.sin(dTime + phaseX) * wanderX;
                    const sy = base[i3+1] + Math.cos(dTime + phaseY) * wanderY;
                    const sz = base[i3+2] + Math.sin(dTime + phaseZ) * wanderZ;
                    const tx = isFinite(sx) ? sx : base[i3];
                    const ty = isFinite(sy) ? sy : base[i3+1];
                    const tz = isFinite(sz) ? sz : base[i3+2];

                    let px = cur[i3], py = cur[i3+1], pz = cur[i3+2];
                    let vx = velocity[i3], vy = velocity[i3+1], vz = velocity[i3+2];

                    vx += (tx - px) * S.j_spring; vy += (ty - py) * S.j_spring; vz += (tz - pz) * S.j_spring;

                    if (validMouse) {
                        let dx = px - localMouse.x, dy = py - localMouse.y, dz = pz - localMouse.z;
                        let distSq = dx*dx + dy*dy + dz*dz;
                        if (distSq < radiusSq && distSq > 0) {
                            let dist = Math.sqrt(distSq);
                            let force = (1 - dist / S.j_radius) * S.j_push;
                            vx += (dx / dist) * force; vy += (dy / dist) * force; vz += (dz / dist) * force;
                        }
                    }

                    vx *= S.j_fric; vy *= S.j_fric; vz *= S.j_fric;
                    cur[i3] = px + vx; cur[i3+1] = py + vy; cur[i3+2] = pz + vz;
                    velocity[i3] = vx; velocity[i3+1] = vy; velocity[i3+2] = vz;
                    positions[i3] = cur[i3]; positions[i3+1] = cur[i3+1]; positions[i3+2] = cur[i3+2];
                }
            }

            const positions = mainMesh.geometry.attributes.position.array;
            const count = positions.length / 3;
            tickPoints(positions, basePos, curPos, vel, randomOffsets, count);
            mainMesh.geometry.attributes.position.needsUpdate = true;
            if (mainMesh instanceof THREE.Mesh) mainMesh.geometry.computeVertexNormals();
            if (mainMesh instanceof THREE.Points) mainMesh.material.size = S.j_size;
            if (mainMesh.material.color) mainMesh.material.color.set(S.colour);
            mainMesh.material.opacity = S.opacity;

            // 2nd cluster physics
            if (S.j_cluster2 && cluster2Mesh) {
                const pos2 = cluster2Mesh.geometry.attributes.position.array;
                const cnt2 = pos2.length / 3;
                // the cursor in the 2nd cluster's own space (it sits cluster-offset away along world X)
                const savedLocalMouse = localMouse.clone();
                if (validMouse) { cluster2Mesh.updateMatrixWorld(); localMouse.copy(mouse3D); cluster2Mesh.worldToLocal(localMouse); }
                tickPoints(pos2, cluster2BasePos, cluster2CurPos, cluster2Vel, cluster2Offsets, cnt2);
                localMouse.copy(savedLocalMouse);
                cluster2Mesh.geometry.attributes.position.needsUpdate = true;
                if (cluster2Mesh instanceof THREE.Points) cluster2Mesh.material.size = S.j_size;
                cluster2Mesh.material.color.set(S.colour);
                cluster2Mesh.material.opacity = S.opacity * 0.7;
            }
        } else {
            // Standard material updates
            if (activeShader === 'none' && !blobEnabled) {
                mainMesh.material.color.set(S.colour);
            }
            mainMesh.material.opacity = S.opacity;
            if (mainMesh.material.wireframe !== undefined) {
                mainMesh.material.wireframe = S.wireframe;
            }
        }

        if (solidMesh) {
            solidMesh.material.color.set(S.colour);
            solidMesh.visible = (activeShader === 'none' && !S.jitterEnabled);
        }
    }

    scene.fog.density = S.fog;
    updateBlobUniforms(t);
    renderer.render(scene, camera);

    // Mouse reactivity test ring overlay
    if (S.jitterEnabled && S.j_mouseTest && mainMesh && mouseScreenX > -100) drawMouseRing(); else clearOverlay();
    updateOutput();
}

// ═══════════════════════════════════════════════════════
// MOUSE RING OVERLAY (test mode)
// ═══════════════════════════════════════════════════════
const overlayCanvas = document.createElement('canvas');
overlayCanvas.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:5;';
stage.appendChild(overlayCanvas);
const overlayCtx = overlayCanvas.getContext('2d');

function resizeOverlay() {
    overlayCanvas.width = stage.clientWidth;
    overlayCanvas.height = stage.clientHeight;
}
resizeOverlay();
window.addEventListener('resize', resizeOverlay);

function drawMouseRing() {
    const w = overlayCanvas.width, h = overlayCanvas.height;
    overlayCtx.clearRect(0, 0, w, h);

    // Project influence radius from world space to screen pixels
    // Approximate: project a point offset by j_radius from the mesh centre
    const meshCentreNDC = mainMesh.position.clone().project(camera);
    const offsetWorld = mainMesh.position.clone().add(new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(S.j_radius)).project(camera);
    const meshSX = (meshCentreNDC.x * 0.5 + 0.5) * w;
    const offSX  = (offsetWorld.x   * 0.5 + 0.5) * w;
    const screenRadius = Math.abs(offSX - meshSX);

    const cx = mouseScreenX, cy = mouseScreenY;

    // Outer influence circle
    overlayCtx.beginPath();
    overlayCtx.arc(cx, cy, screenRadius, 0, Math.PI * 2);
    overlayCtx.strokeStyle = 'rgba(253,84,87,0.5)';
    overlayCtx.lineWidth = 1;
    overlayCtx.setLineDash([4, 4]);
    overlayCtx.stroke();
    overlayCtx.setLineDash([]);

    // Crosshair dot
    overlayCtx.beginPath();
    overlayCtx.arc(cx, cy, 3, 0, Math.PI * 2);
    overlayCtx.fillStyle = 'rgba(253,84,87,0.9)';
    overlayCtx.fill();

    // Label
    overlayCtx.font = '10px monospace';
    overlayCtx.fillStyle = 'rgba(253,84,87,0.75)';
    overlayCtx.fillText(`r:${S.j_radius.toFixed(1)}  push:${S.j_push.toFixed(2)}`, cx + screenRadius + 6, cy + 4);
}

function clearOverlay() { overlayCtx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height); }

// ═══════════════════════════════════════════════════════
// STAGE BUTTONS
// ═══════════════════════════════════════════════════════
$('reset-view-btn').addEventListener('click', () => {
    camera.position.copy(HOME_CAMERA); controls.target.set(0, 0, 0);
});

$('png-btn').addEventListener('click', () => {
    // The drawing buffer is only readable in the same task as the render that filled it
    renderer.render(scene, camera);
    canvas.toBlob(blob => {
        if (!blob) return;
        const url = URL.createObjectURL(blob), a = document.createElement('a');
        a.href = url; a.download = `IJS_Shape_${currentShape}_${Date.now()}.png`; a.click();
        URL.revokeObjectURL(url);
        const b = $('png-btn'); b.textContent = 'Saved ✓'; setTimeout(() => b.textContent = 'Save PNG', 1500);
    }, 'image/png');
});

// ============================ // ============================ // ============================ //
// ============================ // -- CUSTOM 3D UPLOAD LOGIC -- // ============================ //
// ============================ // ============================ // ============================ //

// Placeholder entry so the picker can find 'custom' in SHAPES. Empty until a file is loaded.
SHAPES['custom'] = {
    label: 'Custom Upload',
    params: [],
    build() { return new THREE.BufferGeometry(); },
    label2() { return 'Custom — uploaded model'; }
};

let customRaw = null;        // the loaded model, centred on the origin at its own size
let customGeometry = null;   // customRaw at the scale now in use

function setStatus(msg, isErr) {
    const el = $('upload-status');
    el.textContent = msg;
    el.classList.toggle('error', !!isErr);
}

// Scale the centred model: to a 3-unit fit when auto-scale is on, otherwise by the scale slider.
function applyCustomScale() {
    if (!customRaw) return;
    const slider = $('upload-scale');
    let sc = parseFloat(slider.value);
    if ($('upload-autoscale').checked) {
        const size = new THREE.Vector3(); customRaw.boundingBox.getSize(size);
        const maxDim = Math.max(size.x, size.y, size.z);
        if (maxDim > 0) { sc = 3.0 / maxDim; slider.value = sc; }
    }
    $('v_upload-scale').textContent = sc < 0.01 ? sc.toExponential(1) : sc.toFixed(2);
    customGeometry = customRaw.clone(); customGeometry.scale(sc, sc, sc);
    SHAPES['custom'].build = () => customGeometry.clone();
    if (currentShape === 'custom') rebuildMesh();
}

// Every mesh in the loaded GLTF/OBJ scene graph, each moved to where the file places it, joined into one geometry.
function mergeSceneGeometry(object) {
    object.updateMatrixWorld(true);
    const parts = []; let total = 0;
    object.traverse(child => {
        if (!child.isMesh || !child.geometry || !child.geometry.attributes.position) return;
        let g = child.geometry.clone(); g.applyMatrix4(child.matrixWorld);
        if (g.index) g = g.toNonIndexed();
        parts.push(g.attributes.position.array); total += g.attributes.position.array.length;
    });
    if (!parts.length) return null;
    const merged = new Float32Array(total); let o = 0;
    parts.forEach(a => { merged.set(a, o); o += a.length; });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(merged, 3));
    return geo;
}

function handleUploadedFile(file) {
    if (!file) return;
    const ext = file.name.split('.').pop().toLowerCase();
    const validExts = ['stl', 'obj', 'glb', 'gltf'];
    if (!validExts.includes(ext)) {
        setStatus(`.${ext} files cannot be read here. Use STL, OBJ, GLB or GLTF.`, true);
        return;
    }

    setStatus(`Loading ${file.name}…`);
    const url = URL.createObjectURL(file);
    const fail = (kind) => { URL.revokeObjectURL(url); setStatus(`${file.name} could not be read as ${kind}. The file may be damaged or in another format.`, true); };

    function onLoaded(geo) {
        URL.revokeObjectURL(url);
        if (!geo || !geo.attributes || !geo.attributes.position || geo.attributes.position.count === 0) {
            setStatus(`${file.name} has no mesh in it.`, true); return;
        }
        geo.computeBoundingBox();
        const center = new THREE.Vector3(); geo.boundingBox.getCenter(center);
        geo.translate(-center.x, -center.y, -center.z);
        geo.computeBoundingBox(); geo.computeVertexNormals();
        customRaw = geo;
        SHAPES['custom'].label2 = () => `Custom — ${file.name}`;
        applyCustomScale();
        selectShape('custom');
        setStatus(`✓ Loaded: ${file.name}`);
    }

    if (ext === 'stl') {
        new THREE.STLLoader().load(url, geo => onLoaded(geo), null, () => fail('STL'));
    } else if (ext === 'obj') {
        new THREE.OBJLoader().load(url, obj => onLoaded(mergeSceneGeometry(obj)), null, () => fail('OBJ'));
    } else {
        new THREE.GLTFLoader().load(url, gltf => onLoaded(mergeSceneGeometry(gltf.scene)), null, () => fail('GLB / GLTF'));
    }
}

// File input click
const uploadZone = $('upload-zone');
const uploadFile = $('upload-file');

uploadZone.addEventListener('click', () => uploadFile.click());
uploadFile.addEventListener('change', e => { handleUploadedFile(e.target.files[0]); e.target.value = ''; });

// Drag and drop: on the upload zone, or anywhere on the stage
[uploadZone, stage].forEach(target => {
    target.addEventListener('dragover', e => { e.preventDefault(); uploadZone.classList.add('drag-over'); });
    target.addEventListener('dragleave', () => uploadZone.classList.remove('drag-over'));
    target.addEventListener('drop', e => {
        e.preventDefault(); uploadZone.classList.remove('drag-over');
        handleUploadedFile(e.dataTransfer.files[0]);
    });
});

// Manual scale slider: moving it takes over from auto-scale
$('upload-scale').addEventListener('input', () => { $('upload-autoscale').checked = false; applyCustomScale(); });
$('upload-autoscale').addEventListener('change', applyCustomScale);

// ============================ // ============================ // ============================ //
// ============================ // ---------- START ----------- // ============================ //
// ============================ // ============================ // ============================ //
selectShape(currentShape); animate();

// Console state report every 4 s. Off unless the page address ends in ?debug
if (new URLSearchParams(location.search).has('debug')) setInterval(() => {
    try {
        console.group("=== IJS SHAPE LAB DEBUGGER ===");
        const shouldJitter = S.jitterEnabled;

        console.log("EXPECTED BEHAVIOR:", shouldJitter ? "Mesh vertices displacing via physics loop." : "Mesh static (or driven by GLSL/blob).");

        if (shouldJitter) {
            if (!basePos || basePos.length === 0) {
                console.error("❌ basePos array missing — physics has no spring anchor.");
            } else {
                console.log("✅ Physics arrays active. Vertex count:", basePos.length / 3);
            }
        }

        if (mainMesh instanceof THREE.Points) {
            console.log("✅ mainMesh → THREE.Points (jitter particle mode).");
        } else if (mainMesh instanceof THREE.Mesh) {
            console.log("✅ mainMesh → THREE.Mesh (standard mode).");
        }

        console.log(`States → Cursor: [${S.cursorMode}] | Jitter: [${S.jitterEnabled}] | Blob: [${blobEnabled}]`);
        console.groupEnd();
    } catch(e) { /* swallow in environments where console.group is restricted */ }
}, 4000);
