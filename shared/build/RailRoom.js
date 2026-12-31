import * as G from './Geometry.js';
import { FOOTPRINTS, SLICE } from './Footprints.js';
import { boxOf, HARD, inRing, pushOut, railed } from './Overlaps.js';

const CELL = 3, AIR = 0.03, TOUCH = 0.02, FAR = 1.6, WOOD = 2.8, STEP = 0.15, BLOCKADE = /^(sandbags|barrier|barrier_long|barricade|rubble|jersey)$/, ROUND = /^(w_)?(tree|conifer|cypress|shrub|mushroom|stump)/, SOFT = /rug/, LEAD = /^(w_)?(track|buttress|taproot|roots|portal|rift)/, SHRINK = [1, 0.85, 0.7];
const four = ([x0, y0, x1, y1]) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
export function slicesOf(model, size = null) {
    const k = model.scale || 1, out = []; for (const [id, dx, dy, dh = 0, own = 1] of model.pieces || []) {
        const s = k * own, list = FOOTPRINTS[id] || (size?.[0] ? Array.from({ length: Math.max(1, Math.ceil(size[2] / SLICE)) }, () => [-size[0] / 2, -size[1] / 2, size[0] / 2, size[1] / 2]) : []);
        list.forEach((q, i) => { if (q) out.push({ z0: model.at[2] + dh * k + i * SLICE * s, z1: model.at[2] + dh * k + (i + 1) * SLICE * s, ring: G.place(four(q).map(p => [p[0] * s + dx * k, p[1] * s + dy * k]), { x: model.at[0], y: model.at[1], rot: model.rot || 0 }) }); });
    } return out;
}
function railsOf(p) {
    const out = [], thick = (a, b, w) => { const L = G.dist(a, b) || 1, n = [-(b[1] - a[1]) / L * w, (b[0] - a[0]) / L * w]; return [[a[0] - n[0], a[1] - n[1]], [b[0] - n[0], b[1] - n[1]], [b[0] + n[0], b[1] + n[1]], [a[0] + n[0], a[1] + n[1]]]; };
    if (railed(p)) for (const q of p.line) out.push({ p, z0: p.h0 + 0.1, z1: p.h1 + 0.02, ring: thick(G.lerp(q[0], q[3], 0.5), G.lerp(q[1], q[2], 0.5), 0.05 + AIR) });
    if (p.kind === 'stair' && p.flight) {
        const { at, yaw, run, width, h0, h1, cheeks, sides = ['open', 'open'] } = p.flight, n = Math.max(1, Math.round(run / 0.5)), spot = (u, v) => G.place([[u, v]], { x: at[0], y: at[1], rot: yaw })[0], line = u => h0 + (h1 - h0) * Math.max(0, Math.min(1, u / run));
        for (const [i, k] of [-1, 1].entries()) { if (!cheeks && sides[i] === 'wall') continue; const v = k * (width / 2 + (cheeks ? 0.13 : -0.05)), w = (cheeks ? 0.18 : 0.05) + AIR, u0 = cheeks ? -0.25 : -0.15, u1 = run + (cheeks ? 0.3 : 0.15); for (let j = 0; j < n; j++) { const a = u0 + (u1 - u0) * j / n, b = u0 + (u1 - u0) * (j + 1) / n; out.push({ p, stair: true, z0: line(a) - (cheeks ? 0.6 : 0) + 0.12, z1: line(b) + 1, ring: thick(spot(a, v), spot(b, v), w) }); } }
    } return out;
}

export function clearRails({ parts, decor, lamps = [], lights = [], warn }) {
    const grid = () => { const cells = new Map(), each = (b, fn) => { for (let x = Math.floor(b[0] / CELL); x <= Math.floor(b[2] / CELL); x++) for (let y = Math.floor(b[1] / CELL); y <= Math.floor(b[3] / CELL); y++) fn(x * 4096 + y); }; return { put(q) { q.b = boxOf(q); each(q.b, k => { const l = cells.get(k); if (l) l.push(q); else cells.set(k, [q]); }); }, near(b) { const out = new Set(); each(b, k => { for (const q of cells.get(k) || []) if (!q.off && q.b[0] < b[2] && q.b[2] > b[0] && q.b[1] < b[3] && q.b[3] > b[1]) out.add(q); }); return out; } }; };
    const rails = grid(); for (const p of parts) for (const q of railsOf(p)) rails.put(q);
    const touches = list => { const out = []; for (const s of list) for (const r of rails.near(boxOf(s))) if (Math.min(s.z1, r.z1) - Math.max(s.z0, r.z0) > 0.04 && (pushOut(s.ring, r.ring)?.deep || 0) > TOUCH) out.push(r); return out; };
    const items = [...parts.filter(p => p.kind === 'prop' && p.model && !p.colossal).map(p => ({ p, model: p.model, kind: p.prop, ref: p.ref })), ...decor.filter(d => !d.ceiling && !d.hang).map(d => ({ d, model: d.model, kind: d.kind || d.model.pieces?.[0]?.[0] || '', ref: d.ref }))], cut = new Set(), gone = new Set(); let solids = null, floors = null, doors = null;
    const world = () => { if (solids) return; solids = grid(); floors = grid(); doors = []; for (const p of parts) for (const s of p.solids) { if (HARD.has(p.kind) || p.kind === 'prop') solids.put({ p, ring: s.ring, z0: s.z0, z1: s.z1 }); if (p.walk && !p.broken) floors.put({ ring: s.ring, top: s.topAt }); if (p.kind === 'door' || p.kind === 'wall' && p.opening && !(p.opening.sill > 0.1)) { const b = boxOf(s); doors.push([(b[0] + b[2]) / 2, (b[1] + b[3]) / 2, p.h0, Math.max(b[2] - b[0], b[3] - b[1]) / 2]); } } };
    const stands = (ring, h) => [...ring, [ring.reduce((n, p) => n + p[0], 0) / ring.length, ring.reduce((n, p) => n + p[1], 0) / ring.length]].every(([x, y]) => { let best = -1e9; for (const q of floors.near([x - 0.01, y - 0.01, x + 0.01, y + 0.01])) if (inRing(q.ring, x, y)) { const t = q.top(x, y); if (t < h + 0.3 && t > best) best = t; } return Math.abs(best - h) < 0.08; });
    const shifted = (model, by, k) => ({ ...model, at: [...G.roundPt([model.at[0] + by[0], model.at[1] + by[1]]), model.at[2]], ...(k === 1 ? {} : { scale: Math.round((model.scale || 1) * k * 100) / 100 }) });
    for (const it of items) {
        const size = it.p ? (b => [b[2] - b[0], b[3] - b[1], it.p.solids[0].z1 - it.p.solids[0].z0])(boxOf({ ring: G.place(it.p.solids[0].ring, { rot: -(it.model.rot || 0) }) })).map(v => v / (it.model.scale || 1)) : null, now = slicesOf(it.model, size); if (!now.length) continue; const hits = touches(now); if (!hits.length) continue;
        const wide = boxOf(now[0]), area = (wide[2] - wide[0]) * (wide[3] - wide[1]); if (LEAD.test(it.kind) || it.p && !ROUND.test(it.kind) && (area > 9 || /^w_/.test(it.kind) && area > 2)) { for (const r of hits) if (!r.stair) { cut.add(it); break; } if (/track/.test(it.kind) && hits.some(r => r.stair) && it.d) { gone.add(it); cut.delete(it); } continue; }
        world(); const [x, y, h] = it.model.at, near = (px, py) => Math.min(9, ...doors.filter(d => Math.abs(d[2] - h) < 1).map(d => Math.hypot(d[0] - px, d[1] - py) - d[3])), was = near(x, y), base = now.filter(s => s.z0 < h + 0.3), foot = it.p ? it.p.solids[0].ring : base[0]?.ring || now[0].ring, tall = it.p ? Math.max(...it.p.solids.map(s => s.z1)) : h + 0.9, on = decor.filter(d => d !== it.d && d.model.at[2] > h + 0.2 && d.model.at[2] < tall + 0.6 && inRing(foot, d.model.at[0], d.model.at[1]));
        const fits = (by, k) => { const m = shifted(it.model, by, k), list = slicesOf(m, size), ring = foot.map(p => [x + by[0] + (p[0] - x) * k, y + by[1] + (p[1] - y) * k]); if (touches(list).length || !stands(ring, h)) return null; const now2 = near(x + by[0], y + by[1]); if (now2 < 0.9 && now2 < was) return null; for (const q of solids.near(boxOf({ ring }))) if (q.p !== it.p && Math.min(tall, q.z1) - Math.max(h, q.z0) > 0.15 && (pushOut(ring, q.ring)?.deep || 0) > 0.04) return null; return { m, ring }; };
        let best = null; for (const k of ROUND.test(it.kind) || SOFT.test(it.kind) ? SHRINK : [1]) { if (k !== 1) best = fits([0, 0], k); for (let r = STEP; r <= (ROUND.test(it.kind) ? WOOD : FAR) && !best; r += STEP) for (let i = 0; i < 16 && !best; i++) { const a = i / 16 * Math.PI * 2; best = fits([Math.cos(a) * r, Math.sin(a) * r], k); } if (best) break; }
        if (!best) { if (BLOCKADE.test(it.kind) || it.p?.hp === 0xffff) continue; gone.add(it); for (const d of on) { const o = items.find(q => q.d === d); if (o) gone.add(o); } warn(it.ref, `${it.kind} has no room beside a railing and was left out.`); continue; }
        const by = [best.m.at[0] - x, best.m.at[1] - y], light = q => q.ref === it.ref; for (const q of [...lamps, ...lights]) if (light(q)) { q.x += by[0]; q.y += by[1]; } for (const d of on) { d.model = shifted(d.model, by, 1); const o = items.find(q => q.d === d); if (o) o.model = d.model; }
        it.model = best.m; if (it.d) it.d.model = best.m; else { const k = (best.m.scale || 1) / (it.p.model.scale || 1); it.p.model = best.m; it.p.solids = it.p.solids.map(s => G.solid(s.ring.map(p => G.roundPt([x + by[0] + (p[0] - x) * k, y + by[1] + (p[1] - y) * k])), s.z0, h + (s.z1 - h) * k)); for (const s of it.p.solids) solids.put({ p: it.p, ring: s.ring, z0: s.z0, z1: s.z1 }); }
    }
    const lost = new Set([...gone].map(i => i.p || i.d)), refs = new Set([...gone].map(i => i.ref)); for (const list of [lamps, lights]) for (let i = list.length - 1; i >= 0; i--) if (list[i].ref && refs.has(list[i].ref)) list.splice(i, 1);
    for (let i = decor.length - 1; i >= 0; i--) if (lost.has(decor[i])) decor.splice(i, 1);
    return { parts: lost.size ? parts.filter(p => !lost.has(p)) : parts, blocks: [...cut].flatMap(i => slicesOf(i.model)) };
}
