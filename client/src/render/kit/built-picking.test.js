import test from 'node:test';
import assert from 'node:assert/strict';
import { pickReachableAlongRay, pickVisibleTile } from '../TilePicking.js';
import { unitCutLevel } from '../FloorCutaway.js';
import { BuildBuildingView } from '../../build/BuildBuildingView.js';
import { makeWorld } from '../../../../shared/build/Worlds.js';
import { missionFromMap } from '../../../../shared/build/Mission.js';
import { reachable } from '../../../../shared/world/PathSearch.js';
import { castRay } from '../../../../shared/voxel/Raycast.js';
import { AIR, MAT } from '../../../../shared/voxel/Materials.js';

const key = s => `${s.x},${s.y},${s.z}`, floorOf = (store, n) => store.parts[store.surfaces(n.x, n.y).find(s => s.z === n.z).part].kind;

function clicks(id, seed) {
    const m = missionFromMap(makeWorld(id, seed)), store = m.store, all = reachable(store, m.spawns.player[0], Infinity), nodes = [...all.nodes.values()], view = new BuildBuildingView(m), count = { stair: [0, 0], floor: [0, 0] };
    view.store = store;
    const groups = Map.groupBy ? Map.groupBy(nodes, n => { const b = view.buildingAt(n.x, n.y); return b ? `${b.id}:${view.levelAt(b, n.z)}` : ''; }) : new Map([['', nodes]]);
    for (const [name, list] of groups) {
        const u = list.find(n => floorOf(store, n) !== 'stair') || list[0];
        view.update(name ? { unit: u, units: [u], cutZ: unitCutLevel(m, u) ?? Infinity, zoomFloor: 1 } : { unit: null, units: [], zoomFloor: 0 });
        const shown = new Map(nodes.filter(n => !view.hiddenAt(n.x, n.y, n.z)).map(n => [key(n), 1])), solid = (s, x, y, z) => { const i = s.get(x, y, z); return i !== AIR && i !== MAT.glass && !view.pickHiddenAt(x, y, z); };
        for (const n of list) if (shown.has(key(n))) for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
            const h = store.heightAt(n.x + 0.5, n.y + 0.5, n.z), at = k => ({ x: n.x + 0.5 + sx * 0.5 * k, y: n.y + 0.5 + sy * 0.5 * k, h: h + 0.7071 * k });
            if (castRay(store, at(27), at(0.12), { skipStart: false, blocks: solid }).hit) continue;
            const hit = pickVisibleTile(store, at(27), at(-6), { buildingView: view, origin: u, reachable: all.costs }), cell = hit?.cell && shown.has(key(hit.cell)) ? hit.cell : pickReachableAlongRay(store, at(27), at(-6), shown, { buildingView: view })?.cell;
            const c = count[floorOf(store, n) === 'stair' ? 'stair' : 'floor']; c[0]++; if (!cell || key(cell) !== key(n)) c[1]++;
        }
    }
    return count;
}

test('a click on a square, a stair or an upper floor picks that very square', () => {
    let stairs = 0;
    for (const [id, seed] of [['vine-republic', 3], ['motor-lodge', 2], ['departure-hall', 1], ['old-machine', 4]]) {
        const { stair, floor } = clicks(id, seed); stairs += stair[0];
        assert.ok(stair[1] <= stair[0] * 0.03, `${id}: ${stair[1]} of ${stair[0]} stair squares`);
        assert.ok(floor[0] > 1500 && floor[1] <= floor[0] * 0.004, `${id}: ${floor[1]} of ${floor[0]} floor squares`);
    }
    assert.ok(stairs > 100);
});

test('with the ground floor open, the storey above is out of sight for squares and soldiers', () => {
    const m = missionFromMap(makeWorld('vine-republic', 3)), view = new BuildBuildingView(m), b = view.buildings.find(q => q.storeys > 1), at = l => b.floors[l] - 1, [X, Y] = Array.from({ length: 200 }, (_, i) => [b.x0 + 2 + i % 14, b.y0 + 2 + Math.floor(i / 14)]).find(([x, y]) => [0, 1].every(l => m.store.surfaces(x, y).some(s => Math.abs(s.z - at(l)) < 0.1))), spot = m.store.surfaces(X, Y).map(s => s.z);
    assert.ok(spot.length > 1 && view.exact); view.store = m.store;
    const show = l => view.update({ unit: { x: X, y: Y, z: at(l) }, units: [], cutZ: unitCutLevel(m, { x: X, y: Y, z: at(l) }), zoomFloor: 1 });
    show(0); assert.equal(view.hiddenAt(X, Y, at(0)), false); assert.equal(view.hiddenAt(X, Y, at(1)), true);
    show(1); assert.equal(view.hiddenAt(X, Y, at(0)), false); assert.equal(view.hiddenAt(X, Y, at(1)), false);
});
