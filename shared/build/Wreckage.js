import { rotatePt, DEG } from './Geometry.js';

const plan = b => { const boxes = (b.blocks || []).filter(k => k.shape === 'box' && !k.rot); return boxes.length ? [Math.max(...boxes.map(k => (k.x || 0) + k.w)), Math.max(...boxes.map(k => (k.y || 0) + k.d))] : null; };
const ways = b => [...(b.stairs || []).flatMap(t => { const d = rotatePt([1, 0], (t.yaw || 0) * DEG), run = t.kind === 'spiral' ? 0 : t.run ?? 4; return [0, 0.25, 0.5, 0.75, 1, 1.25].map(k => [t.x + d[0] * run * k, t.y + d[1] * run * k]); }), ...(b.ladders || []).map(l => [l.x, l.y])];

export function wreck(s, b, { r = 3, deep = 0.5 } = {}) {
    const size = plan(b); if (!size) return false;
    const [w, d] = size, top = Math.max(1, b.levels?.length || 1), keep = ways(b);
    const spots = [[0, 0], [w, 0], [0, d], [w, d], [w / 2, 0], [w / 2, d], [0, d / 2], [w, d / 2]].map(p => ({ p, room: Math.min(99, ...keep.map(q => Math.hypot(q[0] - p[0], q[1] - p[1]))) })).filter(q => q.room > r + 1.3);
    if (!spots.length) return false;
    const { p } = s.pick(spots.slice(0, 6)), scars = b.scars ||= [];
    scars.push({ id: `scar${scars.length + 1}`, x: p[0], y: p[1], level: top - 1, r: Math.round(r * 10) / 10 });
    if (top > 1 && s.chance(deep)) scars.push({ id: `scar${scars.length + 1}`, x: p[0], y: p[1], level: top - 2, r: Math.round(r * 8) / 10 });
    return true;
}
export function shell(s, count, size = 3) {
    const list = s.shuffle(s.map.buildings.filter(b => !b.structure && !b.solid && !b.scars && b.blocks?.length && b.material !== 'glass' && !b.dark));
    let done = 0; for (const b of list) { if (done >= count) break; if (wreck(s, b, { r: size * s.span(0.8, 1.25) })) done++; }
    return done;
}
