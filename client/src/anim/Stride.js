const WIDTH = 0.24, STEP = 0.12, LOOK = 16;

function openLine(store, a, b, from, memo) {
    const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy); if (l < 1e-6) return true;
    const sx = -dy / l * WIDTH, sy = dx / l * WIDTH, ways = c => { const k = `${c.x},${c.y},${c.z}`; if (!memo.has(k)) memo.set(k, store.links(c).filter(t => t.kind === 'walk')); return memo.get(k); };
    let cur = from;
    for (let s = 0; s <= l + 1e-6; s = s < l && s + STEP > l ? l : s + STEP) {
        const x = a.x + dx * s / l, y = a.y + dy * s / l, cx = Math.floor(x), cy = Math.floor(y);
        if (cx !== cur.x || cy !== cur.y) { const next = ways(cur).find(t => t.x === cx && t.y === cy); if (!next) return false; cur = next; }
        if (s > 0.5 && s < l - 0.5) for (const k of [1, -1]) { const ox = Math.floor(x + sx * k), oy = Math.floor(y + sy * k); if ((ox !== cur.x || oy !== cur.y) && !ways(cur).some(t => t.x === ox && t.y === oy)) return false; }
        if (s >= l) break;
    }
    return cur;
}

export function easePath(store, path, kinds = null, { stand = null, start = null, keep = null } = {}) {
    const pts = path.map(p => ({ x: p.x + 0.5, y: p.y + 0.5, z: p.z })), n = pts.length; if (n < 2) return pts;
    if (start) Object.assign(pts[0], start); if (stand) { pts[n - 1].x += stand.ox; pts[n - 1].y += stand.oy; }
    if (!store?.links) return pts;
    const memo = new Map(), walk = i => (kinds ? kinds[i] === 'walk' : store.stepKind(path[i], path[i + 1]) === 'walk');
    for (let i = 0; i < n - 1;) {
        let reach = i + 1;
        for (let j = i + 1; j < n && j - i <= LOOK && walk(j - 1); j++) { const end = j > i + 1 && openLine(store, pts[i], pts[j], path[i], memo); if (end && Math.abs(end.z - path[j].z) < 0.01) reach = j; if (keep?.some(v => v.x === path[j].x && v.y === path[j].y && Math.abs(v.z - path[j].z) < 0.3)) break; }
        for (let k = i + 1; k < reach; k++) { const t = (k - i) / (reach - i); pts[k].x = pts[i].x + (pts[reach].x - pts[i].x) * t; pts[k].y = pts[i].y + (pts[reach].y - pts[i].y) * t; }
        i = reach;
    }
    return pts;
}
