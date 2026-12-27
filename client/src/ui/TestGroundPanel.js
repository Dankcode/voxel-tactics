import {remixParameters} from '../../../shared/mapgen/DistrictRemix.js';
import { SOLO_ONLY } from '../net/Hosting.js';
import {DISTRICT_MAP_IDS} from '../../../shared/mission/LargeDistricts.js';
import {TopographyPreview} from './TopographyPreview.js';

import { SCENARIOS, FIXTURES, OPERATION_ID, sanitizeDesc, createBattle, plotForMap, scenarioId } from '../../../shared/session/Scenarios.js';
import { CLASSES, ENEMIES, SQUADS } from '../../../shared/content/units.js';
import { BANDS, bandOf, FACTION_MAPS } from '../../../shared/content/factions.js';
import { GARRISONS } from '../../../shared/content/garrisons.js';
import { STRIKES, WEATHERS } from '../../../shared/content/hazards.js';
import { WORLDS } from '../../../shared/build/Worlds.js';
import { PLOT_FAMILIES, SKIRMISH_IDS } from '../../../shared/mapgen/PlotCatalogue.js';
import { OPERATION_OBJECTIVES } from '../../../shared/mapgen/Generator.js';
import { TEST_PRESETS, TEST_LIMITS, TEST_TIMES, ENEMY_TYPES } from '../../../shared/session/TestGround.js';
import { reportText } from '../../../shared/session/BattleReport.js';
import { styleOf } from './MissionPreview.js';
import { InventoryPrep } from './InventoryPrep.js';
import { reportMarkup } from './BattleReportView.js';
import { loadScenarios, saveScenario, deleteScenario, loadReports, clearReports, loadLastSetup, saveLastSetup, encodeSetup, downloadJson, loadLoadouts, saveLoadout, deleteLoadout } from './TestGroundStore.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cap = s => s[0].toUpperCase() + s.slice(1);
const MAX_SQUAD = 6;

export const DEFAULT_SETUP = Object.freeze({
    scenario: OPERATION_ID, seed: 27, width:96,depth:72,shape:'rectangle',remix:remixParameters(), plot: 'downtown', opObjective: '', opTime: '',
    squad: [...SQUADS.standard], useMapHostiles: false, roster: { ...TEST_PRESETS.patrol.enemies }, podSize: 3,
    alerted: false, objective: 'map', rounds: '', timeOfDay: '', weather: '', strikes: '', toll: '', rubble: 0, god: false, arsenal: false, primaries: null, kits: null, inventories: null,
    autopilot: false, debug: true, intel: false, support: 'carpet_bomb'
});

export function setupToDesc(c) {
    const desc = { scenario: c.scenario, seed: Number(c.seed) || 1, squad: c.squad.slice(), debug: !!c.debug };

    if (c.intel) Object.assign(desc, { intel: true, asyncCoop: true, support: c.support === 'orbital_laser' ? 'orbital_laser' : 'carpet_bomb' });
    if (c.scenario === OPERATION_ID) desc.operation = { plot: c.plot, objective: c.opObjective || null, timeOfDay: c.opTime || null };
    if(DISTRICT_MAP_IDS.includes(c.scenario))desc.district={width:c.width||96,depth:c.depth||72,shape:c.shape||'rectangle',remix:remixParameters(c.remix)};
    desc.test = {
        enemies: c.useMapHostiles ? null : ENEMY_TYPES.filter(t => c.roster[t] > 0).map(type => ({ type, count: c.roster[type] })),
        podSize: c.podSize, alerted: !!c.alerted, objective: c.objective, rounds: c.rounds ? Number(c.rounds) : null, timeOfDay: c.timeOfDay || null,
        arsenal: !!c.arsenal, god: !!c.god, weather: c.weather || null, strikes: c.strikes || null, toll: c.toll === '' || c.toll == null ? null : Number(c.toll), rubble: Number(c.rubble) || 0
    };
    for (const k of ['kits', 'primaries', 'inventories']) if (Array.isArray(c[k]) && c[k].length === c.squad.length) desc[k] = structuredClone(c[k]);
    return desc;
}

export function descToSetup(desc = {}, client = {}) {
    const t = desc.test || {};
    const roster = {};
    for (const e of t.enemies || []) roster[e.type] = e.count;
    return {
        ...DEFAULT_SETUP, width:desc.district?.width||96,depth:desc.district?.depth||72,shape:desc.district?.shape||'rectangle',remix:remixParameters(desc.district?.remix),

        scenario: desc.scenario === OPERATION_ID || FIXTURES.some(s => s.id === desc.scenario) || String(desc.scenario).startsWith('world-') && scenarioId(desc.scenario) === desc.scenario ? desc.scenario : OPERATION_ID,
        seed: desc.seed ?? 1, plot: desc.operation?.plot || (desc.scenario && desc.scenario !== OPERATION_ID ? plotForMap(desc.scenario) : 'downtown'), opObjective: desc.operation?.objective || '', opTime: desc.operation?.timeOfDay || '',
        squad: Array.isArray(desc.squad) ? desc.squad.slice(0, MAX_SQUAD) : [...(SQUADS[desc.squad] || SQUADS.standard)],
        useMapHostiles: !t.enemies, roster: t.enemies ? roster : { ...DEFAULT_SETUP.roster }, podSize: t.podSize || 3,
        alerted: !!t.alerted, objective: t.objective === 'eliminate' ? 'eliminate' : 'map', rounds: t.rounds || '', timeOfDay: t.timeOfDay || '', weather: t.weather || '', strikes: t.strikes || '', toll: t.toll ?? '', rubble: t.rubble || 0, god: !!t.god, arsenal: t.arsenal !== false && !!desc.test,
        primaries: desc.primaries || null, kits: desc.kits || null, inventories: desc.inventories || null,
        autopilot: !!client.autopilot, debug: !!desc.debug, intel: !!desc.intel, support: desc.support === 'orbital_laser' ? 'orbital_laser' : 'carpet_bomb'
    };
}

export const reportToDesc = r => ({ scenario: r.scenario.id, seed: r.scenario.seed, squad: r.scenario.squad || 'standard', ...(r.scenario.operation ? { operation: r.scenario.operation } : {}), ...(r.scenario.test ? { test: r.scenario.test } : {}), ...Object.fromEntries(['kits', 'primaries', 'inventories'].filter(k => r.scenario[k]).map(k => [k, r.scenario[k]])), ...(r.scenario.district?{district:r.scenario.district}:{}),
    ...(r.scenario.rules === 'intel' ? { intel: true, asyncCoop: r.scenario.intel?.asyncCoop !== false, support: r.scenario.intel?.support || 'carpet_bomb' } : {}) });

export class TestGroundPanel {

    constructor(root, hooks, setup = null) {
        this.root = root; this.hooks = hooks; this.tab = 'squad';
        this.c = { ...structuredClone(DEFAULT_SETUP), ...structuredClone(setup || loadLastSetup()?.setup || {}) };
        this.c.roster ||= {};this.c.remix=remixParameters(this.c.remix);
        this.viewing = null;
        root.addEventListener('click', e => this.onClick(e));
        root.addEventListener('change', e => this.onChange(e));
        this.bench = document.createElement('div'); this.bench.className = 'tb-bench';
        this.prep = new InventoryPrep(this.bench, this.c.squad, { bench: true, onChange: () => this.readSquad() });
        this.fillSquad();
        this.render();
    }
    dispose() { this.prep.dispose(); }
    useMap({ scenario, operation, seed }) { Object.assign(this.c, { scenario, seed: Number(seed) || 1, ...(operation?.plot ? { plot: operation.plot } : {}) }); this.clearPreview(); this.fill('[data-tb="place"]', this.placeMarkup()); this.renderBar(); }
    play() { const d = this.validDesc(); if (d) { saveLastSetup({ setup: this.c }); this.hooks.launch(d, { autopilot: this.c.autopilot }, structuredClone(this.c)); } }
    fillSquad() {
        const c = this.c, p = this.prep; p.onChange = null; p.reset(c.squad.slice());
        if (Array.isArray(c.inventories) && c.inventories.length === c.squad.length) p.packs = structuredClone(c.inventories);
        if (c.primaries) p.setPrimaries(c.primaries); if (c.kits) p.setKits(c.kits); p.types.forEach((_, i) => p.refit(i)); p.render();
        p.onChange = () => this.readSquad(); this.readSquad(false);
    }
    readSquad(draw = true) {
        const p = this.prep; Object.assign(this.c, { squad: p.types.slice(), primaries: p.primaries(), kits: p.kits(), inventories: p.inventories() });
        if (draw) { this.clearPreview(); this.renderSquad(); this.renderBar(); }
    }
    get desc() { return setupToDesc(this.c); }
    total() { return ENEMY_TYPES.reduce((n, t) => n + (this.c.roster[t] || 0), 0); }

    squadMarkup() {
        const c = this.c, i = this.prep.unit, kept = loadLoadouts();
        return `<div class="tb-line"><label>Soldier ${i + 1}<select data-tg-field="class">${Object.values(CLASSES).map(k => `<option value="${k.id}" ${k.id === c.squad[i] ? 'selected' : ''}>${esc(k.name)}</option>`).join('')}</select></label>
            <label>Saved loadout<select data-tg-field="useLoadout"><option value="">${kept.length ? 'Choose one' : 'None yet'}</option>${kept.map((l, n) => `<option value="${n}">${esc(l.name)} (${esc(CLASSES[l.type]?.name || l.type)})</option>`).join('')}</select></label>
            <label>Loadout name<input data-tg-field="loadoutName" value="${esc(this.loadoutName || '')}" placeholder="Shotgun and jewels"></label><button data-tg="saveLoadout">Save loadout</button>${kept.some(l => l.name === this.loadoutName) ? '<button data-tg="deleteLoadout">Delete</button>' : ''}</div>
            <div class="tb-words"><button data-tg="addSoldier" ${c.squad.length >= MAX_SQUAD ? 'disabled' : ''}>Add soldier</button><button data-tg="removeSoldier" ${c.squad.length < 2 ? 'disabled' : ''}>Remove this one</button><button data-tg="copySoldier">Make everyone a copy of this one</button><span>Start with</span>${Object.keys(SQUADS).map(k => `<button data-tg="squadPreset" data-arg="${k}">${cap(k)}</button>`).join('')}</div>`;
    }
    enemyRow(t, total) {
        const e = ENEMIES[t], n = this.c.roster[t] || 0, name = esc(e.name);
        return `<div class="tb-enemy${n ? ' on' : ''}"><span title="${esc(e.role || '')}">${name}</span><button data-tg="dec" data-arg="${t}" aria-label="One fewer ${name}" ${n ? '' : 'disabled'}>−</button><output>${n || ''}</output><button data-tg="inc" data-arg="${t}" aria-label="One more ${name}" ${n >= TEST_LIMITS.perType || total >= TEST_LIMITS.total ? 'disabled' : ''}>+</button></div>`;
    }
    hostilesMarkup() {
        const c = this.c, total = this.total(), preset = k => `<button data-tg="preset" data-arg="${k}">${esc(TEST_PRESETS[k].name)}</button>`;
        return `<label class="check"><input type="checkbox" data-tg-field="useMapHostiles" ${c.useMapHostiles ? 'checked' : ''}> Use the enemies this place comes with</label>
            ${c.useMapHostiles ? '' : `<div class="tb-words">${['three_way', 'dead_line', ...Object.keys(TEST_PRESETS).filter(k => k !== 'three_way' && k !== 'dead_line')].map(preset).join('')}<button data-tg="clearRoster" ${total ? '' : 'disabled'}>Clear</button></div>
            <div class="tb-factions">${Object.values(BANDS).map(b => `<section style="--band:${b.color}"><b title="${esc(b.text)}">${esc(b.name)}</b>${ENEMY_TYPES.filter(t => bandOf(t) === b.id).map(t => this.enemyRow(t, total)).join('')}</section>`).join('')}</div>
            <div class="tb-line"><label>In groups of<select data-tg-field="podSize">${[1, 2, 3, 4].map(n => `<option ${n === c.podSize ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>`}`;
    }
    placeMarkup() {
        const c = this.c, op = c.scenario === OPERATION_ID, district = DISTRICT_MAP_IDS.includes(c.scenario), r = remixParameters(c.remix), world = c.scenario.startsWith('world-') ? c.scenario.slice(6) : null, sides = FACTION_MAPS[world], built = op || world;
        const choice=(label,field,items)=>`<label>${label}<select data-remix="${field}">${items.map(([value,text])=>`<option value="${value}" ${String(r[field])===String(value)?'selected':''}>${text}</option>`).join('')}</select></label>`;
        const pick = (field, label, list) => `<label>${label}<select data-tg-field="${field}">${list.map(([v, text]) => `<option value="${v}" ${String(c[field] ?? '') === String(v) ? 'selected' : ''}>${esc(text)}</option>`).join('')}</select></label>`, tick = (field, text) => `<label class="check"><input type="checkbox" data-tg-field="${field}" ${c[field] ? 'checked' : ''}> ${text}</label>`;
        return `<div class="tb-line"><label>Place<select data-tg-field="scenario"><option value="${OPERATION_ID}" ${op ? 'selected' : ''}>Real place</option>
              <optgroup label="Worlds with rival factions">${WORLDS.filter(w => FACTION_MAPS[w.id]).map(w => `<option value="world-${w.id}" ${w.id === world ? 'selected' : ''}>${esc(w.name)}</option>`).join('')}</optgroup>
              <optgroup label="Worlds">${WORLDS.filter(w => !FACTION_MAPS[w.id]).map(w => `<option value="world-${w.id}" ${w.id === world ? 'selected' : ''}>${esc(w.name)}</option>`).join('')}</optgroup></select></label>
            ${op ? pick('plot', 'Which one', SKIRMISH_IDS.map(id => [id, PLOT_FAMILIES[id].name])) : ''}
            <label class="tb-seed">Seed<input data-tg-field="seed" type="number" min="0" max="4294967295" value="${esc(c.seed)}"></label><button data-tg="dice">New seed</button></div>
            ${sides ? `<p class="tb-note">At war here: ${sides.map(g => esc(GARRISONS[g].name)).join(', ')}.</p>` : ''}
            <div class="tb-line">${pick('timeOfDay', 'Time', [['', 'As the place has it'], ...TEST_TIMES.map(t => [t, cap(t)])])}${built ? pick('weather', 'Weather', [['', 'As the place has it'], ...Object.entries(WEATHERS).map(([id, w]) => [id, w.name])]) + pick('strikes', 'Hazard', [['', 'As the place has it'], ...Object.entries(STRIKES).filter(([, s]) => !s.lane).map(([id, s]) => [id, s.name])]) + pick('toll', 'Damage it has done', [['', 'As the place has it'], [0, 'None'], [1, 'Light'], [2, 'Normal'], [3, 'Heavy']]) : ''}${pick('objective', 'Win by', [['map', 'The place’s own goal'], ['eliminate', 'Defeating everyone']])}<label>Round limit<input data-tg-field="rounds" type="number" min="${TEST_LIMITS.rounds[0]}" max="${TEST_LIMITS.rounds[1]}" placeholder="None" value="${esc(c.rounds)}"></label><label>Rubble at the start<input data-tg-field="rubble" type="number" min="0" max="200" step="10" value="${esc(c.rubble || 0)}"></label></div>
            <div class="tb-ticks">${tick('god', 'The squad cannot be hurt')}${tick('alerted', 'Enemies already know you are here')}${tick('arsenal', 'Every soldier carries every weapon and grenade')}${tick('debug', 'Debug tools in the battle (F1)')}${tick('autopilot', 'The computer plays the squad too')}${tick('intel', 'Intel co-op rules')}</div>
            ${c.intel ? `<div class="tb-line">${pick('support', 'Support', [['carpet_bomb', 'Airstrike'], ['orbital_laser', 'Orbital laser']])}</div>` : ''}
            ${district?`<section class="tg-remix"><h4>Map remix & collision lab</h4>
            <div class="tg-chips"><button data-tg="collisionLab">Collision lab</button><button data-tg="districtMix">Chaotic district</button><button data-tg="remix">Remix seed & preview</button></div>
            <div class="row"><label>Width<input data-tg-field="width" type="number" min="96" max="128" value="${c.width||96}"></label><label>Depth<input data-tg-field="depth" type="number" min="72" max="96" value="${c.depth||72}"></label><label>Footprint<select data-tg-field="shape">${['rectangle','L','T'].map(v=>`<option ${c.shape===v?'selected':''}>${v}</option>`).join('')}</select></label></div>
            <div class="row"><label>Building limit<input data-remix="buildingCount" type="number" min="3" max="24" value="${r.buildingCount}"></label><label>Minimum floors<input data-remix="minStoreys" type="number" min="1" max="3" value="${r.minStoreys}"></label><label>Maximum floors<input data-remix="maxStoreys" type="number" min="1" max="3" value="${r.maxStoreys}"></label></div>
            <div class="row">${choice('Placement','placement',[['noise-wfc','Noise weighted WFC'],['ordered','Ordered parcels']])}${choice('Parcel mix family','parts',[['mixed','Mixed town'],['retail','Retail strip'],['industrial','Industrial yards'],['suburban','Suburban homes'],['roadside','Roadside strip'],['urban','Downtown core']])}${choice('Objective','objective',[['eliminate','Eliminate'],['hold','Hold a zone']])}${c.scenario==='terrace-district'?choice('Levels','levels',[[2,'Two levels'],[3,'Three levels']]):''}</div>
            <div class="row">${choice('Wall kit','wall',[['mixed','Mixed walls'],['brick','Brick'],['stucco','Stucco'],['concrete_wall','Concrete'],['siding','Metal panels']])}${choice('Windows','glazing',[['mixed','Program defaults'],['full','Full glass'],['band','Half cover windows'],['punched','Framed windows']])}${choice('Building era','corners',[['mixed','Mixed eras'],['rounded','Modern (rounded edges)'],['square','Old (straight edges)']])}</div>
            <div class="row">${choice('Terrain','terrain',[['terraced','Theme terraces'],['flat','Flat collision floor']])}${choice('Traffic','traffic',[['none','None'],['light','Light'],['normal','Normal'],['heavy','Heavy']])}${choice('Pedestrian cover','pedestrian',[['none','None'],['light','Light service props'],['normal','More service props']])}</div>
            ${[['merges','Connect neighboring interiors'],['elevated','Covered market under a deck shop'],['skybridges','Skybridges over streets'],['furnish','Furnish interiors']].map(([f,label])=>`<label class="check"><input type="checkbox" data-remix="${f}" ${r[f]?'checked':''}>${label}</label>`).join('')}
            <p class="small">Blocks between the roads are solved as parcel mixes (shops with their lots, yards, warehouses, storage, parks); leftover land becomes alleys, verges and service yards. Vehicles only stand in slots, placed by the noise map. Preview shows land use, sockets and the district gates.</p></section>`:`<button data-tg="districtMix">Open map remix lab</button>`}`;
    }
    listsMarkup() {
        const scenarios = loadScenarios(), reports = loadReports();
        return `<details class="tg-list" ${scenarios.length ? 'open' : ''}><summary>Saved setups (${scenarios.length})</summary>${scenarios.length ? scenarios.map((s, i) => `<div class="tg-item"><div><b>${esc(s.name)}</b><small>${esc(this.summary(s.desc))}</small></div><button data-tg="load" data-arg="${i}">Load</button><button data-tg="delete" data-arg="${i}" aria-label="Delete ${esc(s.name)}">✕</button></div>`).join('') : '<p class="small">None yet.</p>'}</details>
            <details class="tg-list" ${reports.length ? 'open' : ''}><summary>Recent reports (${reports.length})</summary>${reports.length ? reports.map((r, i) => `<div class="tg-item ${r.outcome.winner}"><div><b>${r.outcome.winner === 'player' ? 'Won' : r.outcome.winner === 'enemy' ? 'Lost' : 'Ended'} · ${esc(r.scenario.name)}</b><small>${esc(r.run.at ? new Date(r.run.at).toLocaleString() : '')} · ${esc(r.outcome.reason)} · round ${r.outcome.rounds} · squad ${r.totals.player.standing}/${r.totals.player.units} · hostiles down ${r.totals.enemy.losses}/${r.totals.enemy.units}${r.scenario.test ? ' · test' : ''}</small></div><button data-tg="view" data-arg="${i}">View</button><button data-tg="replayReport" data-arg="${i}">Replay</button></div>`).join('') + '<div class="tg-chips"><button data-tg="clearReports">Clear reports</button></div>' : '<p class="small">Reports appear here after each battle.</p>'}</details>`;
    }
    fill(sel, html) { const el = this.root.querySelector(sel); if (el) el.innerHTML = html; }
    renderSquad() { this.fill('.tb-squad-tools', this.squadMarkup()); }
    renderHostiles() { this.fill('[data-tb="enemies"]', this.hostilesMarkup()); this.renderBar(); }
    renderLists() { this.fill('.tg-lists-wrap', this.listsMarkup()); }
    renderBar() { this.fill('.tb-sum', esc(this.summary(this.desc))); }
    renderModal() {
        const el = this.root.querySelector('.tg-modal');
        if (!el) return this.render();
        el.hidden = !this.viewing;
        el.innerHTML = this.viewing ? reportMarkup(this.viewing.report, { saved: true, canEdit: true, tab: this.viewing.tab }) : '';
    }
    render() {
        const card = this.root.closest?.('.menu-card'), scroll = card?.scrollTop || 0, tabs = [['squad', 'Squad'], ['enemies', 'Enemies'], ['place', 'Place and rules'], ['saved', 'Saved tests']];
        this.root.innerHTML = `<nav class="tb-tabs" role="tablist">${tabs.map(([id, name]) => `<button role="tab" data-tg="tab" data-arg="${id}" class="${id === this.tab ? 'on' : ''}" aria-selected="${id === this.tab}">${name}</button>`).join('')}</nav>
        <div data-tb="squad" ${this.tab === 'squad' ? '' : 'hidden'}><div class="tb-squad-tools">${this.squadMarkup()}</div></div>
        <div data-tb="enemies" ${this.tab === 'enemies' ? '' : 'hidden'}>${this.hostilesMarkup()}</div>
        <div data-tb="place" ${this.tab === 'place' ? '' : 'hidden'}>${this.placeMarkup()}</div>
        <div data-tb="saved" ${this.tab === 'saved' ? '' : 'hidden'}><div class="tg-lists-wrap">${this.listsMarkup()}</div></div>
        <div class="tg-preview" ${this.previewHtml ? '' : 'hidden'}><div class="tg-pinfo">${this.previewHtml || ''}</div></div>
        <div class="tb-bar"><span class="tb-sum">${esc(this.summary(this.desc))}</span><input data-tg-field="name" aria-label="Name for this test" placeholder="Name this test" value="${esc(this.name || '')}"><button data-tg="save">Save test</button><button data-tg="preview">Show on map</button>${SOLO_ONLY ? '' : '<button data-tg="host">Host online</button>'}<button data-tg="launch" class="primary">Play</button></div>
        <div class="tg-modal" ${this.viewing ? '' : 'hidden'}>${this.viewing ? reportMarkup(this.viewing.report, { saved: true, canEdit: true, tab: this.viewing.tab }) : ''}</div>`;
        this.root.querySelector('[data-tb="squad"]').append(this.bench);
        if (this.preview){const panel=this.root.querySelector('.tg-preview'),host=document.createElement('div');host.className='tg-topography';panel.classList.add('tg-preview-topology');panel.append(host);new TopographyPreview(host,this.preview.mission);}
        if (card) card.scrollTop = scroll;
    }
    summary(desc) {
        const map = desc.scenario === OPERATION_ID ? PLOT_FAMILIES[desc.operation?.plot]?.name || 'Mission map' : WORLDS.find(w => `world-${w.id}` === desc.scenario)?.name || SCENARIOS.find(s => s.id === desc.scenario)?.name || desc.scenario;
        const t = desc.test || {};
        const many = t.enemies?.reduce((n, e) => n + e.count, 0) || 0, sides = [...new Set((t.enemies || []).map(e => BANDS[bandOf(e.type)].name.replace(/^The /, 'the ')))];
        const roster = t.enemies?.length > 3 ? `${many} enemies: ${sides.join(', ')}` : t.enemies ? t.enemies.map(e => `${e.count} ${ENEMIES[e.type]?.name || e.type}`).join(', ') || 'nobody to fight' : 'the enemies of the place';
        return [map, `seed ${desc.seed}`, `${Array.isArray(desc.squad) ? desc.squad.length : 4} soldiers`, roster, t.alerted && 'already alerted', t.objective === 'eliminate' && 'defeat everyone', t.rounds && `${t.rounds} rounds`, t.god && 'cannot be hurt', desc.intel && 'intel rules'].filter(Boolean).join(', ');
    }
    validDesc() {
        try { return sanitizeDesc(this.desc); } catch (err) { this.hooks.status(`Setup problem: ${err.message}`); return null; }
    }
    clearPreview() { this.preview?.light?.dispose();this.preview = null; this.previewHtml = '';const panel=this.root.querySelector('.tg-preview');if(panel)panel.hidden=true; }

    onChange(e) {
        const rf=e.target.dataset.remix;if(rf){this.c.remix[rf]=e.target.type==='checkbox'?e.target.checked:e.target.value;this.c.remix=remixParameters(this.c.remix);this.clearPreview();for(const input of this.root.querySelectorAll('[data-remix]')){if(input.type==='checkbox')input.checked=this.c.remix[input.dataset.remix];else input.value=this.c.remix[input.dataset.remix];}return;}
        const f = e.target.dataset.tgField; if (!f) return;
        const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
        if (f === 'class') { this.prep.swap(this.prep.unit, { type: v }); return; }
        if (f === 'useLoadout') { const l = loadLoadouts()[+v]; if (v !== '' && l) { this.loadoutName = l.name; this.prep.swap(this.prep.unit, l); } return; }
        if (f === 'loadoutName') { this.loadoutName = v; return; }
        if (f === 'rubble') this.c.rubble = Math.max(0, Math.min(200, Math.round(Number(v) || 0)));
        else if (f === 'seed') this.c.seed = Math.max(0, Math.min(0xffffffff, Math.floor(Number(v) || 0)));
        else if (f === 'podSize') this.c.podSize = Number(v);
        else if (f === 'name') { this.name = v; return; }
        else this.c[f] = v;
        if(f==='scenario')this.c.shape=v==='mall-district'?'L':v==='drainage-district'?'T':'rectangle';
        if (!['autopilot', 'debug', 'support'].includes(f)) this.clearPreview();
        if(['scenario','intel','useMapHostiles'].includes(f))this.render(); else this.renderBar();
    }
    async onClick(e) {
        const b = e.target.closest('button'); if (!b) return;
        const act = b.dataset.tg, arg = b.dataset.arg, c = this.c;
        if (b.closest('.tg-modal')) return this.onReportAction(b.dataset.act, b.dataset.arg);
        if (!act) return;
        switch (act) {
            case 'collisionLab':c.roster={...TEST_PRESETS.solo.enemies};c.useMapHostiles=false;c.scenario='mall-district';c.shape='L';c.debug=true;c.remix=remixParameters({buildingCount:3,minStoreys:1,maxStoreys:1,glazing:'band',furnish:false,elevated:false,traffic:'none',pedestrian:'none',terrain:'flat'});this.clearPreview();this.render();return this.runPreview();
            case 'districtMix':c.scenario='park-district';c.shape='rectangle';c.remix=remixParameters();this.clearPreview();this.render();return this.runPreview();
            case 'remix':c.seed=1+Math.floor(Math.random()*99999);this.clearPreview();this.render();return this.runPreview();
            case 'dice': { c.seed = 1 + Math.floor(Math.random() * 99999); this.clearPreview(); const sEl = this.root.querySelector('[data-tg-field="seed"]'); if (sEl) sEl.value = c.seed; this.renderBar(); return; }
            case 'tab': this.tab = arg; for (const el of this.root.querySelectorAll('[data-tb]')) el.hidden = el.dataset.tb !== arg; for (const el of this.root.querySelectorAll('.tb-tabs button')) { el.classList.toggle('on', el.dataset.arg === arg); el.setAttribute('aria-selected', el.dataset.arg === arg); } return;
            case 'addSoldier': if (c.squad.length < MAX_SQUAD) this.prep.swap(c.squad.length, { type: 'vanguard' }); return;
            case 'removeSoldier': this.prep.drop(); return;
            case 'copySoldier': { const l = this.prep.loadout(), at = this.prep.unit; for (let i = 0; i < c.squad.length; i++) if (i !== at) this.prep.swap(i, l); this.prep.unit = at; this.prep.render(); this.renderSquad(); return; }
            case 'saveLoadout': { const l = this.prep.loadout(), typed = this.root.querySelector('[data-tg-field="loadoutName"]')?.value.trim(); this.loadoutName = typed || `${CLASSES[l.type].name} ${loadLoadouts().length + 1}`; this.hooks.status(saveLoadout(this.loadoutName, l) ? `Saved the loadout “${this.loadoutName}”.` : 'Could not save: this browser does not allow it.'); this.renderSquad(); return; }
            case 'deleteLoadout': deleteLoadout(this.loadoutName); this.loadoutName = ''; this.renderSquad(); return;
            case 'squadPreset': this.prep.reset([...SQUADS[arg]]); this.readSquad(); return;
            case 'inc': if ((c.roster[arg] || 0) < TEST_LIMITS.perType && this.total() < TEST_LIMITS.total) c.roster[arg] = (c.roster[arg] || 0) + 1; this.clearPreview(); this.renderHostiles(); return;
            case 'dec': c.roster[arg] = Math.max(0, (c.roster[arg] || 0) - 1); this.clearPreview(); this.renderHostiles(); return;
            case 'preset': c.roster = { ...TEST_PRESETS[arg].enemies }; c.useMapHostiles = false; this.clearPreview(); this.renderHostiles(); return;
            case 'clearRoster': c.roster = {}; this.clearPreview(); this.renderHostiles(); return;
            case 'preview': return this.runPreview();
            case 'launch': return this.play();
            case 'host': { const d = this.validDesc(); if (d) this.hooks.host(d, { autopilot: c.autopilot }, structuredClone(c)); return; }
            case 'save': {
                const d = this.validDesc(); if (!d) return;
                this.name = this.root.querySelector('[data-tg-field="name"]')?.value || this.name; const name = (this.name || '').trim() || this.summary(d).slice(0, 48);
                this.hooks.status(saveScenario(name, d, { autopilot: c.autopilot }) ? `Saved “${name}”.` : 'Could not save: browser storage is unavailable.');
                this.renderLists(); return;
            }
            case 'link': {
                const d = this.validDesc(); if (!d) return;
                const url = `${location.origin}${location.pathname}?test=${encodeSetup({ desc: d, client: { autopilot: c.autopilot } })}`;
                try { await navigator.clipboard.writeText(url); this.hooks.status('Link copied — it launches this exact setup.'); } catch { this.hooks.status(url); }
                return;
            }
            case 'load': { const s = loadScenarios()[+arg]; if (s) { this.c = descToSetup(s.desc, s.client); this.name = s.name; this.hooks.status(`Loaded “${s.name}”.`); this.clearPreview(); this.fillSquad(); this.render(); } return; }
            case 'delete': { const s = loadScenarios()[+arg]; if (s) deleteScenario(s.name); this.renderLists(); return; }
            case 'view': { const r = loadReports()[+arg]; if (r) this.viewing = { report: r, tab: 'squad' }; this.renderModal(); return; }
            case 'replayReport': { const r = loadReports()[+arg]; if (r) { const d = this.safe(reportToDesc(r)); if (d) this.hooks.launch(d, { autopilot: !!r.run.autopilot }, descToSetup(d, { autopilot: r.run.autopilot })); } return; }
            case 'clearReports': clearReports(); this.renderLists(); return;
            default: return;
        }
    }
    safe(desc) { try { return sanitizeDesc(desc); } catch (err) { this.hooks.status(`Cannot replay: ${err.message}`); return null; } }
    onReportAction(act, arg) {
        const r = this.viewing?.report; if (!r) return;
        switch (act) {
            case 'rtab': this.viewing.tab = arg; this.renderModal(); return;
            case 'menu': this.viewing = null; this.renderModal(); return;
            case 'restart': { const d = this.safe(reportToDesc(r)); if (d) this.hooks.launch(d, { autopilot: !!r.run.autopilot }, descToSetup(d, { autopilot: r.run.autopilot })); return; }
            case 'reportEdit': this.c = descToSetup(reportToDesc(r), { autopilot: r.run.autopilot }); this.viewing = null; this.clearPreview(); this.fillSquad(); break;
            case 'reportCopy': navigator.clipboard?.writeText(reportText(r)).then(() => this.hooks.status('Report summary copied.'), () => this.hooks.status('Copy failed.')); return;
            case 'reportJson': downloadJson(`report-${r.scenario.id}-${r.scenario.seed}.json`, r); return;
            default: return;
        }
        this.render();
    }
    async runPreview() {
        const d = this.validDesc(); if (!d) return;
        this.hooks.status(d.scenario === OPERATION_ID ? 'Generating the operation…' : 'Building the map…');
        await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
        try {
            const t = performance.now(), b = createBattle(d), enemies = b.units.filter(u => u.side === 'enemy'), squad = b.units.filter(u => u.side === 'player');
            const nearest = Math.min(...enemies.map(e => Math.min(...squad.map(p => Math.hypot(p.x - e.x, p.y - e.y)))));
            const counts = {};
            for (const e of enemies) counts[e.type] = (counts[e.type] || 0) + 1;
            this.preview?.light?.dispose();this.preview = b;
            this.previewHtml = `<b>${esc(b.mission.name)}</b><span>${b.store.width}×${b.store.depth} · ${esc(b.mission.meta?.timeOfDay || 'day')} · ${esc(b.objective.kind)}${b.objective.turns ? ` · deadline round ${b.objective.turns}` : ''}</span>
              <span>${enemies.length} hostiles in ${new Set(enemies.map(e => e.group)).size} pods · nearest ${nearest.toFixed(1)} tiles from the squad</span>
              <ul class="tg-legend"><li><span class="tg-mark tg-mark-squad"></span>Squad spawn</li>${Object.entries(counts).map(([t, n]) => { const st = styleOf(t); return `<li><span class="tg-mark" style="background:${st.color}">${st.letter}</span>${esc(ENEMIES[t]?.name || t)} ×${n}</li>`; }).join('')}${b.objective.zone || b.objective.item ? '<li><span class="tg-mark tg-mark-obj">★</span>Objective</li>' : ''}</ul>
              <span class="tg-time">${Math.round(performance.now() - t)} ms</span>`;
            this.hooks.status('');
        } catch (err) { console.error(err); this.clearPreview(); this.hooks.status(`Preview failed: ${err.message}`); }
        this.render();
    }
}
