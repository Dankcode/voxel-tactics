import * as THREE from 'three';
import { overlayHeightAt } from '../render/Ground.js';

const NEAR = 1.15, WELD = 0.42, HOVER = 0.05, R = 4, PAD = 2, ISO = 0.52, FAR = 1.2;
const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1]], CORNERS = [[0, 0], [1, 0], [1, 1], [0, 1]];

export function sheetsOf(entries) {
    const columns = new Map(), sheets = [];
    for (const e of entries) { const k = `${e.n.x},${e.n.y}`; if (!columns.has(k)) columns.set(k, []); columns.get(k).push(e); }
    const beside = (n, dx, dy) => columns.get(`${n.x + dx},${n.y + dy}`)?.filter(e => Math.abs(e.n.z - n.z) <= NEAR).sort((a, b) => Math.abs(a.n.z - n.z) - Math.abs(b.n.z - n.z))[0];
    for (const root of entries) {
        if (root.sheet) continue;
        const sheet = { cells: new Map() }, queue = [root]; root.sheet = sheet; sheet.cells.set(`${root.n.x},${root.n.y}`, root);
        for (let i = 0; i < queue.length; i++) for (const [dx, dy] of AROUND) {
            const next = beside(queue[i].n, dx, dy), k = next && `${next.n.x},${next.n.y}`;
            if (!next || next.sheet || sheet.cells.has(k)) continue;
            next.sheet = sheet; sheet.cells.set(k, next); queue.push(next);
        }
        sheets.push(sheet);
    }
    return { sheets, beside };
}

export function cellPlane(n) {
    const at = [], us = [0.12, 0.5, 0.88]; let sum = 0;
    for (const v of us) for (const u of us) { let h = overlayHeightAt(n.x + u, n.y + v, n.z); if (Math.abs(h - n.z - 1) > 0.95) h = n.z + 1; at.push([u - 0.5, v - 0.5, h]); sum += h; }
    const mean = sum / 9, w = us.reduce((s, u) => s + (u - 0.5) ** 2, 0) * 3, gx = at.reduce((s, [u, , h]) => s + u * h, 0) / w, gy = at.reduce((s, [, v, h]) => s + v * h, 0) / w;
    let over = 0, off = 0; for (const [u, v, h] of at) { const r = h - (mean + gx * u + gy * v); over = Math.max(over, r); off = Math.max(off, Math.abs(r)); }
    if (off > 0.4) return { corners: CORNERS.map(() => mean + over), flat: false };
    const lift = over > 0.03 ? over : 0;
    return { corners: CORNERS.map(([u, v]) => mean + gx * (u - 0.5) + gy * (v - 0.5) + lift), flat: Math.abs(gx) + Math.abs(gy) < 0.02 };
}

function weld(sheet) {
    const joints = new Map();
    for (const e of sheet.cells.values()) {
        e.plane = cellPlane(e.n);
        CORNERS.forEach(([u, v], i) => { const k = `${e.n.x + u},${e.n.y + v}`; if (!joints.has(k)) joints.set(k, []); joints.get(k).push({ e, i, h: e.plane.corners[i] }); });
    }
    for (const list of joints.values()) {
        list.sort((a, b) => a.h - b.h);
        for (let i = 0; i < list.length;) { let j = i + 1; while (j < list.length && list[j].h - list[j - 1].h < WELD) j++; const top = list[j - 1].h, mid = (list[i].h + top) / 2; for (let k = i; k < j; k++) list[k].e.plane.corners[list[k].i] = mid; i = j; }
    }
}
const heightIn = (c, u, v) => (c[0] * (1 - u) + c[1] * u) * (1 - v) + (c[3] * (1 - u) + c[2] * u) * v;

function outline(inside, x0, y0, W, D) {
    const w = W * R + 1, d = D * R + 1, raw = new Float32Array((W * R) * (D * R)), row = W * R;
    for (let cy = 0; cy < D; cy++) for (let cx = 0; cx < W; cx++) if (inside(x0 + cx, y0 + cy)) for (let j = 0; j < R; j++) raw.fill(1, (cy * R + j) * row + cx * R, (cy * R + j) * row + cx * R + R);
    const H = D * R, soft = (src, dx, dy) => { const out = new Float32Array(src.length); for (let y = 0; y < H; y++) for (let x = 0; x < row; x++) { let s = 0; for (let k = -2; k <= 2; k++) { const a = x + dx * k, b = y + dy * k; if (a >= 0 && b >= 0 && a < row && b < H) s += src[b * row + a]; } out[y * row + x] = s / 5; } return out; };
    const blur = soft(soft(raw, 1, 0), 0, 1), f = new Float32Array(w * d);
    for (let y = 0; y < d; y++) for (let x = 0; x < w; x++) { let s = 0, c = 0; for (const [a, b] of [[x - 1, y - 1], [x, y - 1], [x - 1, y], [x, y]]) { if (a >= 0 && b >= 0 && a < row && b < H) s += blur[b * row + a]; c++; } f[y * w + x] = s / c; }
    const segs = [], mix = (a, b) => (ISO - a) / (b - a || 1e-6);
    for (let y = 0; y < d - 1; y++) for (let x = 0; x < w - 1; x++) {
        const a = f[y * w + x], b = f[y * w + x + 1], c = f[(y + 1) * w + x + 1], e = f[(y + 1) * w + x], code = (a > ISO) | (b > ISO) << 1 | (c > ISO) << 2 | (e > ISO) << 3; if (!code || code === 15) continue;
        const top = [x + mix(a, b), y], right = [x + 1, y + mix(b, c)], low = [x + mix(e, c), y + 1], left = [x, y + mix(a, e)];
        const add = (p, q) => segs.push([p[0] / R, p[1] / R, q[0] / R, q[1] / R]);
        switch (code) {
            case 1: case 14: add(left, top); break; case 2: case 13: add(top, right); break; case 4: case 11: add(right, low); break; case 8: case 7: add(low, left); break;
            case 3: case 12: add(left, right); break; case 6: case 9: add(top, low); break; case 5: add(left, top); add(right, low); break; case 10: add(top, right); add(low, left); break;
        }
    }
    const bins = new Map();
    for (const s of segs) { const k = Math.floor((s[1] + s[3]) / 2) * W + Math.floor((s[0] + s[2]) / 2); if (!bins.has(k)) bins.set(k, []); bins.get(k).push(s); }
    const far = new Float32Array(w * d).fill(FAR);
    for (let y = 0; y < d; y++) for (let x = 0; x < w; x++) {
        const px = x / R, py = y / R, bx = Math.floor(px), by = Math.floor(py); let best = FAR * FAR;
        for (let j = by - 1; j <= by + 1; j++) for (let i = bx - 1; i <= bx + 1; i++) for (const s of i < 0 || i >= W ? [] : bins.get(j * W + i) || []) {
            const vx = s[2] - s[0], vy = s[3] - s[1], l = vx * vx + vy * vy, t = l ? Math.max(0, Math.min(1, ((px - s[0]) * vx + (py - s[1]) * vy) / l)) : 0, q = (s[0] + vx * t - px) ** 2 + (s[1] + vy * t - py) ** 2; if (q < best) best = q;
        }
        far[y * w + x] = Math.sqrt(best) * (f[y * w + x] > ISO ? 1 : -1);
    }
    return { far, w, at: (x, y) => far[Math.round((y - y0) * R) * w + Math.round((x - x0) * R)] };
}

export function flowZone(nodes, zones, { taken = [] } = {}) {
    const entries = []; for (const [k, zone] of zones) { const n = zone && nodes.get(k); if (n) entries.push({ n, zone }); }
    if (!entries.length) return null;
    const { sheets, beside } = sheetsOf(entries), pos = [], reach = [], idx = [], stood = new Map(taken.map(t => [`${t.x},${t.y}`, t.z]));
    for (const sheet of sheets) {
        weld(sheet);
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const { n } of sheet.cells.values()) { x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x); y1 = Math.max(y1, n.y); }
        x0 -= PAD; y0 -= PAD; const W = x1 - x0 + 1 + PAD, D = y1 - y0 + 1 + PAD, extra = new Map(), seats = new Set();
        const guest = (x, y) => { const k = `${x},${y}`; if (extra.has(k)) return extra.get(k); let found = null; for (const [dx, dy] of AROUND) { const own = sheet.cells.get(`${x + dx},${y + dy}`); if (!own) continue; const o = beside(own.n, -dx, -dy); if (o) { found = o.zone; break; } const z = stood.get(k); if (z !== undefined && Math.abs(z - own.n.z) <= NEAR) { found = own.zone; seats.add(k); break; } } extra.set(k, found); return found; };
        const zoneAt = (x, y) => sheet.cells.get(`${x},${y}`)?.zone || guest(x, y);
        const all = outline((x, y) => !!zoneAt(x, y), x0, y0, W, D), near = outline((x, y) => zoneAt(x, y) === 'blue', x0, y0, W, D);
        const put = (x, h, y, a, b) => { pos.push(x, h + HOVER, y); reach.push(a, b); return pos.length / 3 - 1; };
        const tile = (cx, cy, c, step) => {
            const m = Math.round(1 / step), base = pos.length / 3; let any = false;
            for (let j = 0; j <= m; j++) for (let i = 0; i <= m; i++) { const u = i * step, v = j * step, a = all.at(cx + u, cy + v); if (a > -0.3) any = true; put(cx + u, heightIn(c, Math.max(0, Math.min(1, u)), Math.max(0, Math.min(1, v))), cy + v, a, near.at(cx + u, cy + v)); }
            if (!any) { pos.length = base * 3; reach.length = base * 2; return; }
            for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const q = base + j * (m + 1) + i; idx.push(q, q + m + 1, q + 1, q + 1, q + m + 1, q + m + 2); }
        };
        const edgeCells = new Set();
        for (const [k, e] of sheet.cells) {
            const { x, y } = e.n, c = e.plane.corners; let calm = true;
            for (let j = 0; j <= R && calm; j++) for (let i = 0; i <= R; i++) if (all.at(x + i / R, y + j / R) < FAR || Math.abs(near.at(x + i / R, y + j / R)) < FAR) { calm = false; break; }
            tile(x, y, c, calm ? 1 : 1 / R);
            for (const [dx, dy] of AROUND) { const s = `${x + dx},${y + dy}`; if (!sheet.cells.has(s) && (!guest(x + dx, y + dy) || seats.has(s)) && !edgeCells.has(s)) { edgeCells.add(s); const lip = CORNERS.map(([u, v]) => heightIn(c, Math.max(0, Math.min(1, u + dx)), Math.max(0, Math.min(1, v + dy)))); let some = false; for (let j = 0; j <= R && !some; j++) for (let i = 0; i <= R; i++) if (all.at(x + dx + i / R, y + dy + j / R) > 0.01) { some = true; break; } if (some) tile(x + dx, y + dy, lip, 1 / R); } }
            for (const [dx, dy, p, q, r, t] of [[1, 0, 1, 2, 0, 3], [0, 1, 3, 2, 0, 1]]) {
                const o = sheet.cells.get(`${x + dx},${y + dy}`); if (!o) continue; const d = o.plane.corners; if (Math.abs(c[p] - d[r]) < 0.03 && Math.abs(c[q] - d[t]) < 0.03) continue;
                const base = pos.length / 3; for (let i = 0; i <= R; i++) { const s = i / R, wx = dx ? x + 1 : x + s, wy = dx ? y + s : y + 1, a = all.at(wx, wy), b = near.at(wx, wy); put(wx, c[p] + (c[q] - c[p]) * s, wy, a, b); put(wx, d[r] + (d[t] - d[r]) * s, wy, a, b); if (i) { const k2 = base + i * 2; idx.push(k2 - 2, k2 - 1, k2, k2, k2 - 1, k2 + 1); } }
            }
        }
    }
    if (!idx.length) return null;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aReach', new THREE.Float32BufferAttribute(reach, 2)); g.setIndex(idx); g.userData.sheets = sheets.length;
    return g;
}
