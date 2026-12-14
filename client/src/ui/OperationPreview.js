import { decodeGround } from '../../../shared/mapgen/Generator.js';

const GROUND = { air: '#0f1620', concrete: '#c9cdc7', asphalt: '#59636a', road_mark: '#d9d6c4', paving: '#b8bdb6', lawn: '#8fa483', gravel: '#a9a397', deck: '#9a8268', soil: '#7a5a3c',
    snow: '#e6eff6', sand: '#dfc38a', grass: '#72a85f', forest_floor: '#4d7b4b', water: '#3fb7d6', deep_water: '#1d7fa6', ice: '#bde6f8', deep_ice: '#a6ddf4', cobble: '#9e978b', stone_floor: '#b9b2a6', road: '#b49a76' };
const PIECE = { car: '#3d4f63', truck: '#4e5d6c', bus: '#2f6a87', abandoned_car: '#605a54', container: '#9c4b3a', jersey: '#e6e3da', checkpoint: '#e6e3da', planter: '#a7b2a9', crates: '#b98a4e', pallets: '#b08a5c', drums: '#8a2d1c', dumpster: '#3f6a4e', tree: '#3c7a3f', boulder: '#8c877d', hedge: '#2f7d3a', fence: '#9a795b', low_wall: '#9b5a45', drystone: '#9a9384', market_stall: '#c68b45', fuel_pump: '#d45a3d', cafe_patio: '#8a6a48', fountain: '#4dbad8', bench: '#8a6a48', bins: '#3d4a52', vending: '#d5dad7', sandbags: '#c2a86b', chainlink: '#8f989c', rubble: '#8a8378', bus_stop: '#5f7680' };
const EDGE = { barricade: '#f2c94c', facade: '#7d868b', wall: '#9b5a45', chainlink: '#8f989c', fence: '#9a795b' };

export function drawOperationPreview(canvas, op) {
    const { layout } = op, W = layout.width, D = layout.depth;
    const lab = layout.terrain?.sewer?.kind === 'lab_descent' && layout.terrain.sewer.surface ? layout.terrain.sewer : null;
    const viewWidth = lab ? 2 * W + 5 : W, viewHeight = lab ? D + 8 : D;
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1), cssW = canvas.clientWidth || 320, s = cssW / viewWidth;
    canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(viewHeight * s * dpr);
    canvas.style.height = `${viewHeight * s}px`;
    const g = canvas.getContext('2d'); g.setTransform(dpr * s, 0, 0, dpr * s, 0, 0);
    const mats = decodeGround(layout.ground.mat);
    const t = layout.terrain;
    if (lab) {
        const {surface, preview, cx, cy, hatch, spaces, insertion, parking} = lab;
        const palette = {wall: '#859dab', floor: '#304654', glass: '#70d9e6', equipment: '#ccd7da', stair: '#edb45a'};
        g.fillStyle = '#0e1921';
        g.fillRect(0, 0, viewWidth, viewHeight);
        g.textAlign = 'center';
        const plan = (cells, label) => {
            for (const [x, y, kind] of cells) {
                g.fillStyle = palette[kind];
                g.fillRect(x, y, 1.02, 1.02);
            }
            g.fillStyle = '#edb45a';
            g.fillRect(hatch.x, hatch.y - 1, 2, 2);
            g.fillStyle = '#d8ecf6';
            g.font = 'bold 2.35px system-ui';
            g.fillText(label, W / 2, D + 3.75);
        };
        g.translate(1, 2);
        plan(surface, 'EMBASSY');
        g.fillStyle = '#263441';
        g.fillRect(0, parking.y0, W, D - parking.y0);
        for (const bay of spaces) {
            g.fillStyle = '#7e94a2';
            g.fillRect(bay.x - .5, bay.y, 3, 4.5);
            g.fillStyle = '#253340';
            g.fillRect(bay.x - .3, bay.y + .25, 2.6, 4.25);
            if (bay.occupied) {
                g.fillStyle = '#b0c6d4';
                g.fillRect(bay.x, bay.y + .45, 2, 3.6);
            }
        }
        g.fillStyle = '#90e8d0';
        for (let y = insertion.y - 1; y > hatch.y + 1; y -= 2) g.fillRect(cx + .15, y, .65, 1);
        g.font = 'bold 2.25px system-ui';
        g.fillText('START', cx + .5, insertion.y + 3);
        g.translate(W + 3, 0);
        plan(preview, 'L1  /  ANALYSIS');
        g.font = 'bold 2px system-ui';
        g.fillText('ATRIUM', cx + .5, cy + 1);
        return;
    }
    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) {
        g.fillStyle = GROUND[mats[x + y * W]] || '#c9cdc7';
        g.fillRect(x, y, 1.02, 1.02);
        const dz = t?.dz?.[x + y * W];
        if (dz > 0) {
            g.fillStyle = `rgba(255,244,200,${Math.min(0.38, dz * 0.12)})`;
            g.fillRect(x, y, 1, 1);
        } else if (dz < 0) {
            g.fillStyle = `rgba(12,26,42,${Math.min(0.42, Math.abs(dz) * 0.16)})`;
            g.fillRect(x, y, 1, 1);
        }
    }
    for (const f of t?.features || []) {
        if (f.kind === 'canal') {
            g.fillStyle = '#2489b0';
            g.fillRect(f.x0, f.y0 + 1, f.x1 - f.x0 + 1, Math.max(1, f.width - 1));
            g.fillStyle = '#9b958b';
            g.fillRect(f.x0, f.y0, f.x1 - f.x0 + 1, 1);
            for (const br of f.bridges || []) {
                g.fillStyle = '#d4d0c7';
                g.fillRect(br.x0, f.y0, br.w, f.width);
                g.strokeStyle = '#3d464d'; g.lineWidth = 0.2;
                g.strokeRect(br.x0, f.y0, br.w, f.width);
            }
        } else if (f.kind === 'hill' && !t?.dz) {
            g.fillStyle = 'rgba(255,236,170,0.22)';
            g.fillRect(f.x0, f.y0, f.w, f.d);
            g.fillStyle = 'rgba(255,248,210,0.24)';
            g.fillRect(f.x0 + 1, f.y0 + 1, Math.max(1, f.w - 2), Math.max(1, f.d - 2));
        } else if (f.kind === 'basin' && !t?.dz) {
            g.fillStyle = 'rgba(18,32,48,0.28)';
            g.fillRect(f.x0, f.y0, f.w, f.d);
            g.strokeStyle = '#70828f'; g.lineWidth = 0.25;
            g.strokeRect(f.x0, f.y0, f.w, f.d);
        }
    }
    if (t?.prison) {
        g.strokeStyle = '#6f777d'; g.lineWidth = 0.7;
        g.strokeRect(0.35, 0.35, W - 0.7, D - 0.7);
    }
    if (t?.rooftop) {
        g.fillStyle = '#0f1620';
        g.fillRect(0, 0, W, D);
        g.fillStyle = '#b8bdb6';
        g.fillRect(2, 2, W - 4, D - 4);
        const rx0 = t.rooftop.mirrorX ? W - 1 - (42 + 6) : 42;
        const ry0 = t.rooftop.mirrorY ? D - 1 - (19 + 6) : 19;
        g.fillStyle = '#333b42';
        g.fillRect(rx0, ry0, 7, 7);
        g.fillStyle = '#e7cf6a';
        g.font = '3.6px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText('H', rx0 + 3.5, ry0 + 3.5);
        const lx0 = t.rooftop.mirrorX ? W - 1 - 40 : 14;
        const ly0 = t.rooftop.mirrorY ? D - 1 - 43 : 37;
        g.fillStyle = 'rgba(12,26,42,0.34)';
        g.fillRect(lx0, ly0, 27, 7);
    }
    if (t?.sewer) {
        g.fillStyle = '#0f1620';
        g.fillRect(0, 0, W, D);
        for (const ch of t.sewer.chambers || []) {
            g.fillStyle = '#757d84';
            g.fillRect(ch.x0, ch.y0, ch.w, ch.d);
            g.strokeStyle = '#333b42'; g.lineWidth = 0.25;
            g.strokeRect(ch.x0, ch.y0, ch.w, ch.d);
            if (ch.canal) {
                const cx0 = ch.x0 + Math.floor(ch.w / 2) - 2;
                g.fillStyle = '#2489b0';
                g.fillRect(cx0, ch.y0 + 2, 4, Math.max(2, ch.d - 4));
            }
        }
        for (const cn of t.sewer.connectors || []) {
            const x0 = cn.axis === 'x' ? cn.span[0] : cn.center - 1;
            const y0 = cn.axis === 'x' ? cn.center - 1 : cn.span[0];
            const w = cn.axis === 'x' ? cn.span[1] - cn.span[0] + 1 : 4;
            const d = cn.axis === 'x' ? 4 : cn.span[1] - cn.span[0] + 1;
            g.fillStyle = '#9aa2a9';
            g.fillRect(x0, y0, w, d);
        }
    }
    if (t?.highPad) { g.strokeStyle = 'rgba(255,214,102,0.85)'; g.lineWidth = 0.35; g.strokeRect(t.highPad.x0, t.highPad.y0, t.highPad.x1 - t.highPad.x0 + 1, t.highPad.y1 - t.highPad.y0 + 1); }
    if (t?.lowerPad) { g.strokeStyle = 'rgba(104,200,242,0.85)'; g.lineWidth = 0.35; g.strokeRect(t.lowerPad.x0, t.lowerPad.y0, t.lowerPad.x1 - t.lowerPad.x0 + 1, t.lowerPad.y1 - t.lowerPad.y0 + 1); }
    for (const e of layout.edges || []) { g.fillStyle = EDGE[e.kind] || '#777'; for (const [x, y] of e.cells) g.fillRect(x, y, 1, 1); }
    for (const p of layout.pieces || []) {
        g.fillStyle = PIECE[p.base] || '#666';
        if (p.base === 'car') { const [w, d] = p.axis === 'x' ? [4, 2] : [2, 4]; g.fillRect(p.x + 0.1, p.y + 0.1, w - 0.2, d - 0.2); continue; }
        if (p.base === 'container') { g.fillRect(p.x, p.y, 5, 2); continue; }
        if (p.base === 'tree') { g.beginPath(); g.arc(p.cells[0][0] + 0.5, p.cells[0][1] + 0.5, 1.2, 0, Math.PI * 2); g.fill(); continue; }
        for (const [x, y] of p.cells) g.fillRect(x + 0.08, y + 0.08, 0.84, 0.84);
    }
    const drawBuildings = layout.buildings.length ? layout.buildings : (t?.prison?.wings || t?.rooftop?.buildings || []);
    for (const b of drawBuildings) {
        const st = Math.min(1, b.storeys / 4);
        g.fillStyle = b.objective ? `rgb(${120 + 60 * st},${70},${60})` : `rgb(${150 - 70 * st},${158 - 70 * st},${150 - 64 * st})`;
        g.fillRect(b.x0, b.y0, b.w, b.d);
        g.strokeStyle = '#1d2a24'; g.lineWidth = 0.18; g.strokeRect(b.x0 + 0.1, b.y0 + 0.1, b.w - 0.2, b.d - 0.2);
        g.fillStyle = '#fff'; g.font = '2.2px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(`${b.storeys}F`, b.x0 + b.w / 2, b.y0 + b.d / 2);
        if (b.access?.module === 'fire_escape') {
            const side = b.access.side, off = b.access.offset, a = side === 'n' || side === 's' ? [1, 0] : [0, 1], o = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[side];
            const ox = side === 'e' ? b.x0 + b.w - 1 : side === 'w' ? b.x0 : b.x0 + off, oy = side === 's' ? b.y0 + b.d - 1 : side === 'n' ? b.y0 : b.y0 + off;
            g.fillStyle = '#e8b04a';
            for (let u = 0; u < 6; u++) for (let r = 1; r <= 2; r++) g.fillRect(ox + a[0] * u + o[0] * r + 0.15, oy + a[1] * u + o[1] * r + 0.15, 0.7, 0.7);
        }
    }
    const line = (pts, color, width, dash = []) => { if (!pts?.length) return; g.strokeStyle = color; g.lineWidth = width; g.setLineDash(dash); g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x + 0.5, y + 0.5) : g.moveTo(x + 0.5, y + 0.5))); g.stroke(); g.setLineDash([]); };
    if (layout.layers?.route) line(layout.layers.route.map(p => [p.x, p.y]), 'rgba(150,110,240,.75)', 0.6, [0.8, 0.6]);
    for (const f of layout.lineOfPlay?.flanks || []) line(f.path, 'rgba(255,170,60,.85)', 0.45, [1, 0.7]);
    line(layout.lineOfPlay?.main, 'rgba(40,190,255,.95)', 0.6);
    for (const p of layout.pockets || []) { g.strokeStyle = '#e5483d'; g.lineWidth = 0.4; g.beginPath(); g.arc(p.x + 0.5, p.y + 0.5, 2, 0, Math.PI * 2); g.stroke(); }
    const ins = layout.insertion; g.fillStyle = '#2bd47d'; g.beginPath(); g.arc(ins.x + 0.5, ins.y + 1, 1.6, 0, Math.PI * 2); g.fill();
    const obj = layout.objective?.cell; if (obj) { g.fillStyle = '#ffd34d'; g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.9 : 2.1, a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(obj.x + 0.5 + Math.cos(a) * r, obj.y + 0.5 + Math.sin(a) * r); } g.fill(); }
}
