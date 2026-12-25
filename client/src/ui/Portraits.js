import { characterArtId } from '../units/CharacterArt.js';

const head = '<path d="M32 12c9 0 14 7 14 16 0 8-3 14-7 18v5c10 2 18 5 21 13H4c3-8 11-11 21-13v-5c-4-4-7-10-7-16 0-11 5-18 14-18z"/>', eyes = (y, c, r = 2) => `<g fill="${c}"><circle cx="26" cy="${y}" r="${r}"/><circle cx="38" cy="${y}" r="${r}"/></g>`;
const FACES = {
    shambler: ['#8d9480', `<g transform="rotate(8 32 40)">${head}</g>${eyes(29, '#14181a')}<path d="M26 40h13" stroke="#14181a" stroke-width="2"/>`],
    runner: ['#a08a80', `<g transform="rotate(-14 32 44) translate(4 3)">${head}</g><g transform="rotate(-14 32 44) translate(4 3)">${eyes(28, '#14181a')}<path d="M27 37h10v5H27z" fill="#14181a"/></g>`],
    bloater: ['#9aa06f', `<circle cx="32" cy="50" r="25"/><path d="M32 10c7 0 10 5 10 12s-4 12-10 12-10-5-10-12 3-12 10-12z"/><g fill="#6f7550"><circle cx="20" cy="46" r="5"/><circle cx="42" cy="42" r="4"/><circle cx="36" cy="55" r="5"/></g>${eyes(22, '#14181a', 1.6)}`],
    gravecaller: ['#4d4a56', `<path d="M32 6c13 0 18 11 18 24 0 7 0 12 3 17 5 2 8 9 9 17H2c1-8 4-15 9-17 3-5 3-10 3-17C14 17 19 6 32 6z"/><path d="M32 15c7 0 10 6 10 14s-4 15-10 15-10-7-10-15 3-14 10-14z" fill="#12161a"/>${eyes(28, '#9fd36a')}`],
    howler: ['#cfc6b8', `<path d="M32 3c9 0 13 9 13 21 0 11-4 21-8 26l1 4c9 1 16 4 18 10H8c2-6 9-9 18-10l1-4c-4-5-8-15-8-26C19 12 23 3 32 3z"/>${eyes(21, '#14181a')}<ellipse cx="32" cy="38" rx="5" ry="9" fill="#14181a"/>`],
    corner_thief: ['#3a3844', `<path d="M32 4c12 0 16 12 16 25 0 8 1 13 4 18 4 3 6 9 7 17H5c1-8 3-14 7-17 3-5 4-10 4-18C16 16 20 4 32 4z"/>${eyes(28, '#b48cff', 2.2)}`],
    lampjaw: ['#6f7d7c', `<path d="M30 16c10 0 15 7 15 15h6c0 13-8 19-17 19 12 2 21 5 24 14H4c3-9 10-12 18-14-5-4-7-11-7-19 0-9 6-15 15-15z"/><path d="M27 32h24l-3 8-3-6-3 7-3-6-3 6-3-6-3 5z" fill="#14181a"/><path d="M28 17C28 4 46 2 52 15" fill="none" stroke="#6f7d7c" stroke-width="2.5"/><circle cx="53" cy="18" r="5" fill="#ffdf9a"/>${eyes(26, '#14181a', 1.8)}`],
    gatebreaker: ['#8a5f50', `${head}<path d="M19 24C8 24 5 14 5 6c5 8 10 9 17 9zM45 24c11 0 14-10 14-18-5 8-10 9-17 9z" fill="#c9bfa9"/><path d="M20 26h24v7H20z" fill="#14181a"/><path d="M2 64c2-12 14-15 30-15s28 3 30 15z"/>`],
    hush_hound: ['#6d6167', `<path d="M14 20 8 4l14 10c8-3 17-1 23 5l15 9c2 5 0 8-5 9l-14 2c-2 8-1 15 4 25H8c0-16 1-30 6-44z"/><path d="M40 33l18 1-16 4z" fill="#14181a"/><path d="M43 33l2 4 2-4 2 4 2-4 2 4 1-4z" fill="#d8cfbd"/>`],
    cordon_rifle: ['#6c7860', `${head}<path d="M15 26c0-12 7-18 17-18s17 6 17 18z" fill="#4c5647"/><path d="M20 27h24v6H20z" fill="#14181a"/><path d="M27 6h10v5H27z"/>`],
    cordon_marksman: ['#6c7860', `${head}<path d="M8 24c6-3 8-14 24-14s18 11 24 14c-8 4-40 4-48 0z" fill="#4c5647"/><path d="M21 27h22v5H21z" fill="#14181a"/>`],
    cordon_shield: ['#6c7860', `${head}<path d="M16 24c0-11 7-16 16-16s16 5 16 16z" fill="#4c5647"/><path d="M12 32h40v32H12z" fill="#59634f"/><path d="M20 37h24v7H20z" fill="#14181a"/>`],
    cordon_hose: ['#7d8670', `${head}<circle cx="25" cy="27" r="6" fill="#14181a"/><circle cx="39" cy="27" r="6" fill="#14181a"/><path d="M27 37h10v9H27z" fill="#3a4034"/><path d="M6 64V48h9v16zM49 64V48h9v16z" fill="#3c5c6e"/>`],
    cordon_sapper: ['#6c7860', `${head}<path d="M15 25c0-12 7-17 17-17s17 5 17 17z" fill="#4c5647"/><path d="M18 23h28v9H18z" fill="#d0a24a"/><path d="M18 38h28v8H18z" fill="#3a4034"/>`]
};
const drawn = new Map();
function silhouette(type) {
    if (!drawn.has(type)) { const [fill, body] = FACES[type]; drawn.set(type, `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#1b2125"/><g fill="${fill}">${body}</g></svg>`)}`); }
    return drawn.get(type);
}
export function portraitSrc(unit) { if (FACES[unit?.type]) return silhouette(unit.type); return `/assets/characters/${characterArtId(unit?.art || unit?.type)}/portrait.png`; }
