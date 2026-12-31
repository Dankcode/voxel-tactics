import test from 'node:test';
import assert from 'node:assert/strict';
import { offRoads, waysOf } from './Fences.js';
import { makeSite } from './SiteRecipes.js';
import { makeWorld } from './Worlds.js';

const map = (walls, more = {}) => ({ width: 40, depth: 40, surface: 'lawn', roads: [{ id: 'r1', path: [[-4, 20], [44, 20]], width: 5, walk: 1.5 }], ground: [], steps: [], props: [], buildings: [{ id: 's', structure: true, h: 0.12, levels: [{ height: 3 }], blocks: [], walls }], ...more });
const wall = (path, openings = []) => ({ id: 'w1', path, level: 0, height: 2, material: 'boards', openings });
const crossing = m => { const ways = waysOf(m); let n = 0; for (const b of m.buildings) if (b.structure) for (const w of b.walls || []) if (!(w.level > 0)) for (let i = 1; i < w.path.length; i++) { const [a, e] = [w.path[i - 1], w.path[i]], L = Math.hypot(e[0] - a[0], e[1] - a[1]); for (let s = 0.4; s < L - 0.4; s += 0.4) { const x = (b.x || 0) + a[0] + (e[0] - a[0]) * s / L, y = (b.y || 0) + a[1] + (e[1] - a[1]) * s / L; if (!b.rot && ['road', 'walk'].includes(ways.on(x, y, b.h ?? 0.12))) n++; } } return n; };

test('a fence across a road is split and keeps its gate', () => {
    const m = map([wall([[10, 2], [10, 38]], [{ kind: 'arch', at: 5 / 36, w: 1.8 }])]); offRoads(m); const [a, b] = m.buildings[0].walls;
    assert.equal(m.buildings[0].walls.length, 2); assert.ok(a.path.at(-1)[1] < 16.05 && b.path[0][1] > 23.95); assert.equal(a.openings.length, 1); assert.ok(Math.abs(a.path[0][1] + a.openings[0].at * (a.path.at(-1)[1] - a.path[0][1]) - 7) < 0.05); assert.equal(b.openings.length, 0);
});
test('a fence along the pavement moves behind it', () => {
    const m = map([wall([[5, 16.6], [35, 16.6]])]); offRoads(m); assert.equal(m.buildings[0].walls.length, 1); assert.ok(m.buildings[0].walls[0].path.every(p => p[1] < 16)); assert.equal(crossing(m), 0);
});
test('a fence away from every road stays as it is, a hedge on the pavement moves or goes', () => {
    const m = map([wall([[5, 8], [35, 8]])], { props: [{ id: 'p1', kind: 'hedge', x: 12, y: 16.4 }, { id: 'p2', kind: 'hedge', x: 12, y: 20 }, { id: 'p3', kind: 'sedan', x: 20, y: 20 }] }); offRoads(m);
    assert.deepEqual(m.buildings[0].walls[0].path, [[5, 8], [35, 8]]); assert.deepEqual(m.props.map(p => p.id), ['p1', 'p3']); assert.ok(m.props[0].y < 15.7);
});
test('generated maps keep fences off roads and pavements', () => { for (const m of [makeWorld('plague-carnival', 1), makeWorld('the-reaching', 1), makeSite('harbor', 1), makeSite('abbey', 2)]) assert.equal(crossing(m), 0, m.id); });
