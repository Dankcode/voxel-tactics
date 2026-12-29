import * as THREE from 'three';

export const CLOCK = { value: 0 };
const VIEW = { value: new THREE.Vector2(1280, 720) };
export function tickHolo(time, width, height) { CLOCK.value = time; if (width && height) VIEW.value.set(width, height); }

const own = o => { o.userData.ownedMaterial = true; o.userData.noAO = true; return o; };

export function softenPath(points, passes = 2) {
    let pts = points;
    for (let n = 0; n < passes; n++) {
        const out = [pts[0]];
        for (let i = 1; i < pts.length - 1; i++) {
            const a = pts[i - 1], b = pts[i], c = pts[i + 1];
            if (Math.abs(a.y - b.y) > 0.12 || Math.abs(c.y - b.y) > 0.12) { out.push(b); continue; }
            out.push(a.clone().lerp(b, 0.72), b.clone().lerp(c, 0.28));
        }
        out.push(pts.at(-1)); pts = out;
    }
    return pts;
}

export function flowLine(points, { color = 0x46c8ff, half = 0.04, upright = false, see = false, clipping = null, strong = 1 } = {}) {
    const pos = [], along = [], side = [], idx = [], up = new THREE.Vector3(0, 1, 0); let s = 0;
    points.forEach((p, i) => {
        const dir = points[Math.min(points.length - 1, i + 1)].clone().sub(points[Math.max(0, i - 1)]); if (dir.lengthSq() < 1e-9) dir.set(1, 0, 0); dir.normalize();
        const w = upright ? new THREE.Vector3().crossVectors(dir, up).normalize().add(new THREE.Vector3(0, 0.6, 0)).normalize() : new THREE.Vector3(-dir.z, 0, dir.x).normalize();
        if (!(w.lengthSq() > 0.5)) w.set(1, 0, 0);
        if (i) s += p.distanceTo(points[i - 1]);
        for (const k of [1, -1]) { pos.push(p.x + w.x * half * k, p.y + w.y * half * k, p.z + w.z * half * k); along.push(s); side.push(k); }
        if (i) { const b = (i - 1) * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(along, 1)); g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1)); g.setIndex(idx);
    const m = new THREE.ShaderMaterial({
        uniforms: { uTime: CLOCK, uLen: { value: Math.max(0.01, s) }, uColor: { value: new THREE.Color(color) }, uStrong: { value: strong } },
        vertexShader: `attribute float aS; attribute float aSide; varying float vS; varying float vSide;
            #include <clipping_planes_pars_vertex>
            void main(){ vS = aS; vSide = aSide; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
            #include <clipping_planes_vertex>
            }`,
        fragmentShader: `uniform float uTime; uniform float uLen; uniform vec3 uColor; uniform float uStrong; varying float vS; varying float vSide;
            #include <clipping_planes_pars_fragment>
            void main(){
            #include <clipping_planes_fragment>
            float k = vS / uLen, run = fract(vS / 3.0 - uTime * 0.85);
            float comet = pow(run, 3.5) * (1.0 - smoothstep(0.97, 1.0, run));
            float a = mix(0.16, 0.6, k) + comet * mix(0.6, 0.85, k);
            a *= smoothstep(0.0, 0.5, vS) * (1.0 - smoothstep(0.55, 1.0, abs(vSide)));
            gl_FragColor = vec4(mix(uColor, vec3(1.0), comet * 0.45), min(1.0, a * uStrong));
            #include <colorspace_fragment>
            }`,
        transparent: true, depthWrite: false, depthTest: !see, side: THREE.DoubleSide, toneMapped: false, clipping: !!clipping, clippingPlanes: clipping || null, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4
    });
    return own(new THREE.Mesh(g, m));
}

export function dotMaterial(color, clipping = null) {
    return new THREE.ShaderMaterial({
        uniforms: { uTime: CLOCK, uColor: { value: new THREE.Color(color) } },
        vertexShader: `varying vec2 vP;
            #include <clipping_planes_pars_vertex>
            void main(){ vP = uv * 2.0 - 1.0; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
            #include <clipping_planes_vertex>
            }`,
        fragmentShader: `uniform float uTime; uniform vec3 uColor; varying vec2 vP;
            #include <clipping_planes_pars_fragment>
            void main(){
            #include <clipping_planes_fragment>
            float r = length(vP), core = 1.0 - smoothstep(0.34, 0.46, r), glow = pow(max(0.0, 1.0 - r), 2.0) * (0.42 + 0.14 * sin(uTime * 4.0));
            gl_FragColor = vec4(mix(uColor, vec3(1.0), core * 0.55), clamp(core + glow, 0.0, 1.0));
            #include <colorspace_fragment>
            }`,
        transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, clipping: !!clipping, clippingPlanes: clipping || null, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5
    });
}

export class LaserBeam {
    constructor(color = 0xff2b1c) {
        this.group = new THREE.Group(); this.group.visible = false; this.group.userData.noAO = true;
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(12), 3));
        g.setAttribute('aEnd', new THREE.Float32BufferAttribute([0, 0, 1, 1], 1)); g.setAttribute('aSide', new THREE.Float32BufferAttribute([1, -1, 1, -1], 1)); g.setIndex([0, 1, 2, 1, 3, 2]);
        this.uniforms = { uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3() }, uView: VIEW, uTime: CLOCK, uColor: { value: new THREE.Color(color) }, uDim: { value: 1 }, uLen: { value: 1 } };
        const beam = new THREE.Mesh(g, new THREE.ShaderMaterial({
            uniforms: this.uniforms,
            vertexShader: `uniform vec3 uA; uniform vec3 uB; uniform vec2 uView; attribute float aEnd; attribute float aSide; varying float vEnd; varying float vSide;
                void main(){ vec4 va = viewMatrix * vec4(uA, 1.0), vb = viewMatrix * vec4(uB, 1.0); float near = -0.12;
                if (va.z > near && vb.z < near) va = mix(vb, va, (near - vb.z) / (va.z - vb.z));
                if (vb.z > near && va.z < near) vb = mix(va, vb, (near - va.z) / (vb.z - va.z));
                vec4 a = projectionMatrix * va, b = projectionMatrix * vb; vec2 d = (b.xy / b.w - a.xy / a.w) * uView; float l = length(d); d = l > 1e-4 ? d / l : vec2(1.0, 0.0);
                vec4 p = aEnd > 0.5 ? b : a; p.xy += vec2(-d.y, d.x) * aSide * 5.0 / uView * 2.0 * p.w; vEnd = aEnd; vSide = aSide; gl_Position = p; }`,
            fragmentShader: `uniform float uTime; uniform vec3 uColor; uniform float uDim; uniform float uLen; varying float vEnd; varying float vSide;
                void main(){ float s = vEnd * uLen, w = abs(vSide) * 5.0, core = exp(-w * w * 1.1), halo = exp(-w * w * 0.16);
                float dust = 0.72 + 0.28 * sin(s * 5.1 + uTime * 2.3) * sin(s * 2.3 - uTime * 1.7);
                float a = (core * 0.95 + halo * 0.3) * dust * mix(1.0, 0.72, vEnd) * uDim;
                gl_FragColor = vec4(mix(uColor, vec3(1.0, 0.82, 0.76), core * 0.55), a); }`,
            transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide
        }));
        beam.frustumCulled = false; beam.renderOrder = 25;
        const spot = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
            uniforms: this.uniforms,
            vertexShader: `uniform vec2 uView; varying vec2 vP; uniform vec3 uB; void main(){ vP = position.xy * 2.0; vec4 v = viewMatrix * vec4(uB, 1.0); v.z += min(0.12, -v.z * 0.02); vec4 p = projectionMatrix * v; p.xy += position.xy * 34.0 / uView * 2.0 * p.w; gl_Position = p; }`,
            fragmentShader: `uniform float uTime; uniform vec3 uColor; uniform float uDim; varying vec2 vP; void main(){ float r = length(vP), core = 1.0 - smoothstep(0.1, 0.2, r), glow = pow(max(0.0, 1.0 - r), 3.0) * (0.75 + 0.12 * sin(uTime * 21.0)); gl_FragColor = vec4(mix(uColor, vec3(1.0, 0.9, 0.86), core), (core + glow * 0.8) * uDim); }`,
            transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false
        }));
        spot.frustumCulled = false; spot.renderOrder = 26;
        this.group.add(beam, spot); this.beam = beam; this.spot = spot;
    }
    set(from, to, { dim = 1 } = {}) {
        this.uniforms.uA.value.copy(from); this.uniforms.uB.value.copy(to); this.uniforms.uDim.value = dim; this.uniforms.uLen.value = from.distanceTo(to); this.group.visible = true;
    }
    hide() { this.group.visible = false; }
}

export class SightBeams {
    constructor() {
        this.group = new THREE.Group(); this.group.userData.noAO = true; this.group.visible = false;
        this.near = { value: new THREE.Color() }; this.shut = { value: new THREE.Color() };
        const make = (see, strong, order) => {
            const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
                uniforms: { uTime: CLOCK, uView: VIEW, uOpen: this.near, uShut: this.shut, uStrong: { value: strong } },
                vertexShader: `attribute vec3 aDir; attribute vec3 aRun; attribute float aOpen; uniform vec2 uView; varying vec3 vRun; varying float vSide; varying float vOpen;
                    void main(){ vRun = aRun; vOpen = aOpen; vSide = aDir.z; vec4 v = modelViewMatrix * vec4(position, 1.0);
                    vec3 d = normalize((modelViewMatrix * vec4(position + vec3(cos(aDir.x) * cos(aDir.y), sin(aDir.y), sin(aDir.x) * cos(aDir.y)), 1.0)).xyz - v.xyz), w = cross(d, normalize(v.xyz));
                    float pixel = -v.z * 2.0 / (projectionMatrix[1][1] * uView.y); v.xyz += w / max(0.05, length(w)) * vSide * max(0.07, pixel * 3.2); gl_Position = projectionMatrix * v; }`,
                fragmentShader: `uniform float uTime; uniform vec3 uOpen; uniform vec3 uShut; uniform float uStrong; varying vec3 vRun; varying float vSide; varying float vOpen;
                    void main(){ float s = vRun.x, len = vRun.y, run = fract(s / 3.0 - uTime * 0.85 + vRun.z), comet = pow(run, 3.5) * (1.0 - smoothstep(0.97, 1.0, run));
                    float w = abs(vSide), core = exp(-w * w * 16.0), halo = pow(1.0 - w, 2.0) * 0.4, ends = smoothstep(-0.2, 0.5, s) * (1.0 - smoothstep(len - mix(1.6, 0.35, vOpen), len + 0.1, s));
                    float a = (core + halo) * ends * mix(0.24 + comet * 0.16, 0.42 + comet * 0.5, vOpen) * uStrong; if (a < 0.004) discard;
                    gl_FragColor = vec4(mix(mix(uShut, uOpen, vOpen), vec3(1.0), core * comet * 0.5 * vOpen), a);
                    #include <colorspace_fragment>
                    }`,
                transparent: true, depthWrite: false, depthTest: !see, side: THREE.DoubleSide, toneMapped: false
            }));
            m.frustumCulled = false; m.renderOrder = order; m.userData.noAO = true; this.group.add(m); return m;
        };
        this.meshes = [make(true, 0.3, 46), make(false, 0.75, 49)];
    }
    set(beams, near, shut) {
        const key = beams.map(b => `${b.open}${b.points.map(p => `${p.x.toFixed(2)},${p.y.toFixed(2)},${p.h.toFixed(2)}`).join(';')}`).join('|');
        this.near.value.copy(near); this.shut.value.copy(shut); this.group.visible = beams.length > 0;
        if (key === this.key) return; this.key = key;
        const pos = [], dir = [], run = [], open = [], idx = [];
        beams.forEach((b, n) => {
            const pts = b.points, cut = pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i].x, p.y - pts[i].y, p.h - pts[i].h)), len = cut.reduce((a, c) => a + c, 0); let s = 0;
            cut.forEach((l, i) => {
                if (l < 1e-4) return; const p = pts[i], q = pts[i + 1], yaw = Math.atan2(q.y - p.y, q.x - p.x), tilt = Math.asin(Math.max(-1, Math.min(1, (q.h - p.h) / l))), v = pos.length / 3, m = Math.max(1, Math.ceil(l / 4));
                for (let k = 0; k <= m; k++) { const t = k / m; for (const e of [1, -1]) { pos.push(p.x + (q.x - p.x) * t, p.h + (q.h - p.h) * t, p.y + (q.y - p.y) * t); dir.push(yaw, tilt, e); run.push(s + l * t, len, n * 0.37); open.push(b.open ? 1 : 0); } if (k) { const o = v + (k - 1) * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } }
                s += l;
            });
        });
        const g = new THREE.BufferGeometry();
        for (const [name, list, size] of [['position', pos, 3], ['aDir', dir, 3], ['aRun', run, 3], ['aOpen', open, 1]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
        g.setIndex(idx); this.meshes[0].geometry.dispose(); for (const m of this.meshes) m.geometry = g;
    }
    hide() { this.group.visible = false; }
}
