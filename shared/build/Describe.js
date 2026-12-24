import { missionFromMap } from './Mission.js';
import { buildingLevels, levelHeights } from './Compile.js';

const num = v => (v == null ? '' : Math.round(v * 100) / 100);
export function outline(map) {
    const out = [`${map.name} (${map.id}): ${map.width} x ${map.depth} m, skin ${JSON.stringify(map.skin)}, light ${map.lighting}`];
    for (const r of map.roads || []) out.push(`roads/${r.id}: ${r.width || 7} m wide through ${r.path.map(p => p.map(num).join(',')).join(' > ')}`);
    for (const g of map.ground || []) out.push(`ground/${g.id}: ${g.surface || 'paving'} ${g.shape} at ${num(g.x)},${num(g.y)}, height ${num(g.h ?? 0.12)}`);
    for (const s of map.steps || []) out.push(`steps/${s.id}: at ${num(s.x)},${num(s.y)}, rises along ${s.yaw || 0} degrees from ${num(s.h0 ?? 0.12)} to ${num(s.h1 ?? 2.4)} m`);
    for (const b of map.buildings || []) {
        out.push(`buildings/${b.id}: "${b.name || b.id}" at ${num(b.x)},${num(b.y)}${b.rot ? ` turned ${b.rot} degrees` : ''}, ${b.material || 'concrete'}, skin ${JSON.stringify(b.skin || 'map')}, floors at ${levelHeights(b).slice(0, -1).map(num).join(', ')} m, top ${num(levelHeights(b).at(-1))} m`);
        for (const k of b.blocks || []) out.push(`  blocks/${k.id}: ${k.shape === 'round' ? `round r${k.r}` : k.shape === 'poly' ? `poly of ${k.points.length}` : `${k.w} x ${k.d}${k.corner ? ` corner ${k.corner}` : ''}`} at ${num(k.x)},${num(k.y)}, levels ${k.from ?? 0} to ${k.to ?? buildingLevels(b).length - 1}`);
        for (const o of b.openings || []) out.push(`  openings/${o.id}: ${o.kind} on ${o.block} ${o.angle != null ? `at ${o.angle} degrees` : `side ${o.side || 's'} at ${o.at ?? 0.5}`}, level ${o.level || 0}`);
        for (const [k, l] of [['walls', b.walls], ['stairs', b.stairs], ['ladders', b.ladders], ['decks', b.decks], ['hatches', b.hatches], ['props', b.props]]) if (l?.length) out.push(`  ${k}: ${l.map(e => `${e.id}${e.kind ? ` ${e.kind}` : ''}`).join(', ')}`);
    }
    if (map.props?.length) out.push(`props: ${map.props.map(p => `${p.id} ${p.kind} ${num(p.x)},${num(p.y)}`).join('; ')}`);
    return out.join('\n');
}
export function plan(map, { h = 0, x0 = 0, y0 = 0, x1 = map.width, y1 = map.depth } = {}) {
    const s = missionFromMap(map).store, base = s.build.base, rows = [];
    const tens = Array.from({ length: x1 - x0 }, (_, i) => ((x0 + i) % 10 ? ' ' : String(Math.floor((x0 + i) / 10) % 10))).join(''), ones = Array.from({ length: x1 - x0 }, (_, i) => (x0 + i) % 10).join('');
    for (let y = y0; y < y1; y++) rows.push(`${String(y).padStart(3)} ${Array.from({ length: x1 - x0 }, (_, i) => {
        const x = x0 + i, here = s.surfaces(x, y).filter(q => q.headroom >= 2 && Math.abs(q.z + 1 - base - h) < 1.3).sort((a, b) => Math.abs(a.z + 1 - base - h) - Math.abs(b.z + 1 - base - h))[0];
        const at = q => s.partAtPoint(x + 0.5, y + 0.5, base + h + q);
        const near = s.bucket(x, y).map(e => e.p).filter(p => !p.broken && p.solids.some(o => o.z0 < base + h + 1.6 && o.z1 > base + h + 0.5));
        if (near.some(p => p.kind === 'door')) return '+';
        if (near.some(p => p.kind === 'window')) return '=';
        if (near.some(p => p.kind === 'ladder')) return 'H';
        if (here) return here.voxel.building === 4 ? '/' : String(Math.min(9, Math.max(0, Math.round(here.z + 1 - base))));
        return at(0.6) || at(1.2) || near.length ? '#' : ' ';
    }).join('')}`);
    return `    ${tens}\n    ${ones}\n${rows.join('\n')}`;
}
