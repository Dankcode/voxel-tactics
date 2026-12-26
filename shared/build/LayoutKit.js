import * as K from './BuildingKit.js';
import { FACILITIES } from './Facilities.js';
import { R } from './Sites.js';

export const F1 = K.floorAt(1);
export const zone = (x, y, r, h = 0.12) => ({ x0: x - r, y0: y - r, x1: x + r, y1: y + r, dz: 1, h });
export const maker = entry => { const [name, o = {}] = Array.isArray(entry) ? entry : [entry]; return c => { const b = (K[name] || FACILITIES[name])(c, o); if (o.name) b.name = o.name; return b; }; };
export const some = (s, w, n) => { const all = s.shuffle(w.build); return Array.from({ length: n }, (_, i) => maker(all[i % all.length])); };
const HUMAN = { statue: 0.72, clock: 0.72, bell: 0.66, obelisk: 0.6, gate: 0.66, candle: 0.4, books: 0.45, pillows: 0.5, mushroom: 0.34, eyestalk: 0.36, tentacle: 0.42, hand: 0.36, orb: 0.34, monolith: 0.5, skull: 0.4, rib: 0.7, face: 0.42, saucer: 0.6, rocket: 0.75, pod: 0.8, meteor: 0.7, walker: 0.8, stump: 0.6, coral: 0.6, tank: 0.85, turbine: 0.85, dish: 0.8 };
export const sized = m => ({ scale: HUMAN[m.kind] || 1, ...(m.art ? { art: m.art } : {}) });
export const mark = (s, w, x, y, o = {}) => { const m = o.kind ? o : w.mark; if (!m) return s; return s.prop(`w_${m.kind}`, x, y, m.yaw ?? s.pick([0, 90, 180, 270]), { ...sized(m), ...(m === w.mark ? { main: true } : {}) }); };
export const piece = (s, w, ...spots) => { if (!w.mark || w.boss) return s; const i = Math.floor(s.rng.next() * spots.length / 2) * 2; return mark(s, w, spots[i], spots[i + 1]); };
export const lesser = (s, w, x, y, yaw = null) => { const m = w.more?.length ? s.pick(w.more) : null; if (m) mark(s, w, x, y, { yaw: yaw ?? s.pick([0, 90, 180, 270]), ...m }); return s; };
export const goal = (s, w, spots) => {
    const kinds = Object.keys(spots), kind = kinds.includes(w.goal) ? w.goal : s.pick(kinds), g = spots[kind], said = (k, text) => w.words?.[k] || text;
    if (kind === 'recover') { const [q, u, v, level] = g, [x, y] = q.at(u, v), h = R((q.doc.h ?? 0.2) + q.doc.levels.slice(0, level).reduce((n, l) => n + l.height, 0)); s.objective('recover', said('recover', `Bring back ${w.prize || 'the record'}${level ? ' from the upper floor' : ''}.`), { item: { label: w.prize || 'the record', x, y, h } }); }
    if (kind === 'hold') s.objective('hold', said('hold', `Hold ${w.place || 'the marked ground'} until the gate settles.`), { zone: zone(...g), rounds: 3, needed: 2 });
    if (kind === 'extract') s.objective('extract', said('extract', 'Reach the far gate with three soldiers.'), { zone: zone(...g), needed: 3 });
    if (kind === 'eliminate') s.objective('eliminate', said('eliminate', 'Clear the site so the gate can close behind you.'));
    return s;
};
export const middle = q => [q.w / 2, q.d / 2], upper = q => q.doc.levels.length > 1 && !q.doc.name.includes('Depot');
export const upstairs = (s, list) => { const q = list.find(upper); if (!q) return {}; const spot = { residence: [11, 5], office: [8, 5], tower: [11, 5], motel: [11, 6], clinic: [14, 6], hall: [13, 4], facility: [13, 6], home: [7, 6], town: [6, 6], crescent: [5, 4], lab: [16, 8] }[q.use]; return spot ? { recover: [q, ...spot, 1] } : {}; };
export const AS = { tree_round: 'tree', tree_conifer: 'conifer', tree_cypress: 'cypress' }, prop = k => AS[k] || k;
export const trees = (s, w, spots) => { if (w.trees && !w.trees.length) return s; for (const [x, y] of spots) s.prop(prop(s.pick(w.trees || ['tree_round', 'tree_oak'])), x, y, 0, w.treeArt ? { art: w.treeArt } : {}); return s; };
export const path = (s, x, y, w, d) => s.ground({ x, y, w, d, surface: 'paving' });

export const flipper = (s, side = null) => { const on = side ?? s.chance(0.5), W = s.W; return { on, x: v => R(on ? W - v : v), b: (v, q) => R(on ? W - v - q : v), yaw: a => (on ? 180 - a : a), e: on ? 'w' : 'e', w: on ? 'e' : 'w' }; };
export const quiet = w => { const l = (w.yards || []).filter(k => !/unload|crashed|fuel/.test(k)); return l.length ? l : ['camp', 'dig', 'oak']; };
export const roomy = (s, w, most, deep) => { const all = [...(w.build || []), ...(w.small || [])], fit = s.shuffle(all).map(b => maker(b)(s.c)).find(b => (b.size?.[0] ?? b.w) <= most && (b.size?.[1] ?? b.d) <= deep); return fit || (most >= 12 ? K.bungalow(s.c) : most >= 9 ? K.townhouse(s.c) : K.cabin(s.c)); };
export const lot = (s, list) => { const b = s.structure({ name: 'Fences', skin: 'timber' }); list.forEach(([path, gates = [], o = {}], i) => { const L = path.slice(1).reduce((n, p, k) => n + Math.hypot(p[0] - path[k][0], p[1] - path[k][1]), 0); b.walls.push({ id: `w${i + 1}`, path, level: 0, height: o.height || 1.6, material: o.material || 'boards', ...(o.material === 'stone' ? { thickness: 0.4 } : {}), openings: gates.map(g => ({ kind: 'arch', at: R(g / L), w: o.gate || 1.8 })) }); }); return b; };
export const dirt = (s, w) => { const k = w.track || w.lane || 'gravel'; return k === s.map.surface ? (k === 'soil' ? 'gravel' : 'soil') : k; };

export const narrow = (s, list, most) => { const made = s.shuffle(list).map(b => maker(b)(s.c)).map(b => ({ b, w: (b.size || [b.w])[0] })); return (made.find(q => q.w <= most) || made.sort((a, b) => a.w - b.w)[0]).b; };
