import { randomInt } from 'node:crypto';
import { LAB_LEVELS } from '../../shared/mapgen/LabDescent.js';
import { PLOT_IDS, SKIRMISH_IDS } from '../../shared/mapgen/PlotCatalogue.js';
import { OPERATION_FLOWS, OPERATION_OBJECTIVES, OPERATION_TIMES, generateOperation } from '../../shared/mapgen/Generator.js';
import { createRng } from '../../shared/util/Rng.js';
import { MAT } from '../../shared/voxel/Materials.js';
import { CURVED_WALL_MASKS, wallMask } from '../../shared/voxel/ConnectedShapes.js';
import { nodeKey } from '../../shared/world/PathSearch.js';

const seed = Number(process.argv[2] ?? randomInt(0x100000000));
const rounds = Number(process.argv[3] ?? 1);
if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff || !Number.isInteger(rounds) || rounds < 1)
    throw Error('Usage: node tools/mapgen/skirmish-audit.mjs [seed] [rounds] [--all]');
const pool = process.argv.includes('--all') ? PLOT_IDS : SKIRMISH_IDS;
const rng = createRng(seed);
const failures = [];
let tested = 0, retries = 0;
console.log('Skirmish audit', { seed, rounds, families: pool.length });
for (let round = 0; round < rounds; round++) {
    for (const [index, plot] of pool.entries()) {
        const options = {
            plot, seed: rng.int(0, 0xffffffff),
            objective: OPERATION_OBJECTIVES[(index + round) % OPERATION_OBJECTIVES.length],
            verticalFlow: OPERATION_FLOWS[(index + round) % OPERATION_FLOWS.length],
            forceLevel: rng.int(1, 4), timeOfDay: rng.pick(OPERATION_TIMES)
        };
        tested++;
        try {
            const { mission: m, layout } = generateOperation(options);
            const failed = Object.entries(m.metrics.gates).filter(([, pass]) => !pass).map(([k]) => k);
            if (!m.metrics.pass || failed.length) throw Error(failed.join(', '));
            const starts = [...m.spawns.player, ...m.spawns.enemy.map(e => e.pos)];
            if (new Set(starts.map(nodeKey)).size !== starts.length) throw Error('Overlapping spawns');
            const misplaced = m.visual?.props?.pieces?.breaks || [];
            if (misplaced.length) throw Error(`Invalid street furniture ${JSON.stringify(misplaced)}`);
            if (m.buildings.some(b => b.roof === 'pitched')) throw Error('Pitched roof');
            if (Object.values(m.visual.hints).some(h => h.piece === 'fountain')) throw Error('Random fountain');
            if (plot === 'medical_district') {
                const clinic = m.buildings.find(b => b.objective);
                if (!clinic || clinic.w * clinic.d < 390 || layout.plot.lots.filter(l => l.road).length > 7) throw Error('Hospital size or driveway');
            }
            if (plot === 'metro_line') {
                if (layout.plot.lots.some(l => l.road)) throw Error('Street in station');
                if (m.visual.decor.filter(d => d.kind === 'metro_edge').length !== 2*(m.store.width-12)) throw Error('Incomplete platform edge');
            }
            if (m.meta.lab) {
                const {cx, cy} = layout.terrain.sewer;
                const [, storage, atrium] = LAB_LEVELS.labs;
                if (m.meta.lowestFloor !== atrium) throw Error('Unexpected floor below atrium');
                for (let z = storage; z < LAB_LEVELS.hall; z++) {
                    if (m.store.get(cx, cy, z) !== MAT.air) throw Error(`Blocked atrium at height ${z}`);
                }
                for (const base of [atrium, storage]) for (const side of [-1, 1]) {
                    const lanes = m.meta.lab.stairs.filter(run => side * (run[0][0] - cx) > 0 &&
                        run.every(([x,y], i) => m.store.get(x, y, base + 1 + i) === MAT.stairs_stone));
                    if (lanes.length !== 2) throw Error(`Incomplete stairwell at ${base} on side ${side}`);
                }
            }
            for (const b of m.buildings) for (const w of b.windows) {
                if (!w.curved) continue;
                if (m.store.get(w.x, w.y, w.z) !== MAT.glass || !CURVED_WALL_MASKS.has(wallMask(m.store, w.x, w.y, w.z)))
                    throw Error(`Disconnected pane at ${nodeKey(w)}`);
            }
            const retry = layout.repairs.find(r => r.kind === 'reseed-operation');
            retries += retry?.attempt ?? 0;
            console.log('PASS', plot, options.seed, options.objective, options.verticalFlow, retry?.attempt ?? 0);
        } catch (error) {
            failures.push({ options, message: error.message });
            console.error('FAIL', JSON.stringify(failures.at(-1)));
        }
    }
}
console.log({ tested, retries, failures: failures.length });
if (failures.length) process.exitCode = 1;
