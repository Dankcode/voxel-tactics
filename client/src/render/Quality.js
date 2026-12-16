const PROFILES = {
    mobile: { name: 'mobile', textures: '/assets/textures/mobile/', pixelRatio: 1, shadowMap: 1024, ao: false, anisotropy: 1, normalScale: 0.7 },
    high: { name: 'high', textures: '/assets/textures/mobile/', pixelRatio: 1.5, shadowMap: 2048, ao: true, anisotropy: 4, normalScale: 1 }
};
const KEY = 'fireteam.quality';
function pick() {
    try {
        const q = new URLSearchParams(globalThis.location?.search || '').get('quality');
        if (PROFILES[q]) return q;
        const saved = globalThis.localStorage?.getItem(KEY);
        if (PROFILES[saved]) return saved;
    } catch {  }
    return 'mobile';
}
export const QUALITY = PROFILES[pick()];
export function setQuality(name) {
    try { globalThis.localStorage?.setItem(KEY, name); } catch {  }
    globalThis.location?.reload();
}
