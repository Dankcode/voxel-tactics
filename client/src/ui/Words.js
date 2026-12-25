const KEEP = new Set(['KIA', 'EMP', 'VFX', 'HUD', 'HQ']);
export function plain(text) {
    const s = String(text ?? ''), low = s.replace(/[A-Z][A-Z'’]{2,}/g, w => KEEP.has(w) ? w : w.toLowerCase());
    return low === s ? s : low.replace(/^([^A-Za-z0-9]*)([a-z])/, (_, a, b) => a + b.toUpperCase());
}
