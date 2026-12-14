import { CALLSIGNS, CLASSES, SQUADS } from '../content/units.js';
import { PLOT_FAMILIES } from '../mapgen/PlotCatalogue.js';
import { OPERATION_FLOWS } from '../mapgen/TerrainFeatures.js';

export const TEST_UNLOCK_ALL_OPERATIONS = true;

export const THREAT_FORCE_LEVEL = Object.freeze({
    Standard: 1,
    Medium: 1,
    High: 2,
    Severe: 3,
    Critical: 4
});

export const THEATER_OPERATIONS = Object.freeze([
    {
        id: 'op-canal-locks',
        code: 'OP-01',
        name: 'Operation Lockbreak',
        region: 'Canal Sector',
        plot: 'canal_district',
        objective: 'recover',
        verticalFlow: 'low_to_high_to_low',
        seed: 104,
        timeOfDay: 'day',
        threat: 'Medium',
        forceLevel: 1,
        briefing: 'Insert along the sunken canal towpath, breach the fortified lockhouse for Syndicate ciphers, and extract down at the lower quay.',
        reward: { materials: 6, intel: 2, supplies: 40 }
    },
    {
        id: 'op-ridge-ascent',
        code: 'OP-02',
        name: 'Operation Highwater',
        region: 'Highland Spur',
        plot: 'hillside_avenue',
        objective: 'hold',
        verticalFlow: 'bottom_to_top',
        seed: 209,
        timeOfDay: 'dawn',
        threat: 'High',
        forceLevel: 2,
        briefing: 'Deploy down in the lower valley approach, storm the terraced hillside avenues under grazing fire, and hold the crest relay.',
        reward: { materials: 7, intel: 3, supplies: 50 }
    },
    {
        id: 'op-basin-sweep',
        code: 'OP-03',
        name: 'Operation Viaduct',
        region: 'Overpass Sector',
        plot: 'highway_overpass',
        objective: 'extract',
        verticalFlow: 'auto',
        seed: 317,
        timeOfDay: 'overcast',
        threat: 'High',
        forceLevel: 2,
        briefing: 'Fight across the elevated concrete highway overpass and street underpass lanes before reaching extraction.',
        reward: { materials: 8, intel: 3, supplies: 55 }
    },
    {
        id: 'op-metro-central',
        code: 'OP-04',
        name: 'Operation Central Line',
        region: 'Central Transit',
        plot: 'metro_line',
        objective: 'hold',
        verticalFlow: 'auto',
        seed: 412,
        timeOfDay: 'noir',
        threat: 'Severe',
        forceLevel: 3,
        briefing: 'Breach Metro Central Station through the north concourse, cross twin sunken tracks, and hold the central island platform under mezzanine fire.',
        reward: { materials: 9, intel: 4, supplies: 65 }
    },
    {
        id: 'op-foundry-drop',
        code: 'OP-05',
        name: 'Operation Slagline',
        region: 'Freight Yards',
        plot: 'industrial',
        objective: 'eliminate',
        verticalFlow: 'top_to_bottom',
        seed: 523,
        timeOfDay: 'dawn',
        threat: 'Severe',
        forceLevel: 3,
        briefing: 'Start atop the upper foundry ridge above shipping lanes and systematically collapse Syndicate strongpoints toward the lower yard.',
        reward: { materials: 10, intel: 4, supplies: 75 }
    },
    {
        id: 'op-frost-summit',
        code: 'OP-06',
        name: 'Operation White Crest',
        region: 'Ridge Heights',
        plot: 'hillside_avenue',
        objective: 'hold',
        verticalFlow: 'high_to_low',
        seed: 631,
        timeOfDay: 'day',
        threat: 'Critical',
        forceLevel: 4,
        briefing: 'Hold initiative from the upper terrace before sweeping down into the lower avenue to lock down the Syndicate relay.',
        reward: { materials: 14, intel: 6, supplies: 100 }
    },
    {
        id: 'op-tunnel-pass',
        code: 'OP-07',
        name: 'Operation Borehole',
        region: 'Mountain Pass',
        plot: 'tunnel_pass',
        objective: 'recover',
        verticalFlow: 'auto',
        seed: 718,
        timeOfDay: 'dusk',
        threat: 'High',
        forceLevel: 2,
        briefing: 'Push along the scaffolded valley viaduct through the rock cut-out into the mountain tunnel command post to recover Syndicate telemetry.',
        reward: { materials: 11, intel: 4, supplies: 80 }
    },
    {
        id: 'op-citadel-push',
        code: 'OP-08',
        name: 'Operation Iron Viaduct',
        region: 'Syndicate Citadel',
        plot: 'highway_viaduct',
        objective: 'eliminate',
        verticalFlow: 'auto',
        seed: 809,
        timeOfDay: 'night-ops',
        threat: 'Critical',
        forceLevel: 4,
        briefing: 'Break the Syndicate elite command garrison holding the highway viaduct above sheer railed drainage channels.',
        reward: { materials: 18, intel: 8, supplies: 120 }
    },
    {
        id: 'op-strip-sweep',
        code: 'OP-09',
        name: 'Operation Neon Aisle',
        region: 'Route 40 Strip',
        plot: 'retail_strip',
        objective: 'recover',
        verticalFlow: 'auto',
        seed: 911,
        timeOfDay: 'dusk',
        threat: 'High',
        forceLevel: 2,
        briefing: 'Recover a Syndicate courier drive from the megastore on the arterial strip; the parking lots are wide open.',
        reward: { materials: 12, intel: 5, supplies: 90 }
    },
    {
        id: 'op-crane-yard',
        code: 'OP-10',
        name: 'Operation Rebar',
        region: 'Eastside Works',
        plot: 'construction_zone',
        objective: 'eliminate',
        verticalFlow: 'auto',
        seed: 1008,
        timeOfDay: 'overcast',
        threat: 'High',
        forceLevel: 3,
        briefing: 'Clear a Syndicate overwatch team holding the half-built tower and the site office.',
        reward: { materials: 13, intel: 5, supplies: 90 }
    },
    {
        id: 'op-quad',
        code: 'OP-11',
        name: 'Operation Quadrangle',
        region: 'Ashford College',
        plot: 'campus',
        objective: 'hold',
        verticalFlow: 'auto',
        seed: 1105,
        timeOfDay: 'dawn',
        threat: 'Moderate',
        forceLevel: 2,
        briefing: 'Hold the campus library long enough to pull the research archive before the Syndicate retakes the quads.',
        reward: { materials: 11, intel: 6, supplies: 80 }
    },
    {
        id: 'op-sidings',
        code: 'OP-12',
        name: 'Operation Night Freight',
        region: 'North Rail Yard',
        plot: 'rail_yard',
        objective: 'extract',
        verticalFlow: 'auto',
        seed: 1202,
        timeOfDay: 'night',
        threat: 'High',
        forceLevel: 3,
        briefing: 'Extract an asset from the signal box while Syndicate crews work the sidings between the container stacks.',
        reward: { materials: 14, intel: 6, supplies: 100 }
    },
    {
        id: 'op-triage',
        code: 'OP-13',
        name: 'Operation Triage',
        region: 'St. Clare Medical District',
        plot: 'medical_district',
        objective: 'recover',
        verticalFlow: 'auto',
        seed: 1299,
        timeOfDay: 'night-ops',
        threat: 'Critical',
        forceLevel: 4,
        briefing: 'Recover the stolen pathogen samples from the hospital block; expect ward-by-ward resistance.',
        reward: { materials: 18, intel: 9, supplies: 130 }
    },
    {
        id: 'op-descent',
        code: 'OP-14',
        name: 'Operation Downshaft',
        region: 'Halberd Biotech',
        plot: 'lab_descent',
        objective: 'hold',
        verticalFlow: 'auto',
        seed: 1396,
        timeOfDay: 'noir',
        threat: 'Critical',
        forceLevel: 4,
        briefing: 'Enter the embassy from its parking lot. Drop through the freight hatch behind reception and take either stairwell down to hold the atrium.',
        reward: { materials: 20, intel: 10, supplies: 140 }
    },
    {
        id: 'op-fob',
        code: 'OP-15',
        name: 'Operation Tin Gate',
        region: 'Red Valley FOB',
        plot: 'military_outpost',
        objective: 'hold',
        verticalFlow: 'auto',
        seed: 1501,
        timeOfDay: 'dawn',
        threat: 'High',
        forceLevel: 3,
        briefing: 'Retake the forward operating base and hold the command post until the relief convoy arrives.',
        reward: { materials: 15, intel: 6, supplies: 110 }
    },
    {
        id: 'op-villa',
        code: 'OP-16',
        name: 'Operation Bougainvillea',
        region: 'Sierra Alta',
        plot: 'cartel_compound',
        objective: 'eliminate',
        verticalFlow: 'auto',
        seed: 1590,
        timeOfDay: 'night',
        threat: 'Critical',
        forceLevel: 4,
        briefing: 'Hit the walled villa at night and take out the Syndicate lieutenant before he reaches the valley road.',
        reward: { materials: 19, intel: 9, supplies: 140 }
    },
    {
        id: 'op-checkpoint',
        code: 'OP-17',
        name: 'Operation Long Line',
        region: 'Las Piedras Crossing',
        plot: 'border_crossing',
        objective: 'recover',
        verticalFlow: 'auto',
        seed: 1679,
        timeOfDay: 'day',
        threat: 'High',
        forceLevel: 3,
        briefing: 'Recover the seized manifests from the customs house while traffic backs up through the inspection lanes.',
        reward: { materials: 14, intel: 6, supplies: 100 }
    },
    {
        id: 'op-highland',
        code: 'OP-18',
        name: 'Operation Shepherd',
        region: 'San Ysidro Highlands',
        plot: 'mountain_village',
        objective: 'extract',
        verticalFlow: 'auto',
        seed: 1768,
        timeOfDay: 'dawn',
        threat: 'Moderate',
        forceLevel: 2,
        briefing: 'Extract a local informant from the town hall before the Syndicate patrol sweeps the village.',
        reward: { materials: 12, intel: 6, supplies: 90 }
    },
    {
        id: 'op-apron',
        code: 'OP-19',
        name: 'Operation Tailwind',
        region: 'Kessler Regional Airfield',
        plot: 'airfield',
        objective: 'recover',
        verticalFlow: 'auto',
        seed: 1857,
        timeOfDay: 'night-ops',
        threat: 'Critical',
        forceLevel: 4,
        briefing: 'Recover the flight logs from the control tower before the Syndicate cargo plane leaves the apron.',
        reward: { materials: 18, intel: 9, supplies: 130 }
    },
    {
        id: 'op-chancery',
        code: 'OP-20',
        name: 'Operation Diplomat',
        region: 'Embassy Row',
        plot: 'embassy',
        objective: 'hold',
        verticalFlow: 'auto',
        seed: 1946,
        timeOfDay: 'noir',
        threat: 'Critical',
        forceLevel: 4,
        briefing: 'Hold the chancery against a Syndicate assault until the evacuation helicopter arrives.',
        reward: { materials: 20, intel: 10, supplies: 140 }
    }
]);

const CONTRACT_BIOMES = ['military_outpost', 'cartel_compound', 'border_crossing', 'mountain_village', 'airfield', 'embassy', 'retail_strip', 'construction_zone', 'campus', 'rail_yard', 'medical_district', 'lab_descent', 'metro_line', 'tunnel_pass', 'highway_overpass', 'highway_viaduct', 'canal_district', 'hillside_avenue', 'old_quarter', 'sewer_works', 'prison_complex', 'skyscraper_rooftop', 'downtown', 'harbor', 'suburb'];
const CONTRACT_OBJECTIVES = ['recover', 'extract', 'hold', 'eliminate'];
const CONTRACT_FLOWS = ['high_to_low', 'low_to_high_to_low', 'bottom_to_top', 'top_to_bottom'];
const CONTRACT_TIMES = ['day', 'dawn', 'dusk', 'overcast'];

export function regionalContracts(day = 1) {
    const out = [];
    for (let i = 0; i < 3; i++) {
        const idx = (day + i * 3 - 1) >>> 0;
        const plot = CONTRACT_BIOMES[idx % CONTRACT_BIOMES.length];
        const objective = CONTRACT_OBJECTIVES[(idx + i) % CONTRACT_OBJECTIVES.length];
        const verticalFlow = CONTRACT_FLOWS[(idx + i * 2) % CONTRACT_FLOWS.length];
        const timeOfDay = CONTRACT_TIMES[(idx + i) % CONTRACT_TIMES.length];
        const seed = 1000 + day * 37 + i * 19;
        const bio = PLOT_FAMILIES[plot];
        const threat = i === 2 ? 'Severe' : i === 1 ? 'High' : 'Standard';
        out.push({
            id: `contract-${day}-${i + 1}`,
            code: `RC-${day}.${i + 1}`,
            name: `${bio?.name || plot} Contract`,
            region: bio?.theme || 'Sector',
            plot,
            objective,
            verticalFlow,
            seed,
            timeOfDay,
            threat,
            forceLevel: THREAT_FORCE_LEVEL[threat] ?? 1,
            contract: true,
            briefing: `Regional reconnaissance contract in ${bio?.name || plot} with ${verticalFlow.replace(/_/g, ' ')} extraction vectors.`,
            reward: { materials: 4 + i * 2, intel: 1 + (i % 2), supplies: 25 + i * 10 }
        });
    }
    return out;
}

export function createTheaterState() {
    const baseSquad = [...SQUADS.standard, 'vanguard', 'marksman'];
    const roster = baseSquad.map((type, idx) => ({
        id: `sol-${idx + 1}`,
        name: CALLSIGNS[idx % CALLSIGNS.length],
        type,
        role: CLASSES[type]?.name || type,
        missions: 0,
        kills: 0,
        xp: 0,
        status: 'ready'
    }));
    return {
        version: 1,
        day: 1,
        materials: 4,
        intel: 1,
        supplies: 60,
        completedIds: [],
        activeOpId: THEATER_OPERATIONS[0].id,
        history: [],
        roster
    };
}

export function normalizeTheaterState(raw) {
    const base = createTheaterState();
    if (!raw || typeof raw !== 'object') return base;
    const completedIds = Array.isArray(raw.completedIds) ? [...new Set(raw.completedIds.filter(id => typeof id === 'string'))] : [];
    const activeValid = THEATER_OPERATIONS.some(o => o.id === raw.activeOpId);
    const nextUnfinished = THEATER_OPERATIONS.find(o => !completedIds.includes(o.id))?.id || THEATER_OPERATIONS[0].id;
    return {
        version: 1,
        day: Number.isInteger(raw.day) && raw.day >= 1 ? raw.day : 1,
        materials: Number.isFinite(raw.materials) ? Math.max(0, raw.materials) : base.materials,
        intel: Number.isFinite(raw.intel) ? Math.max(0, raw.intel) : base.intel,
        supplies: Number.isFinite(raw.supplies) ? Math.max(0, raw.supplies) : base.supplies,
        completedIds,
        activeOpId: activeValid ? raw.activeOpId : nextUnfinished,
        history: Array.isArray(raw.history) ? raw.history.slice(0, 20) : [],
        roster: Array.isArray(raw.roster) && raw.roster.length ? raw.roster : base.roster
    };
}

export function theaterCatalog(state, { unlockAll = TEST_UNLOCK_ALL_OPERATIONS } = {}) {
    const done = new Set(state.completedIds || []);
    const unlockedCount = Math.min(THEATER_OPERATIONS.length, done.size + 1);
    return THEATER_OPERATIONS.map((op, index) => {
        const completed = done.has(op.id);
        const unlocked = unlockAll || index < unlockedCount || completed;
        return {
            ...op,
            index,
            completed,
            unlocked,
            status: completed ? 'completed' : unlocked ? 'available' : 'locked'
        };
    });
}

export function findTheaterOp(opId, state = null) {
    return THEATER_OPERATIONS.find(o => o.id === opId)
        || (state ? regionalContracts(state.day).find(o => o.id === opId) : null)
        || null;
}

export function buildLaunchDescriptor(op, { squad = 'standard', seed = null, extra = {} } = {}) {
    if (!op) throw Error('theater: unknown operation');
    const flow = OPERATION_FLOWS.includes(op.verticalFlow) ? op.verticalFlow : 'auto';
    const forceLevel = op.forceLevel ?? THREAT_FORCE_LEVEL[op.threat] ?? 1;
    const effectiveSeed = Number.isInteger(Number(seed)) && Number(seed) >= 0 ? Number(seed) : op.seed;
    return {
        scenario: 'operation',
        seed: effectiveSeed,
        squad,
        campaignOpId: op.id,
        operation: {
            plot: PLOT_FAMILIES[op.plot] ? op.plot : 'downtown',
            objective: op.objective || 'recover',
            timeOfDay: op.timeOfDay || 'day',
            forceLevel,
            ...(flow !== 'auto' ? { verticalFlow: flow } : {})
        },
        ...extra
    };
}

export function nextRecommendedOp(state, excludeId = null) {
    const cat = theaterCatalog(state);
    return cat.find(o => o.id !== excludeId && o.status === 'available')
        || cat.find(o => o.id !== excludeId && o.unlocked)
        || cat[0];
}

export function applyOperationOutcome(rawState, opId, report) {
    const prev = normalizeTheaterState(rawState);
    const op = findTheaterOp(opId, prev) || { id: opId, name: report?.scenario?.name || opId, plot: report?.scenario?.operation?.plot || 'downtown', reward: { materials: 4, intel: 1, supplies: 25 } };
    const won = report?.outcome?.winner === 'player';
    const firstClear = won && !prev.completedIds.includes(op.id);
    const mult = won ? (firstClear ? 1 : 0.45) : 0.25;
    const earned = {
        materials: Math.max(1, Math.round((op.reward?.materials ?? 4) * mult)),
        intel: won ? Math.max(firstClear ? 1 : 0, Math.round((op.reward?.intel ?? 1) * mult)) : 0,
        supplies: Math.max(5, Math.round((op.reward?.supplies ?? 20) * mult))
    };
    const completedIds = firstClear ? [...prev.completedIds, op.id] : [...prev.completedIds];
    const roster = prev.roster.map((sol, idx) => {
        const fought = report?.squad?.[idx];
        return fought ? {
            ...sol,
            missions: sol.missions + 1,
            kills: sol.kills + (fought.kills || 0),
            xp: sol.xp + (won ? 40 : 15) + (fought.kills || 0) * 15,
            status: fought.status === 'killed' ? 'recovering' : 'ready'
        } : sol;
    });
    const nextState = {
        ...prev,
        day: prev.day + 1,
        materials: prev.materials + earned.materials,
        intel: prev.intel + earned.intel,
        supplies: prev.supplies + earned.supplies,
        completedIds,
        roster,
        history: [
            {
                at: report?.run?.at || new Date().toISOString(),
                day: prev.day,
                opId: op.id,
                name: op.name,
                plot: op.plot,
                winner: report?.outcome?.winner || 'unknown',
                reason: report?.outcome?.reason || '',
                earned
            },
            ...prev.history
        ].slice(0, 20)
    };
    const nextOp = nextRecommendedOp(nextState, won ? op.id : null);
    nextState.activeOpId = nextOp?.id || prev.activeOpId;
    return { state: nextState, earned, firstClear, won, nextOp, op };
}
