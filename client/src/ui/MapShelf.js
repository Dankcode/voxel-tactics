import { WORLDS, SHELVES, swatchOf } from '../../../shared/build/Worlds.js';
import { PLOT_FAMILIES, SKIRMISH_IDS } from '../../../shared/mapgen/PlotCatalogue.js';
import { OPERATION_ID } from '../../../shared/session/Scenarios.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const stripe = list => `linear-gradient(90deg, ${list.map((c, i) => `${c} ${i * 100 / list.length}% ${(i + 1) * 100 / list.length}%`).join(', ')})`;
export const SITES_SHELF = 'Real places';
export const PLAYED_KEY = 'fireteam.playedMaps';
export const MAP_LIST = Object.freeze([
    ...SKIRMISH_IDS.map(id => ({ id, name: PLOT_FAMILIES[id].name, note: PLOT_FAMILIES[id].theme, text: PLOT_FAMILIES[id].text, shelf: SITES_SHELF, world: false, desc: { scenario: OPERATION_ID, operation: { plot: id } } })),
    ...SHELVES.flatMap(shelf => WORLDS.filter(w => w.shelf === shelf)).map(w => ({ id: `world-${w.id}`, name: w.name, note: w.ref, text: w.text, shelf: w.shelf, world: true, swatch: swatchOf(w), desc: { scenario: `world-${w.id}`, operation: undefined } }))
]);
const byId = new Map(MAP_LIST.map(m => [m.id, m]));
export const entryOf = from => byId.get(typeof from === 'string' ? from : from?.scenario?.startsWith?.('world-') ? from.scenario : from?.operation?.plot) || null;
export function playedMaps() { try { return new Set(JSON.parse(localStorage.getItem(PLAYED_KEY) || '[]').filter(id => byId.has(id))); } catch { return new Set(); } }
export function markPlayed(desc) {
    const map = !desc?.tutorial && entryOf({ scenario: desc?.scenario, operation: desc?.scenario === OPERATION_ID ? desc.operation : null }); if (!map) return;
    try { localStorage.setItem(PLAYED_KEY, JSON.stringify([...playedMaps().add(map.id)])); } catch { return; }
}
export function nextMap(after = null) {
    const done = playedMaps(), at = MAP_LIST.findIndex(m => m.id === after), order = [...MAP_LIST.slice(at + 1), ...MAP_LIST.slice(0, at + 1)];
    return order.find(m => !done.has(m.id) && m.id !== after) || order[0];
}
export const randomMap = (not = null) => { const list = MAP_LIST.filter(m => m.id !== not); return list[Math.floor(Math.random() * list.length)]; };

export function shelfMarkup(seed, on, options = '') {
    const done = playedMaps(), shelves = [SITES_SHELF, ...SHELVES];
    return `<section class="operation on worlds" id="m-op">
        <div class="op-head"><b>Choose a map</b><span>${MAP_LIST.length} maps, ${done.size} played. Every seed lays the place out again.</span></div>
        <div class="shelf-row" role="group" aria-label="Kinds of map"><button data-shelf="" class="on">All <small>${MAP_LIST.length}</small></button>${shelves.map(s => `<button data-shelf="${esc(s)}">${esc(s)} <small>${MAP_LIST.filter(m => m.shelf === s).length}</small></button>`).join('')}<input id="m-find" type="search" placeholder="Find a map" aria-label="Find a map"></div>
        <div class="worlds-grid">
          <div class="plots world-list">${MAP_LIST.map(m => `<button class="plot world${m.id === on ? ' on' : ''}" data-pick="${m.id}" data-on="${esc(m.shelf)}" title="${esc(m.text)}">${m.swatch ? `<i class="swatch" style="background:${stripe(m.swatch)}"></i>` : ''}<b>${esc(m.name)}</b><span>${esc(m.note)}</span>${done.has(m.id) ? '<em class="played">Played</em>' : ''}</button>`).join('')}</div>
          <div class="world-detail">
            <div class="row"><button id="m-next">Next unplayed map</button><button id="m-random">Random map</button><button id="m-dice">New layout</button><label>Seed <input id="m-seed" type="number" value="${seed}" min="0" max="4294967295"></label></div>
            ${options}
            <div id="m-map-info" class="world-info"></div>
            <canvas id="m-canvas" class="preview-canvas" width="288" height="172" aria-label="Map preview"></canvas>
          </div>
        </div>
    </section>`;
}

export function visitMarkup(map, mission, ms) {
    const b = mission.meta.brief || {}, note = (name, text, cls) => `<li class="${cls}"><b>${esc(name)}</b> ${esc(text)}</li>`, notes = [...(b.conditions || []).map(c => note(c.name, c.text, c.kind)), ...(b.changes || []).map(c => note(c.name, c.text, 'change'))], levels = Math.max(1, ...mission.buildings.map(q => q.storeys || 1));
    return `<p class="world-code">${esc(map.shelf)}${b.code ? ` · ${esc(b.code)}` : ''}</p><h3>${esc(map.name)}</h3><p>${esc(b.text || map.text)}</p>
        <p class="world-goal">${esc(mission.objective.text)}</p>
        ${notes.length ? `<ul class="world-notes">${notes.join('')}</ul>` : ''}
        <p class="world-meta">${mission.buildings.length} ${mission.buildings.length === 1 ? 'building' : 'buildings'}, up to ${levels} ${levels === 1 ? 'floor' : 'floors'} · ${mission.spawns.enemy.length} hostiles · ${mission.store.width} × ${mission.store.depth} m · ${Math.round(ms)} ms</p>`;
}
