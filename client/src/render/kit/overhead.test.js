import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSite } from '../../../../shared/build/SiteRecipes.js';
import { missionFromMap } from '../../../../shared/build/Mission.js';
import { BuildBuildingView } from '../../build/BuildBuildingView.js';

const mission = missionFromMap(makeSite('highway_overpass', 1), { seed: 1 }), store = mission.store, bridge = [...store.overhead].sort((a, b) => b.cells.size - a.cells.size)[0];
const spot = () => { for (const [k, c] of bridge.cells) { if (!c.core) continue; const [x, y] = k.split(',').map(Number), all = store.surfaces(x, y), low = all.find(s => s.z + 1 < c.low - 2.2), top = all.find(s => s.z + 1 > c.low); if (low && top) return { x, y, low: low.z, top: top.z }; } throw Error('nowhere under the bridge'); };

test('a bridge is one object: slab, rails and what stands on it go together', () => {
    const box = [...bridge.cells.keys()].map(k => k.split(',').map(Number)), on = store.parts.filter(p => p.kind !== 'ground' && Math.min(...p.solids.map(s => s.z0)) > bridge.low - 0.01 && (!p.building || p.building === bridge.building) && box.some(([x, y]) => { const b = store.boxOf(p); return x >= Math.floor(b[0]) && x <= b[2] && y >= Math.floor(b[1]) && y <= b[3]; }));
    assert.ok(on.length > 12); for (const p of on) assert.equal(store.overheadOf(p), bridge, p.ref);
    assert.ok(store.parts.some(p => p.kind === 'post' && !store.overheadOf(p)), 'the pillars stay');
});
test('the bridge goes for whoever is under it and stays for whoever is on it', () => {
    const view = new BuildBuildingView(mission), { x, y, low, top } = spot(), under = { x, y, z: low }, above = { x, y, z: top };
    assert.equal(view.lift([under]), true); assert.ok(view.gone.has(bridge.id)); assert.equal(view.peeled(x, y, top), true); assert.equal(view.peeled(x, y, low), false);
    view.lift([above, under]); assert.equal(view.gone.size, 0); view.lift([under]); assert.equal(view.lift([]), true); assert.equal(view.gone.size, 0, 'zoomed out, all of it is there');
});
