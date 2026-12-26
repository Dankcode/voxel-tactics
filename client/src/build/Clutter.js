import * as THREE from 'three';
import { createRng, hashString } from '../../../shared/util/Rng.js';
import { DECALS, SURFACES_ART } from '../../../shared/build/Surfaces.js';
import { dist, lerp, pointInArea, areaBounds } from '../../../shared/build/Geometry.js';
import { WEATHERS } from '../../../shared/content/hazards.js';
import { decalMaterial, linear } from './Sheets.js';
import { nearOf } from './PartMesh.js';

const CELL = Object.fromEntries(DECALS.map((id, i) => [id, i]));
const INK = {
    crack: ['#5a564f', '#5a564f'], patch: ['#55575a', '#2f3032'], stain: ['#6b6456', '#4c463b'], oil: ['#3a3835', '#4c4353'], skid: ['#35363a', '#35363a'], manhole: ['#6e706e', '#7a5236'], drain: ['#6b6d6b', '#7a5236'], hazard: ['#c9a53a', '#2f3032'],
    litter: ['#d0cab8', '#a8503c'], papers: ['#dcd8c8', '#b5a98a'], pebbles: ['#9c978b', '#7d6f5c'], puddle: ['#6f7a80', '#6f7a80'], weeds: ['#66793f', '#96914f'], moss: ['#6b7a45', '#85904f'], splatter: ['#6a1c1c', '#6a1c1c'], drag: ['#5e1c1b', '#5e1c1b'], scorch: ['#4a443e', '#6d655b'],
    drips: ['#6a6152', '#7d5233'], grime: ['#5f584b', '#66693f'], poster: ['#d3cbb2', '#9c4334'], scrawl: ['#8e2f2a', '#8e2f2a'], arrow: ['#c9c8ba', '#c9c8ba'], holes: ['#8a857a', '#8a857a'], glass: ['#c3d6d8', '#c3d6d8'], dust: ['#a29a86', '#a29a86'], footprints: ['#6a5a48', '#6a5a48'],
    tendrils: ['#5a353c', '#b0454a'], growth: ['#8a4248', '#d08a5a'], eye: ['#c9bda4', '#b0342c'], sigil: ['#a53038', '#a53038'], rift: ['#7a1c26', '#ff6a4a']
};
const FLAT = [0, 0, 0, 0];
const GROW = ['tendrils_a', 'tendrils_b', 'growth_a', 'growth_b', 'eye', 'rift_crack'];

export class Clutter {
    constructor(parent) { this.parent = parent; this.material = decalMaterial(); this.list = []; }
    plan(view) {
        const { compiled, map, store } = view, hollow = view.hollow, grown = hollow || !!map?.touched, rng = createRng(hashString(`clutter:${map?.id}:${map?.seed ?? ''}:${store.parts.length}`)), r = () => rng.next(), span = (a, b) => a + (b - a) * r(), pick = l => l[Math.floor(r() * l.length)], chance = p => r() < p;
        const leaf = SURFACES_ART.leaves.schemes[view.foliage] || SURFACES_ART.leaves.schemes.summer, list = this.list = [], [W, D] = view.size, base = compiled.base;
        const ink = id => { const k = id.split('_')[0]; return k === 'leaves' ? [leaf[0], leaf[1]] : hollow && k === 'weeds' ? ['#6d2029', '#a03a3c'] : hollow && k === 'puddle' ? ['#5c1219', '#5c1219'] : INK[k] || INK.stain; };
        const add = (id, x, y, h, w, o = {}) => list.push({ cell: CELL[id], p: [x, y, h], n: o.n || [0, 0, 1], w, d: o.d ?? w, spin: o.spin ?? r() * 6.28, ink: (o.ink || ink(id)).map(linear).map(c => (hollow && /patch|stain|puddle|pebbles|moss|dust|manhole|drain|litter|papers|oil/.test(id) ? c.multiplyScalar(0.4) : c)), strength: o.strength ?? 1, group: o.group || null, part: o.part || null });
        const flat = (x, y, w) => { const h = view.groundTop(x, y); if (h == null) return null; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const q = view.groundTop(x + a * w * 0.34, y + b * w * 0.34); if (q == null || Math.abs(q - h) > 0.02) return null; } return h; };
        const lay = (id, x, y, w, o) => { if (x < 0.5 || y < 0.5 || x > W - 0.5 || y > D - 0.5) return false; const h = flat(x, y, w); if (h == null || this.covered(view, x, y)) return false; add(id, x, y, h + 0.006 + (list.length % 9) * 0.0012, w, o); return true; };
        const what = (x, y) => view.groundLook(x, y);
        for (const road of compiled.paint) {
            for (let i = 0; i < road.path.length - 1; i++) {
                const a = road.path[i], b = road.path[i + 1], L = dist(a, b), dir = Math.atan2(b[1] - a[1], b[0] - a[0]), side = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L], at = (t, off) => { const p = lerp(a, b, t); return [p[0] + side[0] * off, p[1] + side[1] * off]; }, half = road.width / 2;
                for (let s = span(1, 4); s < L; s += span(7, 13)) { const [x, y] = at(s / L, span(-half + 0.7, half - 0.7)); const id = pick(['crack_a', 'crack_b', 'crack_c', 'crack_long', 'patch_a', 'patch_b', 'stain_a', 'stain_b', 'oil_a', 'oil_c', 'pebbles_c', 'puddle_a']); lay(id, x, y, /patch/.test(id) ? span(1.6, 3) : span(1.2, 2.8), /patch/.test(id) ? { spin: dir, strength: 0.8 } : {}); }
                for (let s = span(3, 9); s < L; s += span(18, 30)) { const [x, y] = at(s / L, pick([-1, 1]) * half * 0.42); lay(pick(['skid_a', 'skid_a', 'skid_b']), x, y, span(2.6, 4), { spin: dir + 1.57 + span(-0.12, 0.12), strength: 0.7 }); }
                for (let s = span(5, 9); s < L; s += span(20, 30)) lay('manhole', ...at(s / L, pick([-1, 1]) * half * 0.45), 0.85);
                for (const e of [-1, 1]) { for (let s = span(3, 8); s < L; s += span(9, 13)) lay('drain', ...at(s / L, e * (half - 0.4)), 0.8, { spin: dir }); for (let s = span(0, 3); s < L; s += span(5, 10)) { const id = pick(['leaves_b', 'leaves_c', 'litter_b', 'pebbles_a', 'stain_a']); lay(id, ...at(s / L, e * (half - span(0.25, 0.7))), span(0.9, 1.5)); } }
            }
        }
        for (let n = 0, want = W * D / 46; n < want; n++) {
            const x = span(1, W - 1), y = span(1, D - 1), g = what(x, y); if (!g) continue;
            if (/sand|snow|ash/.test(g)) { if (chance(0.6)) lay(pick(['footprints', 'pebbles_a', 'pebbles_c', 'dust_a', 'footprints']), x, y, span(1, 2), { strength: 0.6 }); }
            else if (/lawn|soil|moss/.test(g)) lay(pick(['leaves_a', 'leaves_c', 'weeds_a', 'weeds_b', 'weeds_a', 'pebbles_a']), x, y, span(1, 1.9), { strength: 0.9 });
            else if (/paving|cobble|tile|slab|concrete|boards/.test(g)) lay(pick(['crack_a', 'crack_b', 'crack_c', 'stain_a', 'stain_b', 'moss_a', 'moss_b', 'litter_a', 'litter_b', 'leaves_b', 'leaves_c', 'pebbles_a', 'pebbles_c', 'weeds_b', 'puddle_b', 'dust_a', 'footprints']), x, y, span(1, 2.2), { strength: span(0.65, 1) });
            else if (/road/.test(g)) lay(pick(['crack_b', 'stain_b', 'oil_b', 'pebbles_c', 'crack_long']), x, y, span(1.1, 2.4));
        }
        const sky = WEATHERS[map?.weather], pool = sky?.pool ? { ink: [sky.pool, sky.pool] } : {};
        if (sky?.particles.some(p => p[0] === 'splash')) for (let n = 0, want = W * D / 40; n < want; n++) { const x = span(1, W - 1), y = span(1, D - 1); if (/road|paving|cobble|tile|slab|concrete/.test(what(x, y) || '')) lay(pick(['puddle_a', 'puddle_b']), x, y, span(1.3, 2.8), pool); }
        for (const s of compiled.scars || []) for (let n = 0; n < 9; n++) { const a = r() * 6.28, q = s.r * span(0.3, 1.5); lay(pick(['pebbles_a', 'pebbles_b', 'dust_a', 'dust_b', 'glass', 'crack_b']), s.x + Math.cos(a) * q, s.y + Math.sin(a) * q, span(1.1, 2.4)); }
        for (const p of store.parts) if (p.kind === 'prop' && p.model) {
            const [x, y] = p.model.at, id = p.model.pieces[0]?.[0] || '', near = (list, n, reach, w0, w1, o = {}) => { for (let i = 0; i < n; i++) { const a = r() * 6.28, q = span(reach * 0.35, reach); lay(pick(list), x + Math.cos(a) * q, y + Math.sin(a) * q, span(w0, w1), o); } };
            if (view.indoors(p)) continue;
            if (/^tree/.test(id)) near(['leaves_a', 'leaves_b', 'leaves_c'], 2, 2, 1.2, 2); else if (/hedge/.test(id)) near(['leaves_c', 'weeds_b'], 1, 1.1, 0.9, 1.3);
            else if (/car_|truck|bus$/.test(id)) { lay(pick(['oil_a', 'oil_b', 'oil_c']), x + span(-0.8, 0.8), y + span(-0.6, 0.6), span(1.4, 2.2)); } else if (/dumpster|bin/.test(id)) near(['litter_a', 'litter_c', 'stain_a', 'litter_b'], 3, 1.7, 1, 1.7);
            else if (/abandoned/.test(id)) { lay('scorch_a', x, y, 5.4); near(['glass', 'pebbles_b', 'scorch_b'], 4, 2.8, 1.1, 2); } else if (/crates|pallet/.test(id)) near(['litter_b', 'dust_a', 'stain_b'], 1, 1.3, 1, 1.5); else if (/stall/.test(id)) near(['litter_c', 'papers'], 2, 1.6, 1, 1.5); else if (/crystal/.test(id)) near(['rift_crack', 'tendrils_b'], 3, 1.6, 1.6, 2.8, hollow ? {} : { ink: ['#a9ecf4', '#3f7f8c'] });
        }
        for (const b of compiled.buildings) for (const q of b.rooms) {
            const h = b.floors[q.level], k = areaBounds(q.area); if (h == null) continue; const x0 = k.x0 ?? k[0], y0 = k.y0 ?? k[1], x1 = k.x1 ?? k[2], y1 = k.y1 ?? k[3], group = { building: b.id, level: q.level }, wet = /ward|bath|kitchen|stock|garage/.test(q.style);
            const ids = hollow ? ['growth_a', 'tendrils_a', 'splatter_a', 'drag', 'papers', 'tendrils_b', 'stain_a', 'footprints'] : wet ? ['stain_a', 'puddle_b', 'footprints', 'dust_a', 'papers', 'crack_b'] : ['papers', 'dust_a', 'dust_b', 'footprints', 'stain_a', 'litter_b'];
            for (let n = 0, want = Math.max(2, (x1 - x0) * (y1 - y0) / 30); n < want; n++) { const x = span(x0 + 0.9, x1 - 0.9), y = span(y0 + 0.9, y1 - 0.9), w = span(0.9, 1.7); if ([[0, 0], [-1, -1], [1, -1], [1, 1], [-1, 1]].every(([u, v]) => { const s = view.support(x + u * w * 0.4, y + v * w * 0.4, h + 0.05); return s != null && Math.abs(s - h) < 0.02; })) add(pick(ids), x, y, h + 0.006 + (n % 7) * 0.0012, w, { group, strength: span(0.5, 0.85) }); }
            if (/garage/.test(q.style)) add('oil_a', (x0 + x1) / 2, (y0 + y1) / 2, h + 0.004, 2, { group });
        }
        for (const p of store.parts) if (p.kind === 'wall' && p.building && !p.opening && !p.parapet && p.line && p.h1 - p.h0 > 1.6) {
            const q = p.line[Math.floor(p.line.length / 2)], group = { building: p.building, level: p.level || 0 };
            for (const e of [0, 2]) {
                const a = q[e], b = q[e + 1], L = dist(a, b); if (L < 0.7) continue; const m = lerp(a, b, 0.5), n = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L, 0], out = p.level > -1 && !this.inside(compiled, p.building, m[0] + n[0] * 0.5, m[1] + n[1] * 0.5, p.level || 0), w = Math.min(L, 1.7), o = { n, group, part: p, spin: 0 }, x = m[0] + n[0] * 0.012, y = m[1] + n[1] * 0.012;
                if (out) {
                    if (chance(0.3)) add(pick(['grime_a', 'grime_b']), x, y, p.h0 + 0.55, w, { ...o, d: 1.1, strength: 0.75 }); if (chance(0.16)) add(pick(['drips_a', 'drips_b']), x, y, p.h1 - 0.8, w, { ...o, d: 1.6, strength: 0.8 });
                    if (!(p.level > 0) && chance(0.07)) add(pick(['poster_a', 'poster_b', 'scrawl_a', 'scrawl_x', 'scrawl_ring', 'scrawl_tally']), x, y, p.h0 + 1.45, Math.min(w, 1.2), { ...o, d: 1.2, ...(chance(0.5) ? { ink: [pick(['#3d5a73', '#8e2f2a', '#d0c8b0', '#3d6a52']), '#8e2f2a'] } : {}) }); if (chance(0.03)) add('holes', x, y, p.h0 + 1.3, 0.9, o);
                } else { if (chance(0.09)) add(pick(['drips_a', 'drips_b', 'stain_a']), x, y, p.h1 - 0.75, w, { ...o, d: 1.4, strength: 0.5 }); if (chance(0.05)) add(pick(['poster_a', 'poster_b']), x, y, p.h0 + 1.5, 0.62, { ...o, d: 0.8, ink: [pick(['#d3cbb2', '#c9cdc4']), pick(['#3d5a73', '#9c4334', '#5b7a5a', '#b58b3c'])] }); }
                if (grown && chance(out ? 0.2 : 0.16)) add(pick(GROW), x, y, p.h0 + span(0.9, 2), Math.min(L + 0.3, span(1.2, 2.2)), { ...o, spin: r() * 6.28 });
            }
        }
        if (grown) for (let n = 0; n < W * D / 80; n++) lay(pick([...GROW, 'splatter_b', 'drag', 'tendrils_in']), span(1, W - 1), span(1, D - 1), span(1.6, 3.4)); if (hollow) for (let n = 0; n < 2; n++) lay('sigil', span(4, W - 4), span(4, D - 4), span(2.6, 4));
        return this.build(view);
    }
    inside(compiled, id, x, y, l) { const b = compiled.buildings.find(q => q.id === id); return !!b?.areas?.[l]?.length && pointInArea(b.areas[l], x, y); }
    covered(view, x, y) { return view.compiled.buildings.some(b => !b.structure && b.areas?.[0]?.length && pointInArea(b.areas[0], x, y)); }
    build(view) {
        this.clear(); const n = this.list.length, geo = new THREE.PlaneGeometry(1, 1), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), t = new THREE.Quaternion(), z = new THREE.Vector3(0, 0, 1), v = new THREE.Vector3(), s = new THREE.Vector3();
        this.geo = geo; this.mesh = new THREE.InstancedMesh(geo, this.material, Math.max(1, n)); Object.assign(this.mesh, { frustumCulled: false, renderOrder: 1, receiveShadow: true });
        for (const d of this.list) {
            if (d.n[2] > 0.5) q.setFromAxisAngle(v.set(1, 0, 0), -Math.PI / 2).multiply(t.setFromAxisAngle(z, -d.spin)); else q.setFromAxisAngle(v.set(0, 1, 0), Math.atan2(d.n[0], d.n[1])).multiply(t.setFromAxisAngle(z, d.spin));
            d.m = m4.compose(v.set(d.p[0], d.p[2], d.p[1]), q, s.set(d.w, d.d, 1)).clone();
        }
        const at = (k, size) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n) * size), size); geo.setAttribute(k, a); return a; }; this.at = { aA: at('aA', 3), aB: at('aB', 3), aCell: at('aCell', 2), aNear: at('aNear', 4) };
        this.parent.add(this.mesh); this.apply(view); return this;
    }
    apply(view) {
        if (!this.mesh) return; let i = 0;
        for (const d of this.list) { if (d.part?.broken || !view.whole && view.buildingView?.peeled?.(d.p[0], d.p[1], d.p[2] - 1) || d.group && !view.shows({ building: d.group.building, level: d.group.level, bottom: d.p[2] - 0.05 }) || !d.group && (d.p[2] > view.cutZ || view.buildingView?.under)) continue; this.mesh.setMatrixAt(i, d.m); this.at.aA.setXYZ(i, d.ink[0].x, d.ink[0].y, d.ink[0].z); this.at.aB.setXYZ(i, d.ink[1].x, d.ink[1].y, d.ink[1].z); this.at.aCell.setXY(i, d.cell, d.strength); this.at.aNear.setXYZW(i, ...(d.part && view.isOpen({ building: d.part.building, level: d.part.level }) && nearOf(d.part) || FLAT)); i++; }
        this.mesh.count = i; this.mesh.instanceMatrix.needsUpdate = true; for (const a of Object.values(this.at)) a.needsUpdate = true;
    }
    clear() { if (this.mesh) { this.parent.remove(this.mesh); this.geo.dispose(); this.mesh.dispose(); this.mesh = null; } }
    dispose() { this.clear(); this.material.dispose(); }
}
