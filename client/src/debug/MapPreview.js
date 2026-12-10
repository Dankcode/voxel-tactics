import { materialById, MAT } from '../../../shared/voxel/Materials.js';
import { auditRailings, auditVehicleAccess, auditEnclosures, auditStoreys } from '../../../shared/mapgen/DesignFormula.js';

export const PREVIEW_LAYERS = Object.freeze([
    ['ground', 'Ground'], ['buildings', 'Buildings (by floors)'], ['ring', 'World ring'], ['lines', 'Play lines'],
    ['closures', 'Closures'], ['features', 'Atriums & balconies'], ['cover', 'Cover'], ['spawns', 'Spawns & objective'], ['audits', 'Formula audits']
]);
const FLOOR_FILL = ['#6b7480', '#7d8fa3', '#9a86b8', '#c58a6a', '#d0b060'];

function topAt(store, x, y) { for (let z = store.height - 1; z >= 0; z--) if (store.isSolid(x, y, z)) return z; return -1; }

export function mapPreviewSvg(mission, { layers = PREVIEW_LAYERS.map(l => l[0]), scale = 8, floor = null } = {}) {
    const st = mission.store, W = st.width, D = st.depth, meta = mission.meta || {}, on = new Set(layers);
    const parts = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W * scale} ${D * scale}" width="${W * scale}" height="${D * scale}" class="map-preview">`];
    const rect = (x, y, w, h, fill, extra = '') => parts.push(`<rect x="${x * scale}" y="${y * scale}" width="${w * scale}" height="${h * scale}" fill="${fill}" ${extra}/>`);
    const G = meta.streetDatum ?? 4;
    if (on.has('ground')) for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) {
        const z = floor != null ? floor : topAt(st, x, y);
        const m = materialById(st.get(x, y, Math.max(0, z)));
        const k = m.key;
        const fill = k === 'air' ? '#101216' : /asphalt|road/.test(k) ? '#2b2f33' : /lawn|grass|hedge|leaves/.test(k) ? '#3f5a3a' : /water/.test(k) ? '#2d5d7a' : z > G ? '#565a60' : '#7a7d80';
        rect(x, y, 1, 1, fill);
    }
    const world = meta.backdrop?.world;
    if (on.has('ring') && world) for (const r of world.ring) rect(r.lx * world.lot, r.ly * world.lot, world.lot, world.lot, 'rgba(0,0,0,0.55)', 'stroke="#333" stroke-dasharray="3 3"');
    if (on.has('buildings')) for (const b of mission.buildings || []) {
        const f = FLOOR_FILL[Math.min(FLOOR_FILL.length - 1, (b.storeys ?? 1) - 1)];
        rect(b.x0, b.y0, b.w, b.d, f, `fill-opacity="0.75" stroke="${b.id === meta.objectiveBuilding ? '#ffd24a' : '#111'}" stroke-width="${b.id === meta.objectiveBuilding ? 3 : 1}"`);
        parts.push(`<text x="${(b.x0 + 0.4) * scale}" y="${(b.y0 + 1.4) * scale}" font-size="${scale * 1.2}" fill="#fff">${b.storeys ?? 1}F</text>`);
    }
    if (on.has('features')) {
        for (const a of meta.backdrop?.atriums || []) rect(a.x, a.y, a.w, a.h, 'none', 'stroke="#5ff2d6" stroke-width="2"');
        for (const bl of meta.backdrop?.balconies || []) rect(bl.x - 1, bl.y - 1, 3, 3, 'none', 'stroke="#b8f25f" stroke-width="2"');
    }
    if (on.has('cover')) for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) {
        const z = topAt(st, x, y), m = materialById(st.get(x, y, z));
        if (z > G && z <= G + 2 && m.walkable === false) rect(x + 0.2, y + 0.2, 0.6, 0.6, '#e0c36a');
    }
    if (on.has('lines') && meta.lineOfPlay) {
        const pl = (pts, c, w) => pts?.length && parts.push(`<polyline fill="none" stroke="${c}" stroke-width="${w}" points="${pts.map(([x, y]) => `${(x + 0.5) * scale},${(y + 0.5) * scale}`).join(' ')}"/>`);
        pl(meta.lineOfPlay.main, '#4aa8ff', 3);
        for (const f of meta.lineOfPlay.flanks || []) pl(f.path, '#ffb347', 2);
    }
    if (on.has('closures') && world) for (const c of world.closures || []) {
        const L = world.lot, x = c.lx * L + (c.side === 'e' ? L - 1 : 0), y = c.ly * L + (c.side === 's' ? L - 1 : 0);
        const horiz = c.side === 'n' || c.side === 's';
        rect(x, y, horiz ? L : 1, horiz ? 1 : L, '#ff4a3d');
    }
    if (on.has('spawns')) {
        for (const s of mission.spawns?.player || []) parts.push(`<circle cx="${(s.x + 0.5) * scale}" cy="${(s.y + 0.5) * scale}" r="${scale * 0.6}" fill="#4aa8ff"/>`);
        for (const s of mission.spawns?.enemy || []) parts.push(`<circle cx="${(s.x + 0.5) * scale}" cy="${(s.y + 0.5) * scale}" r="${scale * 0.6}" fill="#ff4a3d"/>`);
    }
    const audit = { railings: 0, vehicles: 0, enclosures: 0, storeys: 0 };
    if (on.has('audits')) {
        const rail = auditRailings(st, { minZ: G + 1 });
        audit.railings = rail.length;
        for (const e of rail) parts.push(`<circle cx="${(e.x + 0.5) * scale}" cy="${(e.y + 0.5) * scale}" r="${scale * 0.45}" fill="none" stroke="#ff00ff" stroke-width="2"/>`);
        const veh = auditVehicleAccess(st, meta.visualHints || mission.visual?.hints || {});
        audit.vehicles = veh.length;
        for (const v of veh) { const [x, y] = v.at.split(',').map(Number); parts.push(`<rect x="${x * scale}" y="${y * scale}" width="${scale * 2}" height="${scale * 2}" fill="none" stroke="#ff00ff" stroke-width="3"/>`); }
        audit.enclosures = auditEnclosures(st).short.length;
        audit.storeys = auditStoreys((mission.buildings || []).map(b => ({ ...b, objective: b.id === meta.objectiveBuilding }))).length;
    }
    parts.push('</svg>');
    return { svg: parts.join(''), audit };
}
