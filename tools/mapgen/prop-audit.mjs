// PLAN-18 prop audit: how many outdoor props the placement rules had to move or drop, and which voxel street furniture
// breaks its rule (docs/PROP-PLACEMENT-RULES.md).
//   node tools/mapgen/prop-audit.mjs [plots=downtown,suburb,industrial] [seeds=1,2] [--list]
import { buildMission, OPERATION_ID } from '../../shared/session/Scenarios.js';

const plots = (process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'downtown,suburb,industrial').split(',');
const seeds = (process.argv[3] && !process.argv[3].startsWith('--') ? process.argv[3] : '1,2').split(',').map(Number);
const list = process.argv.includes('--list');
for (const plot of plots) for (const seed of seeds) {
    const m = buildMission({ scenario: OPERATION_ID, seed, operation: { plot } });
    const r = m.visual.props;
    if (!r) { console.log(`${plot} #${seed}: no prop report`); continue; }
    const p = r.pieces || { checked: 0, ok: 0, breaks: [] };
    console.log(`${plot} #${seed}: decor ${r.checked} checked · ${r.moved} moved · ${r.turned} turned · ${r.dropped} dropped | furniture ${p.ok}/${p.checked} ok`);
    const why = {};
    for (const b of p.breaks) why[`${b.base}: ${b.why}`] = (why[`${b.base}: ${b.why}`] || 0) + 1;
    for (const [k, n] of Object.entries(why)) console.log(`    ${n}× ${k}`);
    if (list) for (const b of p.breaks) console.log(`      ${b.base} @ ${b.x},${b.y} — ${b.why}`);
}
