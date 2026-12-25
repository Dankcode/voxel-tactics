export const SLACK = 1.5, WORN = 1.1;
const CELL = 3, HEAVY = new Set(['wall', 'post']), THIN = new Set(['window', 'railing', 'door']), SLAB = new Set(['floor', 'roof']);
const gap = (a, b) => Math.hypot(Math.max(a[0] - b[2], 0, b[0] - a[2]), Math.max(a[1] - b[3], 0, b[1] - a[3]));
const lap = (a, b) => Math.max(Math.min(a[2], b[2]) - Math.max(a[0], b[0]), Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
const overlap = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

export class Structure {
    constructor(parts, boxOf) {
        this.nodes = parts.map(p => this.node(p, boxOf(p)));
        this.slabs = new Map();
        const byBuilding = new Map();
        for (const n of this.nodes) if (n) { if (!byBuilding.has(n.building)) byBuilding.set(n.building, []); byBuilding.get(n.building).push(n); }
        for (const [id, list] of byBuilding) if (id != null) this.frame(id, list);
        this.rest(this.nodes.filter(n => n && !n.slab));
        for (const [, list] of this.slabs) {
            const worn = list.some(n => n.p.broken), far = this.spans(list, id => this.nodes[id].p.broken);
            for (const n of list) n.limit = far.has(n.id) ? far.get(n.id) * 1.2 + (worn ? WORN : SLACK) : Infinity;
        }
    }
    node(p, box) {
        if (p.kind === 'ground') return null;
        let z0 = Infinity, z1 = -Infinity; for (const s of p.solids) { z0 = Math.min(z0, s.z0); z1 = Math.max(z1, s.z1); }
        return { id: p.id, p, box, z0, z1, building: p.building ?? null, slab: SLAB.has(p.kind) && p.building != null, tilted: p.kind === 'roof', c: [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2], holds: [], next: [], on: [] };
    }
    grid(list, grow) {
        const cells = new Map();
        for (const n of list) for (let y = Math.floor((n.box[1] - grow) / CELL); y <= Math.floor((n.box[3] + grow) / CELL); y++) for (let x = Math.floor((n.box[0] - grow) / CELL); x <= Math.floor((n.box[2] + grow) / CELL); x++) { const k = x * 4096 + y; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(n); }
        return (box, fn) => { const seen = new Set(); for (let y = Math.floor(box[1] / CELL); y <= Math.floor(box[3] / CELL); y++) for (let x = Math.floor(box[0] / CELL); x <= Math.floor(box[2] / CELL); x++) for (const n of cells.get(x * 4096 + y) || []) if (!seen.has(n)) { seen.add(n); fn(n); } };
    }
    frame(id, list) {
        const slabs = list.filter(n => n.slab); if (!slabs.length) return;
        this.slabs.set(id, slabs);
        const near = this.grid(slabs, 0.1), under = this.grid(list.filter(n => HEAVY.has(n.p.kind) && !n.p.parapet && !n.p.low), 0.35), thin = this.grid(list.filter(n => THIN.has(n.p.kind)), 0.35);
        const bears = (n, q) => q.z1 >= n.z0 - 0.4 && q.z1 <= n.z0 + 0.7 && q.z0 <= n.z0 - 0.5 && gap(n.box, q.box) < 0.3;
        for (const n of slabs) {
            near(n.box, q => { if (q !== n && (n.tilted || q.tilted ? q.z0 < n.z1 + 0.1 && n.z0 < q.z1 + 0.1 : Math.abs(q.z1 - n.z1) < 0.3) && gap(n.box, q.box) < 0.06 && lap(n.box, q.box) > 0.25) n.next.push(q.id); });
            under(n.box, q => { if (bears(n, q)) n.holds.push(q.id); });
        }
        const seen = new Set();
        for (const first of slabs) {
            if (seen.has(first.id)) continue;
            const group = [first]; seen.add(first.id);
            for (let i = 0; i < group.length; i++) for (const id of group[i].next) if (!seen.has(id)) { seen.add(id); group.push(this.nodes[id]); }
            if (!group.some(n => n.holds.length)) for (const n of group) thin(n.box, q => { if (bears(n, q)) n.holds.push(q.id); });
        }
    }
    rest(list) {
        const all = this.grid(this.nodes.filter(Boolean), 0), beside = this.grid(this.nodes.filter(n => n && n.p.kind === 'wall'), 0.12);
        for (const n of list) {
            if (n.p.kind === 'wall' && n.p.opening && n.p.opening.sill < 0.1) { beside(n.box, q => { if (q !== n && q.building === n.building && q.z0 < n.z0 - 0.5 && q.z1 > n.z0 + 0.05 && gap(n.box, q.box) < 0.06) n.on.push(q.id); }); continue; }
            all(n.box, q => { if (q !== n && overlap(n.box, q.box) && q.p.solids.some(s => Math.abs(s.z1 - n.z0) < 0.45 && s.z0 < n.z0 - 0.02 && overlap(s.box, n.box))) n.on.push(q.id); });
        }
    }
    spans(list, gone) {
        const far = new Map(), queue = [];
        for (const n of list) if (!gone(n.id) && n.holds.some(id => !gone(id))) { far.set(n.id, 0); queue.push([0, n.id]); }
        while (queue.length) {
            let best = 0; for (let i = 1; i < queue.length; i++) if (queue[i][0] < queue[best][0]) best = i;
            const [d, id] = queue[best]; queue[best] = queue.at(-1); queue.pop();
            if (d > far.get(id)) continue;
            const n = this.nodes[id];
            for (const k of n.next) {
                if (gone(k)) continue;
                const q = this.nodes[k], e = d + Math.hypot(q.c[0] - n.c[0], q.c[1] - n.c[1]);
                if (e < (far.get(k) ?? Infinity) - 1e-9) { far.set(k, e); queue.push([e, k]); }
            }
        }
        return far;
    }
    unheld(gone, touched = null) {
        const out = [], fell = new Set(), lost = id => fell.has(id) || gone(id);
        const buildings = [...this.slabs.keys()].filter(id => !touched || touched.has(id)), loads = this.nodes.filter(n => n && n.on.length);
        for (let again = true; again;) {
            again = false;
            for (const id of buildings) {
                const list = this.slabs.get(id), far = this.spans(list, lost);
                for (const n of list) if (n.limit < Infinity && !lost(n.id) && (far.get(n.id) ?? Infinity) > n.limit + 1e-6) { fell.add(n.id); out.push(n.id); again = true; }
            }
            for (const n of loads) if (!lost(n.id) && n.on.every(lost)) { fell.add(n.id); out.push(n.id); again = true; }
        }
        return out;
    }
}
