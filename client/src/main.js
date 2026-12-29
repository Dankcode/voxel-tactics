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
import { scenarioSeed, OPERATION_ID, BUILDER_ID, operationFor, hasOperation, plotForMap, sanitizeDesc } from '../../shared/session/Scenarios.js';
import { interiorStyle, setInteriorStyle } from './build/Interiors.js';
import { drawBuiltPreview } from './ui/BuiltPreview.js';
import { entryOf, markPlayed, nextMap, randomMap, shelfMarkup, visitMarkup } from './ui/MapShelf.js';
import { PLOT_FAMILIES } from '../../shared/mapgen/PlotCatalogue.js';
import { OPERATION_OBJECTIVES, OPERATION_TIMES, OPERATION_FLOWS } from '../../shared/mapgen/Generator.js';
import { FLOW_LABELS } from '../../shared/mapgen/TerrainFeatures.js';
import { decodeSetup } from './ui/TestGroundStore.js';
import { loading } from './ui/LoadingScreen.js';
import { isGraphicsFault, showGraphicsStop, watchGraphics } from './ui/GraphicsStop.js';
import { ensureMap, prefetchOperation } from './net/MapGeneration.js';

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
    const from = game?.session?.desc;
    game?.pause?.();
    game?.session?.leave?.();
    if (game) game.autoPlayer = false;
    showMenu({ ...(from ? { desc: from } : {}), ...o });
};
function nextWorld(from) {
    const { scenario, operation, ...rest } = from || {}, map = nextMap(entryOf({ scenario, operation })?.id);
    return startBattle(() => LocalSession.create(sanitizeDesc({ ...rest, dimension: undefined, seed: 1 + Math.floor(Math.random() * 99999), ...map.desc })), { generating: true, debug: !!from?.debug, loadingInfo: { title: map.name, badges: [map.shelf], briefing: '' } });
}
function ensureGame() {
    if (!game) {
        try { game = new Game({
            canvas: $('#view'),
            hudRoot: $('#hud'),
            cutinRoot: $('#cutin-layer'),
            floatRoot: $('#float-layer'),
            onExit: exitHandler,
            onNextWorld: nextWorld
        }); } catch (err) { if (isGraphicsFault(err)) showGraphicsStop('blocked'); throw err; }
        watchGraphics($('#view'));
    }
    return game;
}

async function showMenu(opts = {}) {
    loading.hide();
    activePrep?.dispose?.(); activePrep = null;
    game?.pause?.();
    menu.classList.remove('hidden');
    const defaultServer = `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}`;
    const linked = opts.desc?.scenario || params.get('map'), linkedPlot = opts.desc?.operation?.plot || params.get('plot') || (linked && linked !== OPERATION_ID ? plotForMap(linked) : null);
    let map = entryOf({ scenario: linked, operation: { plot: linkedPlot } }) || nextMap();
    const op = {
        objective: OPERATION_OBJECTIVES.includes(params.get('objective')) ? params.get('objective') : (opts.desc?.operation?.objective || ''),
        timeOfDay: OPERATION_TIMES.includes(params.get('time')) ? params.get('time') : (opts.desc?.operation?.timeOfDay || ''),
        forceLevel: Number(params.get('force')) || opts.desc?.operation?.forceLevel || 0
    };
    const part = opts.tab || params.get('tab');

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
            <p class="tag">Turn-Based Squad Tactics &amp; Destructible Ballistics · ${SOLO_ONLY ? 'Solo Tactical' : 'Solo & Co-op'}${SOLO_ONLY ? '' : ' · <a href="/staging.html">Co-op Lobby</a>'}</p>
          </div>
          <div class="menu-actions">
            <button id="m-tutorial" class="tut-launch" title="Field Training at the Exclusion Zone perimeter: lead Riftborn recruits and veterans through every mechanic">🎓 Field Training</button>
            <button id="m-local" class="primary">▶ Play</button>
            <button id="m-brief" title="Inspect squad & map topography before deploying">Briefing</button>
          </div>
        </header>

        ${shelfMarkup(seedInit, map.id, `
            <div class="row site-only">
              <label>Objective <select id="m-objective"><option value="">Auto</option>${OPERATION_OBJECTIVES.map(o => `<option value="${o}" ${o === op.objective ? 'selected' : ''}>${o[0].toUpperCase() + o.slice(1)}</option>`).join('')}</select></label>
              <label>Threat <select id="m-threat">${['Auto', '1 · Standard', '2 · High', '3 · Severe', '4 · Critical'].map((t, i) => `<option value="${i}" ${op.forceLevel === i ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
              <label>Time <select id="m-time"><option value="">Auto</option>${OPERATION_TIMES.map(t => `<option value="${t}" ${t === op.timeOfDay ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
              <label>Dimension <select id="m-dimension"><option value="">Ours</option><option value="hollow">The Hollow</option><option value="rift">Consumed by the rift</option><option value="ember">Burnt sky</option></select></label>
            </div>`)}

        <details class="toggles-details" data-part="squad" ${part === 'squad' ? 'open' : ''}>
          <summary>Squad and equipment</summary>
          <div class="row"><label>Squad preset <select id="m-squad">${Object.keys(SQUADS).map(k => `<option ${initialSquad === k ? 'selected' : ''}>${k}</option>`).join('')}</select></label></div>
          <section id="m-inventory"></section>
        </details>
        <details class="toggles-details" data-part="test" id="m-test" ${part === 'test' ? 'open' : ''}>
          <summary>Test this map with your own enemies, weather and rules</summary>
          <div id="m-testground" class="tg"></div>
          <div class="row"><button id="m-test-play" class="primary">▶ Play the test</button></div>
        </details>
        <details class="toggles-details" data-part="options" ${advancedOpen ? 'open' : ''}>
          <summary>More options</summary>
          <div class="toggles-box">
            <label class="check"><input id="m-debug" type="checkbox" ${debugInit ? 'checked' : ''}> Debug mode (F1 in battle: spawn, teleport, destroy, overlays, AI stepping)</label>
            <label class="check"><input id="m-arsenal" type="checkbox" ${arsenalInit ? 'checked' : ''}> Full arsenal for testing · all weapons, grenades and ammo</label>
            <label class="check"><input id="m-intel" type="checkbox" ${intelInit ? 'checked' : ''}> Intel co-op rules (experimental) · sensing roles, drones &amp; airstrike</label>
            <label id="m-support-row" ${intelInit ? '' : 'hidden'}>Match support <select id="m-support"><option value="carpet_bomb">Airstrike · three blasts in a square</option><option value="orbital_laser">Orbital Laser · long line cut</option></select></label>
            <label>Interiors <select id="m-interiors">${[['textured', 'Textured'], ['blank', 'Blank meshes'], ['mesh', 'Whole map blank']].map(([v, t]) => `<option value="${v}" ${v === interiorStyle() ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
          </div>
        </details>

        ${SOLO_ONLY ? '' : `<details class="toggles-details" data-part="coop" ${part === 'coop' ? 'open' : ''}><summary>Play this map in co-op</summary>
          <p class="small">Browse online players and open lobby rooms, create a room, ready up as Player 1 / Player 2, and deploy with independent turns and turn timers.</p>
          <div class="row buttons">
            <button id="m-lobby-create" class="primary">Create Lobby Room</button>
            <button id="m-lobby-refresh">Refresh Lobby</button>
            <a href="/staging.html" class="small">Open Full Co-op Lobby</a>
          </div>
          <div id="m-coop-list" style="margin:12px 0"><small>Looking for online players…</small></div>
          <details>
            <summary class="small">Direct room / quick join fallback</summary>
            <div class="row" style="margin-top:8px">
              <button id="m-host">Quick Host (No Staging)</button>
              <label>Server <input id="m-server" value="${defaultServer}"></label>
              <label>Room <input id="m-room" placeholder="room code"></label>
              <button id="m-join">Join Room</button>
            </div>
          </details>
        </details>`}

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
    const operation = () => ({
        ...map.desc.operation,
        objective: op.objective || null,
        timeOfDay: op.timeOfDay || null,
        ...(op.forceLevel ? { forceLevel: Number(op.forceLevel) } : {})
    });
    const desc = () => ({
        scenario: map.desc.scenario,
        seed: scenarioSeed($('#m-seed').value),
        squad: $('#m-squad').value,
        debug: $('#m-debug').checked,
        intel: $('#m-intel').checked,
        asyncCoop: $('#m-intel').checked,
        support: $('#m-support').value,
        inventories: prep.inventories(),
        primaries: prep.primaries(),
        kits: prep.kits(),
        ...($('#m-arsenal').checked ? { test: {} } : {}),
        ...(map.world ? {} : { operation: operation(), ...($('#m-dimension').value ? { dimension: $('#m-dimension').value } : {}) })
    });

    let previewReq = 0;
    const roll = () => { const input = $('#m-seed'), n = 1 + Math.floor(Math.random() * 99999); input.value = n === Number(input.value) ? n % 99999 + 1 : n; };
    const show = async () => {
        const myReq = ++previewReq; status('Laying out the map…');
        menu.querySelectorAll('[data-pick]').forEach(b => { const on = b.dataset.pick === map.id; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
        menu.querySelectorAll('.site-only').forEach(el => { el.hidden = !!map.world; });
        bench?.useMap({ ...map.desc, seed: scenarioSeed($('#m-seed').value) });
        await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))); if (myReq !== previewReq) return;
        try {
            const t0 = performance.now(), d = sanitizeDesc(desc()); await ensureMap(d); if (myReq !== previewReq) return;
            const mission = drawBuiltPreview($('#m-canvas'), d); $('#m-map-info').innerHTML = visitMarkup(map, mission, performance.now() - t0); status('');
        } catch (err) { if (myReq !== previewReq) return; console.error(err); status(`Generation failed: ${err.message}`); }
    };
    const choose = (next, { seed = false, scroll = false } = {}) => { map = next; if (seed) roll(); show(); if (scroll) menu.querySelector(`[data-pick="${map.id}"]`)?.scrollIntoView?.({ block: 'nearest' }); };
    const filter = () => {
        const shelf = menu.querySelector('[data-shelf].on')?.dataset.shelf || '', text = $('#m-find').value.trim().toLowerCase();
        menu.querySelectorAll('[data-pick]').forEach(b => { b.hidden = !!shelf && b.dataset.on !== shelf || !!text && !b.textContent.toLowerCase().includes(text); });
    };
    menu.querySelectorAll('[data-pick]').forEach(b => { b.onclick = () => choose(entryOf(b.dataset.pick)); b.ondblclick = () => $('#m-local').click(); });
    menu.querySelectorAll('[data-shelf]').forEach(b => { b.onclick = () => { menu.querySelectorAll('[data-shelf]').forEach(o => o.classList.toggle('on', o === b)); filter(); }; });
    $('#m-find').oninput = filter;
    $('#m-next').onclick = () => choose(nextMap(map.id), { seed: true, scroll: true });
    $('#m-random').onclick = () => choose(randomMap(map.id), { seed: true, scroll: true });
    $('#m-dice').onclick = () => { roll(); show(); };
    $('#m-seed').onchange = show;
    $('#m-interiors').onchange = e => setInteriorStyle(e.target.value);
    $('#m-objective').onchange = e => { op.objective = e.target.value; show(); };
    $('#m-threat').onchange = e => { op.forceLevel = Number(e.target.value) || 0; show(); };
    $('#m-time').onchange = e => { op.timeOfDay = e.target.value; show(); };
    $('#m-dimension').onchange = show;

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
    const lobby = menu.querySelector('[data-part="coop"]');
    if (lobby) { lobby.ontoggle = () => { if (lobby.open) refreshCoopLobbies?.(); else notifyLobbyLeave($('#m-server')?.value || defaultServer); }; if (lobby.open) refreshCoopLobbies?.(); }

    const launch = (make, { generating = !map.world, debug = desc().debug, autopilot = false, skipReview = true, loadingInfo = null } = {}) =>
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
        const d = desc();
        saveSquadLoadout(d.squad, d.inventories);
        return launch(() => LocalSession.create(d), {
            generating: d.scenario === OPERATION_ID,
            skipReview: true,
            loadingInfo: { title: map.name, badges: [map.shelf], briefing: map.text }
        });
    };
    $('#m-brief').onclick = () => {
        const d = desc();
        saveSquadLoadout(d.squad, d.inventories);
        return launch(() => LocalSession.create(d), { generating: d.scenario === OPERATION_ID, skipReview: false });
    };

    bench = new TestGroundPanel($('#m-testground'), {
        launch: (d, client) => launch(() => LocalSession.create(d), { generating: d.scenario === OPERATION_ID, debug: !!d.debug, autopilot: !!client?.autopilot, skipReview: true }),
        host: (d, client) => launch(() => OnlineSession.connect({ url: $('#m-server')?.value || defaultServer, desc: d, support: d.support }), { generating: d.scenario === OPERATION_ID, debug: !!d.debug, autopilot: !!client?.autopilot, skipReview: true }),
        status
    });
    $('#m-test-play').onclick = () => bench.play();
    show();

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
        markPlayed(session.desc);
        loadMark('ready');
        loading.hide();
        if (debug && !game.debug.enabled) game.debug.enable(true);
        game.autoPlayer = !!autopilot;
        if (autopilot) { game.opening?.finish(); game.maybeRunAi(); }
        window.__game = game;
        if (session.roomId) game.hud.log(`Room code: ${session.roomId} — share it with your squadmates`);
    } catch (err) { console.error(err); loading.hide(); status(`Failed: ${err.message}`); if (menu.classList.contains('hidden')) showMenu(); }
}

const askedHazard = () => (['weather', 'strikes', 'toll'].some(k => params.has(k)) ? { test: { weather: params.get('weather'), strikes: params.get('strikes'), arsenal: false, ...(params.has('toll') ? { toll: Number(params.get('toll')) } : {}) } } : {});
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
} else if (params.has('speed')) {
    ensureGame(); menu.classList.add('hidden'); window.__game = game;
    import('./debug/SpeedCheck.js').then(m => m.speedCheck(game, { ids: params.get('speed')?.split(',').filter(id => id && id !== 'all').length ? params.get('speed').split(',') : null, seed: scenarioSeed(params.get('seed')) || 1, start: session => game.start(session) }));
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
    loading.show('generate', { title: PLOT_FAMILIES[operation?.plot]?.name || playId, badges: loadingBadges }).then(() => LocalSession.create({ scenario: fixture ? playId : OPERATION_ID, ...elsewhere, seed: scenarioSeed(params.get('seed')), squad: params.get('squad') || 'standard', debug: !!params.get('debug'), operation, ...askedHazard(), ...(params.get('intel') ? { intel: true, asyncCoop: true, support: params.get('support') === 'orbital_laser' ? 'orbital_laser' : 'carpet_bomb' } : {}) }).then(async session => {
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
