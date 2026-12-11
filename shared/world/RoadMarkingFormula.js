export const MARKING_FORMULA = Object.freeze({
    line: 0.12,
    dash: 1.8,
    period: 3,
    alleyMax: 3,
    doubleFrom: 7,
    lanesFrom: 10,
    carriageMax: 16,
    edgeInset: 0.28,
    centreGap: 0.11,
    zebraBar: 0.45,
    zebraGap: 0.4,
    zebraInset: 0.3,
    stopDepth: 0.3,
    mergeMax: 4
});

const F = MARKING_FORMULA;

function runsOf(W, D, roadZ) {
    const h = new Int32Array(W * D * 2).fill(-1), v = new Int32Array(W * D * 2).fill(-1);
    for (let y = 0; y < D; y++) {
        let x = 0;
        while (x < W) {
            const z = roadZ(x, y);
            if (z < 0) { x++; continue; }
            let e = x; while (e + 1 < W && roadZ(e + 1, y) === z) e++;
            for (let i = x; i <= e; i++) { h[(i + y * W) * 2] = x; h[(i + y * W) * 2 + 1] = e; }
            x = e + 1;
        }
    }
    for (let x = 0; x < W; x++) {
        let y = 0;
        while (y < D) {
            const z = roadZ(x, y);
            if (z < 0) { y++; continue; }
            let e = y; while (e + 1 < D && roadZ(x, e + 1) === z) e++;
            for (let i = y; i <= e; i++) { v[(x + i * W) * 2] = y; v[(x + i * W) * 2 + 1] = e; }
            y = e + 1;
        }
    }
    return { h, v };
}

function dashSpans(a0, a1) {
    const out = [];
    for (let k = Math.floor(a0 / F.period) - 1; k * F.period < a1; k++) {
        const s = Math.max(a0, k * F.period), e = Math.min(a1, k * F.period + F.dash);
        if (e - s > 0.05) out.push([s, e]);
    }
    return out;
}

export function classifyRoadCells(W, D, roadZ) {
    const { h, v } = runsOf(W, D, roadZ), kind = new Uint8Array(W * D), rawX = new Uint8Array(W * D), rawY = new Uint8Array(W * D);
    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) {
        const i = x + y * W;
        if (roadZ(x, y) < 0) continue;
        const hLen = h[i * 2 + 1] - h[i * 2] + 1, vLen = v[i * 2 + 1] - v[i * 2] + 1;
        rawX[i] = vLen >= 2 && vLen <= F.carriageMax && (hLen > F.carriageMax || hLen >= vLen + 2) ? 1 : 0;
        rawY[i] = hLen >= 2 && hLen <= F.carriageMax && (vLen > F.carriageMax || vLen >= hLen + 2) ? 1 : 0;
    }
    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) {
        const i = x + y * W;
        if (roadZ(x, y) < 0) continue;
        let isX = !!rawX[i], isY = !!rawY[i];
        if (isX) for (let yy = v[i * 2]; yy <= v[i * 2 + 1]; yy++) if (rawY[x + yy * W] && !rawX[x + yy * W]) { isX = false; break; }
        if (isY) for (let xx = h[i * 2]; xx <= h[i * 2 + 1]; xx++) if (rawX[xx + y * W] && !rawY[xx + y * W]) { isY = false; break; }
        const hLen = h[i * 2 + 1] - h[i * 2] + 1, vLen = v[i * 2 + 1] - v[i * 2] + 1;
        kind[i] = isX && isY ? (vLen <= hLen ? 1 : 2) : isX ? 1 : isY ? 2 : 3;
    }
    return { kind, h, v };
}

export function junctionMask(W, D, kind) {
    const mask = new Uint8Array(W * D), seen = new Uint8Array(W * D);
    for (let start = 0; start < W * D; start++) {
        if (kind[start] !== 3 || seen[start]) continue;
        const comp = [start], sides = new Set();
        seen[start] = 1;
        for (let q = 0; q < comp.length; q++) {
            const i = comp[q], x = i % W, y = (i - x) / W;
            for (const [dx, dy, side] of [[1, 0, 'e'], [-1, 0, 'w'], [0, 1, 's'], [0, -1, 'n']]) {
                const nx = x + dx, ny = y + dy;
                if (nx < 0 || ny < 0 || nx >= W || ny >= D) continue;
                const j = nx + ny * W;
                if (kind[j] === 3 && !seen[j]) { seen[j] = 1; comp.push(j); }
                else if ((kind[j] === 1 && dx) || (kind[j] === 2 && dy)) sides.add(side);
            }
        }
        if (sides.size >= 2) for (const i of comp) mask[i] = 1;
    }
    return mask;
}

export function planMarkings(W, D, roadZ) {
    const { kind, h, v } = classifyRoadCells(W, D, roadZ);
    const junction = junctionMask(W, D, kind);
    const out = { centre: [], lines: [], bars: [], stops: [] };
    const axes = [
        { k: 1, run: v, cell: (a, b) => [a, b], len: W },
        { k: 2, run: h, cell: (a, b) => [b, a], len: D }
    ];
    for (const ax of axes) {
        const sections = new Map();
        for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) {
            const i = x + y * W;
            if (kind[i] !== ax.k) continue;
            const along = ax.k === 1 ? x : y, lo = ax.run[i * 2], hi = ax.run[i * 2 + 1];
            const key = `${along},${lo}`;
            if (!sections.has(key)) sections.set(key, { along, lo, hi, z: roadZ(x, y), cells: 0 });
            sections.get(key).cells++;
        }
        const at = (along, across) => ax.cell(along, across);
        const isSection = (along, lo) => sections.has(`${along},${lo}`);
        const mouthToward = (s, dir) => {
            let road = 0, into = 0;
            for (let c = s.lo; c <= s.hi; c++) {
                const [x, y] = at(s.along + dir, c);
                if (x < 0 || y < 0 || x >= W || y >= D || roadZ(x, y) < 0) continue;
                road++;
                if (junction[x + y * W] || (kind[x + y * W] !== 3 && kind[x + y * W] !== ax.k)) into++;
            }
            return road * 2 >= s.hi - s.lo + 1 && into * 2 >= s.hi - s.lo + 1;
        };
        const rect = (a0, a1, c0, c1, z, extra) => {
            const [x0, y0] = ax.k === 1 ? [a0, c0] : [c0, a0], [x1, y1] = ax.k === 1 ? [a1, c1] : [c1, a1];
            return { x0, y0, x1, y1, z, axis: ax.k === 1 ? 'x' : 'y', ...extra };
        };
        for (const s of sections.values()) {
            const w = s.hi - s.lo + 1;
            if (w <= F.alleyMax) continue;
            const c = s.lo + w / 2, a0 = s.along, a1 = s.along + 1;
            const mouth = [1, -1].find(dir => mouthToward(s, dir));
            if (mouth) {
                for (let o = s.lo + F.zebraInset; o + F.zebraBar <= s.hi + 1 - F.zebraInset + 1e-6; o += F.zebraBar + F.zebraGap)
                    out.bars.push(rect(a0 + 0.12, a1 - 0.12, o, o + F.zebraBar, s.z, { kind: 'zebra' }));
                const back = s.along - mouth;
                if (isSection(back, s.lo) && !mouthToward({ ...s, along: back }, -mouth)) {
                    const right = ax.k === 1 ? mouth : -mouth;
                    const [c0, c1] = right > 0 ? [c + 0.15, s.hi + 1 - 0.25] : [s.lo + 0.25, c - 0.15];
                    const b0 = mouth > 0 ? back + 1 - F.stopDepth - 0.05 : back + 0.05;
                    out.stops.push(rect(b0, b0 + F.stopDepth, c0, c1, s.z, { kind: 'stop' }));
                }
                continue;
            }
            if (w < F.doubleFrom) {
                for (const [d0, d1] of dashSpans(a0, a1)) out.centre.push(rect(d0, d1, c - F.line / 2, c + F.line / 2, s.z, { kind: 'centre', color: 'white' }));
                continue;
            }
            for (const off of [-F.centreGap, F.centreGap]) out.lines.push(rect(a0, a1, c + off - F.line / 2, c + off + F.line / 2, s.z, { kind: 'centre', color: 'yellow' }));
            for (const e of [s.lo + F.edgeInset, s.hi + 1 - F.edgeInset]) out.lines.push(rect(a0, a1, e - F.line / 2, e + F.line / 2, s.z, { kind: 'edge', color: 'white' }));
            if (w >= F.lanesFrom) for (const lane of [c - w / 4, c + w / 4])
                for (const [d0, d1] of dashSpans(a0, a1)) out.centre.push(rect(d0, d1, lane - F.line / 2, lane + F.line / 2, s.z, { kind: 'lane', color: 'white' }));
        }
    }
    return { centre: mergeRects(out.centre), lines: mergeRects(out.lines), bars: out.bars, stops: out.stops, kind, junction };
}

export function mergeRects(list) {
    const groups = new Map();
    for (const r of list) {
        const key = r.axis === 'x' ? `x|${r.z}|${r.y0.toFixed(3)}|${r.y1.toFixed(3)}|${r.color}|${r.kind}` : `y|${r.z}|${r.x0.toFixed(3)}|${r.x1.toFixed(3)}|${r.color}|${r.kind}`;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(r);
    }
    const out = [];
    for (const g of groups.values()) {
        const along = g[0].axis === 'x' ? ['x0', 'x1'] : ['y0', 'y1'];
        g.sort((a, b) => a[along[0]] - b[along[0]]);
        let cur = null;
        for (const r of g) {
            if (cur && Math.abs(cur[along[1]] - r[along[0]]) < 1e-6 && r[along[1]] - cur[along[0]] <= F.mergeMax) cur[along[1]] = r[along[1]];
            else { if (cur) out.push(cur); cur = { ...r }; }
        }
        if (cur) out.push(cur);
    }
    return out;
}

const STREET_KEYS = new Set(['asphalt', 'road', 'road_mark']);

export function streetClearance(store, reach = 2, corner = 4) {
    const W = store.width, D = store.depth;
    const roadZ = (x, y) => { if (x < 0 || y < 0 || x >= W || y >= D) return -1; const z = store.topSolid(x, y); return z >= 0 && STREET_KEYS.has(store.material(x, y, z).key) ? z : -1; };
    const { kind } = classifyRoadCells(W, D, roadZ), junction = junctionMask(W, D, kind);
    const box = new Set(), near = new Set(), seen = new Uint8Array(W * D);
    const mark = (cx, cy, r) => { for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) near.add(`${cx + dx},${cy + dy}`); };
    for (let start = 0; start < W * D; start++) {
        if (!junction[start] || seen[start]) continue;
        const comp = [start]; seen[start] = 1;
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (let q = 0; q < comp.length; q++) {
            const i = comp[q], x = i % W, y = (i - x) / W;
            box.add(`${x},${y}`); mark(x, y, reach);
            x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy, j = nx + ny * W; if (nx >= 0 && ny >= 0 && nx < W && ny < D && junction[j] && !seen[j]) { seen[j] = 1; comp.push(j); } }
        }
        for (const [cx, cy] of [[x0 - 1, y0 - 1], [x1 + 1, y0 - 1], [x0 - 1, y1 + 1], [x1 + 1, y1 + 1]]) mark(cx, cy, corner - 1);
    }
    return { box, near };
}
