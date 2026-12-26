import { MAP_LIST } from '../ui/MapShelf.js';
import { LocalSession } from '../net/LocalSession.js';
import { sanitizeDesc } from '../../../shared/session/Scenarios.js';

export const BUDGET = Object.freeze({ calls: 260, triangles: 2.2e6, programs: 110, script: 8, frame: 16.6 });
const frame = () => new Promise(r => requestAnimationFrame(r));

export async function measure(game, rounds = 24) {
    const scene = game.scene, renderer = scene.renderer, info = renderer.info, gl = renderer.getContext(), pixel = new Uint8Array(4), rig = scene.rig, was = game.running, sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    game.opening?.finish(); for (let i = 0; i < 6; i++) await frame(); game.pause(); const auto = info.autoReset, yaw = rig.yaw, out = { calls: 0, triangles: 0, script: 0, frame: 0, worst: 0 }; info.autoReset = false;
    try {
        for (let i = 0; i < rounds; i++) {
            rig.yaw = rig.yawTarget = yaw + i / rounds * Math.PI * 2; info.reset(); const from = performance.now(); game.pace.shadowAt = -Infinity; game.frame(from); const mid = performance.now(); sync(); const end = performance.now();
            if (i < 4) continue; const n = rounds - 4; out.calls = Math.max(out.calls, info.render.calls); out.triangles = Math.max(out.triangles, info.render.triangles); out.script += (mid - from) / n; out.frame += (end - from) / n; out.worst = Math.max(out.worst, end - from); if (i % 6 === 0) await frame();
        }
    } finally { info.autoReset = auto; rig.yaw = rig.yawTarget = yaw; if (was) game.resume(); }
    const round = v => Math.round(v * 10) / 10; return { ...out, script: round(out.script), frame: round(out.frame), worst: round(out.worst), programs: info.programs.length, geometries: info.memory.geometries, textures: info.memory.textures, over: Object.keys(BUDGET).filter(k => (k === 'programs' ? info.programs.length : out[k]) > BUDGET[k]) };
}

export async function speedCheck(game, { ids = null, seed = 1, start }) {
    const list = MAP_LIST.filter(m => !ids || ids.includes(m.id)), rows = [], panel = document.createElement('div'); panel.id = 'speed-check';
    panel.style.cssText = 'position:fixed;inset:12px auto 12px 12px;width:min(560px,92vw);overflow:auto;z-index:99;background:#0c1118e8;color:#dfe7ee;font:13px/1.5 ui-monospace,monospace;padding:14px;border-radius:8px'; document.body.append(panel);
    const draw = now => { const bad = rows.filter(r => r.over?.length || r.error); panel.innerHTML = `<b>Speed check</b> ${rows.length} of ${list.length}${now ? ` · ${now}` : ' · done'}<br>${bad.length ? `<b style="color:#ff9c7a">${bad.length} over budget</b>` : 'All within budget so far'} · budget ${BUDGET.calls} draw calls, ${BUDGET.triangles / 1e6} M triangles, ${BUDGET.frame} ms a frame<table style="width:100%;text-align:right"><tr><th style="text-align:left">Map</th><th>Calls</th><th>Tris</th><th>Script</th><th>Frame</th><th>Load</th></tr>${rows.slice().reverse().map(r => (r.error ? `<tr><td style="text-align:left;color:#ff9c7a" colspan="6">${r.name}: ${r.error}</td></tr>` : `<tr style="${r.over.length ? 'color:#ff9c7a' : ''}"><td style="text-align:left">${r.name}</td><td>${r.calls}</td><td>${Math.round(r.triangles / 1000)}k</td><td>${r.script}</td><td>${r.frame}</td><td>${r.load}</td></tr>`)).join('')}</table>`; };
    for (const map of list) {
        draw(map.name); const from = performance.now();
        try { const session = await LocalSession.create(sanitizeDesc({ ...map.desc, seed, squad: 'standard' })), made = performance.now(); await start(session); const load = Math.round(performance.now() - from); rows.push({ id: map.id, name: map.name, made: Math.round(made - from), load, ...await measure(game) }); } catch (error) { rows.push({ id: map.id, name: map.name, error: String(error?.message || error) }); }
        window.__speed = { done: false, rows };
    }
    draw(''); window.__speed = { done: true, rows }; return rows;
}
