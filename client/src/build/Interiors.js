const KEY = 'fireteam.interiors', STYLES = ['blank', 'furnished'];
export function interiorStyle() {
    const asked = new URLSearchParams(globalThis.location?.search || '').get('interiors');
    if (STYLES.includes(asked)) return asked;
    try { const kept = localStorage.getItem(KEY); return STYLES.includes(kept) ? kept : 'blank'; } catch { return 'blank'; }
}
export function setInteriorStyle(style) { try { localStorage.setItem(KEY, style); } catch { return false; } return true; }
