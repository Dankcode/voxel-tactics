import { WALKERS, occupiedCells, walkerFits } from '../battle/Walker.js';

import { ENEMIES } from '../content/units.js';
import { reachable } from '../world/PathSearch.js';
import { AGENT_PROFILES } from '../world/TraversalRules.js';
import { MAT } from '../voxel/Materials.js';
import { createRng, hashString } from '../util/Rng.js';
import { facingToward } from '../battle/Units.js';
import { bandOf } from '../content/factions.js';
import { STRIKES, WEATHERS } from '../content/hazards.js';

export const TEST_TIMES = Object.freeze(['day', 'dawn', 'dusk', 'overcast', 'night', 'night-ops', 'noir']);
export const TEST_LIMITS = Object.freeze({ perType: 12, total: 24, podSize: [1, 4], rounds: [3, 60], minSpawnDistance: 10 });
export const ENEMY_TYPES = Object.freeze(Object.keys(ENEMIES));

export const TEST_PRESETS = Object.freeze({
    walkers: {name:'Climbing walkers',enemies:{wall_strider:2,siege_weaver:1}},
    patrol: { name: 'Light patrol', enemies: { cultist: 3, archer: 1 } },
    guard: { name: 'Guard post', enemies: { warden_foe: 3, archer: 2 } },
    arson: { name: 'Arson cell', enemies: { pyromancer: 3, cultist: 2 } },
    rush: { name: 'Brute rush', enemies: { brute: 4, cultist: 2 } },
    swarm: { name: 'Mixed swarm', enemies: { cultist: 4, archer: 3, pyromancer: 2, brute: 2, warden_foe: 2 } },
    command_pod: { name: 'Command Pod', enemies: { officer: 1, heavy_gunner: 1, medic: 1, breacher: 1 } },
    heavy_assault: { name: 'Heavy Siege Force', enemies: { officer: 1, heavy_gunner: 1, demolisher: 1, sniper: 1, gun_drone: 2 } },
    solo: { name: 'Single target', enemies: { cultist: 1 } },
    cordon: { name: 'Cordon squad', enemies: { cordon_rifle: 2, cordon_marksman: 1, cordon_shield: 1, cordon_sapper: 1, cordon_hose: 1 } },
    interlopers: { name: 'Interlopers', enemies: { hush_hound: 3, howler: 1, gatebreaker: 1, lampjaw: 1, corner_thief: 1 } },
    risen: { name: 'The Risen', enemies: { shambler: 5, runner: 3, bloater: 1, gravecaller: 1 } },
    dead_line: { name: 'Cordon against Risen', enemies: { cordon_rifle: 2, cordon_shield: 1, cordon_marksman: 1, shambler: 5, runner: 2, bloater: 1 } },
    three_way: { name: 'Three-way war', enemies: { cultist: 2, brute: 1, officer: 1, cordon_rifle: 2, cordon_shield: 1, cordon_hose: 1, shambler: 4, bloater: 1, runner: 2 } }
});

export function sanitizeTest(t) {
    if (t == null) return null;
    if (typeof t !== 'object' || Array.isArray(t)) throw Error('Invalid test ground settings');
    let enemies = null;
    if (t.enemies != null) {
        if (!Array.isArray(t.enemies) || t.enemies.length > 32) throw Error('Invalid test ground roster');
        const counts = {};
        for (const e of t.enemies) {
            if (!e || typeof e !== 'object' || !Object.hasOwn(ENEMIES, e.type)) throw Error(`Unknown enemy type: ${e?.type}`);
            const n = Number(e.count);
            if (!Number.isInteger(n) || n < 0 || n > TEST_LIMITS.perType) throw Error(`Enemy count for ${e.type} must be 0–${TEST_LIMITS.perType}`);
            counts[e.type] = (counts[e.type] || 0) + n;
        }
        enemies = ENEMY_TYPES.filter(k => counts[k] > 0).map(type => ({ type, count: counts[type] }));
        const total = enemies.reduce((s, e) => s + e.count, 0);
        if (total < 1 || total > TEST_LIMITS.total) throw Error(`Test ground needs 1–${TEST_LIMITS.total} hostiles (got ${total})`);
        if (enemies.some(e => e.count > TEST_LIMITS.perType)) throw Error(`At most ${TEST_LIMITS.perType} of one enemy type`);
    }
    const podSize = Number.isInteger(Number(t.podSize)) ? Math.min(TEST_LIMITS.podSize[1], Math.max(TEST_LIMITS.podSize[0], Number(t.podSize))) : 3;
    const r = Number(t.rounds);
    const rounds = t.rounds == null || t.rounds === '' || !Number.isFinite(r) || r <= 0 ? null : Math.min(TEST_LIMITS.rounds[1], Math.max(TEST_LIMITS.rounds[0], Math.round(r)));
    return {
        enemies, podSize, alerted: t.alerted === true, objective: t.objective === 'eliminate' ? 'eliminate' : 'map', rounds,
        timeOfDay: TEST_TIMES.includes(t.timeOfDay) ? t.timeOfDay : null,
        ...(t.arsenal === false ? { arsenal: false } : {}), ...(t.god === true ? { god: true } : {}), ...(WEATHERS[t.weather] ? { weather: t.weather } : {}), ...(STRIKES[t.strikes] && !STRIKES[t.strikes].lane ? { strikes: t.strikes } : {}), ...(Number.isInteger(t.toll) && t.toll >= 0 && t.toll <= 3 ? { toll: t.toll } : {}),
        ...(Number.isInteger(t.rubble) && t.rubble > 0 ? { rubble: Math.min(200, t.rubble) } : {})
    };
}

export const isTestActive = test => !!test && (!!test.enemies || test.alerted || test.objective !== 'map' || !!test.rounds || !!test.timeOfDay || !!test.weather || !!test.strikes || test.toll != null);

export function applyTestGround(mission, test, seed = 1) {
    if (!isTestActive(test)) return null;
    mission.meta ||= {};
    if (test.timeOfDay) mission.meta.timeOfDay = test.timeOfDay;
    if ((test.weather || test.strikes || test.toll != null) && mission.store.build) {
        const own = { ...(test.weather ? { weather: test.weather } : {}), ...(test.strikes ? { strikes: test.strikes } : {}), ...(test.toll != null ? { toll: test.toll } : {}) }, told = [...(test.weather ? [{ kind: 'weather', ...WEATHERS[test.weather] }] : []), ...(test.strikes ? [{ kind: 'strike', name: STRIKES[test.strikes].name, text: `${STRIKES[test.strikes].warn} at the end of the next round. You always see the marks one round ahead.` }] : [])].map(({ kind, name, text }) => ({ kind, name, text }));
        mission.meta.hazards = { ...(mission.meta.hazards || {}), ...own }; if (mission.map) mission.map = { ...mission.map, ...own };
        if (mission.meta.brief?.conditions) mission.meta.brief = { ...mission.meta.brief, conditions: [...told, ...mission.meta.brief.conditions.filter(c => !told.some(q => q.kind === c.kind))] };
    }
    if (test.objective === 'eliminate') mission.objective = { kind: 'eliminate', text: 'Test ground: eliminate every hostile.' };
    if (test.rounds) mission.objective = { ...(mission.objective || { kind: 'eliminate' }), turns: test.rounds };
    let enemies = null;
    if (test.enemies) {
        enemies = placeTestEnemies(mission, test, seed);

        mission.spawns = { ...mission.spawns, enemy: enemies };
    } else if (test.alerted) enemies = mission.spawns.enemy.map(e => ({ ...e, alerted: true }));
    if (enemies && test.alerted) for (const e of enemies) e.alerted = true;
    mission.meta.testGround = { ...test, hostiles: (enemies || mission.spawns.enemy).length };
    return enemies;
}

export function placeTestEnemies(mission, test, seed = 1) {
    const store = mission.store, squad = mission.spawns.player, start = squad[0];
    const rng = createRng(hashString(`test-ground:${seed}:${mission.id || mission.name || ''}`));
    const search = reachable(store, start, Infinity, AGENT_PROFILES.player);
    const near = p => Math.min(...squad.map(s => Math.hypot(s.x - p.x, s.y - p.y)));
    const blocked = c => [MAT.door, MAT.door_open, MAT.door_locked, MAT.ladder].includes(store.get(c.x, c.y, c.z + 1)) || store.get(c.x, c.y, c.z) === MAT.ladder;
    const usable = [...search.nodes.values()].filter(c => near(c) >= TEST_LIMITS.minSpawnDistance && !blocked(c) && !store.material(c.x, c.y, c.z).liquid)
        .sort((a, b) => a.z - b.z || a.y - b.y || a.x - b.x);
    if (!usable.length) throw Error('Test ground: no reachable cell far enough from the squad for hostiles');
    const nearestUsable = p => {
        let best = null, bd = Infinity;
        for (const c of usable) { const d = Math.hypot(c.x - p.x, c.y - p.y) + Math.abs(c.z - (p.z ?? c.z)); if (d < bd) { bd = d; best = c; } }
        return best;
    };

    const own = [], seen = new Set();
    for (const e of mission.spawns.enemy || []) if (!seen.has(e.group)) { seen.add(e.group); own.push(e.pos); }
    const G = mission.meta?.streetDatum ?? start.z;
    const extra = [...(mission.meta?.pockets || []).map(p => ({ x: p.x, y: p.y, z: G })),
        ...(mission.rooms || []).filter(r => r.gameplay !== false && r.cells?.length).map(r => { const c = r.cells[Math.floor(r.cells.length / 2)]; return { x: c[0], y: c[1], z: r.floorZ }; })];
    rng.shuffle(extra);
    const far = usable.slice().sort((a, b) => near(b) - near(a) || a.z - b.z || a.y - b.y || a.x - b.x).filter((_, i) => i % 7 === 0);
    const anchors = [];
    for (const p of [...own, ...extra, ...far]) {
        const c = nearestUsable(p);
        if (c && anchors.every(a => Math.hypot(a.x - c.x, a.y - c.y) + Math.abs(a.z - c.z) >= 6)) anchors.push(c);
    }

    const bands = [...new Set(test.enemies.map(e => bandOf(e.type)))], sides = bands.map(band => {
        const queues = test.enemies.filter(e => bandOf(e.type) === band).map(e => Array(e.count).fill(e.type)), units = [], own = [];
        while (queues.some(q => q.length)) for (const q of queues) if (q.length) units.push(q.shift());
        for (let i = 0; i < units.length; i += test.podSize) own.push(units.slice(i, i + test.podSize));
        return own;
    }), pods = sides.flat();
    if (sides.length > 1) {
        const cx = anchors.reduce((n, a) => n + a.x, 0) / anchors.length, cy = anchors.reduce((n, a) => n + a.y, 0) / anchors.length, turn = Math.atan2(start.y - cy, start.x - cx), used = anchors.slice(0, Math.max(pods.length, 3)).map((a, i) => ({ a, i, k: (Math.atan2(a.y - cy, a.x - cx) - turn + Math.PI * 4) % (Math.PI * 2) })).sort((p, q) => p.k - q.k || p.i - q.i);
        if (used.length >= pods.length) anchors.splice(0, anchors.length, ...used.map(q => q.a));
    }
    const taken = new Set(), key = c => `${c.x},${c.y},${c.z}`, out = [];
    pods.forEach((pod, g) => {
        const anchor = anchors[g % Math.max(1, anchors.length)];
        const order = usable.filter(c => !taken.has(key(c)))
            .map(c => ({ c, d: Math.hypot(c.x - anchor.x, c.y - anchor.y) + Math.abs(c.z - anchor.z) * 2 }))
            .sort((a, b) => a.d - b.d || a.c.z - b.c.z || a.c.y - b.c.y || a.c.x - b.c.x);
        if (order.length < pod.length) throw Error(`Test ground: the map has room for only ${out.length + order.length} hostiles`);
        pod.forEach((type, k) => {
            const shape={type};
            const c = order.map(e=>e.c).find(c=>occupiedCells(shape,c,store).every(p=>!taken.has(key(p))&&near(p)>=TEST_LIMITS.minSpawnDistance) && (!WALKERS[type]||walkerFits(store,shape,c)));
            if(!c)throw Error(`Test ground: no clear footprint for ${type}`);
            for(const p of occupiedCells(shape,c,store))taken.add(key(p));
            out.push({ type, group: g, pos: { x: c.x, y: c.y, z: c.z }, facing: facingToward(start.x - c.x, start.y - c.y), alerted: !!test.alerted });
        });
    });
    return out;
}
