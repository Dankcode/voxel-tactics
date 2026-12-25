import { TRIALS, relicsOf } from '../content/workshop.js';
import { WORLDS } from '../build/Worlds.js';
import { WALKERS } from '../battle/Walker.js';

export function trialsWon(battle, desc = {}) {
    if (battle.outcome?.winner !== 'player') return [];
    const side = new Map(battle.units.map(u => [u.id, u.side])), type = new Map(battle.units.map(u => [u.id, u.type]));
    const foe = id => side.get(id) === 'enemy', ours = id => side.get(id) === 'player';
    const done = new Set(), watched = new Set();
    let hidden = true;
    for (const e of battle.log) {
        if (e.t === 'concealBroken' || e.t === 'alert') hidden = false;
        else if (e.t === 'death' && foe(e.unitId)) { if (hidden && ours(e.source)) done.add('quiet'); if (WALKERS[type.get(e.unitId)]) done.add('titan'); }
        else if (e.t === 'shot' && e.reaction && ours(e.unitId)) for (const p of e.projectiles || []) { if (foe(p.unitId) && p.damage > 0) watched.add(p.unitId); }
        else if (e.t === 'breach' && e.defenders?.length && ours(e.unitIds?.[0])) done.add('breach');
        else if (e.t === 'damage' && foe(e.unitId) && e.amount > 0 && (e.source === 'fall' || e.source === 'crushed')) done.add('collapse');
        else if (e.t === 'status' && e.statusId === 'frozen' && foe(e.unitId)) done.add('elements');
    }
    if (battle.stats.bestWreck >= 25) done.add('crash');
    if (battle.stats.voxelsDestroyed >= 150) done.add('level');
    if (battle.log.filter(e => e.t === 'death' && foe(e.unitId) && (e.source === 'fall' || e.source === 'crushed')).length >= 2) done.add('buried');
    if (watched.size >= 2) done.add('overwatch');
    if (battle.objective.kind === 'hold') done.add('hold');
    if (battle.objective.kind === 'recover') done.add('recover');
    if (!battle.units.some(u => u.side === 'player' && !u.drone && (u.dead || u.down))) done.add('extract');
    if (worldShelf(desc)) done.add('worlds');
    return Object.keys(TRIALS).filter(id => done.has(id));
}

export function worldShelf(desc = {}) {
    const world = WORLDS.find(w => `world-${w.id}` === desc.scenario);
    return world?.shelf || (desc.dimension ? 'Rift country' : null);
}

export function spoilsOf(battle, desc, owned = { trials: [], relics: [] }) {
    const won = trialsWon(battle, desc), shelf = won.includes('worlds') ? worldShelf(desc) : null;
    const relic = shelf ? relicsOf(shelf).find(r => !owned.relics.includes(r.id))?.id || null : null;
    return { won, opened: won.filter(id => !owned.trials.includes(id)), relic };
}
