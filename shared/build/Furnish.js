import * as G from './Geometry.js';
import { OPENINGS, PROPS } from './Catalogue.js';
import { WALL, INNER, levelArea, levelHeights, openingAnchor } from './Compile.js';

const STAYS = /^(table|island|booth|cafe|packing|pallet|crate|warehouse_rack|rack|cable|stool|pillar|hvac|vent|rooftop|lab_|metro_|bollard|console)/;
const DESK = /^desk/, WORK = /office|clinic|library|laborator|police|precinct|bank|depot|warehouse|garage/i;
const r2 = v => Math.round(v * 100) / 100, num = (v, d) => (Number.isFinite(v) ? v : d);
const nameOf = p => p.kind === 'piece' ? p.piece || p.pieces?.[0]?.[0] || '' : p.kind;
const sizeOf = p => p.kind === 'piece' ? [num(p.w, 0), num(p.d, 0), num(p.tall, 0)] : PROPS[p.kind]?.size || [0, 0, 0];
const turn = (v, deg) => G.rotatePt(v, deg * G.DEG);
const overlaps = (a, b, gap = 0) => a[0] < b[2] + gap && b[0] < a[2] + gap && a[1] < b[3] + gap && b[1] < a[3] + gap;
const crosses = (p, q, a, b) => { const s = (u, v, w) => (v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0]); return s(p, q, a) * s(p, q, b) < 0 && s(a, b, p) * s(a, b, q) < 0; };
const boxAt = (c, w, d, yaw) => { const flat = Math.abs(Math.round(yaw / 90)) % 2 === 0, x = flat ? w / 2 : d / 2, y = flat ? d / 2 : w / 2; return [c[0] - x, c[1] - y, c[0] + x, c[1] + y]; };

export function againstWalls(b) {
    const shared = WORK.test(b.name || ''), stays = p => STAYS.test(nameOf(p)) || shared && DESK.test(nameOf(p));
    const plain = { ...b, x: 0, y: 0, rot: 0 }, F = levelHeights(b), n = F.length - 1;
    for (let l = 0; l < n; l++) {
        const here = p => Math.abs((p.h ?? F[p.level || 0]) - F[l]) < 1.4, items = b.props.filter(here), solid = items.filter(p => sizeOf(p)[0] > 0.2 && (p.h ?? F[p.level || 0]) - F[l] < 0.5), area = levelArea(plain, l);
        if (!area.length || !solid.length) continue;
        const inner = (b.walls || []).filter(w => (w.level || 0) === l && !w.bulge && w.path.length === 2), lines = [];
        for (const poly of area) for (const ring of poly) ring.forEach((a, i) => { const e = ring[(i + 1) % ring.length], L = G.dist(a, e); if (L > 1.5) lines.push({ a, e, L, n: [-(e[1] - a[1]) / L, (e[0] - a[0]) / L], t: WALL }); });
        for (const w of inner) { const [a, e] = w.path, L = G.dist(a, e); if (L < 1.5 || w.height && w.height < 2) continue; for (const s of [1, -1]) lines.push({ a, e, L, n: [-(e[1] - a[1]) / L * s, (e[0] - a[0]) / L * s], t: num(w.thickness, INNER) / 2 }); }
        const doors = [], panes = [];
        for (const o of b.openings || []) if ((o.level || 0) === l) { const k = b.blocks.find(q => q.id === o.block), def = { ...OPENINGS[o.kind], ...(o.w ? { w: o.w } : {}) }; if (k) (def.sill < 0.1 && def.fill !== 'glass' ? doors : panes).push({ p: openingAnchor(plain, k, o), w: def.w }); }
        for (const w of inner) for (const o of w.openings || []) doors.push({ p: G.lerp(w.path[0], w.path[1], o.at), w: OPENINGS[o.kind].w });
        const stairs = (b.stairs || []).filter(s => (s.level || 0) === l || (s.level || 0) === l - 1).map(s => { const run = num(s.run, 4.4), c = s.kind === 'spiral' ? [s.x, s.y] : [s.x + turn([run / 2, 0], s.yaw || 0)[0], s.y + turn([run / 2, 0], s.yaw || 0)[1]]; return s.kind === 'spiral' ? [c[0] - 2.4, c[1] - 2.4, c[0] + 2.4, c[1] + 2.4] : boxAt(c, run + 2.4, num(s.width, 1.4), s.yaw || 0); });
        const holes = (b.hatches || []).filter(h => (h.level || 1) === l).flatMap(h => h.shape === 'rects' ? h.rects.map(([x, y, w, d]) => [x, y, x + w, y + d]) : [[h.x - (h.r || 0), h.y - (h.r || 0), h.x + (h.r || h.w), h.y + (h.r || h.d)]]);

        const left = new Set(solid.filter(p => !stays(p) || DESK.test(nameOf(p)))), groups = [];
        while (left.size) {
            const first = left.values().next().value, yaw = first.yaw || 0, group = [first]; left.delete(first);
            for (let i = 0; i < group.length; i++) for (const q of [...left]) { const v = turn([q.x - group[i].x, q.y - group[i].y], -yaw); if ((q.yaw || 0) === yaw && Math.abs(v[1]) < 0.2 && Math.abs(v[0]) < (sizeOf(q)[0] + sizeOf(group[i])[0]) / 2 + 0.15) { left.delete(q); group.push(q); } }
            const at = [first.x, first.y], us = group.map(p => turn([p.x - at[0], p.y - at[1]], -yaw)[0]), lo = Math.min(...group.map((p, i) => us[i] - sizeOf(p)[0] / 2)), hi = Math.max(...group.map((p, i) => us[i] + sizeOf(p)[0] / 2)), mid = turn([(lo + hi) / 2, 0], yaw);
            groups.push({ group, yaw, c: [at[0] + mid[0], at[1] + mid[1]], w: hi - lo, d: Math.max(...group.map(p => sizeOf(p)[1])), tall: Math.max(...group.map(p => sizeOf(p)[2])) });
        }
        const fixed = solid.filter(p => stays(p) && !DESK.test(nameOf(p))).map(p => boxAt([p.x, p.y], sizeOf(p)[0], sizeOf(p)[1], p.yaw || 0)), loose = items.filter(p => !solid.includes(p)), claimed = new Set();
        for (const g of groups.sort((a, b2) => b2.w * b2.d - a.w * a.d)) {
            let best = null;
            const desk = shared && DESK.test(nameOf(g.group[0]));
            if (desk) {
                const free = (c, yaw) => { const seat = boxAt(c, g.w, g.d + 2.5, yaw); return [[seat[0], seat[1]], [seat[2], seat[1]], [seat[2], seat[3]], [seat[0], seat[3]], c].every(q => G.pointInArea(area, ...q)) && !fixed.some(f => overlaps(seat, f)) && !stairs.some(f => overlaps(seat, f)) && !holes.some(f => overlaps(seat, f, 0.2)) && !doors.some(o => overlaps(seat, [o.p[0] - 1, o.p[1] - 1, o.p[0] + 1, o.p[1] + 1])) && !inner.some(w => crosses(g.c, c, ...w.path) || overlaps(seat, [Math.min(w.path[0][0], w.path[1][0]), Math.min(w.path[0][1], w.path[1][1]), Math.max(w.path[0][0], w.path[1][0]), Math.max(w.path[0][1], w.path[1][1])], 0.05)); };
                for (const yaw of [g.yaw, (g.yaw + 90) % 360]) for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) { const c = [g.c[0] + i * 0.5, g.c[1] + j * 0.5], score = Math.hypot(i, j) * 0.5 + (yaw === g.yaw ? 0 : 1.5); if ((!best || score < best.score - 1e-6) && free(c, yaw)) best = { score, c, yaw, box: boxAt(c, g.w, g.d + 1.6, yaw) }; }
            }
            if (!best) for (const s of lines) {
                const u = [(s.e[0] - s.a[0]) / s.L, (s.e[1] - s.a[1]) / s.L], yaw = Math.round(Math.atan2(-s.n[0], s.n[1]) / G.DEG);
                if (yaw % 90) continue;
                const half = g.w / 2, along0 = u[0] ? s.a[0] * u[0] : s.a[1] * u[1];
                for (let k = Math.ceil(along0 + s.t + half - 1); k <= along0 + s.L; k += 0.5) {
                    const t = k - along0; if (t < half + 0.28 || t > s.L - half - 0.28) continue;
                    const off = s.t + g.d / 2 + 0.03, c = [s.a[0] + u[0] * t + s.n[0] * off, s.a[1] + u[1] * t + s.n[1] * off], box = boxAt(c, g.w, g.d, yaw);
                    if ([[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]].some(q => !G.pointInArea(area, ...q))) continue;
                    if (fixed.some(f => overlaps(box, f, 0.04)) || stairs.some(f => overlaps(box, f, 0.05)) || holes.some(f => overlaps(box, f, 0.4)) || doors.some(o => overlaps(box, [o.p[0] - o.w / 2 - 0.35, o.p[1] - o.w / 2 - 0.35, o.p[0] + o.w / 2 + 0.35, o.p[1] + o.w / 2 + 0.35], 0.25))) continue;
                    if (g.tall > 1.2 && panes.some(o => overlaps(box, [o.p[0] - o.w / 2, o.p[1] - o.w / 2, o.p[0] + o.w / 2, o.p[1] + o.w / 2]) && Math.abs((o.p[0] - c[0]) * s.n[0] + (o.p[1] - c[1]) * s.n[1]) < g.d)) continue;
                    if (inner.some(w => crosses(g.c, c, ...w.path) || overlaps(box, [Math.min(w.path[0][0], w.path[1][0]) - 0.05, Math.min(w.path[0][1], w.path[1][1]) - 0.05, Math.max(w.path[0][0], w.path[1][0]) + 0.05, Math.max(w.path[0][1], w.path[1][1]) + 0.05]))) continue;
                    const turnBy = Math.abs(((yaw - g.yaw) % 360 + 540) % 360 - 180), score = G.dist(c, g.c) + turnBy / 90 * 0.8;
                    if (!best || score < best.score - 1e-6) best = { score, c, yaw, box };
                }
            }
            if (!best) { fixed.push(boxAt(g.c, g.w, g.d, g.yaw)); continue; }
            const move = p => { const q = turn(turn([p.x - g.c[0], p.y - g.c[1]], -g.yaw), best.yaw); p.x = r2(best.c[0] + q[0]); p.y = r2(best.c[1] + q[1]); p.yaw = ((p.yaw || 0) + best.yaw - g.yaw + 720) % 360; };
            const near = loose.filter(p => { if (claimed.has(p) || /sconce|vent|sign|pendant|ceiling|awning|rug/.test(nameOf(p))) return false; const v = turn([p.x - g.c[0], p.y - g.c[1]], -g.yaw); return Math.abs(v[0]) < g.w / 2 + 0.3 && v[1] > -g.d / 2 - 0.2 && v[1] < g.d / 2 + 1.1; });
            if (desk && best.box) {
                const seats = loose.filter(p => { if (!/chair/.test(nameOf(p))) return false; const v = turn([p.x - g.c[0], p.y - g.c[1]], -g.yaw); return Math.abs(v[0]) < g.w / 2 + 0.6 && Math.abs(v[1]) < g.d / 2 + 1.5; }); seats.forEach(p => claimed.add(p)); near.splice(0, near.length, ...near.filter(p => !seats.includes(p)));
                b.props = b.props.filter(p => !seats.includes(p));
                const places = Math.max(1, Math.round(g.w)), used = new Set(b.props.map(p => p.id)), h = g.group[0].h; let n = 1;
                for (let i = 0; i < places; i++) for (const side of [1, -1]) {
                    const v = turn([(i + 0.5) * g.w / places - g.w / 2, side * (g.d / 2 + 0.42)], best.yaw); while (used.has(`c${n}`)) n++; used.add(`c${n}`);
                    b.props.push({ id: `c${n}`, kind: 'chair', x: r2(best.c[0] + v[0]), y: r2(best.c[1] + v[1]), yaw: (best.yaw + (side > 0 ? 180 : 0) + 720) % 360, ...(h != null ? { h } : { level: l }) });
                }
            }
            g.group.forEach(move); near.forEach(p => { claimed.add(p); move(p); }); fixed.push(best.box);
        }
    }
    return b;
}
