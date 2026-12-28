import { Color } from 'three';

export const SCHEMES = {
    violet: { name: 'Violet', near: '#cfe3ff', far: '#8f7bff', watch: '#a792ff', accent: '#b9a9ff', soft: '#8f7bff', danger: '#ff4f6d' },
    ice: { name: 'Ice', near: '#ffffff', far: '#6fb4e8', watch: '#9fd4ff', accent: '#c4e4ff', soft: '#6fb4e8', danger: '#ff4f6d' },
    rose: { name: 'Rose', near: '#ffe3ea', far: '#e0608c', watch: '#f08cae', accent: '#ffb3c9', soft: '#e0608c', danger: '#ff4d4d' }
};
export const TINT = Object.fromEntries(['near', 'far', 'watch', 'danger', 'accent'].map(k => [k, { value: new Color(SCHEMES.violet[k]) }]));
export const scheme = { id: 'violet', ...SCHEMES.violet };
export function applyScheme(id) {
    const s = SCHEMES[id] || SCHEMES.violet; Object.assign(scheme, { id: SCHEMES[id] ? id : 'violet' }, s);
    for (const [k, u] of Object.entries(TINT)) u.value.set(s[k]);
    if (typeof document !== 'undefined') for (const k of ['near', 'far', 'watch', 'accent', 'soft', 'danger']) document.documentElement.style.setProperty(`--tint-${k}`, s[k]);
    return scheme;
}
