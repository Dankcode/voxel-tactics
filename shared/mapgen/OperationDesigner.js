import { bayGridOf } from './InteriorPlanSolver.js';
import { hashString } from '../util/Rng.js';
import { B } from '../content/balance.js';

const unit = s => (hashString(s) >>> 0) / 4294967296;
const pick = (list, key) => list[Math.floor(unit(key) * list.length) % list.length];

const PROGRAMMES = {
    office: { ground: ['lobby', 'office', 'restroom*'], upper: ['office', 'meeting', 'restroom*'], top: ['office', 'meeting', 'restroom*'] },
    apartment: { ground: ['lobby', 'living', 'utility*'], upper: ['living', 'bedroom', 'bathroom*'], top: ['bedroom', 'study', 'bathroom*'] },
    house: { ground: ['living', 'kitchen', 'bathroom*'], upper: ['bedroom', 'study', 'bathroom*'], top: ['bedroom', 'study', 'bathroom*'] },
    shop: { ground: ['sales', 'storeroom', 'restroom*'], upper: ['storeroom', 'office', 'restroom*'], top: ['office', 'storeroom', 'restroom*'] },
    diner: { ground: ['dining', 'galley', 'restroom*'], upper: ['office', 'storeroom'], top: ['office', 'storeroom'] },
    warehouse: { ground: ['warehouse', 'storeroom', 'utility*'], upper: ['warehouse', 'office', 'utility*'], top: ['office', 'storeroom'] },
    garage: { ground: ['workshop', 'storeroom', 'utility*'], upper: ['office', 'storeroom'], top: ['office', 'storeroom'] },
    motel: { ground: ['lobby', 'unit', 'bathroom*'], upper: ['unit', 'unit', 'bathroom*'], top: ['unit', 'unit', 'bathroom*'] },
    bar: { ground: ['barroom', 'galley', 'restroom*'], upper: ['office', 'storeroom'], top: ['office', 'storeroom'] },
    duplex: { ground: ['living', 'kitchen', 'bathroom*'], upper: ['bedroom', 'study', 'bathroom*'], top: ['bedroom', 'bathroom*'] },
    walkup: { ground: ['lobby', 'living', 'utility*'], upper: ['living', 'bedroom', 'bathroom*'], top: ['bedroom', 'living', 'bathroom*'] },
    trailer: { ground: ['living', 'bedroom', 'bathroom*'], upper: ['bedroom'], top: ['bedroom'] },
    corner_store: { ground: ['convenience', 'storeroom', 'restroom*'], upper: ['living', 'bedroom', 'bathroom*'], top: ['living', 'bedroom', 'bathroom*'] },
    laundromat: { ground: ['laundry', 'storeroom', 'utility*'], upper: ['office', 'storeroom'], top: ['office', 'storeroom'] },
    lockup: { ground: ['garage_bay', 'storeroom', 'utility*'], upper: ['storeroom'], top: ['storeroom'] },
    clinic: { ground: ['lobby', 'ward', 'restroom*'], upper: ['ward', 'office', 'restroom*'], top: ['ward', 'office', 'restroom*'] },
    library: { ground: ['lobby', 'reading', 'restroom*'], upper: ['reading', 'study', 'restroom*'], top: ['reading', 'office', 'restroom*'] },
    fire_station: { ground: ['garage_bay', 'lobby', 'restroom*'], upper: ['office', 'galley', 'restroom*'], top: ['office', 'galley', 'restroom*'] },
    police_precinct: { ground: ['lobby', 'office', 'restroom*'], upper: ['office', 'meeting', 'restroom*'], top: ['office', 'meeting', 'restroom*'] },
    pharmacy: { ground: ['sales', 'storeroom', 'restroom*'], upper: ['office', 'storeroom', 'restroom*'], top: ['office', 'storeroom'] }
};
const CODE_A = ['Iron', 'Silent', 'Grey', 'Night', 'Glass', 'Cold', 'Black', 'Copper', 'Ashen', 'Low', 'Broken', 'Last'];
const CODE_B = ['Ledger', 'Harbor', 'Lantern', 'Viaduct', 'Canopy', 'Signal', 'Gutter', 'Spire', 'Ward', 'Switchyard', 'Crossing', 'Furnace'];
const ORDINAL = ['ground', 'first', 'second', 'third'];

export function roomsFor(b) {
    const { nbx, nby } = bayGridOf(b.w, b.d), core = b.storeys >= 2 ? 6 : 0, rest = nbx * nby - core;
    if (b.storeys >= 2) return Math.max(1, Math.min(2, Math.floor(rest / 14)));
    const baysPerRoom = ['warehouse', 'library', 'shop', 'office', 'clinic'].includes(b.program) ? 14 : 11;
    return Math.max(1, Math.min(3, Math.floor(rest / baysPerRoom)));
}

const FORCE_PODS = Object.freeze({
    1: [
        ['officer', 'cultist'],
        ['cultist', 'archer'],
        ['breacher', 'cultist'],
        ['tech', 'search_drone', 'cultist']
    ],
    2: [
        ['officer', 'cultist', 'warden_foe'],
        ['heavy_gunner', 'cultist'],
        ['breacher', 'medic', 'cultist'],
        ['sniper', 'archer'],
        ['tech', 'search_drone', 'gun_drone']
    ],
    3: [
        ['officer', 'heavy_gunner', 'medic'],
        ['demolisher', 'breacher', 'cultist'],
        ['sniper', 'officer', 'archer'],
        ['pyromancer', 'warden_foe', 'medic'],
        ['tech', 'gun_drone', 'gun_drone']
    ],
    4: [
        ['officer', 'heavy_gunner', 'medic', 'demolisher'],
        ['sniper', 'breacher', 'officer'],
        ['heavy_gunner', 'demolisher', 'medic'],
        ['tech', 'gun_drone', 'gun_drone'],
        ['wall_strider', 'breacher']
    ]
});
const clampForce = fl => Math.max(1, Math.min(4, Number.isInteger(Number(fl)) ? Number(fl) : 2));

export function designProgrammes({ buildings, target, plot, seed, objectiveKind = null, verticalFlow = 'auto', timeOfDay = 'dusk', forceLevel = null, name = null, spread: spreadPods = false }) {
    const programs = [];
    for (const b of buildings) {
        const table = PROGRAMMES[b.program] || PROGRAMMES.office, count = roomsFor(b);
        for (let floor = 0; floor < b.storeys; floor++) {
            const list = floor === 0 ? table.ground : floor === b.storeys - 1 ? table.top : table.upper;
            let kinds = list.slice(0, count);
            if (count < 3) kinds = kinds.filter(k => !k.endsWith('*'));
            if (!kinds.length) kinds = [list[0]];
            const seen = new Map();
            const rooms = kinds.map((k, i) => {
                const kind = k.replace('*', ''), n = (seen.get(kind) || 0) + 1; seen.set(kind, n);

                return { id: n > 1 ? `${kind}-${n}` : kind, kind, areaShare: kinds.length === 1 ? 1 : i === 0 ? 0.55 : 0.45 / (kinds.length - 1), gameplay: true, service: k.endsWith('*') };
            });
            programs.push({ building: b.id, floor, rooms, adjacencies: [] });
        }
    }
    const top = target ? target.storeys - 1 : 0;
    const kinds = !target ? ['eliminate', 'hold'] : ['recover', 'recover', 'recover', 'extract', 'hold', 'hold', 'eliminate'];
    const kind = plot.lab && objectiveKind === 'recover' ? 'eliminate' : objectiveKind || pick(kinds, `${plot.family}:${seed}:objective`);
    const streetMission = plot.operation && verticalFlow === 'auto';
    const targetFloor = verticalFlow === 'top_to_bottom' || verticalFlow === 'high_to_low' ? 0
        : !streetMission ? top
        : kind === 'extract' || (kind === 'hold' && unit(`${seed}:${plot.family}:floor`) >= 0.5) ? 0 : Math.min(1, top);
    const topRooms = target ? programs.find(p => p.building === target.id && p.floor === targetFloor).rooms.filter(r => r.gameplay) : [];
    const code = `Operation ${pick(CODE_A, `${seed}:code-a`)} ${pick(CODE_B, `${seed}:code-b:${plot.family}`)}`;
    const where = {
        downtown: 'downtown block', industrial: 'freight yard', suburb: 'residential close',
        harbor: 'harbor waterfront', winter_outpost: 'snowbound ridge outpost', old_quarter: 'cobblestone historic quarter',
        canal_district: 'sheer concrete drainage canal and bridges',
        hillside_avenue: 'terraced hillside avenue and valley viaduct',
        sewer_works: 'subterranean sewer channel, culvert arches, and pump station',
        lab_descent: 'embassy parking lot, reception and three circular research floors',
        retail_strip: 'arterial road past strip malls, parking lots and a megastore',
        construction_zone: 'fenced construction site with half-built blocks and a site office tower',
        campus: 'college quads, lecture halls and a central library',
        rail_yard: 'freight sidings, sheds, containers and a signal box',
        medical_district: 'hospital wards overlooking garden courts and an ambulance drive',
        military_outpost: 'forward operating base with a checkpoint gate, motor pool and command post',
        cartel_compound: 'walled hillside villa estate with guest houses and gardens',
        border_crossing: 'highway border post with inspection lanes, customs house and truck stop',
        mountain_village: 'highland village of farmhouses, a cantina and a stone town hall',
        airfield: 'regional airstrip apron with hangars and a control tower',
        embassy: 'walled embassy compound on a diplomatic boulevard',
        tunnel_pass: 'scaffolded valley highway cutting into a mountain tunnel pass',
        highway_overpass: 'elevated highway overpass over city blocks',
        highway_viaduct: 'industrial highway viaduct above a steep drainage channel',
        metro_line: 'grand subterranean metro central station with ticket concourse, twin tracks, and mezzanine bridges',
        prison_complex: 'multi-wing Panopticon penitentiary with enclosed skybridges, cellblocks, central tower, and Warden wing',
        skyscraper_rooftop: 'high-rise skyscraper rooftop deck with 2-storey glass penthouse, helipad, and sunken maintenance ledge'
    }[plot.family] || 'city block';
    const flowNote = {
        high_to_low: 'Insert on the high ridge, push downhill, and finish at the lower field.',
        low_to_high_to_low: 'Start in the lower sector, fight uphill to the objective, then descend to the lower extraction point.',
        bottom_to_top: 'Deploy in the lower basin and fight uphill to seize the upper crest.',
        top_to_bottom: 'Hold the elevated crest and sweep down into the lower compound.'
    }[verticalFlow] || null;
    const isMetro = plot.family === 'metro_line';
    const isPrison = plot.family === 'prison_complex';
    const isRooftop = plot.family === 'skyscraper_rooftop';
    const roomDesc = topRooms[0] ? `${ORDINAL[targetFloor]}-floor ${topRooms[0].kind.replace('_', ' ')}` : (isMetro ? 'central island platform' : isPrison ? 'Warden Command office' : isRooftop ? 'executive helipad' : 'main junction chamber');
    const goal = { recover: `recover the intelligence from the ${roomDesc}`, extract: target ? `get three soldiers to the ${ORDINAL[targetFloor]}-floor rendezvous` : (isMetro ? 'fight through the metro station to extraction' : isPrison ? 'breach the Warden Command wing to extraction' : isRooftop ? 'fight across the skyscraper deck to the helipad' : 'fight through the sewer complex to extraction'), hold: `take and hold the ${roomDesc}`, eliminate: 'clear every Syndicate cell in the sector' }[kind];
    const under = { subway: 'the subway tunnel', 'storm-drain': 'the storm drain' }[plot.underground];
    const flank = under ? `use ${under} or a fire escape` : (target ? 'use a fire escape' : isMetro ? 'use the mezzanine footbridges and recessed tracks' : isPrison ? 'storm the cellblock wings and enclosed skybridges' : isRooftop ? 'flank via the sunken maintenance ledge and penthouse roof' : 'use grated catwalks and sluice ledges');
    const design = {
        version: 1, generated: true,
        mission: { kind, title: name || code, timeOfDay, target: target ? { building: target.id, floor: targetFloor, room: topRooms[0].id } : { building: null, floor: 0, room: 'junction' },
            briefing: `${flowNote ? `${flowNote} ` : ''}The Syndicate has fortified a ${where}. Insert along the approach, ${flank}, and ${goal}.` },
        programs,
        beats: target ? [
            { id: 'approach', text: 'Reach the cover outside the objective.', building: target.id, floor: 0, room: 'hall' },
            { id: 'escalation', text: targetFloor ? 'Push past the guarded stair core.' : 'Secure the entrance hall.', building: target.id, floor: Math.min(1, targetFloor), room: 'hall' },
            { id: 'climax', text: kind === 'eliminate' ? 'Break the cell holding the objective.' : 'Secure the command room.', building: target.id, floor: targetFloor, room: topRooms[0].id }
        ] : isMetro ? [
            { id: 'approach', text: 'Advance past the ticket hall and fare gates.', building: null, floor: 0, room: 'junction' },
            { id: 'climax', text: 'Seize the island platform and mezzanine overpasses.', building: null, floor: 0, room: 'junction' }
        ] : isPrison ? [
            { id: 'approach', text: 'Breach West Sally Port and contest the open Exercise Yard.', building: null, floor: 0, room: 'junction' },
            { id: 'climax', text: 'Sweep the enclosed skybridges, Panopticon tiers, and Warden wing.', building: null, floor: 0, room: 'junction' }
        ] : isRooftop ? [
            { id: 'approach', text: 'Push out from rooftop elevator insertion toward penthouse cover.', building: null, floor: 0, room: 'junction' },
            { id: 'climax', text: 'Clear the 2-storey glass penthouse, lower ledge, and helipad.', building: null, floor: 0, room: 'junction' }
        ] : [
            { id: 'approach', text: 'Breach the outer sluice channel.', building: null, floor: 0, room: 'junction' },
            { id: 'climax', text: 'Clear the subterranean pump galleries and central culvert.', building: null, floor: 0, room: 'junction' }
        ],
        encounters: []
    };
    if (plot.lab) {
        const task = { hold: 'Hold the lower atrium.', extract: 'Bring three soldiers to the atrium.', eliminate: 'Clear the garrison on the descent.' }[kind];
        design.mission.briefing = `Halberd moved its samples below the analysis floor. From the embassy parking lot, follow the crossing through reception and drop through the freight hatch. Take the east or west stairs through cold storage to the atrium. ${task}`;
        design.beats = [
            { id: 'approach', text: 'Enter from the parking lot and cross reception to the freight hatch.', building: null, floor: 0, room: 'junction' },
            { id: 'escalation', text: 'Choose either stairwell and descend past cold storage.', building: null, floor: 0, room: 'junction' },
            { id: 'climax', text: task, building: null, floor: 0, room: 'junction' }
        ];
    }
    let group = 0;
    const roomOn = (b, floor, prefer) => { const p = programs.find(q => q.building === b.id && q.floor === floor); const g = p.rooms.filter(r => r.gameplay); return prefer && g.find(r => r.id === prefer) ? prefer : g[Math.floor(unit(`${seed}:${b.id}:${floor}:pod`) * g.length)]?.id || 'hall'; };

    const fl = clampForce(forceLevel);
    const spread = spreadPods && (B.podSpacing ?? 0) > 0;
    const groundTypes = fl <= 1 ? ['warden_foe', 'cultist'] : fl === 2 ? ['breacher', 'warden_foe'] : fl === 3 ? ['breacher', 'officer', 'cultist'] : ['breacher', 'heavy_gunner', 'warden_foe'];
    const midTypes = fl >= 3 ? ['warden_foe', 'medic'] : ['warden_foe'];
    const topTypes = fl <= 1 ? ['officer', 'cultist'] : fl === 2 ? ['officer', 'archer', 'cultist'] : fl === 3 ? ['officer', 'medic', 'demolisher'] : ['officer', 'heavy_gunner', 'medic'];
    design.forceLevel = fl;
    if (target) {
        design.encounters.push({ group: group++, building: target.id, floor: 0, room: 'hall', types: groundTypes });
        if (targetFloor >= 2 && !spread) design.encounters.push({ group: group++, building: target.id, floor: Math.min(2, top - 1), room: 'hall', types: midTypes });
        design.encounters.push({ group: group++, building: target.id, floor: targetFloor, room: topRooms[0].id, types: topTypes });

        const others = spread ? [] : buildings.filter(b => b !== target).sort((a, c) => Math.hypot(a.x0 - target.x0, a.y0 - target.y0) - Math.hypot(c.x0 - target.x0, c.y0 - target.y0)).slice(0, 1);
        for (const b of others) {
            const picketTypes = b.storeys >= 2 ? (fl >= 3 ? ['sniper', 'archer'] : fl === 2 ? ['sniper'] : ['archer']) : ['cultist'];
            design.encounters.push({ group: group++, building: b.id, floor: b.storeys - 1, room: roomOn(b, b.storeys - 1), types: picketTypes });
        }
    }
    Object.defineProperty(design, "roomOn", { value: roomOn, enumerable: false });
    return design;
}

export function addPocketPods(design, pockets, seed, { buildings = [], target = null, insertion = null, route = null, spacing = B.podSpacing ?? 0, forceLevel = null } = {}) {
    const fl = clampForce(forceLevel ?? design.forceLevel);
    const pool = FORCE_PODS[fl] || FORCE_PODS[2];
    let group = Math.max(-1, ...design.encounters.map(e => e.group)) + 1;
    const typesFor = (p, i) => {
        if (i === 0) return fl <= 1 ? ['tech', 'search_drone', 'cultist'] : fl === 2 ? ['tech', 'search_drone', 'gun_drone'] : ['tech', 'gun_drone', 'gun_drone'];
        const choices = (p.along ?? 0.5) >= 0.45 ? pool : pool.filter(t => !t.includes('wall_strider'));
        return choices[Math.floor(unit(`${seed}:pocket-pod:${p.id}:${fl}`) * choices.length) % choices.length];
    };
    if (!spacing || !target) {

        const late = !target
            ? pockets.filter(p => (p.along ?? 0.5) >= 0.28).slice(-3)
            : pockets.filter(p => p.along >= 0.45).slice(pockets.length >= 4 ? -2 : -1);

        late.forEach((p, i) => design.encounters.push({ group: group++, pocket: p.id, at: { x: p.x, y: p.y }, types: !target && i === late.length - 1 ? (fl >= 2 ? ['officer', 'warden_foe', 'medic'] : ['officer', 'cultist']) : typesFor(p, i) }));
        return design;
    }
    const centre = b => ({ x: b.x0 + b.w / 2, y: b.y0 + b.d / 2 });
    const tc = centre(target);
    const total = insertion ? Math.hypot(tc.x - insertion.x, tc.y - insertion.y) : 0;
    const beforeObj = q => !insertion || total <= 0 || Math.hypot(q.x - insertion.x, q.y - insertion.y) < total * 0.7;
    const posts = [tc];
    const far = (q, min) => posts.every(o => Math.hypot(o.x - q.x, o.y - q.y) >= min);
    const chosen = [];
    for (const zone of [0.3, 0.55, 0.78]) {
        for (const min of [spacing, spacing * 0.75]) {
            const p = pockets.filter(q => !chosen.includes(q) && Math.abs(q.along - zone) <= 0.2 && far(q, min) && (zone !== 0.3 || beforeObj(q))).sort((a, c) => Math.abs(a.along - zone) - Math.abs(c.along - zone))[0];
            if (p) { chosen.push(p); posts.push({ x: p.x, y: p.y }); break; }
        }
        if (chosen.length && Math.abs(chosen.at(-1).along - zone) <= 0.2 && posts.length > chosen.length) continue;

        if (route?.length > 4 && !chosen.some(q => Math.abs(q.along - zone) <= 0.12)) {
            const prefSide = unit(`${seed}:zone-side:${zone}`) < 0.5 ? 1 : -1;
            let placed = false;
            for (let k = 0; k <= 10 && !placed; k++) for (const sgn of [1, -1]) {
                if (placed) break;
                const i = Math.round((zone + sgn * k * 0.02) * (route.length - 1)); if (i < 1 || i >= route.length - 1) continue;
                const a = route[i - 1], b = route[i + 1], dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
                for (const side of [prefSide, -prefSide]) {
                    const q = { id: `route-${zone}`, x: Math.round(route[i].x - dy / len * side * 3), y: Math.round(route[i].y + dx / len * side * 3), along: i / (route.length - 1) };
                    if (insertion && Math.hypot(q.x - insertion.x, q.y - insertion.y) < 16) continue;
                    if (zone === 0.3 && !beforeObj(q)) continue;
                    if (buildings.some(bd => q.x >= bd.x0 && q.y >= bd.y0 && q.x < bd.x0 + bd.w && q.y < bd.y0 + bd.d)) continue;
                    if (!far(q, spacing * 0.75)) continue;
                    chosen.push(q); posts.push({ x: q.x, y: q.y }); placed = true; break;
                }
            }
        }
    }
    if (insertion && total > 0 && route?.length > 4 && !chosen.some(beforeObj)) {
        outer: for (let i = 1; i < route.length - 1; i++) {
            const a = route[i - 1], b = route[i + 1], dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
            for (const side of [1, -1, 0]) {
                const q = { id: 'route-early', x: Math.round(route[i].x - dy / len * side * 3), y: Math.round(route[i].y + dx / len * side * 3), along: i / (route.length - 1) };
                if (Math.hypot(q.x - insertion.x, q.y - insertion.y) < 16 || !beforeObj(q)) continue;
                if (buildings.some(bd => q.x >= bd.x0 && q.y >= bd.y0 && q.x < bd.x0 + bd.w && q.y < bd.y0 + bd.d)) continue;
                if (!far(q, spacing * 0.75)) continue;
                chosen.push(q); posts.push({ x: q.x, y: q.y }); break outer;
            }
        }
    }
    chosen.sort((a, c) => a.along - c.along).forEach((p, i) => design.encounters.push({ group: group++, pocket: p.id, at: { x: p.x, y: p.y }, types: typesFor(p, i) }));

    if (insertion) {
        const mid = { x: (insertion.x + centre(target).x) / 2, y: (insertion.y + centre(target).y) / 2 };
        const side = buildings.filter(b => b !== target && b.storeys >= 1 && Math.hypot(centre(b).x - insertion.x, centre(b).y - insertion.y) >= 16 && far(centre(b), spacing * 0.75))
            .sort((a, c) => Math.hypot(centre(a).x - mid.x, centre(a).y - mid.y) - Math.hypot(centre(c).x - mid.x, centre(c).y - mid.y))[0];
        if (side) {
            const floor = side.storeys - 1, room = design.roomOn ? design.roomOn(side, floor) : 'hall';
            const picket = side.storeys >= 2
                ? (fl >= 3 ? ['sniper', 'archer'] : fl === 2 ? ['sniper', 'cultist'] : ['archer', 'cultist'])
                : (fl >= 3 ? ['breacher', 'medic'] : ['breacher', 'cultist']);
            design.encounters.push({ group: group++, building: side.id, floor, room, types: picket });
        }
    }
    return design;
}

export function podPosts(design, buildings) {
    return design.encounters.map(e => e.at ? { group: e.group, x: e.at.x, y: e.at.y, building: null } : (() => { const b = buildings.find(x => x.id === e.building); return b ? { group: e.group, x: b.x0 + b.w / 2, y: b.y0 + b.d / 2, building: b.id, floor: e.floor } : null; })()).filter(Boolean);
}
