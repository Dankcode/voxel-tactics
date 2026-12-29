import * as THREE from 'three';
import { THROWABLES } from '../../../shared/content/weapons.js';
import { ICONS } from './Icons.js';

const NS = 'http://www.w3.org/2000/svg';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const FOCUS = { shoot: '', overwatch: 'gun', melee: 'gun', throw: 'bag', gadget: 'bag', breach: 'waist', ability: 'waist', formation: 'waist' };
const RAD = Math.PI / 180, GAP = 3, THICK = 54, DEEP = 72;
export const HUBS = { bag: { at: 180, from: 'backpack' }, gun: { at: 0, from: 'gun' }, waist: { at: 90, from: 'waist' } };
const SPAN = { bag: 60, gun: 40, waist: 60 }, SIDE = { 'overwatch:': [-51, -20], 'reload:': [20, 51] }, TOP = 270, TOP_SPAN = 76;

export function groupOf(slot) {
    if (slot.key === 'grenades:') return 'none';
    if (slot.key.startsWith('weapon:')) return 'hub';
    if (SIDE[slot.key]) return 'side';
    if (slot.group === 'weapon') return 'bag';
    return slot.group === 'tactical' ? 'near' : 'waist';
}
export function rings(tall) { const r0 = Math.round(Math.max(108, Math.min(188, tall * 0.8 + 70)) / 4) * 4; return { r0, r1: r0 + THICK, r2: r0 + THICK + 5, r3: r0 + THICK + 5 + DEEP }; }
export function share(at, n, r) { const w = Math.max(23, Math.min(38, 78 / r / RAD)), all = Math.min(w * n, 200), one = all / Math.max(1, n); return Array.from({ length: n }, (_, i) => { const m = at - all / 2 + one * (i + 0.5), k = at === 0 ? m : 2 * at - m; return [k - one / 2, k + one / 2]; }); }
export function segment(c, r, R, a0, a1) {
    const g = GAP / 2, i0 = a0 * RAD + g / r, i1 = a1 * RAD - g / r, o0 = a0 * RAD + g / R, o1 = a1 * RAD - g / R, big = o1 - o0 > Math.PI ? 1 : 0, q = (l, a) => `${(c + Math.cos(a) * l).toFixed(1)} ${(c + Math.sin(a) * l).toFixed(1)}`;
    return `M${q(r, i0)}L${q(R, o0)}A${R} ${R} 0 ${big} 1 ${q(R, o1)}L${q(r, i1)}A${r} ${r} 0 ${big} 0 ${q(r, i0)}Z`;
}

export class RoundMenu {
    constructor(el, game, hud) {
        this.el = el; this.game = game; this.hud = hud; this.open = null; this.pinned = null; this.at = new Map();
        this.svg = el.querySelector('.round-lines'); this.slots = el.querySelector('.slots'); this.items = el.querySelector('.round-items');
        this.bag = el.querySelector('.round-bag'); this.more = el.querySelector('.round-more'); this.mode = el.querySelector('.mode-switch');
        this.lines = {};
        this.ring = document.createElementNS(NS, 'g'); this.circle = document.createElementNS(NS, 'circle'); this.circle.setAttribute('class', 'round-circle'); this.ring.append(this.circle); this.svg.append(this.ring); this.edges = new Map();
        for (const k of Object.keys(HUBS)) { const line = document.createElementNS(NS, 'path'), dot = document.createElementNS(NS, 'circle'); dot.setAttribute('r', 3.5); dot.setAttribute('class', 'round-dot'); line.setAttribute('class', 'round-link'); this.svg.append(line, dot); this.lines[k] = { line, dot }; }
        const kindAt = e => e.target?.closest?.('[data-ring]')?.dataset.ring;
        el.addEventListener('pointerover', e => { const k = kindAt(e); if (k) this.hold(k); });
        el.addEventListener('pointerout', e => { if (kindAt(e)) this.release(); });
        this.pointer = { x: -999, y: -999 }; addEventListener('pointermove', e => { this.pointer.x = e.clientX; this.pointer.y = e.clientY; }, { passive: true });
    }
    key(node) { return node.dataset.slotKey; }
    hold(kind) { clearTimeout(this.timer); this.open = kind; }
    release() { clearTimeout(this.timer); this.timer = setTimeout(() => { this.open = null; }, 420); }
    pin(kind) { this.pinned = this.pinned === kind ? null : kind; return !!this.pinned; }
    close() { this.pinned = null; this.open = null; }

    render(u, canAct) {
        const b = this.game.battle, list = u ? Object.entries(u.items || {}).filter(([id, n]) => n > 0 && THROWABLES[id]) : [], mode = this.game.mode;
        const html = list.map(([id, n], i) => {
            const t = THROWABLES[id], ap = b.throwAp(u, t);
            return `<button class="round-kid${mode.itemId === id ? ' on' : ''}" data-ring="bag" data-act="item" data-arg="${id}" ${!canAct || u.ap < ap ? 'disabled' : ''} aria-label="${esc(t.name)}" title="${esc(t.text || t.name)}"><span class="slot-icon">${ICONS.grenade}</span><span class="slot-label">${esc(t.name)}</span><span class="cost">×${n} · ${ap} AP</span></button>`;
        }).join('');
        if (this.items._html !== html) { this.items._html = html; this.items.innerHTML = html; }
        this.bag.classList.toggle('on', !!this.hud.equipment?.open);
        this.slots.querySelectorAll('.slot').forEach((n, i) => { const s = this.hud.slots[i]; if (!s) return; const g = groupOf(s); n.dataset.place = g; n.dataset.ring = g === 'bag' || g === 'waist' ? g : ''; });
        this.at.clear(); this.stale = true;
    }
    anchors(view) {
        const m = view.model, base = view.pos.clone(), v = new THREE.Vector3(), out = {}, yaw = m?.root?.rotation?.y ?? 0, back = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
        const node = (o, up) => { if (o?.getWorldPosition) return o.getWorldPosition(v).clone(); return base.clone().add(new THREE.Vector3(0, up, 0)); };
        const pr = p => this.game.scene.project(p);
        out.feet = pr(base); out.head = pr(base.clone().add(new THREE.Vector3(0, 1.75, 0)));
        out.backpack = pr(node(m?.torsoGroup, 1.2).addScaledVector(back, 0.24).add(new THREE.Vector3(0, m?.torsoGroup ? 0.2 : 0, 0)));
        out.gun = pr(node(m?.weaponMount || m?.weaponGroup, 1.15)); out.waist = pr(node(m?.pelvis, 0.92)); return out;
    }
    shape(node, r, R, a0, a1, half) {
        const key = `${r},${R},${a0.toFixed(1)},${a1.toFixed(1)},${half}`; if (node._cut === key) return; node._cut = key;
        const d = segment(half, r, R, a0, a1), m = (a0 + a1) / 2 * RAD, k = (r + R) / 2; node.style.width = node.style.height = `${half * 2}px`; node.style.clipPath = node.style.webkitClipPath = `path("${d}")`;
        node.segment = { x: Math.cos(m) * k, y: Math.sin(m) * k };
        node.style.setProperty('--fx', `${(half + Math.cos(m) * k).toFixed(1)}px`); node.style.setProperty('--fy', `${(half + Math.sin(m) * k).toFixed(1)}px`);
        let e = this.edges.get(node); if (!e) { e = document.createElementNS(NS, 'path'); e.setAttribute('class', 'round-edge'); this.ring.append(e); this.edges.set(node, e); } e.setAttribute('d', segment(0, r, R, a0, a1));
    }
    put(node, x, y, half, shown) {
        const last = this.at.get(node); if (last && last.x === x && last.y === y && last.shown === shown && last.half === half) return;
        this.at.set(node, { x, y, half, shown }); node.style.transform = `translate(${x - half}px,${y - half}px)${shown ? '' : ' scale(.86)'}`; node.classList.toggle('away', !shown);
        const e = this.edges.get(node); if (e) e.style.opacity = shown ? (node.disabled ? 0.35 : 1) : 0;
    }
    update() {
        const g = this.game, u = g.selectedUnit?.(), v = u && g.views.get(u.id), mode = g.mode?.kind || 'move', tut = this.el.querySelector('.tut-highlight');
        const ok = !!v && u.side === 'player' && !u.dead && g.canAct?.() && !g.opening && mode !== 'shoot' && !g.cameraDirector?.active && !this.hud.equipment?.open;
        if (ok !== this.shown) { this.shown = ok; this.el.classList.toggle('asleep', !ok); if (!ok) this.at.clear(); }
        if (!ok) return;
        const W = innerWidth, H = innerHeight, p = this.anchors(v), tall = Math.abs(p.head.y - p.feet.y), q = rings(tall), half = q.r3 + 2, my = (p.feet.y + p.head.y) / 2, fit = (a, lo, hi) => Math.round((lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, a))) * 2) / 2;
        const cx = fit(p.feet.x, q.r3 + 8, W - q.r3 - 8), cy = fit(my, q.r1 + 8, H - q.r3 - 8), off = Math.hypot(cx - p.feet.x, cy - my) > q.r3;
        const only = FOCUS[mode], busy = mode !== 'move', open = !busy && (tut?.dataset.ring || this.pinned || this.open);
        const slots = [...this.slots.children], hub = slots.find(n => n.dataset.place === 'hub'), by = k => slots.filter(n => n.dataset.place === k), kids = { gun: [], waist: by('waist'), bag: [...by('bag'), ...this.items.children] };
        const nodes = { bag: this.bag, gun: hub, waist: this.more }, move = `translate(${cx} ${cy})`; if (this.moved !== move) { this.moved = move; this.ring.setAttribute('transform', move); }
        if (this.radius !== q.r0) { this.radius = q.r0; this.circle.setAttribute('r', q.r0 - 5); }
        for (const [k, h] of Object.entries(HUBS)) {
            const n = nodes[k], show = !!n && (!busy || only === k && (k !== 'gun' || n.classList.contains('on') || mode === 'overwatch')), a = p[h.from], list = kids[k], cut = share(h.at, list.length, (q.r2 + q.r3) / 2);
            if (n) { this.shape(n, q.r0, q.r1, h.at - SPAN[k] / 2, h.at + SPAN[k] / 2, half); this.put(n, cx, cy, half, show); n.classList.toggle('opened', open === k); }
            list.forEach((c, i) => { this.shape(c, q.r2, q.r3, cut[i][0], cut[i][1], half); this.put(c, cx, cy, half, show && (open === k || busy && c.classList.contains('on'))); });
            const { line, dot } = this.lines[k], on = show && !off && a.visible, ex = cx + Math.cos(h.at * RAD) * (q.r0 - 5), ey = cy + Math.sin(h.at * RAD) * (q.r0 - 5);
            if (on) { line.setAttribute('d', `M${a.x.toFixed(1)} ${a.y.toFixed(1)}L${ex.toFixed(1)} ${ey.toFixed(1)}`); dot.setAttribute('cx', a.x.toFixed(1)); dot.setAttribute('cy', a.y.toFixed(1)); }
            line.style.opacity = dot.style.opacity = on ? 1 : 0;
        }
        for (const c of by('side')) { const s = SIDE[this.key(c)] || SIDE['reload:']; this.shape(c, q.r0, q.r1, s[0], s[1], half); this.put(c, cx, cy, half, !busy || c.classList.contains('on')); }
        const near = by('near'), live = near.filter(c => !busy && (!c.disabled || c === tut)), one = Math.min(60, TOP_SPAN / Math.max(1, live.length));
        near.forEach(c => { const i = live.indexOf(c); if (i >= 0) { const m = TOP + (i - (live.length - 1) / 2) * one; this.shape(c, q.r0, q.r1, m - one / 2, m + one / 2, half); } this.put(c, cx, cy, half, i >= 0); });
        for (const c of by('none')) this.put(c, cx, cy, half, false);
        if (this.stale) { this.stale = false; for (const [n, e] of this.edges) if (!n.isConnected) { e.remove(); this.edges.delete(n); } }
        const calm = !open && !busy && !tut && Math.hypot(this.pointer.x - cx, this.pointer.y - cy) > q.r3 + 60; if (calm !== this.calm) { this.calm = calm; this.el.classList.toggle('calm', calm); }
    }
}
