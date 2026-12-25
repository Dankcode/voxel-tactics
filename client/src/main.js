import { drawTheaterMap, THEATER_SITES } from './ui/TheaterMap.js';
import { reviewDispatch } from './ui/DispatchScreen.js';
import { InventoryPrep } from './ui/InventoryPrep.js';
import { TestGroundPanel } from './ui/TestGroundPanel.js';
import { loadCharacterArt } from './units/UnitView.js';
import { Game } from './Game.js';
import { LocalSession } from './net/LocalSession.js';
import { OnlineSession } from './net/OnlineSession.js';
import { getViewerId, notifyLobbyLeave } from './net/CoopTransport.js';
import { SOLO_ONLY } from './net/Hosting.js';
import { SQUADS, CLASSES } from '../../shared/content/units.js';
import { scenarioSeed, SCENARIOS, OPERATION_ID, BUILDER_ID, operationFor, hasOperation, plotForMap, sanitizeDesc } from '../../shared/session/Scenarios.js';
import { interiorStyle, setInteriorStyle } from './build/Interiors.js';
import { MAPS } from '../../shared/mission/Maps.js';
import { drawBuiltPreview } from './ui/BuiltPreview.js';
import { randomWorld, shelfMarkup, visitMarkup, worldName } from './ui/WorldShelf.js';
import { PLOT_FAMILIES, SKIRMISH_IDS } from '../../shared/mapgen/PlotCatalogue.js';
import { OPERATION_OBJECTIVES, OPERATION_TIMES, OPERATION_FLOWS } from '../../shared/mapgen/Generator.js';
import { FLOW_LABELS } from '../../shared/mapgen/TerrainFeatures.js';
import { THEATER_OPERATIONS, theaterCatalog, regionalContracts, findTheaterOp, nextRecommendedOp, buildLaunchDescriptor } from '../../shared/campaign/OperationsTheater.js';
import { loadTheater, setActiveTheaterOp, resetTheater } from './net/CampaignStore.js';
import { drawOperationPreview } from './ui/OperationPreview.js';
import { decodeSetup } from './ui/TestGroundStore.js';
import { loading } from './ui/LoadingScreen.js';
import { ensureOperation, prefetchOperation } from './net/MapGeneration.js';

const $ = s => document.querySelector(s);

function loadMark(stage, reset = false) {
    try {
        if (reset) { window.__vtLoad = {}; for (const m of performance.getEntriesByType('mark')) if (m.name.startsWith('vt:')) performance.clearMarks(m.name); }
        performance.mark(`vt:${stage}`);
        const t0 = performance.getEntriesByName('vt:start').at(-1)?.startTime ?? 0;
        (window.__vtLoad ||= {})[stage] = Math.round(performance.now() - t0);
    } catch {  }
}
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const params = new URLSearchParams(location.search);
const BUILD = typeof __BUILD__ !== 'undefined' ? __BUILD__ : { commit: 'dev', time: '', dirty: false };
const menu = $('#menu');
let game = null;
let activePrep = null;

const PLOT_TAGS = {
    undercity: 'Roof to sewer · 4 levels',
    downtown: 'Urban · 3-floor headquarters',
    industrial: 'Freight · Metal Roofs',
    suburb: 'Residential · Gardens & Yards',
    harbor: 'Waterfront · Docks & Yards',
    old_quarter: 'Historic · Cobblestone',
    highway_overpass: 'Overpass · Road above road',
    highway_viaduct: 'Bridge · Viaduct & Drainage',
    metro_line: 'Transit · Platforms & concourse',
    canal_district: 'Canal · Banks, bridges & storm drain',
    hillside_avenue: 'Hillside · Viaduct & Cutouts',
    sewer_works: 'Sewer · Tunnels & upper gallery',
    lab_descent: 'Top down · 3 floors below ground',
    medical_district: 'Medical · Hospital & Gardens',
    military_outpost: 'Outpost · Checkpoints & Motor Pool',
    cartel_compound: 'Compound · Walled villa',
    border_crossing: 'Border · Inspection Lanes & Truck Stop',
    mountain_village: 'Village · Farmhouses & Town Hall',
    airfield: 'Airfield · Hangars & Control Tower',
    tunnel_pass: 'Tunnel · Viaduct & Mountain Pass',
    prison_complex: 'Prison · 3 floors, open wells',
    skyscraper_rooftop: 'Highrise · Penthouse & Helipad'
};
const SAVED_SQUAD_KEY = 'fireteam.savedSquad';

function loadSavedSquad() {
    try {
        const raw = localStorage.getItem(SAVED_SQUAD_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || !SQUADS[parsed.squad]) return null;
        return parsed;
    } catch {
        return null;
    }
}

function saveSquadLoadout(squad, inventories, primaries = activePrep?.primaries?.() || null, kits = activePrep?.kits?.() || null) {
    if (!SQUADS[squad]) return;
    try {
        localStorage.setItem(SAVED_SQUAD_KEY, JSON.stringify({ squad, inventories, primaries, kits }));
    } catch {}
}

const exitHandler = o => {
    const wasCampaign = !!game?.session?.desc?.campaignOpId;
    game?.pause?.();
    game?.session?.leave?.();
    if (game) game.autoPlayer = false;
    showMenu({ tab: o?.tab || (wasCampaign ? 'campaign' : 'play'), ...o });
};

function launchTheaterOp(op, { skipReview = true, debug = false, seed = null, squad = null, inventories = null } = {}) {
    if (!op) return;
    setActiveTheaterOp(op.id);
    const saved = loadSavedSquad();
    const activeSquad = squad && SQUADS[squad] ? squad : (saved?.squad || 'standard');
    const activeInventories = Array.isArray(inventories) ? inventories : (activeSquad === saved?.squad && Array.isArray(saved?.inventories) ? saved.inventories : null);
    const launchDesc = buildLaunchDescriptor(op, {
        squad: activeSquad,
        seed,
        extra: { debug, ...(activeInventories ? { inventories: activeInventories } : {}), ...(activeSquad === saved?.squad && Array.isArray(saved?.primaries) ? { primaries: saved.primaries } : {}), ...(activeSquad === saved?.squad && Array.isArray(saved?.kits) ? { kits: saved.kits } : {}) }
    });
    return startBattle(() => LocalSession.create(launchDesc), {
        generating: true,
        debug,
        skipReview,
        loadingInfo: {
            title: `${op.code} · ${op.name}`,
            badges: [
                PLOT_FAMILIES[op.plot]?.name || op.plot,
                op.objective,
                FLOW_LABELS[op.verticalFlow] || op.verticalFlow
            ],
            briefing: op.briefing
        }
    });
}

function nextOpHandler(opId) {
    const state = loadTheater();
    const op = findTheaterOp(opId, state) || nextRecommendedOp(state);
    if (!op) { showMenu({ tab: 'campaign' }); return; }
    launchTheaterOp(op);
}

function nextWorld(from) {
    const id = `world-${randomWorld(from?.scenario?.slice(6))}`, desc = { ...from, scenario: id, seed: 1 + Math.floor(Math.random() * 99999), operation: undefined, dimension: undefined };
    return startBattle(() => LocalSession.create(sanitizeDesc(desc)), { generating: true, debug: !!from?.debug, loadingInfo: { title: worldName(id), badges: ['Next world'], briefing: '' } });
}
function ensureGame() {
    if (!game) {
        game = new Game({
            canvas: $('#view'),
            hudRoot: $('#hud'),
            cutinRoot: $('#cutin-layer'),
            floatRoot: $('#float-layer'),
            onExit: exitHandler,
            onNextOp: nextOpHandler,
            onNextWorld: nextWorld
        });
    }
    return game;
}

const BUILT = MAPS.filter(m => m.built && !m.world), isWorld = id => !!worldName(id);
async function showMenu(opts = {}) {
    loading.hide();
    activePrep?.dispose?.(); activePrep = null;
    game?.pause?.();
    menu.classList.remove('hidden');
    const defaultServer = `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}`;
    const linked = opts.desc?.scenario || params.get('map');
    const pick = OPERATION_ID;
    const op = {
        plot: SKIRMISH_IDS.includes(opts.desc?.operation?.plot) ? opts.desc.operation.plot : SKIRMISH_IDS.includes(params.get('plot')) ? params.get('plot') : linked && linked !== OPERATION_ID ? plotForMap(linked) : 'downtown',
        objective: OPERATION_OBJECTIVES.includes(params.get('objective')) ? params.get('objective') : (opts.desc?.operation?.objective || ''),
        timeOfDay: OPERATION_TIMES.includes(params.get('time')) ? params.get('time') : (opts.desc?.operation?.timeOfDay || ''),
        forceLevel: Number(params.get('force')) || opts.desc?.operation?.forceLevel || 0
    };
    if (!SKIRMISH_IDS.includes(op.plot)) op.plot = 'downtown';
    op.built = BUILT.some(m => m.id === linked) || isWorld(linked) ? linked : ''; op.world = isWorld(linked) ? linked : `world-${randomWorld()}`;
    const validTabs = ['worlds', 'campaign', 'play', 'squad', 'test', ...(SOLO_ONLY ? [] : ['coop'])];
    const reqTab = opts.tab || params.get('tab');
    let tab = validTabs.includes(reqTab) ? reqTab : linked && !isWorld(linked) || params.get('plot') ? 'play' : 'worlds';

    let theaterState = loadTheater();
    let catalog = theaterCatalog(theaterState);
    let contracts = regionalContracts(theaterState.day);
    let activeOp = findTheaterOp(theaterState.activeOpId, theaterState)
        || catalog.find(o => o.status === 'available')
        || catalog[0];

    const intelInit = !!(opts.desc?.intel ?? !!params.get('intel'));
    const debugInit = !!(opts.desc?.debug ?? !!params.get('debug'));
    const arsenalInit = !!opts.desc?.test;
    const advancedOpen = debugInit || arsenalInit || intelInit;
    const seedInit = scenarioSeed(opts.desc?.seed ?? params.get('seed'), 1 + Math.floor(Math.random() * 99999));

    const savedSquad = loadSavedSquad();
    const initialSquad = opts.desc?.squad && SQUADS[opts.desc.squad] ? opts.desc.squad : (savedSquad?.squad || 'standard');
    const initialInventories = opts.desc?.inventories || (initialSquad === savedSquad?.squad ? savedSquad?.inventories : null);

    menu.innerHTML = `
      <div class="menu-card">
        <header class="menu-header">
          <div>
            <h1>FIRETEAM</h1>
            <p class="tag">Turn-Based Squad Tactics &amp; Destructible Ballistics · ${SOLO_ONLY ? 'Solo Tactical' : 'Solo & Co-op'}${SOLO_ONLY ? '' : ' · <a href="/staging.html">Co-op Lobby</a>'} · <a href="/campaign.html">HQ</a></p>
          </div>
          <div class="menu-actions">
            <button id="m-tutorial" class="tut-launch" title="Field Training at the Exclusion Zone perimeter: lead Riftborn recruits and veterans through every mechanic">🎓 Field Training</button>
            <button id="m-local" class="primary">▶ Play</button>
            <button id="m-brief" title="Inspect squad & map topography before deploying">Briefing</button>
          </div>
        </header>

        <nav class="menu-tabs" role="tablist">
          <button data-tab="worlds" role="tab">Worlds <small>${MAPS.filter(m => m.world).length}</small></button>
          <button data-tab="campaign" role="tab">Operations Theater <small>${theaterState.completedIds.length}/${THEATER_OPERATIONS.length}</small></button>
          <button data-tab="play" role="tab">Skirmish <small>${SKIRMISH_IDS.length + BUILT.length} maps</small></button>
          <button data-tab="squad" role="tab">Squad</button>
          <button data-tab="test" role="tab">Test Ground</button>
          ${SOLO_ONLY ? '' : '<button data-tab="coop" role="tab">Co-op</button>'}
        </nav>

        <div data-tab-panel="worlds" role="tabpanel" hidden>${shelfMarkup(seedInit)}</div>
        <div data-tab-panel="campaign" role="tabpanel" hidden>
          <div class="theater-bar">
            <div class="theater-stats">
              <span class="stat-pill">Day <b>${theaterState.day}</b></span>
              <span class="stat-pill">Mat <b>${theaterState.materials}</b></span>
              <span class="stat-pill">Intel <b>${theaterState.intel}</b></span>
              <span class="stat-pill">Sup <b>${theaterState.supplies}</b></span>
              <span class="stat-pill">Roster <b>${theaterState.roster.filter(r => r.status === 'ready').length}/${theaterState.roster.length}</b></span>
              <span class="stat-pill">Ops <b>All Unlocked</b></span>
            </div>
            <button id="m-theater-reset" title="Reset campaign progress">↺ Reset</button>
          </div>

          <div class="theater-grid">
            <div class="theater-list">
              <h4 class="op-section-title">Regional operations map</h4>
              <div class="theater-chart" role="group" aria-label="Campaign operation locations">
                <canvas id="m-region-chart" width="1200" height="800" aria-hidden="true"></canvas>
                ${catalog.filter(c => THEATER_SITES[c.code]).map(c => {
                    const [x, y] = THEATER_SITES[c.code];
                    const label = esc(`${c.code} · ${c.region} · ${c.name} · ${c.status}`);
                    return `<button class="chart-pin ${c.status} ${c.id === activeOp.id ? 'on' : ''}" style="left:${x}%;top:${y}%" data-op-id="${esc(c.id)}" title="${label}" aria-label="${label}" aria-pressed="${c.id === activeOp.id}" ${c.unlocked ? '' : 'disabled'}>${esc(c.code.slice(3))}</button>`;
                }).join('')}
              </div>
              <details class="theater-index"><summary>Operation directory</summary>
              <div class="op-track" id="m-op-track">
                ${catalog.map(c => `
                  <button class="op-card ${c.id === activeOp.id ? 'on' : ''}" data-op-id="${esc(c.id)}" ${c.unlocked ? '' : 'disabled'} title="${esc(`${c.code} · ${c.name} · ${PLOT_FAMILIES[c.plot]?.name || c.plot} · ${c.objective} · ${FLOW_LABELS[c.verticalFlow] || c.verticalFlow}`)}">
                    <span class="op-name">${esc(c.code)} · ${esc(c.name)}</span>
                    <span class="op-meta">${esc(PLOT_FAMILIES[c.plot]?.name || c.plot)} · ${esc(c.objective)}</span>
                    <span class="op-state ${esc(c.status)}">${c.status === 'completed' ? 'Secured' : c.status === 'available' ? 'Ready' : 'Locked'}</span>
                  </button>`).join('')}
              </div>

              </details>
              <h4 class="op-section-title">Regional Contracts · Day ${theaterState.day}</h4>
              <div class="contracts-row" id="m-contracts-track">
                ${contracts.map(c => `
                  <button class="op-card ${c.id === activeOp.id ? 'on' : ''}" data-op-id="${esc(c.id)}" title="${esc(`${c.code} · ${c.name} · ${PLOT_FAMILIES[c.plot]?.name || c.plot} · ${c.objective} · ${FLOW_LABELS[c.verticalFlow] || c.verticalFlow}`)}">
                    <span class="op-name">${esc(c.code)} · ${esc(c.name)}</span>
                    <span class="op-meta">${esc(PLOT_FAMILIES[c.plot]?.name || c.plot)} · ${esc(c.objective)}</span>
                    <span class="op-state available">Contract</span>
                  </button>`).join('')}
              </div>
            </div>

            <div class="theater-detail" id="m-theater-detail">
              <div id="m-th-head"></div>
              <div class="row seed-row">
                <label>Seed <input id="m-th-seed" type="number" value="${activeOp.seed}" min="0" max="4294967295"></label>
                <button id="m-th-dice" title="Roll new seed for this operation" aria-label="Roll seed">🎲</button>
              </div>
              <canvas id="m-th-canvas" class="preview-canvas" width="288" height="172" aria-label="Selected operation map preview"></canvas>
              <div class="op-info" id="m-th-meta"></div>
              <div class="theater-deploy-row">
                <button id="m-deploy-op" class="primary">▶ Deploy Operation</button>
                <button id="m-brief-op">Inspect Squad &amp; Topo</button>
              </div>
            </div>
          </div>
        </div>

        <div data-tab-panel="play" role="tabpanel" hidden>
          <section class="operation on" id="m-op" data-map="${OPERATION_ID}">
            <div class="op-head"><b>Operational Arena Pool</b><span>${SKIRMISH_IDS.length} sites, each laid out afresh for every seed. Raised ground, floors and roofs give height.</span></div>
            <div class="plots">${SKIRMISH_IDS.map(id => `<button class="plot ${id === op.plot ? 'on' : ''}" data-plot="${id}" title="${esc(PLOT_FAMILIES[id].text)}"><em class="ptag">${esc(PLOT_TAGS[id] || PLOT_FAMILIES[id].theme)}</em><b>${esc(PLOT_FAMILIES[id].name)}</b><span>${esc(PLOT_FAMILIES[id].text)}</span></button>`).join('')}</div>
            <h4 class="plots-head">More generated maps</h4><div class="plots">${BUILT.map(m => `<button class="plot" data-built="${m.id}" title="${esc(m.text)}"><em class="ptag">${esc(m.made ? `${m.theme} · new each seed` : m.theme)}</em><b>${esc(m.name)}</b><span>${esc(m.text)}</span></button>`).join('')}</div>
            <div class="row">
              <label>Seed <input id="m-seed" type="number" value="${seedInit}" min="0" max="4294967295"></label>
              <button id="m-dice" title="Random seed" aria-label="Random seed">🎲</button>
              <label>Interiors <select id="m-interiors">${[['textured', 'Textured'], ['blank', 'Blank meshes']].map(([v, t]) => `<option value="${v}" ${v === interiorStyle() ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
              <label>Dimension <select id="m-dimension"><option value="">Ours</option><option value="hollow">The Hollow</option><option value="rift">Consumed by the rift</option><option value="ember">Burnt sky</option></select></label>
              <label>Objective <select id="m-objective"><option value="">Auto</option>${OPERATION_OBJECTIVES.map(o => `<option value="${o}" ${o === op.objective ? 'selected' : ''}>${o[0].toUpperCase() + o.slice(1)}</option>`).join('')}</select></label>
              <label>Threat <select id="m-threat"><option value="0" ${!op.forceLevel ? 'selected' : ''}>Auto</option><option value="1" ${op.forceLevel === 1 ? 'selected' : ''}>1 · Standard</option><option value="2" ${op.forceLevel === 2 ? 'selected' : ''}>2 · High</option><option value="3" ${op.forceLevel === 3 ? 'selected' : ''}>3 · Severe</option><option value="4" ${op.forceLevel === 4 ? 'selected' : ''}>4 · Critical</option></select></label>
              <label>Time <select id="m-time"><option value="">Auto</option>${OPERATION_TIMES.map(t => `<option value="${t}" ${t === op.timeOfDay ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
              <button id="m-preview">Preview</button>
            </div>
            <div class="row seed-row"><span class="small">Quick seeds:</span>${[1, 7, 19, 42, 104, 209, 317, 777].map(s => `<button type="button" class="seed-preset" data-seed-preset="${s}">${s}</button>`).join('')}</div>
            <div class="preview" id="m-preview-box"><canvas id="m-canvas" class="preview-canvas" width="288" height="172" aria-label="Operation map preview"></canvas><div class="op-info" id="m-op-info"></div></div>
          </section>
          <details class="toggles-details" ${advancedOpen ? 'open' : ''}>
            <summary>Advanced options &amp; rules</summary>
            <div class="toggles-box">
              <label class="check"><input id="m-debug" type="checkbox" ${debugInit ? 'checked' : ''}> Debug mode (F1 in battle: spawn, teleport, destroy, overlays, AI stepping)</label>
              <label class="check"><input id="m-arsenal" type="checkbox" ${arsenalInit ? 'checked' : ''}> Full arsenal for testing · all weapons, grenades and ammo</label>
              <label class="check"><input id="m-intel" type="checkbox" ${intelInit ? 'checked' : ''}> Intel co-op rules (experimental) · sensing roles, drones &amp; airstrike</label>
              <label id="m-support-row" ${intelInit ? '' : 'hidden'}>Match support <select id="m-support"><option value="carpet_bomb">Airstrike · three blasts in a square</option><option value="orbital_laser">Orbital Laser · long line cut</option></select></label>
            </div>
          </details>
        </div>

        <div data-tab-panel="squad" role="tabpanel" hidden>
          <div class="row">
            <label>Squad preset <select id="m-squad">${Object.keys(SQUADS).map(k => `<option ${initialSquad === k ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
          </div>
          <section id="m-inventory"></section>
        </div>

        <div data-tab-panel="test" role="tabpanel" hidden>
          <div id="m-testground" class="tg"></div>
        </div>

        ${SOLO_ONLY ? '' : `<div data-tab-panel="coop" role="tabpanel" hidden>
          <p class="small">Browse online players and open lobby rooms, create a room, ready up as Player 1 / Player 2, and deploy with independent turns and turn timers.</p>
          <div class="row buttons">
            <button id="m-lobby-create" class="primary">Create Lobby Room</button>
            <button id="m-lobby-refresh">Refresh Lobby</button>
            <a href="/staging.html" class="small">Open Full Co-op Lobby</a>
          </div>
          <div id="m-coop-list" style="margin:12px 0"><small>Open the Co-op tab to check online players…</small></div>
          <details>
            <summary class="small">Direct room / quick join fallback</summary>
            <div class="row" style="margin-top:8px">
              <button id="m-host">Quick Host (No Staging)</button>
              <label>Server <input id="m-server" value="${defaultServer}"></label>
              <label>Room <input id="m-room" placeholder="room code"></label>
              <button id="m-join">Join Room</button>
            </div>
          </details>
        </div>`}

        <p class="status" id="m-status" role="status"></p>
        <p class="small build">Build ${esc(BUILD.commit)} · ${esc(BUILD.time)}${BUILD.dirty ? ' · uncommitted changes' : ''}</p>
      </div>`;

    const status = t => { const el = $('#m-status'); if (el) el.textContent = t; };
    const prep = new InventoryPrep($('#m-inventory'), $('#m-squad').value, {
        onChange: () => saveSquadLoadout($('#m-squad').value, prep.inventories())
    });
    activePrep = prep;
    if (initialInventories && initialInventories.length <= prep.packs.length) {
        prep.packs = prep.packs.map((pack, i) => structuredClone(initialInventories[i] ?? pack));
    }
    const initialPrimaries = opts.desc?.primaries || (initialSquad === savedSquad?.squad ? savedSquad?.primaries : null);
    if (initialPrimaries) prep.setPrimaries(initialPrimaries);
    const initialKits = opts.desc?.kits || (initialSquad === savedSquad?.squad ? savedSquad?.kits : null);
    if (initialKits) prep.setKits(initialKits);
    else { prep.types.forEach((_, i) => prep.refit(i)); prep.render(); }
    $('#m-squad').onchange = () => {
        prep.reset($('#m-squad').value);
        saveSquadLoadout($('#m-squad').value, prep.inventories());
    };
    $('#m-intel').onchange = e => { $('#m-support-row').hidden = !e.target.checked; };

    let bench = null;
    const theaterSeed = () => {
        const val = Number($('#m-th-seed')?.value);
        return Number.isInteger(val) && val >= 0 ? val : activeOp?.seed ?? 1;
    };

    let theaterReq = 0;
    const renderTheaterDetail = () => {
        const thHead = $('#m-th-head'), thMeta = $('#m-th-meta'), thCanvas = $('#m-th-canvas');
        if (!activeOp || !thHead || !thCanvas) return;
        const bio = PLOT_FAMILIES[activeOp.plot];
        const rw = activeOp.reward || { materials: 0, intel: 0, supplies: 0 };
        thHead.innerHTML = `
          <h3>${esc(activeOp.code)} · ${esc(activeOp.name)}</h3>
          <div class="theater-chips">
            <span class="theater-chip">${esc(bio?.name || activeOp.plot)}</span>
            <span class="theater-chip">Objective: ${esc(activeOp.objective)}</span>
            <span class="theater-chip">Force ${esc(activeOp.forceLevel ?? 1)} · ${esc(activeOp.threat || 'Standard')}</span>
            <span class="theater-chip">${esc(FLOW_LABELS[activeOp.verticalFlow] || activeOp.verticalFlow)}</span>
            <span class="theater-chip">Reward: +${rw.materials} Mat · +${rw.intel} Intel · +${rw.supplies} Supply</span>
          </div>
          <p class="theater-brief">${esc(activeOp.briefing)}</p>`;
        const deployBtn = $('#m-deploy-op');
        if (deployBtn) deployBtn.textContent = `▶ Deploy ${activeOp.code}: ${activeOp.name}`;
        if (!thMeta.textContent.trim()) thMeta.innerHTML = '<span>Rendering operation topography…</span>';
        const myReq = ++theaterReq;
        requestAnimationFrame(() => setTimeout(async () => {
            if (myReq !== theaterReq) return;
            try {
                const t0 = performance.now();
                const d = buildLaunchDescriptor(activeOp, { squad: $('#m-squad').value, seed: theaterSeed() });
                const data = await ensureOperation(d);
                if (myReq !== theaterReq) return;
                if (data.map) { const m = drawBuiltPreview(thCanvas, d); thMeta.innerHTML = `<b>${esc(data.map.name)}</b> · ${esc(data.map.lighting)} · Seed ${d.seed}<br><span>${m.buildings.length} buildings · ${m.spawns.enemy.length} hostiles · ${Math.round(performance.now() - t0)} ms</span>`; return; }
                drawOperationPreview(thCanvas, data);
                const { layout, design } = data;
                const tFeats = (layout.terrain?.features || []).map(f => f.kind);
                thMeta.innerHTML = `<b>${esc(design.mission.title)}</b> · ${esc(design.mission.timeOfDay)} · Seed ${d.seed}<br>
                    <span>${layout.buildings.length} buildings · terrain: ${tFeats.length ? esc([...new Set(tFeats)].join(', ')) : 'flat grid'} · flow: ${esc(layout.terrain?.flow || 'auto')} · ${Math.round(performance.now() - t0)} ms</span>`;
            } catch (err) {
                thMeta.innerHTML = `<span>Preview unavailable: ${esc(err.message)}</span>`;
            }
        }, 0));
    };

    drawTheaterMap($('#m-region-chart'));
    menu.querySelectorAll('[data-op-id]').forEach(btn => btn.onclick = () => {
        const picked = findTheaterOp(btn.dataset.opId, theaterState);
        if (!picked) return;
        activeOp = picked;
        setActiveTheaterOp(picked.id);
        if ($('#m-th-seed')) $('#m-th-seed').value = picked.seed;
        menu.querySelectorAll('[data-op-id]').forEach(b => {
            const selected = b.dataset.opId === picked.id;
            b.classList.toggle('on', selected);
            b.setAttribute('aria-pressed', String(selected));
        });
        renderTheaterDetail();
    });
    if ($('#m-th-seed')) $('#m-th-seed').onchange = renderTheaterDetail;
    if ($('#m-th-dice')) $('#m-th-dice').onclick = () => {
        if ($('#m-th-seed')) $('#m-th-seed').value = 1 + Math.floor(Math.random() * 99999);
        renderTheaterDetail();
    };

    $('#m-deploy-op').onclick = () => launchTheaterOp(activeOp, { skipReview: true, debug: $('#m-debug')?.checked, seed: theaterSeed(), squad: $('#m-squad')?.value, inventories: prep.inventories() });
    $('#m-brief-op').onclick = () => launchTheaterOp(activeOp, { skipReview: false, debug: $('#m-debug')?.checked, seed: theaterSeed(), squad: $('#m-squad')?.value, inventories: prep.inventories() });
    $('#m-theater-reset').onclick = () => { resetTheater(); showMenu({ tab: 'campaign' }); };

    let scenario = pick;
    const select = () => {
        scenario = op.built || OPERATION_ID;
        for (const id of ['#m-objective', '#m-dimension', '#m-time', '#m-threat']) $(id).disabled = !!op.built;
        $('#m-objective').value = op.objective || '';
        menu.querySelectorAll('[data-map]').forEach(o => o.classList.toggle('on', o.dataset.map === OPERATION_ID));
        menu.querySelectorAll('[data-plot]').forEach(o => o.classList.toggle('on', !op.built && o.dataset.plot === op.plot));
        menu.querySelectorAll('[data-built]').forEach(o => o.classList.toggle('on', o.dataset.built === op.built));
    };
    select();

    const operation = () => ({
        plot: op.plot,
        objective: op.objective || null,
        timeOfDay: op.timeOfDay || null,
        ...(op.forceLevel ? { forceLevel: Number(op.forceLevel) } : {})
    });
    const desc = () => ({
        scenario,
        seed: scenarioSeed((tab === 'worlds' ? $('#m-world-seed') : $('#m-seed')).value),
        squad: $('#m-squad').value,
        debug: $('#m-debug').checked,
        intel: $('#m-intel').checked,
        asyncCoop: $('#m-intel').checked,
        support: $('#m-support').value,
        inventories: prep.inventories(),
        primaries: prep.primaries(),
        kits: prep.kits(),
        ...($('#m-arsenal').checked ? { test: {} } : {}),
        ...(op.built ? {} : { operation: operation(), ...($('#m-dimension').value ? { dimension: $('#m-dimension').value } : {}) })
    });

    let skirmishReq = 0;
    const roll = input => { const n = 1 + Math.floor(Math.random() * 99999); input.value = n === Number(input.value) ? n % 99999 + 1 : n; };
    const visit = async () => {
        op.built = op.world; select(); menu.querySelectorAll('[data-world]').forEach(b => b.classList.toggle('on', `world-${b.dataset.world}` === op.world));
        status('Opening the gate…'); const myReq = ++skirmishReq;
        await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))); if (myReq !== skirmishReq) return;
        try { const t0 = performance.now(), mission = drawBuiltPreview($('#m-world-canvas'), desc()); $('#m-world-info').innerHTML = visitMarkup(mission, performance.now() - t0); status(''); }
        catch (err) { console.error(err); status(`Generation failed: ${err.message}`); }
    };
    menu.querySelectorAll('[data-world]').forEach(b => b.onclick = () => { op.world = `world-${b.dataset.world}`; visit(); });
    menu.querySelectorAll('[data-shelf]').forEach(b => b.onclick = () => { menu.querySelectorAll('[data-shelf]').forEach(o => o.classList.toggle('on', o === b)); menu.querySelectorAll('[data-world]').forEach(o => { o.hidden = !!b.dataset.shelf && o.dataset.on !== b.dataset.shelf; }); });
    $('#m-world-random').onclick = () => { op.world = `world-${randomWorld(op.world.slice(6))}`; roll($('#m-world-seed')); visit(); menu.querySelector(`[data-world="${op.world.slice(6)}"]`)?.scrollIntoView?.({ block: 'nearest' }); };
    $('#m-world-dice').onclick = () => { roll($('#m-world-seed')); visit(); }; $('#m-world-seed').onchange = visit;
    const preview = async () => {
        select();
        status('Generating skirmish topography…');
        const myReq = ++skirmishReq;
        await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
        if (myReq !== skirmishReq) return;
        try {
            if (op.built) {
                const m = BUILT.find(b => b.id === op.built), t0 = performance.now(), mission = drawBuiltPreview($('#m-canvas'), desc());
                $('#m-op-info').innerHTML = `<b>${esc(m.name)}</b> · ${esc(mission.objective.text)}<br>${esc(m.text)}<br><span>${mission.buildings.length} buildings · ${mission.spawns.enemy.length} hostiles · ${Math.round(performance.now() - t0)} ms</span>`;
                status(''); return;
            }
            const t = performance.now(), data = await ensureOperation(desc());
            if (myReq !== skirmishReq) return;
            const m = drawBuiltPreview($('#m-canvas'), sanitizeDesc(desc())), levels = Math.max(1, ...m.buildings.map(b => b.storeys)), map = data.map;
            $('#m-op-info').innerHTML = `<b>${esc(map.name)}</b> · ${esc(m.objective.kind)} · ${esc(map.lighting)}<br>${esc(m.objective.text)}<br><span>${map.width} × ${map.depth} m · ${m.buildings.length} buildings · up to ${levels} ${levels > 1 ? 'levels' : 'level'} · ${m.spawns.enemy.length} hostiles · ${Math.round(performance.now() - t)} ms</span>`;
            status('');
        } catch (err) {
            if (myReq !== skirmishReq) return;
            console.error(err);
            status(`Generation failed: ${err.message}`);
        }
    };

    menu.querySelectorAll('[data-plot]').forEach(b => b.onclick = () => {
        op.plot = b.dataset.plot; op.built = ''; select(); preview();
    });
    menu.querySelectorAll('[data-built]').forEach(b => b.onclick = () => { op.built = b.dataset.built; select(); preview(); });
    $('#m-interiors').onchange = e => setInteriorStyle(e.target.value);
    $('#m-objective').onchange = e => { op.objective = e.target.value; select(); preview(); };
    $('#m-threat').onchange = e => { op.forceLevel = Number(e.target.value) || 0; select(); preview(); };
    $('#m-time').onchange = e => { op.timeOfDay = e.target.value; select(); preview(); };
    $('#m-dice').onclick = () => {
        const input = $('#m-seed');
        const roll = 1 + Math.floor(Math.random() * 99999);
        input.value = roll === Number(input.value) ? roll % 99999 + 1 : roll;
        preview();
    };
    menu.querySelectorAll('[data-seed-preset]').forEach(b => b.onclick = () => { $('#m-seed').value = b.dataset.seedPreset; select(); preview(); });
    $('#m-preview').onclick = preview;

    const setTab = next => {
        const prevTab = tab;
        tab = validTabs.includes(next) ? next : 'campaign';
        menu.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
        menu.querySelectorAll('[data-tab-panel]').forEach(p => { p.hidden = p.dataset.tabPanel !== tab; });
        const mainBtn = $('#m-local');
        if (mainBtn) mainBtn.textContent = '▶ Play';
        if (tab === 'campaign') renderTheaterDetail();
        if (tab === 'worlds') visit();
        if (tab === 'play') { if (isWorld(op.built)) op.built = ''; preview(); }
        if (tab === 'coop') refreshCoopLobbies?.();
        else if (prevTab === 'coop' && !SOLO_ONLY) notifyLobbyLeave($('#m-server')?.value || defaultServer);
    };
    let refreshCoopLobbies = null;
    if (!SOLO_ONLY) {
        const coopViewer = getViewerId();
        refreshCoopLobbies = async () => {
            const box = $('#m-coop-list');
            if (!box) return;
            try {
                const ws = $('#m-server')?.value || defaultServer;
                const httpBase = ws.trim().replace(/^ws(s?):\/\//i, 'http$1://').replace(/\/+$/, '');
                const res = await fetch(`${httpBase}/api/lobbies?viewer=${encodeURIComponent(coopViewer)}`);
                if (!res.ok) throw Error(`HTTP ${res.status}`);
                const data = await res.json();
                const lobbies = data.lobbies || [];
                const players = data.onlinePlayers || [];
                const playersText = players.length
                    ? players.map(p => `${esc(p.name)} (${p.roomType === 'mission' ? 'In Game' : p.ready ? 'Ready' : 'Lobby'} · ${esc(p.roomId)})`).join(' · ')
                    : 'No seated players yet';
                const rows = lobbies.length
                    ? `<table style="width:100%;margin-top:8px"><thead><tr><th>Room</th><th>Players</th><th>Mode</th><th>Timer</th><th></th></tr></thead><tbody>${lobbies.map(l => `
                        <tr>
                          <td><b>${esc(l.roomId)}</b></td>
                          <td>${l.players.map(p => `${esc(p.name)}${p.ready ? ' ✓' : ''}`).join(', ') || `${l.playerCount}/${l.maxPlayers}`}</td>
                          <td>${l.asyncCoop ? 'Independent' : 'Shared'}</td>
                          <td>${l.turnTimeLimit ? `${l.turnTimeLimit}s` : 'Off'}</td>
                          <td><button type="button" class="primary" data-coop-join="${esc(l.roomId)}">Join</button></td>
                        </tr>`).join('')}</tbody></table>`
                    : '<p class="small" style="margin-top:6px">No open rooms yet — click Create Lobby Room.</p>';
                box.innerHTML = `<p class="small"><b>Online (${data.onlineCount ?? players.length})</b> · ${playersText}</p>${rows}`;
                box.querySelectorAll('[data-coop-join]').forEach(btn => {
                    btn.onclick = () => location.assign(`/staging.html?join=${encodeURIComponent(btn.dataset.coopJoin)}`);
                });
            } catch (err) {
                box.innerHTML = `<p class="small">Lobby list unavailable: ${esc(err.message)}</p>`;
            }
        };
    }
    setTab(tab);
    menu.querySelectorAll('[data-tab]').forEach(b => { b.onclick = () => setTab(b.dataset.tab); });

    const launch = (make, { generating = scenario === OPERATION_ID, debug = desc().debug, autopilot = false, skipReview = true, loadingInfo = null } = {}) =>
        startBattle(make, { generating, debug, autopilot, skipReview, status, loadingInfo });

    $('#m-tutorial').onclick = () => launch(() => LocalSession.create({
        scenario: 'tutorial-grounds',
        seed: 1,
        squad: 'standard',
        tutorial: true,
        debug: $('#m-debug').checked
    }), {
        generating: false,
        debug: $('#m-debug').checked,
        skipReview: true,
        loadingInfo: {
            title: 'Field Training Compound',
            badges: ['Interactive Guide', 'Recon & Destruction', 'Squad Tactics'],
            briefing: 'Learn camera slicing, cover, Recon Scan, deducing hidden enemies, glass & wall destruction, breaching, and all squad skills.'
        }
    });

    $('#m-local').onclick = () => {
        if (tab === 'test') return bench.play();
        if (tab === 'campaign' && activeOp) return launchTheaterOp(activeOp, { skipReview: true, debug: $('#m-debug').checked, seed: theaterSeed(), squad: $('#m-squad')?.value, inventories: prep.inventories() });
        const d = desc();
        saveSquadLoadout(d.squad, d.inventories);
        return launch(() => LocalSession.create(d), {
            generating: d.scenario === OPERATION_ID,
            skipReview: true,
            loadingInfo: op.built ? (m => ({ title: m.name, badges: [m.theme], ...(m.world ? { briefing: m.text } : {}) }))(MAPS.find(m => m.id === op.built)) : { title: PLOT_FAMILIES[op.plot]?.name || op.plot, badges: [PLOT_FAMILIES[op.plot]?.theme, chosenObjective() || 'Auto', labSelected() ? 'Parking lot → Atrium' : FLOW_LABELS[op.verticalFlow] || op.verticalFlow] }
        });
    };
    $('#m-brief').onclick = () => {
        if (tab === 'campaign' && activeOp) return launchTheaterOp(activeOp, { skipReview: false, debug: $('#m-debug').checked, seed: theaterSeed(), squad: $('#m-squad')?.value, inventories: prep.inventories() });
        const d = desc();
        saveSquadLoadout(d.squad, d.inventories);
        return launch(() => LocalSession.create(d), { generating: d.scenario === OPERATION_ID, skipReview: false });
    };

    bench = new TestGroundPanel($('#m-testground'), {
        launch: (d, client) => launch(() => LocalSession.create(d), { generating: d.scenario === OPERATION_ID, debug: !!d.debug, autopilot: !!client?.autopilot, skipReview: true }),
        host: (d, client) => launch(() => OnlineSession.connect({ url: $('#m-server')?.value || defaultServer, desc: d, support: d.support }), { generating: d.scenario === OPERATION_ID, debug: !!d.debug, autopilot: !!client?.autopilot, skipReview: true }),
        status
    });

    if (!SOLO_ONLY) {
        $('#m-lobby-create').onclick = () => {
            try { sessionStorage.setItem('fireteam.stagingDraft', JSON.stringify({ url: $('#m-server').value, desc: { ...desc(), asyncCoop: true, turnTimeLimit: 60 } })); } catch {}
            location.assign('/staging.html?host=1');
        };
        $('#m-lobby-refresh').onclick = () => refreshCoopLobbies?.();
        $('#m-host').onclick = () => launch(() => OnlineSession.connect({ url: $('#m-server').value, desc: { ...desc(), asyncCoop: true, turnTimeLimit: 60 }, support: $('#m-support').value }), { skipReview: true });
        $('#m-join').onclick = () => launch(() => OnlineSession.connect({ url: $('#m-server').value, roomId: $('#m-room').value.trim(), support: $('#m-support').value }), { generating: false, debug: false, skipReview: true });
    }

    const warm = () => { for (const art of [...new Set(Object.values(CLASSES).map(c => c.art).filter(Boolean))]) loadCharacterArt(art).catch(() => {}); };
    if (typeof requestIdleCallback === 'function') requestIdleCallback(warm, { timeout: 1200 });
    else setTimeout(warm, 350);
}

async function startBattle(make, { generating = false, debug = false, autopilot = false, skipReview = true, status = () => {}, loadingInfo = null } = {}) {
    try {
        status(generating ? 'Generating the operation…' : 'Building the battlefield…');
        loadMark('start', true);

        ensureGame();
        await loading.show(generating ? 'generate' : 'world', loadingInfo || {});
        const session = await make();
        loadMark('generated');
        if (!skipReview) {
            loading.hide();
            if (!await reviewDispatch(menu, session)) {
                session.leave?.(); session.battle.light.dispose();
                await showMenu({ desc: session.desc }); return;
            }
        }

        const previewData = session.desc?.scenario === OPERATION_ID && hasOperation(session.desc) ? (() => { try { return operationFor(session.desc); } catch { return null; } })() : null;
        if (previewData?.layout || loadingInfo?.briefing) {
            await loading.show('art', {
                title: loadingInfo?.title || session.battle?.mission?.name || '',
                badges: loadingInfo?.badges ?? [
                    session.battle?.mission?.meta?.theme,
                    session.battle?.mission?.objective?.kind,
                    session.battle?.mission?.meta?.terrain?.flow && FLOW_LABELS[session.battle.mission.meta.terrain.flow]
                ].filter(Boolean),
                briefing: loadingInfo?.briefing ?? session.battle?.mission?.meta?.briefing ?? '',
                previewData
            });
        }
        activePrep?.dispose?.(); activePrep = null;
        menu.classList.add('hidden');
        await game.start(session, { progress: stage => { loadMark(stage); return loading.show(stage); } });
        loadMark('ready');
        loading.hide();
        if (debug && !game.debug.enabled) game.debug.enable(true);
        game.autoPlayer = !!autopilot;
        if (autopilot) { game.opening?.finish(); game.maybeRunAi(); }
        window.__game = game;
        if (session.roomId) game.hud.log(`Room code: ${session.roomId} — share it with your squadmates`);
    } catch (err) { console.error(err); loading.hide(); status(`Failed: ${err.message}`); if (menu.classList.contains('hidden')) showMenu(); }
}

const playId = params.get('play'), isTutorialLink = playId === 'tutorial' || params.get('tutorial') === '1', fixture = !isTutorialLink && params.has('fixture') && playId !== OPERATION_ID;
const playOperation = () => (fixture || isTutorialLink) ? undefined : {
    plot: playId === OPERATION_ID ? params.get('plot') : plotForMap(playId),
    objective: params.get('objective'),
    verticalFlow: OPERATION_FLOWS.includes(params.get('flow')) ? params.get('flow') : undefined,
    timeOfDay: params.get('time'),
    ...(params.get('force') ? { forceLevel: Number(params.get('force')) } : {})
};
if (playId === BUILDER_ID) {
    let map = null; try { map = JSON.parse(localStorage.getItem('fireteam.builder.play')); } catch { map = null; }
    if (map) startBattle(() => LocalSession.create(sanitizeDesc({ scenario: BUILDER_ID, map, seed: params.get('seed'), debug: !!params.get('debug') })), { skipReview: true });
    else showMenu();
} else if (isTutorialLink) {
    ensureGame();
    loading.show('world', {
        title: 'Field Training Compound',
        badges: ['Interactive Guide', 'Recon & Destruction'],
        briefing: 'Learn recon, enemy deduction, movement, cover, destruction, breaching, and squad skills.'
    }).then(() => LocalSession.create({
        scenario: 'tutorial-grounds',
        seed: scenarioSeed(params.get('seed')),
        squad: params.get('squad') || 'standard',
        tutorial: true,
        debug: !!params.get('debug')
    }).then(async session => {
        activePrep?.dispose?.(); activePrep = null;
        menu.classList.add('hidden');
        await game.start(session, { progress: stage => { loadMark(stage); return loading.show(stage); } });
        loadMark('ready');
        loading.hide();
        window.__game = game;
    })).catch(err => { console.error(err); showMenu(); });
} else if (params.get('staged') && !SOLO_ONLY) {
    const launch = JSON.parse(sessionStorage.getItem('fireteam.launch') || 'null');
    showMenu().then(() => launch ? startBattle(() => OnlineSession.connect(launch), { skipReview: true, status: text => { $('#m-status').textContent = text; } }) : $('#m-status').textContent = 'No staging seat found. Open the co-op briefing lobby.');
} else if (params.get('test')) {
    let setup = null;
    try { setup = decodeSetup(params.get('test')); setup.desc = sanitizeDesc(setup.desc); } catch (err) { console.error(err); setup = null; }
    if (setup) startBattle(() => LocalSession.create(setup.desc), { generating: setup.desc.scenario === OPERATION_ID, debug: !!setup.desc.debug, autopilot: !!setup.client?.autopilot || !!params.get('auto'), skipReview: !params.has('brief') });
    else showMenu();
} else if (playId && params.has('brief')) {
    showMenu().then(() => startBattle(() => LocalSession.create({ scenario: fixture ? playId : OPERATION_ID, operation: playOperation(), seed: scenarioSeed(params.get('seed')), debug: !!params.get('debug') }), { generating: !fixture, skipReview: false }));
} else if (playId) {
    const operation = playOperation();
    const loadingBadges = fixture ? ['Curated Fixture'] : [PLOT_FAMILIES[operation?.plot]?.name || operation?.plot || 'Operation', FLOW_LABELS[operation?.verticalFlow] || null].filter(Boolean);
    loadMark('start', true);

    const elsewhere = params.get('dimension') ? { dimension: params.get('dimension') } : {};
    if (!fixture) prefetchOperation({ scenario: OPERATION_ID, seed: scenarioSeed(params.get('seed')), operation, ...elsewhere });
    ensureGame();
    loading.show('generate', { title: PLOT_FAMILIES[operation?.plot]?.name || playId, badges: loadingBadges }).then(() => LocalSession.create({ scenario: fixture ? playId : OPERATION_ID, ...elsewhere, seed: scenarioSeed(params.get('seed')), squad: params.get('squad') || 'standard', debug: !!params.get('debug'), operation, ...(params.get('intel') ? { intel: true, asyncCoop: true, support: params.get('support') === 'orbital_laser' ? 'orbital_laser' : 'carpet_bomb' } : {}) }).then(async session => {
        loadMark('generated');
        activePrep?.dispose?.(); activePrep = null;
        menu.classList.add('hidden');
        await game.start(session, { progress: stage => { loadMark(stage); return loading.show(stage); } });
        loadMark('ready');
        loading.hide();
        if (params.get('auto')) { game.autoPlayer = true; game.maybeRunAi(); }
        window.__game = game;
    })).catch(err => { console.error(err); showMenu(); });
} else showMenu();
