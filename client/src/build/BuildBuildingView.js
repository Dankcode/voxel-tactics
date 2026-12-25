import { BuildingView } from '../render/BuildingView.js';

export class BuildBuildingView extends BuildingView {
    constructor(mission) { super(mission); this.exact = true; this.byId = new Map(this.buildings.map(b => [b.id, b])); this.levels = new Map(); }
    levelAt(b, z) { let l = 0; b.floors.slice(0, -1).forEach((f, i) => { if (z + 1 >= f - 0.4) l = i; }); return l; }
    update({ unit, units = [], cutZ = Infinity, mode = 'auto', zoomFloor = null }) {
        const next = new Map(), away = (b, u) => Math.hypot(Math.max(b.x0 - u.x, 0, u.x - (b.x0 + b.w - 1)), Math.max(b.y0 - u.y, 0, u.y - (b.y0 + b.d - 1)));
        if (mode !== 'exterior' && zoomFloor !== 0) for (const b of this.buildings) {
            const near = [...units, ...(unit ? [unit] : [])].map(u => ({ u, d: away(b, u) })).sort((a, c) => a.d - c.d)[0];
            if (zoomFloor === null && mode === 'auto' && !(near && near.d <= (this.levels.has(b.id) ? 4 : 2))) continue;
            let l;
            if (Number.isFinite(cutZ)) { l = 0; b.floors.slice(0, -1).forEach((f, i) => { if (f < cutZ - 0.5) l = i; }); }
            else { const who = unit && away(b, unit) <= 4 ? unit : near?.u; if (!who) continue; if (mode === 'auto' && who.z + 1 >= b.floors.at(-1) - 0.4) continue; l = this.levelAt(b, who.z); }
            if (mode === 'auto' && l >= b.storeys) continue;
            next.set(b.id, Math.max(0, Math.min(b.storeys - 1, l)));
        }
        this.lastChanged = this.buildings.filter(b => next.get(b.id) !== this.levels.get(b.id));
        this.levels = next;
        this.active = new Map([...next].map(([id, l]) => [this.byId.get(id), this.byId.get(id).floors[l] - 1]));
        return this.lastChanged.length > 0;
    }
    ceilingOf(id) { const l = this.levels.get(id), b = this.byId.get(id); return l === undefined ? Infinity : b.floors[l + 1] - 0.3; }
    peeled(x, y, z) { const d = this.peel; return !!d && z + 1 > d.h && x > d.box[0] && y > d.box[1] && x < d.box[2] && y < d.box[3]; }
    above(x, y, h) { const b = this.buildingAt(x, y); return !!b && h >= this.ceilingOf(b.id); }
    hiddenAt(x, y, z) { return this.peeled(x, y, z) || this.above(x, y, z + 0.9); }
    pickHiddenAt(x, y, z) {
        if (this.peeled(x + 0.5, y + 0.5, z) || this.above(x + 0.5, y + 0.5, z + 0.5)) return true;
        const b = this.buildingAt(x + 0.5, y + 0.5); if (!b || !this.levels.has(b.id)) return false;
        const p = this.store.partAt(x, y, z);
        return !!p && (p.kind === 'wall' || p.kind === 'window') && p.building === b.id;
    }
}
