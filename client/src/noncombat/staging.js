import { InventoryPrep } from '../ui/InventoryPrep.js';
import { SOLO_ONLY } from '../net/Hosting.js';
import { openStagingRoom, getViewerId, notifyLobbyLeave } from '../net/CoopTransport.js';
import { CONTENT_CONTRACT } from '../../../shared/session/ContentContract.js';
import { SQUADS, CLASSES } from '../../../shared/content/units.js';
import { THEMES, OPERATION_ID, plotForMap, sanitizeDesc, playerLabel } from '../../../shared/session/Scenarios.js';

const root = document.querySelector('#shell');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`;
const viewerId = getViewerId();
let room, state, myId, pollTimer = null, connecting = false;
let draft = null;
try { draft = JSON.parse(sessionStorage.getItem('fireteam.stagingDraft') || 'null'); } catch {}

const TURN_LIMITS = [
    { value: 30, label: '30 sec' },
    { value: 60, label: '1 min (default)' },
    { value: 120, label: '2 min' },
    { value: 180, label: '3 min' },
    { value: 300, label: '5 min' },
    { value: 0, label: 'Off' }
];

const formatLimit = sec => !sec ? 'Off' : sec < 60 ? `${sec}s` : `${Math.round(sec / 60)} min`;
const httpBaseFromWs = ws => String(ws || url).trim().replace(/^ws(s?):\/\//i, 'http$1://').replace(/\/+$/, '');

root.innerHTML = `
  <a href="/">← Battle menu</a>
  <p class="eyebrow">Cooperative operations</p>
  <h1>Co-op Lobby</h1>
  <p>Browse online players and open rooms, join a room, ready up, and deploy. Seats are automatically assigned as Player 1, Player 2, etc.</p>
  <section id="entry">
    <div class="row">
      <label>Server <input id="server" value="${url}"></label>
      <button id="host" class="primary">Create Room</button>
      <button id="refresh-lobbies">Refresh List</button>
    </div>
    <div id="lobby-list" class="lobby-list"><p>Checking online lobby…</p></div>
    <details style="margin-top:16px">
      <summary>Join by room code</summary>
      <div class="row" style="margin-top:10px">
        <label>Room code <input id="code" placeholder="room code"></label>
        <button id="join">Join Room</button>
      </div>
    </details>
  </section>
  <div id="lobby"></div>
  <section id="equipment" hidden></section>
  <p id="status" role="status"></p>`;

const status = message => { const el = document.querySelector('#status'); if (el) el.textContent = message; };

function stopPolling() {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
}

async function refreshLobbies() {
    const box = document.querySelector('#lobby-list');
    const entry = document.querySelector('#entry');
    if (!box || !entry || entry.hidden || SOLO_ONLY) return;
    try {
        const base = httpBaseFromWs(document.querySelector('#server')?.value);
        const res = await fetch(`${base}/api/lobbies?viewer=${encodeURIComponent(viewerId)}`);
        if (!res.ok) throw Error(`HTTP ${res.status}`);
        const data = await res.json();
        const lobbies = data.lobbies || [];
        const matches = data.activeMatches || [];
        const players = data.onlinePlayers || [];

        const onlineSummary = players.length
            ? `<div class="online-pills">${players.map(p => `<span class="seat-pill ${p.ready ? 'ready' : ''}">${esc(p.name)} · ${p.roomType === 'mission' ? 'In Mission' : (p.ready ? 'Ready' : 'In Lobby')} (${esc(p.roomId)})</span>`).join('')}</div>`
            : '<small>No seated players right now — create a room to start.</small>';

        const lobbiesHtml = lobbies.length
            ? `<table><thead><tr><th>Room</th><th>Players</th><th>Mission</th><th>Turns</th><th>Time Limit</th><th></th></tr></thead><tbody>${lobbies.map(l => `
                <tr>
                  <td><b>${esc(l.roomId)}</b></td>
                  <td>${l.players.map(p => `<span class="seat-pill ${p.ready ? 'ready' : ''}">${esc(p.name)}${p.ready ? ' ✓' : ''}</span>`).join(' ') || `${l.playerCount}/${l.maxPlayers}`}</td>
                  <td>${esc(l.plot || l.scenario)} · #${esc(l.seed)}</td>
                  <td>${l.asyncCoop ? 'Independent' : 'Shared'}</td>
                  <td>${esc(formatLimit(l.turnTimeLimit))}</td>
                  <td><button class="primary" data-join-room="${esc(l.roomId)}">Join Room</button></td>
                </tr>`).join('')}</tbody></table>`
            : '<p><small>No open lobby rooms. Click <b>Create Room</b> to open one.</small></p>';

        const activeHtml = matches.length
            ? `<p style="margin-top:12px"><small>Active missions (${matches.length}): ${matches.map(m => `${esc(m.roomId)} (${m.playerCount}/${m.maxPlayers} players, R${m.round})`).join(' · ')}</small></p>`
            : '';

        box.innerHTML = `
          <div class="lobby-directory-head">
            <h2>Online Players (${data.onlineCount ?? players.length})</h2>
            <small>${players.length} in rooms · ${data.browsingCount || 0} browsing · ${lobbies.length} open room${lobbies.length === 1 ? '' : 's'}</small>
          </div>
          ${onlineSummary}
          <h3 style="margin:16px 0 8px">Open Rooms</h3>
          ${lobbiesHtml}
          ${activeHtml}`;

        box.querySelectorAll('[data-join-room]').forEach(btn => {
            btn.onclick = () => connect(false, btn.dataset.joinRoom);
        });
    } catch (err) {
        box.innerHTML = `<p><small>Could not reach lobby server: ${esc(err.message)}</small></p>`;
    }
}

function startPolling() {
    stopPolling();
    refreshLobbies();
    pollTimer = setInterval(refreshLobbies, 2000);
}

async function connect(host, roomIdOverride = null) {
    if (SOLO_ONLY) { status('Online co-op is unavailable on this site. Return to the battle menu for solo play.'); return; }
    if (connecting) return;
    connecting = true;
    try {
        stopPolling();
        const serverUrl = document.querySelector('#server').value;
        const defaultDesc = draft?.desc || sanitizeDesc({
            scenario: OPERATION_ID,
            operation: { plot: 'downtown' },
            seed: 1 + Math.floor(Math.random() * 99999),
            asyncCoop: true,
            turnTimeLimit: 60
        });
        const targetId = (roomIdOverride ?? document.querySelector('#code').value).trim();
        if (!host && !targetId) { status('Select an open room or enter a room code.'); startPolling(); return; }
        const currentRoom = await openStagingRoom({
            serverUrl,
            host,
            roomId: targetId,
            desc: defaultDesc,
            contract: CONTENT_CONTRACT,
            viewerId
        });
        room = currentRoom;
        currentRoom.onMessage('state', m => { if (room !== currentRoom) return; state = m; render(); });
        currentRoom.onMessage('seat', m => { if (room !== currentRoom) return; myId = m.id; render(); });
        currentRoom.onMessage('error', m => { if (room !== currentRoom) return; status(m.message); });
        currentRoom.onMessage('launched', m => {
            if (room !== currentRoom) return;
            sessionStorage.setItem('fireteam.launch', JSON.stringify({ url: serverUrl, roomId: m.roomId, ticket: m.ticket }));
            currentRoom.leave();
            location.assign('/?staged=1');
        });
        currentRoom.onLeave(code => {
            if (room !== currentRoom) return;
            if (!state?.launched) {
                status(code && code !== 1000 && code !== 1005 ? `Disconnected from lobby (code ${code}).` : 'Left lobby room.');
                document.querySelector('#entry').hidden = false;
                document.querySelector('#lobby').innerHTML = '';
                state = null; myId = null; room = null;
                startPolling();
            }
        });
        document.querySelector('#entry').hidden = true;
        status('');
    } catch (error) {
        status(error.message);
        startPolling();
    } finally {
        connecting = false;
    }
}

function render() {
    if (!state || !myId) return;
    const host = state.host === myId;
    const frozen = state.launching || state.launched;
    const squad = Array.isArray(state.desc.squad) ? state.desc.squad : SQUADS[state.desc.squad] || SQUADS.standard;
    const me = state.seats.find(s => s.id === myId);
    const allReady = state.seats.length > 0 && state.seats.every(s => s.ready);
    const waitingOn = state.seats.filter(s => !s.ready).map(s => playerLabel(s.id));
    const currentLimit = Number.isInteger(state.desc.turnTimeLimit) ? state.desc.turnTimeLimit : 60;

    document.querySelector('#lobby').innerHTML = `
      <section>
        <div class="row" style="justify-content:space-between">
          <div>
            <p class="eyebrow">Room ${esc(room.roomId)} · You are ${esc(playerLabel(myId))}</p>
            <h2>Players in Room (${state.seats.length}/${Math.min(4, squad.length)})</h2>
          </div>
          <button id="leave-room" ${frozen ? 'disabled' : ''}>Leave Room</button>
        </div>
        <ul class="seat-list">
          ${state.seats.map(s => `
            <li class="seat-row">
              <span><b>${esc(playerLabel(s.id))}</b>${s.id === myId ? ' (You)' : ''}${s.id === state.host ? ' · Host' : ''}</span>
              <span class="seat-pill ${s.ready ? 'ready' : ''}">${s.ready ? 'Ready ✓' : 'Not Ready'}</span>
            </li>`).join('')}
        </ul>
        <div class="row" style="margin-top:12px">
          <label>Theme <select id="map" ${!host || frozen ? 'disabled' : ''}>${THEMES.map(t => `<option value="${t.id}" ${t.id === (state.desc.operation?.plot || (state.desc.scenario !== OPERATION_ID ? plotForMap(state.desc.scenario) : 'downtown')) ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></label>
          <label>Seed <input id="seed" type="number" min="1" max="4294967295" value="${state.desc.seed}" ${!host || frozen ? 'disabled' : ''}></label>
          <label><input id="async-coop" type="checkbox" ${state.desc.asyncCoop ? 'checked' : ''} ${!host || frozen ? 'disabled' : ''}> Independent turns</label>
          <label>Turn time limit <select id="turn-limit" ${!host || frozen ? 'disabled' : ''}>${TURN_LIMITS.map(o => `<option value="${o.value}" ${o.value === currentLimit ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select></label>
          <button id="config" ${!host || frozen ? 'disabled' : ''}>Apply Settings</button>
        </div>
        <div class="row" style="margin-top:10px">
          <button id="edit-pack" ${!host || frozen ? 'disabled' : ''}>Prepare Equipment</button>
          <small>${state.desc.asyncCoop ? 'Independent turns (no waiting on teammates)' : 'Shared squad turns'} · Turn limit: ${esc(formatLimit(currentLimit))} · Revision ${state.revision}</small>
        </div>
        <table style="margin-top:14px">
          <thead><tr><th>Soldier / Equipment</th><th>Controller</th></tr></thead>
          <tbody>${squad.map((type, i) => `
            <tr>
              <td>${esc(CLASSES[type].intelName || CLASSES[type].name)}<br><small>${esc(CLASSES[type].weapons.join(', '))} · ${(state.desc.inventories?.[i]?.length ?? Object.values(CLASSES[type].items).reduce((a, b) => a + b, 0))} packed items</small></td>
              <td><select data-soldier="${i}" ${!host || frozen ? 'disabled' : ''}>${state.seats.map(s => `<option value="${s.id}" ${(state.owners[i] || state.seats[i % state.seats.length].id) === s.id ? 'selected' : ''}>${esc(playerLabel(s.id))}</option>`).join('')}</select></td>
            </tr>`).join('')}</tbody>
        </table>
        <div class="row" style="margin-top:24px">
          <button id="ready-btn" class="${me?.ready ? '' : 'primary'}" ${frozen ? 'disabled' : ''}>${me?.ready ? 'Cancel Ready' : 'Ready Up'}</button>
          ${host ? `<button id="launch" class="primary" ${!allReady || frozen ? 'disabled' : ''}>${state.launching ? 'Building battlefield…' : 'Start Mission'}</button>` : ''}
          <small>${allReady ? 'All players ready!' : `Waiting for: ${esc(waitingOn.join(', '))}`}</small>
        </div>
      </section>`;

    document.querySelector('#leave-room').onclick = e => {
        e.currentTarget.disabled = true;
        room?.leave(true);
    };
    document.querySelector('#ready-btn').onclick = () => room.send('ready', { revision: state.revision, ready: !me?.ready });
    document.querySelector('#edit-pack').onclick = () => {
        const panel = document.querySelector('#equipment');
        panel.hidden = false;
        panel.innerHTML = '<div id="pack-editor"></div><button id="save-pack" class="primary">Apply equipment</button><button id="cancel-pack">Cancel</button>';
        const prep = new InventoryPrep(panel.querySelector('#pack-editor'), state.desc.squad);
        if (state.desc.inventories) { prep.packs = structuredClone(state.desc.inventories); prep.render(); }
        if (state.desc.primaries) prep.setPrimaries(state.desc.primaries);
        if (state.desc.kits) prep.setKits(state.desc.kits);
        panel.querySelector('#save-pack').onclick = () => { room.send('configure', { desc: { ...state.desc, inventories: prep.inventories(), primaries: prep.primaries(), kits: prep.kits() } }); panel.hidden = true; };
        panel.querySelector('#cancel-pack').onclick = () => { panel.hidden = true; };
    };
    document.querySelector('#config').onclick = () => room.send('configure', {
        desc: {
            ...state.desc,
            scenario: OPERATION_ID,
            operation: { ...(state.desc.operation || {}), plot: document.querySelector('#map').value },
            seed: Number(document.querySelector('#seed').value),
            asyncCoop: document.querySelector('#async-coop').checked,
            turnTimeLimit: Number(document.querySelector('#turn-limit').value)
        }
    });
    document.querySelectorAll('[data-soldier]').forEach(el => {
        el.onchange = () => room.send('draft', { index: Number(el.dataset.soldier), owner: el.value });
    });
    const launchBtn = document.querySelector('#launch');
    if (launchBtn) launchBtn.onclick = () => room.send('launch');
}

document.querySelector('#host').onclick = () => connect(true);
document.querySelector('#join').onclick = () => connect(false);
document.querySelector('#refresh-lobbies').onclick = refreshLobbies;
window.addEventListener('pagehide', () => {
    if (room) room.leave(true);
    else if (!SOLO_ONLY) notifyLobbyLeave(document.querySelector('#server')?.value || url, viewerId);
});

const q = new URLSearchParams(location.search);
if (q.has('host')) {
    if (draft?.url) document.querySelector('#server').value = draft.url;
    connect(true);
} else if (q.get('join')) {
    document.querySelector('#code').value = q.get('join');
    connect(false, q.get('join'));
} else if (!SOLO_ONLY) {
    startPolling();
}

if (SOLO_ONLY) {
    document.querySelector('#entry').hidden = true;
    status('Online co-op is unavailable on this site. Return to the battle menu for solo play.');
}
