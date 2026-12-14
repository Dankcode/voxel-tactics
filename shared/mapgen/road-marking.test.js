import test from 'node:test';
import assert from 'node:assert/strict';
import { planMarkings, MARKING_FORMULA, classifyRoadCells } from '../world/RoadMarkingFormula.js';
import { generateOperation } from './Generator.js';
import { PLOT_IDS } from './PlotCatalogue.js';
import { planRoadPaint } from '../../client/src/render/RoadMarkings.js';
import { MAT } from '../voxel/Materials.js';

const grid = (W, D, cells) => (x, y) => (x >= 0 && y >= 0 && x < W && y < D && cells(x, y) ? 1 : -1);

test('carriageway width decides the markings: alleys none, two-lane dashed, wide double line with edges, wider lanes', () => {
    for (const [w, expect] of [[3, 'none'], [5, 'dashed'], [8, 'double'], [12, 'lanes']]) {
        const plan = planMarkings(40, 20, grid(40, 20, (x, y) => y >= 4 && y < 4 + w));
        const yellow = plan.lines.filter(l => l.color === 'yellow'), edges = plan.lines.filter(l => l.kind === 'edge');
        const lanes = plan.centre.filter(l => l.kind === 'lane'), centre = plan.centre.filter(l => l.kind === 'centre');
        if (expect === 'none') assert.equal(plan.centre.length + plan.lines.length, 0, 'alleys stay unpainted');
        if (expect === 'dashed') { assert.ok(centre.length > 5 && !yellow.length && !edges.length); for (const d of centre) assert.ok(Math.abs((d.y0 + d.y1) / 2 - (4 + w / 2)) < 1e-9); }
        if (expect === 'double') { assert.ok(yellow.length >= 2 && edges.length >= 2 && !lanes.length); }
        if (expect === 'lanes') { assert.ok(yellow.length >= 2 && edges.length >= 2 && lanes.length > 5); }
    }
});

test('dashes are anchored to world coordinates and lines are merged into strips', () => {
    const plan = planMarkings(60, 12, grid(60, 12, (x, y) => y >= 3 && y < 8));
    for (const d of plan.centre) {
        const k = Math.floor(d.x0 / MARKING_FORMULA.period + 1e-9);
        assert.ok(d.x0 >= k * MARKING_FORMULA.period - 1e-9 && d.x1 <= k * MARKING_FORMULA.period + MARKING_FORMULA.dash + 1e-9, 'every dash sits inside its world-anchored period');
    }
    const wide = planMarkings(60, 16, grid(60, 16, (x, y) => y >= 3 && y < 11));
    assert.ok(wide.lines.every(l => l.x1 - l.x0 <= MARKING_FORMULA.mergeMax + 1e-9));
    assert.ok(wide.lines.length <= 4 * Math.ceil(60 / MARKING_FORMULA.mergeMax), 'solid lines merge into a few strips');
});

test('a four-way crossing gets four zebras and four stop lines and a clean junction box', () => {
    const W = 50, D = 50, road = grid(W, D, (x, y) => (y >= 22 && y < 28) || (x >= 22 && x < 28));
    const plan = planMarkings(W, D, road);
    const inBox = r => r.x0 >= 22 && r.x1 <= 28 && r.y0 >= 22 && r.y1 <= 28;
    assert.equal([...plan.centre, ...plan.lines, ...plan.bars, ...plan.stops].filter(inBox).length, 0);
    const mouths = new Set(plan.bars.map(b => b.axis === 'x' ? `x${Math.floor(b.x0)}` : `y${Math.floor(b.y0)}`));
    assert.deepEqual([...mouths].sort(), ['x21', 'x28', 'y21', 'y28']);
    assert.equal(plan.stops.length, 4);
});

test('every generated map family with real carriageways gets road paint from the one formula', () => {
    for (const plot of PLOT_IDS) {
        const { mission } = generateOperation({ plot, seed: 1 });
        const paint = planRoadPaint(mission.store, undefined, { streetDatum: mission.meta.streetDatum, parkingLots: mission.meta.backdrop?.parkingLots || [] });
        const total = paint.dashes.length + paint.lines.length + paint.bars.length;
        const st = mission.store, roadZ = (x, y) => { if (x < 0 || y < 0 || x >= st.width || y >= st.depth) return -1; const z = st.topSolid(x, y); return z >= 0 && st.get(x, y, z) === MAT.asphalt ? z : -1; };
        const { kind, v, h } = classifyRoadCells(st.width, st.depth, roadZ);
        let carriage = 0; for (let i = 0; i < kind.length; i++) { const w = kind[i] === 1 ? v[i * 2 + 1] - v[i * 2] + 1 : kind[i] === 2 ? h[i * 2 + 1] - h[i * 2] + 1 : 0; if (w > MARKING_FORMULA.alleyMax) carriage++; }
        if (mission.meta.lab) {
            assert.ok(mission.visual.decor.some(d => d.kind === 'lab_parking_bay'));
            assert.ok(mission.visual.decor.some(d => d.kind === 'lab_crossing'));
            continue;
        }
        if (mission.meta.interiorOnly || carriage < 40) continue;
        assert.ok(total > 0, `${plot} has road paint`);
    }
});
