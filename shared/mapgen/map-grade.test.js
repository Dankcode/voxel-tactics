import test from 'node:test';
import assert from 'node:assert/strict';
import { generateOperation } from './Generator.js';
import { PLOT_IDS } from './PlotCatalogue.js';
import { gradeMap, GRADE_CRITERIA, GRADE_PASS, GRADE_MAX } from './MapGrade.js';
import { buildingBudget } from './ExteriorSolver.js';

test('the map grade is ten pass/fail criteria with eight to pass', () => {
    assert.equal(GRADE_MAX, 10);
    assert.equal(GRADE_PASS, 8);
    assert.equal(GRADE_CRITERIA.length, 10);
    assert.equal(new Set(GRADE_CRITERIA.map(c => c.id)).size, 10);
});

test('favoured and city maps grade 8 or better', () => {
    for (const plot of ['sewer_works', 'tunnel_pass', 'highway_viaduct', 'downtown']) {
        const { layout, mission } = generateOperation({ plot, seed: 1 });
        const g = gradeMap(mission, { layout, family: plot });
        assert.ok(g.pass, `${plot} ${g.score}/10 misses ${g.items.filter(i => !i.ok).map(i => i.id).join(',')}`);
    }
});

test('a generated map keeps its building parcels within the plot budget and drops the same-y families', () => {
    for (const gone of ['retail_strip', 'embassy', 'construction_zone', 'rail_yard', 'campus']) assert.ok(!PLOT_IDS.includes(gone), gone);
    for (const plot of ['highway_viaduct', 'downtown']) {
        const { layout } = generateOperation({ plot, seed: 2, compile: false });
        const mains = layout.buildings.filter(b => !b.wingOf && !b.wing);
        assert.ok(mains.length <= buildingBudget(plot), `${plot} ${mains.length} buildings`);
    }
});
