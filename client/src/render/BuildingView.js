import { MAT } from '../../../shared/voxel/Materials.js';
const WALLS = new Set([MAT.stone, MAT.plaster, MAT.timber, MAT.stucco, MAT.brick, MAT.concrete_wall, MAT.siding, MAT.city_wall, MAT.glass]);
export const BUILDING_VIEWS = ['auto', 'interiors', 'exterior'];

export class BuildingView {
    constructor(mission) {
        this.store = mission.store;
        this.buildings = mission.buildings || [];
        this.active = new Map();
        this.byCell = new Map();
        for (const b of this.buildings) {
            for (let y = b.y0; y < b.y0 + b.d; y++) for (let x = b.x0; x < b.x0 + b.w; x++) this.byCell.set(`${x},${y}`, b);
        }

        this.spans = [];
        const ov = mission.meta?.terrain?.overpassBuilt || mission.meta?.terrain?.overpass || mission.meta?.backdrop?.overpass;
        if (ov && Number.isFinite(ov.deckZ)) {
            const x0 = ov.x0 ?? 0, x1 = ov.x1 ?? (this.store.width - 1);
            const sy0 = ov.legNorth != null ? Math.min(ov.y0, ov.legNorth) : ov.y0;
            const sy1 = ov.legSouth != null ? Math.max(ov.y1, ov.legSouth) : ov.y1;
            this.spans.push({
                id: '__overpass__', kind: 'overpass',
                x0, y0: sy0, w: x1 - x0 + 1, d: sy1 - sy0 + 1,
                deckZ: ov.deckZ, hideFromZ: ov.deckZ - 2
            });
        }
        const mt = mission.meta?.terrain?.metroBuilt || mission.meta?.terrain?.metro || mission.meta?.backdrop?.metro;
        if (mt && Number.isFinite(mt.trackZ) && mt.kind !== 'station') {
            const x0 = mt.x0 ?? 0, x1 = mt.x1 ?? (this.store.width - 1);
            const y0 = mt.platY0 != null ? Math.min(mt.y0, mt.platY0) : mt.y0;
            const y1 = mt.platY1 != null ? Math.max(mt.y1, mt.platY1) : mt.y1;
            this.spans.push({
                id: '__metro__', kind: 'metro',
                x0, y0, w: x1 - x0 + 1, d: y1 - y0 + 1,
                deckZ: mt.trackZ, hideFromZ: mt.trackZ - 1
            });
        }
        const tunnels = mission.meta?.terrain?.tunnels || [];
        tunnels.forEach((tn, i) => {
            if (!tn || !Number.isFinite(tn.roofZ)) return;
            this.spans.push({
                id: `__tunnel_${i}__`, kind: 'tunnel',
                x0: tn.x0, y0: tn.y0, w: tn.w, d: tn.d,
                deckZ: tn.roofZ, floorZ: tn.floorZ ?? tn.roofZ - 3, hideFromZ: tn.roofZ
            });
        });
        const bridges = mission.meta?.terrain?.bridges || [];
        bridges.forEach((br, i) => {
            if (!br || !Number.isFinite(br.deckZ)) return;
            this.spans.push({
                id: `__bridge_${i}__`, kind: 'bridge',
                x0: br.x0, y0: br.y0, w: br.w, d: br.d,
                deckZ: br.deckZ, hideFromZ: br.deckZ
            });
        });
        this.hiddenSpans = new Set();
    }

    buildingAt(x, y) { return this.byCell.get(`${Math.floor(x)},${Math.floor(y)}`) || null; }

    isOverpassHidden() {
        for (const sp of this.hiddenSpans) if (sp.kind === 'overpass') return true;
        return false;
    }

    isMetroHidden() {
        for (const sp of this.hiddenSpans) if (sp.kind === 'metro') return true;
        return false;
    }

    update({ unit, units = [], cutZ = Infinity, mode = 'auto', zoomFloor = null }) {
        const next = new Map();
        if (mode !== 'exterior' && zoomFloor !== 0) {
            for (const b of this.buildings) {
                const distanceTo = u => Math.hypot(Math.max(b.x0 - u.x, 0, u.x - (b.x0 + b.w - 1)), Math.max(b.y0 - u.y, 0, u.y - (b.y0 + b.d - 1)));
                const occupants = [...units, ...(unit ? [unit] : [])].sort((a, c) => distanceTo(a) - distanceTo(c));
                const distance = occupants.length ? distanceTo(occupants[0]) : Infinity;
                if (zoomFloor === null && mode === 'auto' && distance > (this.active.has(b) ? 4 : 2)) continue;
                const base = b.baseZ ?? b.rooms?.[0]?.floorZ ?? 1;
                const storeys = Math.max(1, b.storeys ?? 1);
                const observer = unit && distanceTo(unit) <= 4 ? unit : occupants[0];
                const z = Number.isFinite(cutZ) ? cutZ - 1 : observer?.z ?? base;
                const maxFloor = mode === 'interiors' ? Math.max(0, storeys - 1) : storeys;
                const desiredFloor = zoomFloor === null ? Math.floor((z - base) / 3) : zoomFloor - 1;
                if (mode === 'auto' && zoomFloor !== null && desiredFloor >= storeys) continue;
                const floor = Math.max(0, Math.min(storeys - 1, mode === 'auto' && zoomFloor === null ? Math.min(maxFloor, desiredFloor) : desiredFloor));
                next.set(b, base + floor * 3);
            }
            const byId = new Map(this.buildings.map(b => [b.id, b]));
            let spread = true;
            while (spread) {
                spread = false;
                for (const b of this.buildings) {
                    const cutFloor = next.get(b);
                    if (cutFloor === undefined) continue;
                    const bBase = b.baseZ ?? b.rooms?.[0]?.floorZ ?? 1;
                    const fIdx = Math.max(0, Math.round((cutFloor - bBase) / 3));
                    const linkedIds = [
                        ...(b.mergedWith || []),
                        ...(typeof b.wing === 'string' ? [b.wing] : []),
                        ...(typeof b.wingOf === 'string' ? [b.wingOf] : [])
                    ];
                    for (const o of this.buildings) {
                        if (o === b) continue;
                        const oLinked = linkedIds.includes(o.id)
                            || o.mergedWith?.includes(b.id)
                            || o.wing === b.id
                            || o.wingOf === b.id;
                        if (!oLinked) continue;
                        const oBase = o.baseZ ?? o.rooms?.[0]?.floorZ ?? 1;
                        const oCut = oBase + Math.min(Math.max(0, (o.storeys ?? 1) - 1), fIdx) * 3;
                        const cur = next.get(o);
                        if (cur === undefined || oCut < cur) {
                            next.set(o, oCut);
                            spread = true;
                        }
                    }
                }
            }
        }

        const nextSpans = new Set();
        const obs = [...units, ...(unit ? [unit] : [])];
        if (mode !== 'exterior' && zoomFloor !== 0) {
            for (const sp of this.spans) {
                if (sp.kind === 'tunnel') {
                    const lowCut = Number.isFinite(cutZ) && cutZ <= sp.deckZ;
                    const unitInside = obs.some(u => u && u.z < sp.deckZ && u.x >= sp.x0 - 2 && u.x < sp.x0 + sp.w + 2 && u.y >= sp.y0 - 2 && u.y < sp.y0 + sp.d + 2);
                    if (lowCut || unitInside) nextSpans.add(sp);
                } else if (Number.isFinite(cutZ) && cutZ <= sp.deckZ) {
                    nextSpans.add(sp);
                }
            }
        }

        const lastChanged = [];
        for (const b of this.buildings) {
            if (next.get(b) !== this.active.get(b)) lastChanged.push(b);
        }
        for (const sp of this.spans) {
            if (nextSpans.has(sp) !== this.hiddenSpans.has(sp)) {
                lastChanged.push({ x0: sp.x0, y0: sp.y0, w: sp.w, d: sp.d });
            }
        }
        this.lastChanged = lastChanged;
        const changed = lastChanged.length > 0;
        this.active = next;
        this.hiddenSpans = nextSpans;
        return changed;
    }

    hiddenAt(x, y, z) {
        x = Math.floor(x); y = Math.floor(y); z = Math.floor(z);
        const b = this.buildingAt(x, y), floor = this.active.get(b);
        if (floor !== undefined && z >= floor + 3) return true;
        for (const sp of this.hiddenSpans) {
            if (z >= sp.hideFromZ && x >= sp.x0 && x < sp.x0 + sp.w && y >= sp.y0 && y < sp.y0 + sp.d) return true;
        }
        return false;
    }

    pickHiddenAt(x, y, z) {
        if (this.hiddenAt(x, y, z)) return true;
        const floor = this.active.get(this.buildingAt(x, y));
        return floor !== undefined && z > floor && WALLS.has(this.store.get(x, y, z));
    }
}
