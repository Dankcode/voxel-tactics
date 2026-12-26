import * as THREE from 'three';

const FRAGMENT = `
uniform vec3 uEdge, uLow, uTop, uSun, uSunDir; uniform float uStars, uCover, uSeed, uTime; varying vec3 vDir;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7)) + uSeed) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 17.3; a *= 0.5; } return v; }
void main() {
    vec3 d = normalize(vDir); float up = d.y;
    vec3 c = mix(uLow, uTop, smoothstep(0.02, 0.62, up)); c *= 0.8 + 0.2 * smoothstep(-0.04, 0.1, up);
    float glow = max(dot(d, uSunDir), 0.0); c += uSun * (0.10 * pow(glow, 6.0) + 0.22 * pow(glow, 60.0)) + uSun * smoothstep(0.9993, 0.9997, glow) * 0.75;
    if (up > 0.015) {
        vec2 p = d.xz / (up + 0.16) * 1.35 + vec2(uTime * 0.004, uTime * 0.0015); float n = fbm(p + fbm(p * 1.7) * 0.55), k = smoothstep(1.0 - uCover, 1.32 - uCover, n) * smoothstep(0.015, 0.2, up);
        float under = fbm(p * 1.3 + uSunDir.xz * 0.4); c = mix(c, mix(uLow * 0.72, uLow * 1.18 + uSun * 0.09, smoothstep(0.3, 0.75, under)), k * 0.8);
        if (uStars > 0.0) { vec2 s = d.xz / (up + 0.5) * 95.0, cell = floor(s); float h = hash(cell); if (h > 0.965) { vec2 o = fract(s) - 0.5; c += vec3(0.85, 0.9, 1.0) * uStars * (1.0 - k) * smoothstep(0.16, 0.0, length(o + (h - 0.98) * 12.0 * vec2(0.5, -0.7))) * (0.35 + 0.65 * fract(h * 917.0)) * smoothstep(0.04, 0.3, up); } }
    }
    c = mix(uEdge, c, smoothstep(-0.15, -0.005, up));
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
}`;

export class Sky {
    constructor(scene) {
        const v = () => ({ value: new THREE.Color() });
        this.uniforms = { uEdge: v(), uLow: v(), uTop: v(), uSun: v(), uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uStars: { value: 0 }, uCover: { value: 0.5 }, uSeed: { value: 0 }, uTime: { value: 0 } };
        const m = new THREE.ShaderMaterial({ uniforms: this.uniforms, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, toneMapped: false, vertexShader: 'varying vec3 vDir;\nvoid main() { vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }', fragmentShader: FRAGMENT });
        this.mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), m); this.mesh.frustumCulled = false; this.mesh.renderOrder = -1000; this.mesh.visible = false; scene.add(this.mesh);
    }
    set({ edge, light, sunDir, seed = 0, weather = null }) {
        const u = this.uniforms, sky = new THREE.Color(light.sky ?? 0x8fa3b8), sun = new THREE.Color(light.sun ?? 0xffffff), fog = new THREE.Color(light.fog ?? 0x8c969c), day = Math.max(0, Math.min(1, ((light.sunI ?? 1.5) * (light.sun === undefined ? 1 : sun.getHSL({}).l + 0.2) - 0.7) / 1.4)), night = 1 - day;
        u.uEdge.value.copy(edge); u.uTop.value.copy(sky).lerp(fog, 0.25).multiplyScalar(0.2 + 0.36 * day); u.uLow.value.copy(fog).lerp(sky, 0.35).lerp(sun, 0.18).multiplyScalar(0.3 + 0.42 * day); u.uSun.value.copy(sun).multiplyScalar(0.35 + 0.65 * day); u.uSunDir.value.copy(sunDir).normalize();
        u.uStars.value = weather === 'stars' ? 1.2 : night > 0.55 ? 0.8 * night : 0; u.uCover.value = /rain|storm|fog|snow|blizzard|dust|ash|spores/.test(weather || '') ? 0.68 : weather === 'stars' ? 0.3 : 0.5; u.uSeed.value = (seed * 7.31) % 50;
    }
    show(on) { this.mesh.visible = on; }
    tick(t) { this.uniforms.uTime.value = t; }
}
