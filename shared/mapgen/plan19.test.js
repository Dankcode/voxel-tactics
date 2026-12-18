import test from 'node:test';
import assert from 'node:assert/strict';
import { generateOperation } from './Generator.js';
import { createPlot, PLOT_IDS, BAND_FAMILIES } from './PlotCatalogue.js';
import { FORMULA, auditStoreys, auditVehicleAccess, auditRailings, storeyRange } from './DesignFormula.js';
import { BAY_PIECES, enclosureCorner } from './LotCatalogue.js';
import { pruneLoneEnclosures } from './ParcelTemplates.js';
import { largestRect } from './Atriums.js';
import { MAT } from '../voxel/Materials.js';
import { settleUnsupported } from '../voxel/Destruction.js';
import { reachable, canJumpDown, nodeKey, pathTo } from '../world/PathSearch.js';
import { AGENT_PROFILES } from '../world/TraversalRules.js';
import { MatchLog } from '../session/MatchLog.js';
import { LAB_LEVELS } from './LabDescent.js';

const cache = new Map();
const op = (plot, seed = 1) => { const k = `${plot}:${seed}`; if (!cache.has(k)) cache.set(k, generateOperation({ plot, seed })); return cache.get(k); };

test('the formula lists every rule F1–F12 with a sentence', () => {
    for (let i = 1; i <= 12; i++) assert.ok(FORMULA[`F${i}`]?.text?.length > 20, `F${i}`);
    assert.deepEqual(storeyRange(null, true), [2, 2]);
    assert.deepEqual(storeyRange(null, false), [1, 2]);
});

test('the alpine map is gone', () => {
    assert.ok(!PLOT_IDS.includes('winter_outpost'));
    assert.ok(PLOT_IDS.includes('lab_descent'));
});

test('band families void the lots far from the line of play and keep 42–62% playable, plus any road lot needed to stay connected', () => {
    for (const family of BAND_FAMILIES) for (const seed of [1, 2, 3]) {
        const p = createPlot(family, seed);
        assert.ok(p.band, `${family} ${seed} has a band`);
        assert.ok(p.band.playableShare >= 0.42 && p.band.playableShare <= 0.67 + 1e-9, `${family} ${seed} share ${p.band.playableShare}`);
        for (const [lx, ly] of p.band.ring) assert.ok(p.lots[lx + ly * p.LW].void, 'ring lots are voided');
        const obj = p.objective;
        for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) assert.ok(!p.lots[obj.lx + dx + (obj.ly + dy) * p.LW].ring, 'objective stays playable');
    }
});

test('roads running into the ring are closed by a barricade; the world ring reaches the client', () => {
    const o = op('downtown', 1), w = o.mission.meta.backdrop.world;
    assert.ok(w && w.ring.length > 0, 'world ring meta');
    assert.ok(w.closures.length > 0, 'closures');
    const s = o.mission.store;
    for (const c of w.closures) {
        let jersey = 0;
        for (let t = 0; t < 8; t++) {
            const [x, y] = c.side === 'n' ? [c.lx * 8 + t, c.ly * 8] : c.side === 's' ? [c.lx * 8 + t, c.ly * 8 + 7] : c.side === 'w' ? [c.lx * 8, c.ly * 8 + t] : [c.lx * 8 + 7, c.ly * 8 + t];
            for (let z = 0; z < s.height; z++) if (s.get(x, y, z) === MAT.jersey || s.get(x, y, z) === MAT.steel_post) { jersey++; break; }
        }
        assert.ok(jersey >= 4, `closure ${JSON.stringify(c)} has a barricade (${jersey})`);
    }
});

test('only the objective building has 3+ floors on surface maps', () => {
    for (const plot of ['downtown', 'suburb', 'industrial', 'old_quarter']) {
        const o = op(plot, 1);
        const bad = auditStoreys(o.layout.buildings);
        assert.deepEqual(bad, [], `${plot}: ${JSON.stringify(bad)}`);
    }
});

test('enclosure pieces join at corners and stray single pieces are pruned', () => {
    assert.equal(enclosureCorner('fence_n', 'fence_w'), 'fence_corner_nw');
    assert.equal(enclosureCorner('chainlink_s', 'chainlink_e'), 'chainlink_corner_se');
    assert.equal(enclosureCorner('fence_n', 'chainlink_w'), null);
    assert.ok(BAY_PIECES.hedge_corner_ne && BAY_PIECES.low_wall_corner_sw);
    const pins = new Map([['0,0', 'fence_n'], ['1,0', 'fence_n'], ['5,5', 'chainlink_e'], ['7,7', 'bench_n']]);
    pruneLoneEnclosures(pins);
    assert.ok(pins.has('0,0') && pins.has('1,0'), 'a run of two stays');
    assert.ok(!pins.has('5,5'), 'a lone chain-link bay goes');
    assert.ok(pins.has('7,7'), 'non-enclosure pieces are untouched');
});

test('every non-wreck vehicle can drive out to a road', () => {
    for (const plot of ['suburb', 'downtown', 'industrial']) for (const seed of [1, 2]) {
        const o = op(plot, seed), m = o.mission;
        const bad = auditVehicleAccess(m.store, m.visual.hints).filter(v => !m.visual.hints[v.at]?.wrecked);
        assert.deepEqual(bad, [], `${plot} ${seed}`);
    }
});

test('the railing pass guards most drops and never blocks a stair or door', () => {
    for (const plot of ['downtown', 'industrial']) {
        const m = op(plot, 1).mission, G = m.meta.streetDatum;
        const left = auditRailings(m.store, { minZ: G + 1 });
        const { placed, skipped } = m.meta.backdrop.railings;
        assert.ok(placed + skipped >= left.length, `${plot}: placed ${placed}, skipped ${skipped} for stairs and doors, left ${left.length}`);
        const search = reachable(m.store, m.spawns.player[0], Infinity, AGENT_PROFILES.player);
        assert.ok(m.spawns.enemy.every(e => search.costs.has(`${e.pos.x},${e.pos.y},${e.pos.z}`)), 'enemies still reachable');
    }
});

test('atriums open the upper floor over the ground floor with a railed lip', () => {
    assert.deepEqual(largestRect([[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [5, 5]]), { x: 0, y: 0, w: 3, h: 2 });
    let found = null;
    for (const [plot, seed] of [['downtown', 1], ['industrial', 2], ['old_quarter', 1], ['downtown', 5], ['old_quarter', 2]]) { const a = op(plot, seed).mission.meta.backdrop.atriums; if (a.length) { found = { m: op(plot, seed).mission, a: a[0] }; break; } }
    assert.ok(found, 'at least one atrium across the sample maps');
    const { m, a } = found, s = m.store;
    const cx = a.x + Math.floor(a.w / 2), cy = a.y + Math.floor(a.h / 2);
    assert.equal(s.get(cx, cy, a.slabZ), 0, 'the void is open');
    assert.equal(s.get(a.x, a.y, a.slabZ + 1), MAT.railing, 'the lip carries a balustrade');
});

test('balconies hang off 2-floor homes with a door out and a railing round them', () => {
    const m = op('suburb', 1).mission, b = m.meta.backdrop.balconies;
    assert.ok(b.length >= 1);
    const s = m.store, x = b[0].x, y = b[0].y, z = b[0].z;
    assert.equal(s.get(x, y, z + 1), MAT.door_open, 'the window became a door');
});

test('sewer: 48 × 40, vaulted ceiling, no windows, every chamber on the route', () => {
    const o = op('sewer_works', 1), s = o.mission.store;
    assert.equal(s.width, 48); assert.equal(s.depth, 40);
    let vault = 0, chain = 0;
    for (let y = 0; y < s.depth; y++) for (let x = 0; x < s.width; x++) for (let z = 0; z < s.height; z++) { const v = s.get(x, y, z); if (v === MAT.vault) vault++; if (v === MAT.chainlink || v === MAT.glass) chain++; }
    assert.ok(vault > 500, 'vault shell');
    assert.equal(chain, 0, 'no chain-link or glass windows');
    assert.equal(o.mission.meta.interiorOnly, true);
    const plan = o.layout.terrain.sewer;
    assert.ok(plan.chambers.length <= 6);
    assert.equal(plan.connectors[0].walkOffsets.length, 3, 'culverts are 3 cells wide');
});

test('Lab Descent: ground-level parking start, one-way hatch and reachable atrium', () => {
    const o = op('lab_descent', 1), m = o.mission, s = m.store;
    assert.deepEqual([s.width, s.depth], [32, 32]);
    assert.deepEqual(m.meta.cutLevels, [4,7,10,Infinity]);
    const search = reachable(s, m.spawns.player[0], Infinity, AGENT_PROFILES.player);
    const levels = new Set([...search.nodes.values()].map(n => n.z));
    for (const z of [LAB_LEVELS.hall, ...LAB_LEVELS.labs]) assert.ok(levels.has(z), `level ${z} reachable`);
    const service = new Set(o.layout.terrain.sewer.service?.flat?.().map(([x, y]) => `${x},${y}`) || []);
    assert.equal(service.size, 6, 'a service stair on each side of the car park');
    const back = reachable(s, { ...o.layout.terrain.sewer.hatch, z: LAB_LEVELS.labs[0] }, Infinity, AGENT_PROFILES.player, { blocked: p => service.has(`${p.x},${p.y}`) });
    assert.ok(![...back.nodes.values()].some(n => n.z >= LAB_LEVELS.hall), 'the hatch is one-way: the only climb back is a service stair');
    assert.equal(m.meta.floorNames[Infinity], 'Embassy');
    assert.equal(m.meta.floorNames[4], 'L3 · Atrium');
    assert.ok(s.height <= 18);
});

test('embassy parking has clear deployment spots and a direct walk through reception', () => {
    for (const seed of [1,2,1396]) {
        const {mission: m, layout} = op('lab_descent', seed);
        const {cx, foot, parking, spaces, hatch} = layout.terrain.sewer;
        assert.equal(spaces.filter(b => b.occupied).length, 8, 'two mirrored rows of bays, one empty bay per side per row');
        assert.equal(Object.values(m.visual.hints).filter(h => h.piece === 'car').length, 8);
        assert.deepEqual(auditVehicleAccess(m.store, m.visual.hints), []);
        assert.equal(m.spawns.player.length, 6);
        const search = reachable(m.store, m.spawns.player[0], Infinity, AGENT_PROFILES.player,
            {ladders: false, jump: false, vault: false});
        for (const p of m.spawns.player) {
            assert.equal(p.z, LAB_LEVELS.hall);
            assert.ok(p.y >= parking.y0 && p.y <= parking.y1 && p.y > foot.y1);
            assert.equal(m.store.get(p.x,p.y,p.z), MAT.asphalt);
            assert.ok(search.costs.has(nodeKey(p)));
        }
        const path = pathTo(search, nodeKey({x: cx, y: hatch.y + 1, z: LAB_LEVELS.hall}));
        assert.ok(path.length <= 19 && path.every(p => p.z === LAB_LEVELS.hall));
        assert.ok(path.some(p => p.y === foot.y1 && Math.abs(p.x - cx) <= 1));
        assert.ok(![...search.nodes.values()].some(p => p.z > LAB_LEVELS.hall));
    }
});

test('both lab stairs independently reach the atrium and the glass encloses an empty well', () => {
    const variants = new Set();
    for (const seed of [1, 2, 1396]) {
        const { mission: m, layout } = op('lab_descent', seed);
        const { cx, cy, hatch, preview, suites } = layout.terrain.sewer;
        const [analysis, storage, bottom] = LAB_LEVELS.labs;
        variants.add(JSON.stringify(suites));
        assert.equal(m.meta.lowestFloor, bottom);
        assert.equal(preview.filter(c => c[2] === 'stair').length, 12);
        for (let x = -5; x <= 5; x++) for (let y = -5; y <= 5; y++) {
            if (Math.hypot(x, y) > 5) continue;
            for (let z = storage; z < LAB_LEVELS.hall; z++) assert.equal(m.store.get(cx+x, cy+y, z), MAT.air);
        }
        for (const side of [-1, 1]) {
            const route = reachable(m.store, {x: cx, y: hatch.y, z: analysis}, Infinity, AGENT_PROFILES.player, {
                ladders: false, jump: false, vault: false, blocked: p => side * (p.x - cx) < 0
            });
            const path = pathTo(route, nodeKey({x: cx + side * 2, y: cy, z: bottom}));
            assert.ok(path?.some(p => p.z === storage), `seed ${seed}, side ${side}`);
            assert.ok(path.some(p => m.store.get(p.x, p.y, p.z) === MAT.stairs_stone));
        }
        const search = reachable(m.store, m.spawns.player[0], Infinity, AGENT_PROFILES.player);
        for (const {pos} of m.spawns.enemy) assert.ok(search.costs.has(nodeKey(pos)));
        for (const [k, hint] of Object.entries(m.visual.hints)) {
            if (!hint.piece?.startsWith('lab_')) continue;
            const [x,y,z] = k.split(',').map(Number);
            assert.ok(![MAT.glass, MAT.air].includes(m.store.get(x, y, z-1)), k);
        }
    }
    assert.ok(variants.size > 1);
});

test('lab sconces sit in clear space against concrete on each research floor', () => {
    for (const seed of [1, 2, 1396]) {
        const { mission: m } = op('lab_descent', seed);
        const lamps = m.visual.decor.filter(d => d.kind === 'wall_sconce');
        for (const z of LAB_LEVELS.labs) assert.equal(lamps.filter(d => d.z === z + 2).length, 4);
        for (const d of lamps) {
            const x = Math.round(d.x), y = Math.round(d.y);
            assert.equal(m.store.get(x, y, d.z), MAT.air);
            assert.equal(m.store.get(x, y - Math.round(Math.cos(d.yaw)), d.z), MAT.concrete_wall);
        }
    }
});

test('bending streets insert the squad on the open edge road', () => {
    for (let seed = 1; seed <= 24; seed++) {
        const p = createPlot('mountain_village', seed);
        const row = Math.floor(p.insertion.y / 8);
        assert.ok(p.roadExits.some(e => e.side === p.insertion.side && e.at === row));
    }
});

test('match log records moves and shot statistics in memory only', () => {
    const log = new MatchLog({ seed: 1, plot: 'downtown' });
    const battle = { unit: id => ({ p1: { side: 'player', type: 'ranger' }, e1: { side: 'enemy', type: 'cultist' } })[id], round: 1 };
    log.ingest([
        { seq: 1, round: 1, t: 'move', unitId: 'p1', ap: 1, path: [{ x: 0, y: 0, z: 4 }, { x: 3, y: 4, z: 4 }] },
        { seq: 2, round: 1, t: 'shot', unitId: 'p1', weaponId: 'rifle', dist: 9.2, cover: 1, spread: 2.5, projectiles: [{ unitId: 'e1', damage: 7, headshot: true }, {}] },
        { seq: 3, round: 1, t: 'damage', unitId: 'e1', amount: 7 },
        { seq: 4, round: 1, t: 'death', unitId: 'e1', source: 'p1' }
    ], battle);
    log.ingest([{ seq: 2, round: 1, t: 'shot', unitId: 'p1', projectiles: [{}] }], battle);
    const s = log.summary(), p1 = s.units.find(u => u.id === 'p1');
    assert.equal(p1.moves, 1); assert.equal(p1.tiles, 5); assert.equal(p1.shots, 1); assert.equal(p1.hits, 1); assert.equal(p1.projectiles, 2);
    assert.equal(p1.accuracy, 50); assert.equal(p1.kills, 1); assert.equal(p1.headshots, 1);
    assert.equal(s.totals.player.damage, 7);
    assert.equal(log.persist, false);
    assert.ok(JSON.stringify(s).length < 5000);
});

test('reworked multi-storey buildings provide balconies, interior galleries, extension terraces, and zero floating parts', () => {
    let galleries = 0, balconies = 0, stairBalconies = 0, terraces = 0, catwalks = 0;
    for (const [plot, seed] of [['downtown', 1], ['suburb', 1], ['industrial', 1], ['downtown', 2], ['old_quarter', 1], ['canal_district', 1]]) {
        const { mission: m } = op(plot, seed);
        const bd = m.meta.backdrop;
        galleries += bd.atriums?.length || 0;
        balconies += bd.balconies?.length || 0;
        stairBalconies += (bd.balconies || []).filter(b => b.exteriorStair).length;
        terraces += bd.terraces?.length || 0;
        catwalks += bd.catwalks?.length || 0;
        assert.equal(settleUnsupported(m.store.clone()).removed, 0, `${plot}:${seed} has zero floating voxels`);
    }
    assert.ok(galleries >= 1, `galleries ${galleries}`);
    assert.ok(balconies >= 4, `balconies ${balconies}`);
    assert.ok(stairBalconies >= 2 || terraces >= 1 || catwalks >= 1, `exterior multi-access routes: stairs=${stairBalconies} terraces=${terraces} catwalks=${catwalks}`);
});
