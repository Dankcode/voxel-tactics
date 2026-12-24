import { buildMission } from '../../../shared/session/Scenarios.js';

export function drawBuiltPreview(canvas, desc) {
    const m = buildMission(desc), s = m.store, k = 6, base = s.build.base;
    canvas.width = s.width * k; canvas.height = s.depth * k; canvas.style.height = '';
    const g = canvas.getContext('2d');
    for (let y = 0; y < s.depth; y++) for (let x = 0; x < s.width; x++) {
        const at = s.surfaces(x, y), top = at.at(-1), roof = m.buildings.find(b => x >= b.x0 && x < b.x0 + b.w && y >= b.y0 && y < b.y0 + b.d) && top && s.parts[top.part].building, h = top ? top.z + 1 - base : 0;
        const l = !top ? 22 : roof ? 58 + Math.min(24, h * 2.6) : h < 0.06 ? 24 : 32 + Math.min(20, h * 6.5);
        g.fillStyle = `hsl(${roof ? 34 : 190}, ${roof ? 14 : 12}%, ${l}%)`; g.fillRect(x * k, y * k, k, k);
    }
    g.fillStyle = '#46c8ff'; for (const p of m.spawns.player) { g.beginPath(); g.arc((p.x + 0.5) * k, (p.y + 0.5) * k, k * 0.55, 0, 7); g.fill(); }
    return m;
}
