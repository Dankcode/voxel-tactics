import { WORLDS, SHELVES, swatchOf } from '../../../shared/build/Worlds.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const stripe = list => `linear-gradient(90deg, ${list.map((c, i) => `${c} ${i * 100 / list.length}% ${(i + 1) * 100 / list.length}%`).join(', ')})`;

export function shelfMarkup(seed) {
    return `<section class="operation on worlds">
        <div class="op-head"><b>Between worlds</b><span>${WORLDS.length} worlds on ${SHELVES.length} shelves. Every seed lays out the place again and draws its own weather, danger and changes, so no visit repeats.</span></div>
        <div class="shelf-row" role="group" aria-label="Shelves"><button data-shelf="" class="on">All <small>${WORLDS.length}</small></button>${SHELVES.map(s => `<button data-shelf="${esc(s)}">${esc(s)} <small>${WORLDS.filter(w => w.shelf === s).length}</small></button>`).join('')}</div>
        <div class="worlds-grid">
          <div class="plots world-list">${WORLDS.map(w => `<button class="plot world" data-world="${w.id}" data-on="${esc(w.shelf)}" title="${esc(w.text)}"><i class="swatch" style="background:${stripe(swatchOf(w))}"></i><b>${esc(w.name)}</b><span>${esc(w.ref)}</span></button>`).join('')}</div>
          <div class="world-detail">
            <div class="row"><button id="m-world-random">Random world</button><button id="m-world-dice">New visit</button><label>Seed <input id="m-world-seed" type="number" value="${seed}" min="0" max="4294967295"></label></div>
            <div id="m-world-info" class="world-info"></div>
            <canvas id="m-world-canvas" class="preview-canvas" width="288" height="172" aria-label="World map preview"></canvas>
          </div>
        </div>
    </section>`;
}

export function visitMarkup(mission, ms) {
    const b = mission.meta.brief || {}, note = (name, text, cls) => `<li class="${cls}"><b>${esc(name)}</b> ${esc(text)}</li>`;
    return `<p class="world-code">${esc(b.shelf)} · ${esc(b.code)}</p><h3>${esc(mission.name)}</h3><p>${esc(b.text)}</p>
        <p class="world-goal">${esc(mission.objective.text)}</p>
        <ul class="world-notes">${(b.conditions || []).map(c => note(c.name, c.text, c.kind)).join('')}${(b.changes || []).map(c => note(c.name, c.text, 'change')).join('')}</ul>
        <p class="world-meta">${mission.buildings.length} ${mission.buildings.length === 1 ? 'building' : 'buildings'} · ${mission.spawns.enemy.length} hostiles · ${mission.store.width} × ${mission.store.depth} m · ${Math.round(ms)} ms</p>`;
}
export const randomWorld = (not = null) => { const list = WORLDS.filter(w => w.id !== not); return list[Math.floor(Math.random() * list.length)].id; };
export const worldName = id => WORLDS.find(w => `world-${w.id}` === id)?.name || null;
