const KEY = 'fireteam.interiors', STYLES = ['textured', 'blank', 'mesh'];
export function interiorStyle() {
    const asked = new URLSearchParams(globalThis.location?.search || '').get('interiors');
    if (STYLES.includes(asked)) return asked;
    try { const kept = localStorage.getItem(KEY); return STYLES.includes(kept) ? kept : 'textured'; } catch { return 'textured'; }
}
export function setInteriorStyle(style) { try { localStorage.setItem(KEY, style); } catch { return false; } return true; }
