import { hashString } from '../util/Rng.js';

export const HOURS = Object.freeze({
    night: { share: 0.7, lighting: 'night', tint: 0.4, light: { sun: 0x9db6f6, sunI: 0.86, sky: 0x38508c, ground: 0x171c2a, hemiI: 0.5, env: 0.1, backI: 0.5, exposure: 1.2, fog: 0x0d1320, fogNear: 38, fogFar: 124, sunDir: [-0.55, 0.85, 0.45] } },
    dusk: { share: 0.2, lighting: 'dusk', tint: 0.4, light: { sun: 0xb79fb4, sunI: 1.1, sky: 0x465890, ground: 0x1c1f2c, hemiI: 0.5, env: 0.12, backI: 0.5, exposure: 1.16, fog: 0x1d2338, fogNear: 38, fogFar: 126, sunDir: [-0.85, 0.5, -0.25] } },
    dawn: { share: 0.1, lighting: 'dawn', tint: 0.4, light: { sun: 0xa6bbd8, sunI: 1.05, sky: 0x4a668c, ground: 0x1d242e, hemiI: 0.5, env: 0.12, backI: 0.48, exposure: 1.14, fog: 0x222d3a, fogNear: 36, fogFar: 122, sunDir: [0.85, 0.5, -0.4] } }
});
const HALL = { sunI: 0.6, hemiI: 0.62, exposure: 0.94 };
const parts = c => [c >> 16 & 255, c >> 8 & 255, c & 255], luma = c => { const [r, g, b] = parts(c); return r * 0.3 + g * 0.59 + b * 0.11; };
export function toned(base, hint, amount) {
    if (hint == null) return base; const k = luma(base) / Math.max(1, luma(hint)), a = parts(base), b = parts(hint).map(v => Math.min(255, v * k)); return a.map((v, i) => Math.round(v + (b[i] - v) * amount)).reduce((n, v) => n * 256 + v, 0);
}
export function hourOf(map, seed) {
    const n = hashString(`hour:${map.id}:${seed}`) % 1000 / 1000; let sum = 0; for (const [name, h] of Object.entries(HOURS)) { sum += h.share; if (n < sum) return name; } return 'night';
}
export function nightfall(map, seed) {
    const sky = map.sky || {}; if (map.outside === 'dark') { if (map.sky) map.sky = { ...sky, sunI: sky.sunI * HALL.sunI, hemiI: sky.hemiI * HALL.hemiI, exposure: sky.exposure * HALL.exposure, at: 'night' }; map.lighting = 'night'; return map; }
    const h = HOURS[hourOf(map, seed)], L = h.light, near = sky.fogNear ? { fogNear: sky.fogNear, fogFar: sky.fogFar } : {};
    map.lighting = h.lighting; map.sky = { ...L, sun: toned(L.sun, sky.sun, h.tint), sky: toned(L.sky, sky.sky, h.tint), ground: toned(L.ground, sky.ground, h.tint * 0.6), fog: toned(L.fog, sky.fog, h.tint), ...(sky.sunDir && !map.sky?.fogNear ? { sunDir: sky.sunDir } : {}), ...near, at: h.lighting }; return map;
}
export const skyAt = (sky, time) => (!sky || sky.at && sky.at !== time ? {} : sky);
