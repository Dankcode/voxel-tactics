import { TRIALS, FITTINGS } from '../../../shared/content/workshop.js';
import { JEWELS, KEYSTONES } from '../../../shared/content/jewels.js';
import { GEAR } from '../../../shared/content/gear.js';
import { WEAPONS } from '../../../shared/content/weapons.js';
import { RELICS } from '../../../shared/content/relics.js';
import { spoilsOf } from '../../../shared/session/Trials.js';

const KEY = 'fireteam.workshop';
const clean = raw => ({ trials: (raw?.trials || []).filter(id => TRIALS[id]), relics: (raw?.relics || []).filter(id => RELICS[id]), all: raw?.all === true });
let state = null, bench = false;
export const onBench = fn => { const was = bench; bench = true; try { return fn(); } finally { bench = was; } };
export function workshop() {
    if (!state) { try { state = clean(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch { state = clean(null); } }
    return bench ? { ...state, all: true } : state;
}
function save(next) { state = clean(next); try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} return state; }
export const trialOpen = id => workshop().all || workshop().trials.includes(id);
export const fittingOpen = id => !!FITTINGS[id] && (!FITTINGS[id].trial || trialOpen(FITTINGS[id].trial));
const opened = def => !!def && (!def.trial || trialOpen(def.trial));
export const jewelOpen = id => opened(JEWELS[id]);
export const keystoneOpen = id => opened(KEYSTONES[id]);
export const gearOpen = id => opened(GEAR[id]);
export const armOpen = id => opened(WEAPONS[id]);
const UNLOCKS = () => [...Object.values(FITTINGS), ...Object.values(JEWELS), ...Object.values(KEYSTONES), ...Object.values(GEAR), ...Object.values(WEAPONS)];
export const relicOwned = id => workshop().all || workshop().relics.includes(id);
export const openEverything = on => save({ ...workshop(), all: !!on });
export function recordSpoils(battle, desc) {
    const own = workshop(), spoils = spoilsOf(battle, desc, own);
    if (spoils.opened.length || spoils.relic) save({ ...own, trials: [...own.trials, ...spoils.opened], relics: spoils.relic ? [...own.relics, spoils.relic] : own.relics });
    return { opened: spoils.opened.map(id => TRIALS[id]), upgrades: UNLOCKS().filter(f => f.trial && spoils.opened.includes(f.trial)), relic: RELICS[spoils.relic] || null };
}
export function allowedKit(kit) {
    if (!kit) return null;
    const jewels = Object.fromEntries(Object.entries(kit.jewels || {}).map(([line, list]) => [line, list.filter(jewelOpen)]).filter(([, list]) => list.length));
    const relic = kit.relic && relicOwned(kit.relic) ? kit.relic : undefined;
    return { ...kit, relic, jewels, keystone: keystoneOpen(kit.keystone) ? kit.keystone : null, side: kit.side && !armOpen(kit.side) ? null : kit.side, fits: Object.fromEntries(Object.entries(kit.fits || {}).filter(([k, id]) => fittingOpen(id) && (!RELICS[k] || k === relic))) };
}
