import {districtParameters,DISTRICT_MAP_IDS} from '../mission/LargeDistricts.js';
import { FORMAT } from '../build/Edit.js';
import { missionFromMap } from '../build/Mission.js';
import { checked, planToMap, REBUILT } from '../build/FromPlan.js';
import { spreadInsertion } from './Insertion.js';
import { normalizeInventory } from '../inventory/Inventory.js';

import { MAPS, mapById, FIXTURE_IDS, plotForMap } from '../mission/Maps.js';
import { PLOT_FAMILIES, SKIRMISH_IDS } from '../mapgen/PlotCatalogue.js';
import { SQUADS, CALLSIGNS, CLASSES } from '../content/units.js';
import { Battle } from '../battle/Battle.js';
import { generateOperation, operationOptions } from '../mapgen/Generator.js';
import { profileForDesc } from './Playstyle.js';
import { sanitizeTest, applyTestGround } from './TestGround.js';

export const SCENARIOS = MAPS.map(({ id, name, theme, text }) => ({ id, name, theme, text }));

export const THEMES = Object.freeze(SKIRMISH_IDS.map(id => ({ id, name: PLOT_FAMILIES[id].theme || PLOT_FAMILIES[id].name, text: PLOT_FAMILIES[id].text })));

export const FIXTURES = Object.freeze(SCENARIOS.filter(s => FIXTURE_IDS.includes(s.id)));
export { plotForMap };

export const OPERATION_ID = 'operation';

export function playerLabel(id) {
    const m = /^P(\d+)$/i.exec(String(id || ''));
    return m ? `Player ${m[1]}` : 'Player 1';
}

export const BUILDER_ID = 'builder';

export function scenarioId(id) { return id === OPERATION_ID || id === BUILDER_ID || mapById(id) ? id : OPERATION_ID; }

export function scenarioSeed(value, fallback = 1) {
    if (value == null || typeof value === 'boolean' || String(value).trim() === '') return fallback;
    const n = Number(value);
    return Number.isInteger(n) && n >= 0 && n <= 0xffffffff ? n : fallback;
}

export function sanitizeDesc(d = {}) {
    const scenario = scenarioId(d.scenario);
    const seed = scenarioSeed(d.seed);
    const out = { scenario, seed, squad: d.squad || 'standard', debug: d.debug === true, intel: d.intel === true, tutorial: d.tutorial === true, asyncCoop: d.asyncCoop === true, support: d.support === 'orbital_laser' ? 'orbital_laser' : 'carpet_bomb' };
    if (d.turnTimeLimit !== undefined && d.turnTimeLimit !== null) {
        const ttl = Number(d.turnTimeLimit);
        if (ttl === 0) out.turnTimeLimit = 0;
        else if (Number.isInteger(ttl) && ttl >= 1 && ttl <= 600) out.turnTimeLimit = ttl;
        else out.turnTimeLimit = 60;
    }
    if (DISTRICT_MAP_IDS.includes(scenario)&&d.district) out.district=districtParameters(scenario==='terrace-district'?{...d.district,shape:'rectangle'}:d.district);
    if (scenario === OPERATION_ID) out.operation = operationOptions(d.operation);
    if (scenario === OPERATION_ID && DIMENSIONS.includes(d.dimension)) out.dimension = d.dimension;
    if (d.legacy === true) out.legacy = true;
    if (scenario === BUILDER_ID) { if (d.map?.format !== FORMAT) throw Error('A builder battle needs a map'); out.map = d.map; }
    if (typeof d.campaignOpId === 'string' && /^[a-z0-9-]+$/.test(d.campaignOpId) && d.campaignOpId.length <= 40) out.campaignOpId = d.campaignOpId;
    if (d.inventories!==undefined) {
        const size=Array.isArray(out.squad)?out.squad.length:(SQUADS[out.squad]||SQUADS.standard).length;
        if(!Array.isArray(d.inventories)||d.inventories.length>size)throw Error('Invalid inventory: expected one pack per soldier');
        out.inventories=d.inventories.map((p,i)=>{try{return normalizeInventory(p);}catch(e){throw Error(`Invalid inventory for soldier ${i+1}: ${e.message}`);}});
    }
    if (d.primaries !== undefined) {
        const list = Array.isArray(out.squad) ? out.squad : (SQUADS[out.squad] || SQUADS.standard);
        if (!Array.isArray(d.primaries) || d.primaries.length > list.length) throw Error('Invalid primaries: expected one weapon per soldier');
        out.primaries = d.primaries.map((w, i) => (w == null ? null : CLASSES[list[i]]?.primaryOptions?.includes(w) ? w : (() => { throw Error(`Invalid primary weapon for soldier ${i + 1}`); })()));
    }
    const test = sanitizeTest(d.test);
    if (test) out.test = test;

    const aiProfile = profileForDesc(d.aiProfile);
    if (aiProfile) out.aiProfile = aiProfile;
    squadFor(out);
    return out;
}

const operationCache = new Map();
const missionCache = new Map();
const operationKey = desc => JSON.stringify({ ...operationOptions(desc.operation), seed: desc.seed ?? 1 });
const missionKey = desc => {
    const id = scenarioId(desc.scenario);
    return JSON.stringify({ id, seed: desc.seed ?? 1, ...(id === OPERATION_ID ? operationOptions(desc.operation) : id === BUILDER_ID ? { map: desc.map } : desc.district || {}) });
};
const setLru = (map, k, v, max = 4) => {
    if (map.has(k)) map.delete(k);
    map.set(k, v);
    while (map.size > max) map.delete(map.keys().next().value);
};
export function cloneMission(m) {
    return {
        ...m,
        store: m.store.clone(),
        rooms: structuredClone(m.rooms || []),
        buildings: structuredClone(m.buildings || []),
        spawns: structuredClone(m.spawns || { player: [], enemy: [] }),
        objective: structuredClone(m.objective || null),
        meta: structuredClone(m.meta || {}),
        visual: structuredClone(m.visual || {}),
        metrics: structuredClone(m.metrics || null)
    };
}

export function operationFor(desc) {
    const key = operationKey(desc);
    if (!hasOperation(desc)) {
        const { site, layout, design, mission } = generateOperation({ ...operationOptions(desc.operation), seed: desc.seed ?? 1, grade: true });
        setLru(operationCache, key, { site, layout, design });
        if (mission) setLru(missionCache, missionKey({ ...desc, scenario: OPERATION_ID }), mission);
    }
    return operationCache.get(key);
}

export function hasOperation(desc) {
    return operationCache.has(operationKey(desc)) && missionCache.has(missionKey({ ...desc, scenario: OPERATION_ID }));
}

export function primeOperation(desc, op, mission) {
    if (op.map) setLru(mapCache, missionKey(desc), op.map);
    setLru(operationCache, operationKey(desc), { site: op.site, layout: op.layout, design: op.design });
    if (mission) setLru(missionCache, missionKey({ ...desc, scenario: OPERATION_ID }), mission);
}

export const DIMENSIONS = Object.freeze(['rift', 'ember']);
const mapCache = new Map(), rebuiltCache = new Map();
const rebuiltKey = desc => `${missionKey(desc)}|${desc.dimension || ''}`;

export function operationMap(desc) {
    const plot = operationOptions(desc.operation).plot;
    if (desc.legacy || scenarioId(desc.scenario) !== OPERATION_ID || !REBUILT[plot]) return null;
    const key = missionKey(desc);
    if (!mapCache.has(key)) { operationFor(desc); setLru(mapCache, key, planToMap(cloneMission(missionCache.get(key)), { family: plot, id: `site-${plot}`, name: PLOT_FAMILIES[plot].name })); }
    return mapCache.get(key);
}
function rebuiltMission(desc, map) {
    const key = rebuiltKey(desc);
    if (!rebuiltCache.has(key)) {
        const ready = checked.get(map), built = ready ? (desc.dimension ? { ...ready, map: { ...map, skin: desc.dimension } } : ready) : missionFromMap(desc.dimension ? { ...map, skin: desc.dimension } : map, { seed: desc.seed ?? 1 }), plan = missionCache.get(missionKey(desc)) || {}, keep = plan.meta || {};
        setLru(rebuiltCache, key, { ...built, id: plan.id || built.id, meta: { ...built.meta, ...Object.fromEntries(['briefing', 'timeOfDay', 'lighting', 'theme', 'objectiveBuilding', 'plot', 'generatorVersion', 'grade', 'imageGenerated', 'flanks', 'pockets', 'lineOfPlay', 'flow', 'flowRoutes', 'storyBeats'].filter(k => keep[k] !== undefined).map(k => [k, keep[k]])) } });
    }
    return cloneMission(rebuiltCache.get(key));
}

export function buildMission(desc) {
    const rebuilt = operationMap(desc);
    if (rebuilt) return rebuiltMission(desc, rebuilt);
    if (scenarioId(desc.scenario) === BUILDER_ID) return missionFromMap(desc.map, { seed: desc.seed ?? 1 });
    const key = missionKey(desc);
    if (!missionCache.has(key)) {
        const id = scenarioId(desc.scenario);
        if (id === OPERATION_ID) operationFor(desc);
        else setLru(missionCache, key, mapById(id).build({ ...desc.district, seed: desc.seed ?? 1 }));
    }
    return cloneMission(missionCache.get(key));
}

export function squadFor(desc) {
    const list = Array.isArray(desc.squad) ? desc.squad : (SQUADS[desc.squad] || SQUADS.standard);
    if(!list.length||list.length>6||list.some(type=>!Object.hasOwn(CLASSES,type)))throw Error('Invalid squad');
    return list.map((type, i) => ({ type, owner: 'player', name: CALLSIGNS[i % CALLSIGNS.length], ...(desc.primaries?.[i] ? { primary: desc.primaries[i] } : {}), ...(desc.inventories?.[i] ? {inventory:normalizeInventory(desc.inventories[i])} : {}) }));
}

export function createBattle(desc, mission = null) {
    const squad=squadFor(desc);
    mission ||= buildMission(desc);
    mission.spawns.player=spreadInsertion(mission.store,mission.spawns.player);

    const enemies = desc.test ? applyTestGround(mission, sanitizeTest(desc.test), desc.seed ?? 1) : null;
    return new Battle({ mission, squad, seed: desc.seed ?? 1, debug: !!desc.debug, enemies, intel: !!desc.intel, tutorial: !!desc.tutorial, asyncCoop: !!desc.asyncCoop, support: desc.support, testArsenal:!!desc.test, aiProfile: desc.aiProfile || null, biomeMemory: desc.aiProfile?.biomeMemory || null });
}
