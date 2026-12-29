import { B } from '../content/balance.js';
import { coverAt } from '../voxel/Cover.js';
import { elevationEdge, sightRangeOf } from './Elevation.js';

const SIDES = [['n', 'north'], ['e', 'east'], ['s', 'south'], ['w', 'west']];
export function squareName(x, y) {
    let n = x + 1, name = '';
    while (n > 0) { name = String.fromCharCode(65 + (n - 1) % 26) + name; n = Math.floor((n - 1) / 26); }
    return `${name}${y + 1}`;
}
const covers = new WeakMap();
export function squareCover(store, c) {
    let held = covers.get(store);
    if (!held || held.version !== store.version) covers.set(store, held = { version: store.version, map: new Map() });
    const k = `${c.x},${c.y},${c.z}`; let v = held.map.get(k);
    if (!v) held.map.set(k, v = coverAt(store, c.x, c.y, c.z));
    return v;
}
export function squareInfo(battle, unit, c, visible) {
    const cover = squareCover(battle.store, c), at = { ...unit, x: c.x, y: c.y, z: c.z }, street = battle.mission.meta?.streetDatum ?? 1;
    const known = battle.enemiesOf(unit).filter(e => !e.dead && (e.hp ?? 1) > 0 && visible?.has(e.id)), views = known.filter(e => battle.sees(at, e)).map(e => ({ id: e.id, x: e.x, y: e.y, z: e.z, edge: elevationEdge(c, e) }));
    const height = Math.round((c.z - street) * 10) / 10, range = Math.round(battle.sightRange ? battle.sightRange(at, { z: street }) : sightRangeOf(at, { z: street }));
    return {
        name: squareName(c.x, c.y), hazards: battle.hazards?.about?.(c.x, c.y, c.z) || [], views, height, range, extra: Math.max(0, range - B.sightRange),
        full: SIDES.filter(([k]) => cover[k] === 2).map(s => s[1]), half: SIDES.filter(([k]) => cover[k] === 1).map(s => s[1]),
        above: views.filter(v => v.edge > 0).length, below: views.filter(v => v.edge < 0).length, seenBy: known.filter(e => battle.sees(e, at)).length,
        aim: Math.round((1 - B.heightAccuracyBonus) * 100)
    };
}

export function sightBeams(battle, unit, c, visible, spot = null) {
    const at = { ...unit, x: c.x, y: c.y, z: c.z, at: spot ? { x: c.x, y: c.y, z: c.z, ox: spot.ox || 0, oy: spot.oy || 0 } : null };
    return battle.enemiesOf(unit).filter(e => !e.dead && (e.hp ?? 1) > 0 && visible?.has(e.id)).map(e => battle.sightBeam(at, e));
}
