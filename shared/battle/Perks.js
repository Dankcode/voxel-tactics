import { GEAR } from '../content/gear.js';
import { CLASSES, ABILITIES } from '../content/units.js';
import { JEWELS, KEYSTONES, LINES } from '../content/jewels.js';
import { RELICS } from '../content/relics.js';
import { FITTINGS, GEAR_SLOTS, applyStats } from '../content/workshop.js';

const FLAGS = ['lamp', 'night', 'rooted', 'brittle', 'hard', 'splinted', 'spare', 'stride', 'echo', 'twin', 'blood', 'liveFuse', 'bloodChamber', 'freeHands', 'deadman'];
const TIMES = ['noise', 'seen', 'blast', 'fall', 'dodge', 'calm', 'shot', 'ruin'];
const PLUS = ['move', 'weight', 'hp', 'aim', 'will', 'willRegen', 'regen', 'reactions', 'watch', 'heal', 'reload', 'throwAp', 'throwRange', 'medRange', 'scan', 'carry', 'ap', 'burnout', 'startAp'];
const blank = () => ({ ...Object.fromEntries([...TIMES.map(k => [k, 1]), ...PLUS.map(k => [k, 0]), ...FLAGS.map(k => [k, false])]), resist: [], grants: [], weak: {}, armor: {}, takes: {}, sockets: {} });
const PLAIN = Object.freeze(blank());
const known = new Map(), kitIds = new WeakMap();
let kits = 0;
const kitId = kit => { if (!kitIds.has(kit)) kitIds.set(kit, ++kits); return kitIds.get(kit); };

function swell(perk, k) {
    const out = {};
    for (const [id, v] of Object.entries(perk || {})) out[id] = typeof v === 'number' ? (TIMES.includes(id) ? 1 + (v - 1) * k : id === 'aim' || id === 'move' ? v * k : Math.sign(v) * Math.ceil(Math.abs(v) * k)) : v && !Array.isArray(v) && typeof v === 'object' ? swell(v, k) : v;
    return out;
}
export function relicPerks(id, fitId) {
    const r = RELICS[id], fit = FITTINGS[fitId], k = fit?.swell || 1;
    if (!r) return [];
    return [swell(r.boon, k), fit?.free ? null : swell(r.price, k), fit?.perk];
}

export function perksOf(u) {
    const worn = u?.equipment, kit = u?.kit, own = CLASSES[u?.type]?.perk;
    if (!u || (!kit && !own && !GEAR_SLOTS.some(s => GEAR[worn?.[s]]?.perk))) return PLAIN;
    const key = `${u.type}|${GEAR_SLOTS.map(s => worn?.[s] || '').join()}|${kit ? kitId(kit) : ''}`;
    let out = known.get(key);
    if (out) return out;
    const sources = [own, ...GEAR_SLOTS.map(s => GEAR[worn?.[s]]?.perk), ...GEAR_SLOTS.map(s => (kit?.worn?.[s] === worn?.[s] ? FITTINGS[kit?.fits?.[s]]?.perk : null)),
        ...Object.entries(kit?.fits || {}).map(([k, id]) => (k.includes('.') ? FITTINGS[id]?.perk : null)), ...(kit?.relic ? relicPerks(kit.relic, kit.fits?.[kit.relic]) : []), KEYSTONES[kit?.keystone]?.perk, ...Object.keys(LINES).flatMap(l => (kit?.jewels?.[l] || []).map(id => JEWELS[id]?.perk))].filter(Boolean);
    out = blank();
    for (const p of sources) {
        for (const k of TIMES) if (p[k] != null) out[k] *= p[k];
        for (const k of PLUS) if (p[k] != null) out[k] += p[k];
        for (const k of FLAGS) out[k] ||= !!p[k];
        for (const k of ['weak', 'armor', 'takes', 'sockets']) for (const [id, n] of Object.entries(p[k] || {})) out[k][id] = (out[k][id] || 0) + n;
        out.resist.push(...(p.resist || [])); out.grants.push(...(p.grants || []));
    }
    if (known.size > 400) known.clear();
    known.set(key, Object.freeze(out));
    return out;
}

const skills = new Map();
export function skillOf(u, id) {
    const base = ABILITIES[id], fit = FITTINGS[u?.kit?.fits?.[id]], relic = base && !base.relic && !base.commander && !base.support && !base.squad ? RELICS[u?.kit?.relic]?.skills : null;
    const free = !!base && !base.commander && !base.support && !base.squad && !!u?.kit?.keystone && perksOf(u).freeHands;
    if (!base || (!fit?.stats && !relic && !free)) return base;
    const key = `${id}:${fit?.id || ''}:${relic ? u.kit.relic : ''}:${free}`;
    if (!skills.has(key)) skills.set(key, Object.freeze({ ...applyStats(applyStats(base, fit?.stats), relic), ...(free ? { ap: 0 } : {}) }));
    return skills.get(key);
}
