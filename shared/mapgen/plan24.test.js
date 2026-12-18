import test from 'node:test';
import assert from 'node:assert/strict';
import { shapeLayout, LOW_WALL_SWAP, PARCEL_VARIANTS } from './ParcelTemplates.js';
import { storyWall, POCKET_STORIES, storyPiece } from './ExteriorSolver.js';
import { BAY_PIECES } from './LotCatalogue.js';
import { planMetroTrack, carriageCells, CAR_LEN, TRACK_W, CAR_DOORS } from './MetroTrack.js';
import { createPlot } from './PlotCatalogue.js';

test('parcel layouts are mirrored left to right and keep plazas free of brick walls', () => {
    for (const [kind, variants] of Object.entries(PARCEL_VARIANTS)) for (const layout of variants) {
        const shaped = shapeLayout(kind, layout), cells = new Map();
        for (const it of shaped) if (Array.isArray(it)) cells.set(`${it[0]},${it[1]}`, it[2]);
        const vehicleCells = new Set(shaped.filter(it => !Array.isArray(it) && it?.vehicle).flatMap(it => [0, 1, 2, 3].map(k => `${k},${it.v}`)));
        for (const [k, base] of cells) {
            const [u, v] = k.split(',').map(Number), mk = `${3 - u},${v}`;
            if (vehicleCells.has(mk)) continue;
            assert.equal(cells.get(mk), base, `${kind}: ${base} at ${k} has its mirror`);
        }
        if (LOW_WALL_SWAP[kind]) assert.ok(![...cells.values()].includes('low_wall'), `${kind} swaps its brick walls for ${LOW_WALL_SWAP[kind]}`);
    }
});

test('free-standing brick walls become a piece that belongs to the ground they stand on, with the same footprint and cover', () => {
    const wall = { base: 'low_wall', piece: 'low_wall_n', x: 4, y: 4, cells: BAY_PIECES.low_wall_n.cells.map(([x, y, st]) => [4 + x, 4 + y, st]) };
    const street = storyWall(wall, 'sidewalk', 0), yard = storyWall(wall, 'concrete', 0), field = storyWall(wall, 'sand', 0);
    assert.equal(street.base, 'planter');
    assert.equal(storyWall(wall, 'concrete', 0, 'plaza'), null, 'no barriers inside a plaza');
    assert.equal(yard.base, 'jersey');
    assert.equal(field.base, 'drystone');
    assert.equal(storyWall(wall, 'lawn', 0).base, 'drystone', 'garden walls on grass are coped stone');
    for (const s of [street, field]) {
        assert.deepEqual(s.cells.map(([x, y]) => [x, y]), wall.cells.map(([x, y]) => [x, y]));
        assert.equal(BAY_PIECES[s.piece].cover, 'half');
    }
});

test('every cover pocket is a named story set whose pieces exist in all facings', () => {
    for (const [cls, sets] of Object.entries(POCKET_STORIES)) for (const set of sets) {
        assert.ok(set.story, `${cls} set has a story`);
        for (const f of ['n', 's', 'e', 'w']) {
            assert.ok(storyPiece(set.centre, f), `${set.story}: ${set.centre} ${f}`);
            assert.ok(storyPiece(set.side, f), `${set.story}: ${set.side} ${f}`);
        }
    }
});

test('the metro station is smaller, mirrored, and its tracks run edge to edge into the tunnels', () => {
    const plot = createPlot('metro_line', 3), metro = planMetroTrack(plot);
    assert.ok(plot.W * plot.D <= 40 * 48, 'station footprint shrank from 56x48');
    assert.equal(metro.x0, 0);
    assert.equal(metro.x1, plot.W - 1);
    assert.equal(metro.trackW, TRACK_W);
    assert.equal(plot.D - 1 - metro.trackNorthY0, metro.trackSouthY0 + TRACK_W - 1);
});

test('a carriage is a walk-in shell: level floor, doors on both sides, two clear rows inside, roof above head height', () => {
    const cells = carriageCells(0, 0, 4), at = new Map(cells.map(([x, y, z, k]) => [`${x},${y},${z}`, k]));
    for (let i = 1; i < CAR_LEN - 1; i++) for (const j of [1, 2]) {
        assert.equal(at.get(`${i},${j},4`), 'tile_dark', 'floor level with the platform');
        assert.ok(!at.has(`${i},${j},5`) && !at.has(`${i},${j},6`), 'two cells of headroom inside');
        assert.equal(at.get(`${i},${j},7`), 'car_cabin');
    }
    for (const i of CAR_DOORS) for (const j of [0, TRACK_W - 1]) assert.ok(!at.has(`${i},${j},5`) && !at.has(`${i},${j},6`), 'door opening');
    for (const i of [4, 5, 8, 9]) for (const j of [0, TRACK_W - 1]) {
        assert.equal(at.get(`${i},${j},5`), 'bench', 'seat bay is low cover');
        assert.equal(at.get(`${i},${j},6`), 'glass', 'window above the seats');
    }
});

test('story sets never use clutter or outdoor boxes, which the map rules ban from layout cover', async () => {
    const { CLUTTER_BASES } = await import('./LotCatalogue.js');
    const banned = new Set([...CLUTTER_BASES, 'dumpster', 'bins', 'rubble', 'sandbags']);
    for (const sets of Object.values(POCKET_STORIES)) for (const set of sets) for (const base of [set.centre, set.side]) assert.ok(!banned.has(base), `${set.story} uses ${base}`);
    for (const base of Object.values(LOW_WALL_SWAP)) assert.ok(!banned.has(base));
});
