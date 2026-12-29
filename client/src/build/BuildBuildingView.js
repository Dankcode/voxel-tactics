import { BuildingView } from '../render/BuildingView.js';
import { CLEAR_HEAD } from '../render/FloorCutaway.js';

export class BuildBuildingView extends BuildingView {
    constructor(mission) { super(mission); this.exact = true; this.byId = new Map(this.buildings.map(b => [b.id, b])); this.levels = new Map(); this.gone = new Set(); }
    levelAt(b, z) { let l = 0; b.floors.slice(0, -1).forEach((f, i) => { if (z + 1 >= f - CLEAR_HEAD) l = i; }); return l; }
    levelByCut(b, cutZ) { let l = 0; b.floors.slice(0, -1).forEach((f, i) => { if (f < cutZ - 0.5) l = i; }); return l; }
    below(unit, cutZ, away, manual = false) {
        const all = this.buildings.filter(b => b.buried), cut = Number.isFinite(cutZ), own = !manual && unit && all.find(b => away(b, unit) < 0.5 && unit.z + 1 < b.floors.at(-1) - 0.4), b = own || cut && all.find(b => cutZ < b.floors.at(-1) + 0.05); if (!b) return null;
        const l = own ? Math.min(this.levelAt(b, unit.z), cut ? Math.max(this.levelByCut(b, cutZ), this.levelAt(b, unit.z)) : Infinity) : this.levelByCut(b, cutZ); return { id: b.id, level: l, ceiling: b.floors[l + 1] - 0.3 };
    }
    update({ unit, units = [], cutZ = Infinity, mode = 'auto', zoomFloor = null, manual = null }) {
        const next = new Map(), away = (b, u) => Math.hypot(Math.max(b.x0 - u.x, 0, u.x - (b.x0 + b.w - 1)), Math.max(b.y0 - u.y, 0, u.y - (b.y0 + b.d - 1))), was = this.under, under = mode === 'exterior' ? null : this.below(unit, cutZ, away, manual === true); if (under) next.set(under.id, under.level);
        if (mode !== 'exterior' && (zoomFloor !== 0 || under)) for (const b of this.buildings) {
            if (b.buried || (under ? b.within !== under.id : !!b.within)) continue;
            const near = [...units, ...(unit ? [unit] : [])].map(u => ({ u, d: away(b, u) })).sort((a, c) => a.d - c.d)[0];
            if ((zoomFloor === null || under) && mode === 'auto' && !(near && near.d <= (this.levels.has(b.id) ? 4 : 2))) continue;
            let l;
            const beside = manual === false && !under && Number.isFinite(cutZ) && near && near.d <= 2.5 && near.u.z + 1 < b.floors.at(-1) - 0.4;
            if (Number.isFinite(cutZ) && !under && !beside) l = this.levelByCut(b, cutZ); else if (beside) l = Math.max(...units.concat(unit || []).filter(u => away(b, u) <= 2.5 && u.z + 1 < b.floors.at(-1) - 0.4).map(u => this.levelAt(b, u.z)));
            else { const who = unit && away(b, unit) <= 4 ? unit : near?.u; if (!who) continue; if (mode === 'auto' && who.z + 1 >= b.floors.at(-1) - 0.4) continue; l = this.levelAt(b, who.z); }
            if (mode === 'auto' && l >= b.storeys) continue;
            next.set(b.id, Math.max(0, Math.min(b.storeys - 1, l)));
        }
        this.under = under; const moved = was?.id !== under?.id || was?.level !== under?.level;
        this.lastChanged = this.buildings.filter(b => moved || next.get(b.id) !== this.levels.get(b.id));
        this.levels = next;
        this.active = new Map([...next].map(([id, l]) => [this.byId.get(id), this.byId.get(id).floors[l] - 1]));
        return this.lastChanged.length > 0;
    }
    shut(g) {
        const u = this.under; if (!u) return false; if (g.building === u.id) return g.level > u.level;
        const b = this.byId.get(g.building); return b?.within !== u.id || b.floors[0] > u.ceiling - 0.6;
    }
    ceilingOf(id) { const l = this.levels.get(id), b = this.byId.get(id); return l === undefined ? Infinity : b.floors[l + 1] - 0.3; }
    lift(seen) {
        const was = [...this.gone].join(), over = new Set(), on = new Set(); for (const [i, u] of seen.entries()) for (const d of this.store.overhead || []) { const c = d.cells.get(`${Math.floor(u.x)},${Math.floor(u.y)}`); if (c?.core) { if (u.z + 1 <= c.low) over.add(d.id); else if (!i) on.add(d.id); } }
        this.gone = new Set([...over].filter(id => !on.has(id)).sort((a, b) => a - b)); return was !== [...this.gone].join();
    }
    peeled(x, y, z) { if (!this.gone.size) return false; const k = `${Math.floor(x)},${Math.floor(y)}`; for (const id of this.gone) { const c = this.store.overhead[id].cells.get(k); if (c && z + 1 > c.low - 0.3) return true; } return false; }
    above(x, y, h) { const b = this.buildingAt(x, y); return !!b && h >= this.ceilingOf(b.id); }
    hiddenAt(x, y, z) { return !!this.under && z + 0.9 >= this.under.ceiling || this.peeled(x, y, z) || this.above(x, y, z + 0.9); }
    pickHiddenAt(x, y, z) {
        if (this.under && z + 0.5 >= this.under.ceiling || this.peeled(x + 0.5, y + 0.5, z) || this.above(x + 0.5, y + 0.5, z + 0.5)) return true;
        const p = this.store.partAt(x, y, z); if (p && (p.kind === 'roof' || p.roof) && (p.level || 0) > (this.levels.get(p.building) ?? Infinity)) return true;
        const b = this.buildingAt(x + 0.5, y + 0.5); if (!b || !this.levels.has(b.id)) return false;
        return !!p && (p.kind === 'wall' || p.kind === 'window') && p.building === b.id;
    }
}
