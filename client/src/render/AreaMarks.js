import * as THREE from 'three';
import { CLOCK } from './Holo.js';
import { overlayHeightAt } from './Ground.js';

const COLORS = { noise: 0xcfe3ff, contact: 0xff4f6d, alert: 0xffffff, intel: 0xb9a9ff };
const MOST = 14, FONT = '"Barlow Semi Condensed", "Barlow Semi", "Segoe UI", system-ui, sans-serif';

function frameMesh(half, color, rough) {
    const reach = half + 0.3;
    const m = new THREE.ShaderMaterial({
        uniforms: { uTime: CLOCK, uHalf: { value: half }, uColor: { value: new THREE.Color(color) }, uRough: { value: rough ? 1 : 0 }, uStrong: { value: 1 } },
        vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform float uTime; uniform float uHalf; uniform vec3 uColor; uniform float uRough; uniform float uStrong; varying vec2 vP;
            void main(){ vec2 q = abs(vP); float d = uHalf - max(q.x, q.y), f = fwidth(d) * 1.2, w = mix(0.05, 0.075, uRough);
            float inside = smoothstep(-f, f, d), line = inside * (1.0 - smoothstep(w, w + f, d));
            float bracket = step(uHalf * 0.52, min(q.x, q.y)), dash = step(0.5, fract((q.x < q.y ? vP.x : vP.y) * 1.25 + 0.25));
            float wave = fract(uTime * 0.4), ring = inside * exp(-pow((max(q.x, q.y) / uHalf - wave) * 9.0, 2.0)) * (1.0 - wave) * 0.4;
            float a = inside * (0.07 + 0.2 * pow(max(q.x, q.y) / uHalf, 6.0)) + ring + line * max(bracket, mix(0.32, 0.5 * dash, uRough));
            if (a < 0.004) discard; gl_FragColor = vec4(mix(uColor, vec3(1.0), line * bracket * 0.35), min(1.0, a) * uStrong);
            #include <colorspace_fragment>
            }`,
        transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, toneMapped: false
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(reach * 2, reach * 2).rotateX(-Math.PI / 2), m); mesh.renderOrder = 19; mesh.userData.noAO = true;
    return mesh;
}

function signSprite(text, color) {
    let map;
    if (typeof document === 'undefined') { map = new THREE.DataTexture(new Uint8Array([255, 255, 255, 220]), 1, 1, THREE.RGBAFormat); map.needsUpdate = true; map.userData = { w: 160 }; }
    else {
        const c = document.createElement('canvas'), g = c.getContext('2d'), font = `600 34px ${FONT}`; g.font = font;
        const w = c.width = Math.ceil(g.measureText(text).width) + 62; c.height = 64; g.font = font; g.textBaseline = 'middle';
        const hex = `#${new THREE.Color(color).getHexString()}`;
        g.shadowColor = '#000'; g.shadowBlur = 7; g.fillStyle = hex; g.fillRect(12, 22, 20, 20); g.fillStyle = '#fff'; g.fillText(text, 44, 34); g.fillText(text, 44, 34);
        map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.userData = { w };
    }
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
    s.scale.set(0.62 * map.userData.w / 64, 0.62, 1); s.renderOrder = 34; s.userData.noAO = true;
    return s;
}

const wordFor = e => (e.kind === 'noise' ? /^(gunfire|shot)/i.test(e.text) ? 'Shots heard' : /^(breach|door)/i.test(e.text) ? 'Door heard' : 'Heard' : e.kind === 'contact' ? / hit from /.test(e.text) ? 'Shot from here' : /gunfire/i.test(e.text) ? 'Shots seen' : 'Spotted' : e.kind === 'alert' ? (e.text.split(/ (on|in|outside|near|at|inside|below|under) /)[0] || 'Alert').slice(0, 22) : 'Marked');

export class AreaMarks {
    constructor(scene) { this.scene = scene; this.group = new THREE.Group(); this.group.userData.noAO = true; scene.scene.add(this.group); this.items = new Map(); this.onChange = null; }
    get ids() { return [...this.items.keys()]; }
    has(id) { return this.items.has(id); }
    add(entry, { kept = false } = {}) {
        const at = entry?.location; if (!at || !Number.isFinite(at.x) || !Number.isFinite(at.y)) return null;
        const old = this.items.get(entry.id); if (old) { old.kept ||= kept; return old; }
        const z = Math.floor(at.z ?? 1), rough = !!at.estimated && !at.lastSeen, half = rough ? Math.max(1.5, Math.min(5, at.radius || 3)) : 0.62;
        for (const [id, q] of [...this.items]) if (q.z === z && Math.hypot(q.x - at.x, q.y - at.y) < 0.8) { if (!kept && (q.kept || q.kind === 'contact' && entry.kind !== 'contact')) return null; this.drop(id); }
        if (this.items.size >= MOST) { const spare = [...this.items].find(([, q]) => !q.kept) || [...this.items][0]; this.drop(spare[0]); }
        const color = COLORS[entry.kind] || COLORS.intel, group = new THREE.Group(), frame = frameMesh(half, color, rough), sign = signSprite(wordFor(entry), color);
        const x = Math.floor(at.x) + 0.5, y = Math.floor(at.y) + 0.5, h = overlayHeightAt(x, y, z); frame.position.y = 0.07; sign.position.y = rough ? 1.5 : 2.25;
        group.position.set(x, Math.abs(h - z - 1) > 0.75 ? z + 1 : h, y); group.add(frame, sign); this.group.add(group);
        const mark = { id: entry.id, kind: entry.kind, x: at.x, y: at.y, z, kept, group, frame, sign, born: CLOCK.value };
        this.items.set(entry.id, mark); this.onChange?.(this.ids); return mark;
    }
    drop(id) {
        const q = this.items.get(id); if (!q) return false;
        this.group.remove(q.group); q.frame.geometry.dispose(); q.frame.material.dispose(); q.sign.material.map.dispose(); q.sign.material.dispose();
        this.items.delete(id); this.onChange?.(this.ids); return true;
    }
    toggle(entry) { return this.drop(entry.id) ? null : this.add(entry, { kept: true }); }
    clear({ kept = true } = {}) { for (const [id, q] of [...this.items]) if (kept || !q.kept) this.drop(id); }
    signAt(px, py) {
        const size = (this.scene.renderer?.domElement?.clientHeight || 800) / (this.scene.rig?.distance || 27);
        let best = null;
        for (const q of this.items.values()) {
            if (!q.group.visible) continue;
            const at = this.scene.project(q.sign.getWorldPosition(new THREE.Vector3())), w = Math.max(18, q.sign.scale.x * size * 0.62), h = Math.max(12, size * 0.4), dx = Math.abs(at.x - px), dy = Math.abs(at.y - py);
            if (at.visible && dx < w && dy < h && (!best || dx + dy < best.d)) best = { q, d: dx + dy };
        }
        return best?.q || null;
    }
    update(cut, time, show = true) {
        this.group.visible = show;
        for (const q of this.items.values()) {
            const k = Math.min(1, Math.max(0, (time - q.born) * 4)), pop = 1 + (1 - k) * (1 - k) * 0.6;
            q.group.visible = q.z < cut; q.frame.scale.setScalar(pop); q.frame.material.uniforms.uStrong.value = k; q.sign.material.opacity = k;
        }
    }
}
