import * as THREE from 'three';
import { TUTORIAL_STEPS, MANUAL_SECTIONS } from './TutorialData.js';
import { WEAPONS } from '../../../shared/content/weapons.js';
import { watchWeapon } from '../../../shared/battle/WatchSector.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const PAN_KEYS = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright']);
const STRIKE_ABILITIES = new Set(['killstreak_strike', 'carpet_bomb', 'orbital_laser']);
const ARROW_SVG = '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 3v12M5 10l5 5 5-5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function canFulfill(ensure, u, battle) {
    if (!u || u.dead) return false;
    if (ensure === 'assault_move' || ensure === 'grenadier_move') return (u.ap ?? 0) >= 2;
    if (ensure === 'breacher_move') return (u.ap ?? 0) >= 3 && (u.items?.breach_charge ?? 0) > 0;
    if (ensure === 'breach') return (u.ap ?? 0) >= 1 && (battle?.breachPoints?.(u)?.length ?? 0) > 0;
    if (ensure === 'recon') return (u.ap ?? 0) >= 1 && (u.will ?? 0) >= 1;
    if (ensure === 'ap1') return (u.ap ?? 0) >= 1;
    if (ensure === 'earth_cover') return (u.abilities || []).includes('earth_cover') && (u.ap ?? 0) >= 1 && (u.will ?? 0) >= 2;
    if (ensure === 'shoot') {
        const w = WEAPONS[u.weapon];
        const cost = battle?.shotAp ? battle.shotAp(u, w) : (w?.ap ?? 2);
        return !!w && (u.ap ?? 0) >= cost && (!w.ammo || (u.ammo?.[w.id] ?? 0) >= 1);
    }
    if (ensure === 'throw') {
        return (u.ap ?? 0) >= 2 && Object.entries(u.items || {}).some(([, n]) => n > 0);
    }
    if (ensure === 'overwatch') {
        const ow = WEAPONS[watchWeapon(u)];
        return !!ow && (u.ap ?? 0) >= (ow.ap ?? 2) && (u.ammo?.[ow.id] ?? 0) >= (ow.perShot || 1);
    }
    return true;
}

function pickUnitForStep(ensure, units, cur, battle) {
    if (!units?.length) return cur;
    if (ensure === 'assault_move') {
        const van = units.find(u => u.type === 'vanguard' && (u.ap ?? 0) >= 2);
        if (van) return van;
    }
    if (ensure === 'grenadier_move') {
        const g = units.find(u => u.type === 'grenadier' && (u.ap ?? 0) >= 3 && Object.values(u.items || {}).some(n => n > 0));
        if (g) return g;
        const carry = units.find(u => (u.ap ?? 0) >= 3 && Object.values(u.items || {}).some(n => n > 0));
        if (carry) return carry;
    }
    if (ensure === 'throw') {
        const g = units.find(u => u.type === 'grenadier' && canFulfill('throw', u, battle));
        if (g) return g;
    }
    if (ensure === 'breacher_move') {
        const w = units.find(u => u.type === 'warden' && canFulfill('breacher_move', u, battle));
        if (w) return w;
    }
    if (ensure === 'breach') {
        const w = units.find(u => canFulfill('breach', u, battle));
        if (w) return w;
    }
    if (ensure === 'earth_cover') {
        const van = units.find(u => u.type === 'vanguard' && canFulfill('earth_cover', u, battle));
        if (van) return van;
    }
    if (ensure === 'recon') {
        const mk = units.find(u => u.type === 'marksman' && canFulfill('recon', u, battle));
        if (mk) return mk;
    }
    if (canFulfill(ensure, cur, battle)) return cur;
    return units.find(u => canFulfill(ensure, u, battle)) || cur;
}

export class TutorialCoach {
    constructor(coachEl = null, manualEl = null, game = null, hudRoot = null) {
        this.coachEl = coachEl;
        this.manualEl = manualEl;
        this.game = game;
        this.hudRoot = hudRoot;
        this.arrowEl = hudRoot?.querySelector?.('.tut-arrow') || null;
        this.worldPinEl = hudRoot?.querySelector?.('.tut-world-pin') || null;
        this.active = false;
        this.freePlay = false;
        this.stepIndex = 0;
        this.manualOpen = false;
        this.manualTab = MANUAL_SECTIONS[0].id;
        this.activeSpot = null;
        this.render();
    }

    activate(game = this.game, hudRoot = this.hudRoot || game?.hud?.root) {
        this.game = game;
        if (hudRoot) {
            this.hudRoot = hudRoot;
            this.arrowEl ||= hudRoot.querySelector?.('.tut-arrow') || null;
            this.worldPinEl ||= hudRoot.querySelector?.('.tut-world-pin') || null;
        }
        this.active = true;
        this.freePlay = false;
        this.stepIndex = 0;
        this.manualOpen = false;
        this.prepareStep();
        this.render();
        this.applyRestrictions();
        this.coachEl?.classList?.remove?.('hidden');
    }

    deactivate() {
        this.active = false;
        this.freePlay = false;
        this.manualOpen = false;
        this.activeSpot = null;
        this.game?.overlays?.clearTutorialSpot?.();
        this.hidePointers();
        this.coachEl?.classList?.add?.('hidden');
        this.manualEl?.classList?.add?.('hidden');
        this.applyRestrictions();
        this.render();
    }

    isRestricted() {
        return !!(this.active && !this.freePlay);
    }

    currentStep() {
        if (!this.active) return null;
        return TUTORIAL_STEPS[Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, this.stepIndex))] || null;
    }

    resolveMoveSpot(spotDef) {
        const g = this.game, b = g?.battle, u = g?.selectedUnit?.();
        if (!b?.reach || !u || !spotDef) return spotDef ? { ...spotDef } : null;
        const srch = b.reach(u);
        const maxAp = spotDef.maxAp ?? 2;
        let best = null, bestScore = Infinity;
        for (const [k, cost] of srch.costs || []) {
            const n = srch.nodes?.get?.(k);
            if (!n || (n.x === u.x && n.y === u.y && n.z === u.z)) continue;
            if (b.occupant?.(n.x, n.y, n.z)) continue;
            const ap = b.apForCost(u, cost);
            if (ap < 1 || ap > maxAp) continue;
            const d = Math.hypot(n.x - spotDef.x, n.y - spotDef.y) + Math.abs((n.z ?? 1) - (spotDef.z ?? 1)) * 3;
            if (d < bestScore) { bestScore = d; best = { x: n.x, y: n.y, z: n.z, label: spotDef.label, kind: 'move' }; }
        }
        return best || { ...spotDef };
    }

    syncSpot({ frame = false } = {}) {
        const g = this.game;
        const step = this.currentStep();
        if (!this.isRestricted() || !step?.spot) {
            this.activeSpot = null;
            g?.overlays?.clearTutorialSpot?.();
            this.hideWorldPin();
            return;
        }
        const s = step.spot;
        const modeKind = g?.mode?.kind;
        const showNow = s.kind === 'move'
            || (s.kind === 'mark' && modeKind === 'mark')
            || (s.kind === 'throw' && ['throw', 'gadget', 'breach'].includes(modeKind))
            || (s.kind === 'ability' && modeKind === 'ability')
            || (s.kind === 'overwatch' && modeKind === 'overwatch');
        if (!showNow) {
            this.activeSpot = null;
            g?.overlays?.clearTutorialSpot?.();
            this.hideWorldPin();
            return;
        }
        this.activeSpot = s.kind === 'move' ? this.resolveMoveSpot(s) : { ...s };
        g?.overlays?.showTutorialSpot?.(this.activeSpot);
        if (frame && this.activeSpot && g?.focusLocation) {
            g.focusLocation({ ...this.activeSpot, estimated: false, phrase: step.focusCell?.phrase || s.label }, { ping: false });
        }
    }

    prepareStep() {
        const g = this.game;
        const step = this.currentStep();
        if (!this.isRestricted() || !step) return;
        if (step.ensure && g?.battle) {
            const cur = g.selectedUnit?.();
            const units = g.battle.unitsOf?.('player') || [];
            const match = pickUnitForStep(step.ensure, units, cur, g.battle);
            if (match && match !== cur && g.select) g.select(match.id, { snap: true });
        }
        this.syncSpot({ frame: !!step.spot && step.spot.kind === 'move' });
    }

    advance() {
        if (!this.isRestricted()) return this.stepIndex;
        if (this.stepIndex >= TUTORIAL_STEPS.length - 1) {
            this.enterFreePlay();
            return TUTORIAL_STEPS.length;
        }
        this.stepIndex++;
        this.prepareStep();
        this.render();
        this.applyRestrictions();
        return this.stepIndex;
    }

    skip() {
        if (!this.isRestricted()) return this.stepIndex;
        return this.advance();
    }

    enterFreePlay() {
        this.freePlay = true;
        this.stepIndex = TUTORIAL_STEPS.length;
        this.activeSpot = null;
        this.game?.overlays?.clearTutorialSpot?.();
        this.hidePointers();
        this.render();
        this.applyRestrictions();
    }

    focusLessonArea() {
        const step = this.currentStep();
        const target = this.activeSpot || step?.focusCell;
        if (target && this.game?.focusLocation) {
            this.game.focusLocation({ estimated: true, ...target }, { ping: true });
        }
    }

    openManual(tab = this.manualTab) {
        if (MANUAL_SECTIONS.some(s => s.id === tab)) this.manualTab = tab;
        this.manualOpen = true;
        this.render();
    }

    setManualTab(tab) {
        if (!MANUAL_SECTIONS.some(s => s.id === tab)) return;
        this.manualTab = tab;
        this.render();
    }

    closeManual() {
        this.manualOpen = false;
        this.render();
    }

    allowsHudAction(act, arg = null, slot = null) {
        if (!this.isRestricted()) return true;
        if (!act) return false;
        if (act.startsWith('tut') || act === 'menu') return true;
        const step = this.currentStep();
        if (!step) return true;
        if (act === 'slot') {
            const key = slot?.key;
            if (!key) return false;
            return (step.allowSlotKeys || []).some(k => (k === 'weapon:' ? key.startsWith('weapon:') : key === k));
        }
        return !!(step.allowActs && step.allowActs.includes(act));
    }

    allowsCanvas(modeKind) {
        if (!this.isRestricted()) return true;
        const step = this.currentStep();
        return !!(step?.allowCanvas && step.allowCanvas.includes(modeKind));
    }

    allowsMoveTarget(cell) {
        if (!this.isRestricted() || !cell) return true;
        const step = this.currentStep();
        if (step?.spot?.kind !== 'move' || !this.activeSpot) return true;
        return Math.max(Math.abs(cell.x - this.activeSpot.x), Math.abs(cell.y - this.activeSpot.y)) <= 1
            && Math.abs((cell.z ?? 1) - (this.activeSpot.z ?? 1)) <= 1;
    }

    allowsKey(key, modeKind = 'move') {
        if (!this.isRestricted()) return true;
        const k = String(key || '').toLowerCase();
        if (k === 'escape') return true;
        if (modeKind !== 'shoot' && PAN_KEYS.has(k)) return true;
        const step = this.currentStep();
        return !!(step?.allowKeys && step.allowKeys.includes(k));
    }

    onUiAction(action, detail = null) {
        if (!this.isRestricted()) return false;
        const step = this.currentStep();
        if (!step) return false;

        let done = false;
        switch (step.id) {
            case 'camera_floor':
                done = action === 'changeFloor' || action === 'chooseFloor' || action === 'rotateCamera';
                break;
            case 'observations_menu':
                done = action === 'focusLog' || action === 'focusBuilding';
                break;
            case 'enter_shoot':
                done = (action === 'mode' && detail?.kind === 'shoot') || action === 'enterShoot';
                break;
            case 'commander_strike':
                if (action === 'rotateStrike') {
                    const ready = (this.game?.battle?.round ?? 1) >= (this.game?.battle?.strikeReadyAt ?? 1);
                    if (!ready) done = true;
                }
                break;
            case 'inventory_menu':
                done = action === 'openInventory';
                break;
        }

        if (done) {
            this.advance();
            return true;
        }
        if (['mode', 'openFormation', 'openGear', 'closePanel', 'mark'].includes(action)) {
            this.syncSpot({ frame: action === 'mode' });
            this.render();
            this.applyRestrictions();
        }
        return false;
    }

    onIntent(intent, result = { ok: true }) {
        if (!this.isRestricted() || !intent || result?.ok === false) return false;
        const step = this.currentStep();
        if (!step) return false;

        let done = false;
        switch (step.id) {
            case 'move_cover':
            case 'move_for_grenade':
            case 'stack_door':
                done = intent.type === 'move';
                break;
            case 'breach_door':
                done = intent.type === 'breach';
                break;
            case 'raise_cover':
                done = intent.type === 'ability' && intent.abilityId === 'earth_cover';
                break;
            case 'recon_scan':
                done = intent.type === 'ability' && intent.abilityId === 'recon_scan';
                break;
            case 'map_marker':
                done = intent.type === 'mark';
                break;
            case 'free_aim_fire':
                done = intent.type === 'shoot';
                break;
            case 'gear_destruction':
                done = ['throw', 'gadget', 'breach', 'door'].includes(intent.type);
                break;
            case 'commander_strike':
                done = intent.type === 'ability' && STRIKE_ABILITIES.has(intent.abilityId);
                break;
            case 'overwatch_cone':
                done = intent.type === 'overwatch';
                break;
            case 'formation_menu':
                done = intent.type === 'formation_plan' || intent.type === 'formation_switch';
                break;
            case 'end_turn_finish':
                done = intent.type === 'endTurn';
                break;
        }

        if (done) {
            this.advance();
            return true;
        }
        return false;
    }

    onBattleEvents(events = []) {
        if (!this.isRestricted() || !Array.isArray(events)) return;
        const step = this.currentStep();
        if (step?.id === 'gear_destruction' && events.some(ev => ev?.t === 'voxels' && ev.cells?.length)) {
            this.advance();
        }
    }

    hideArrow() { this.arrowEl?.classList?.add?.('hidden'); }
    hideWorldPin() { this.worldPinEl?.classList?.add?.('hidden'); }
    hidePointers() { this.hideArrow(); this.hideWorldPin(); }

    positionButtonArrow() {
        const el = this.arrowEl;
        const root = this.hudRoot || this.game?.hud?.root;
        if (!el || !root?.querySelectorAll || !this.isRestricted()) { this.hideArrow(); return; }
        const step = this.currentStep();
        const target = [...root.querySelectorAll('.tut-highlight')].find(n => n.dataset?.act || n.tagName === 'BUTTON');
        if (!target) { this.hideArrow(); return; }
        el.innerHTML = `${ARROW_SVG}<span>${esc(step?.arrowLabel || 'CLICK')}</span>`;
        el.classList.remove('hidden', 'dir-down', 'dir-up', 'dir-left', 'dir-right');
        if (typeof target.getBoundingClientRect !== 'function' || typeof window === 'undefined') {
            el.classList.add('dir-down');
            return;
        }
        const box = target.getBoundingClientRect(), seg = target.segment, mid = seg && { x: box.left + box.width / 2 + seg.x, y: box.top + box.height / 2 + seg.y };
        const r = seg ? { left: mid.x - 28, right: mid.x + 28, top: mid.y - 32, bottom: mid.y + 32, width: 56, height: 64 } : box;
        if (!r || (r.width === 0 && r.height === 0)) { this.hideArrow(); return; }
        const vw = window.innerWidth || 1280, vh = window.innerHeight || 720;
        const cx = Math.max(66, Math.min(vw - 66, r.left + r.width / 2));
        const cy = Math.max(24, Math.min(vh - 24, r.top + r.height / 2));
        el.style.right = 'auto';
        el.style.bottom = 'auto';
        if (r.top > 76) {
            el.classList.add('dir-down');
            el.style.left = `${Math.round(cx)}px`;
            el.style.top = `${Math.round(r.top - 10)}px`;
        } else if (r.bottom < vh - 76) {
            el.classList.add('dir-up');
            el.style.left = `${Math.round(cx)}px`;
            el.style.top = `${Math.round(r.bottom + 10)}px`;
        } else if (r.left > 140) {
            el.classList.add('dir-right');
            el.style.left = `${Math.round(r.left - 10)}px`;
            el.style.top = `${Math.round(cy)}px`;
        } else {
            el.classList.add('dir-left');
            el.style.left = `${Math.round(r.right + 10)}px`;
            el.style.top = `${Math.round(cy)}px`;
        }
    }

    tick(time = 0) {
        const g = this.game;
        g?.overlays?.updateTutorialSpot?.(time);
        if (!this.isRestricted()) { this.hidePointers(); return; }
        this.positionButtonArrow();
        const pin = this.worldPinEl;
        if (!pin) return;
        const spot = this.activeSpot;
        if (!spot || !g?.scene?.project) { this.hideWorldPin(); return; }
        const p = g.scene.project(new THREE.Vector3(spot.x + 0.5, (spot.z ?? 1) + 2.4, spot.y + 0.5));
        if (!p || !p.visible || !Number.isFinite(p.x) || !Number.isFinite(p.y)) { this.hideWorldPin(); return; }
        const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
        const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
        const px = Math.max(76, Math.min(vw - 76, p.x));
        const py = Math.max(54, Math.min(vh - 96, p.y));
        const label = esc(spot.label || 'TARGET');
        if (pin._label !== label) {
            pin._label = label;
            pin.innerHTML = `<span>${label}</span><b>▼</b>`;
        }
        pin.classList.remove('hidden');
        pin.style.left = `${Math.round(px)}px`;
        pin.style.top = `${Math.round(py)}px`;
    }

    applyRestrictions() {
        const root = this.hudRoot || this.game?.hud?.root;
        if (!root?.classList) return;
        const restricted = this.isRestricted();
        root.classList.toggle('tutorial-locked', restricted);
        if (!root.querySelectorAll) return;

        for (const el of root.querySelectorAll('.tut-highlight, .tut-allowed, .tut-locked')) {
            el.classList.remove('tut-highlight', 'tut-allowed', 'tut-locked');
        }
        if (!restricted) { this.hidePointers(); return; }

        const step = this.currentStep();
        if (!step) return;

        const hlList = (typeof step.highlight === 'function' ? step.highlight(this.game, this.game?.hud) : step.highlight) || [];
        const highlighted = new Set();
        for (const sel of hlList) {
            try {
                for (const node of root.querySelectorAll(sel)) highlighted.add(node);
            } catch {}
        }
        for (const node of highlighted) {
            if (!node.closest?.('.tutorial-coach') && !node.closest?.('.tutorial-manual')) {
                node.classList.add('tut-highlight', 'tut-allowed');
            }
        }

        const eq = root.querySelector?.('.equipment-overlay');
        if (eq && !step.allowEquipment) eq.classList.add('tut-locked');

        for (const btn of root.querySelectorAll('button')) {
            if (btn.closest?.('.tutorial-coach') || btn.closest?.('.tutorial-manual')) continue;
            if (step.allowEquipment && btn.closest?.('.equipment-overlay')) {
                if (highlighted.has(btn)) btn.classList.add('tut-highlight', 'tut-allowed');
                continue;
            }
            const act = btn.dataset?.act;
            const slotKey = btn.dataset?.slotKey || btn.getAttribute?.('data-slot-key') || null;
            const slot = slotKey ? { key: slotKey } : null;
            const ok = highlighted.has(btn) || (act ? this.allowsHudAction(act, btn.dataset?.arg, slot) : false);
            if (ok) btn.classList.add('tut-allowed');
            else btn.classList.add('tut-locked');
        }
        this.positionButtonArrow();
    }

    render() {
        if (this.coachEl) {
            this.coachEl.classList.toggle('hidden', !this.active);
            if (this.active && !this.freePlay) {
                const s = this.currentStep();
                const pct = Math.round(((this.stepIndex + 1) / TUTORIAL_STEPS.length) * 100);
                this.coachEl.innerHTML = `
                    <div class="tut-popup-head">
                        <span class="tut-badge">FIELD TRAINING · STEP ${s.num} / ${TUTORIAL_STEPS.length}</span>
                        <div class="tut-head-tools">
                            <button type="button" data-act="tutFocus" title="Frame target zone">Focus</button>
                            <button type="button" data-act="tutManual" title="Open full Field Manual">Guide</button>
                            <button type="button" data-act="tutSkip" title="Skip to next training step">Skip ▸</button>
                            <button type="button" data-act="tutFreePlay" title="Unlock all controls immediately">Free Play</button>
                        </div>
                    </div>
                    <div class="tut-bar"><i style="width:${pct}%"></i></div>
                    <div class="tut-popup-body">
                        <h3 class="tut-title">${esc(s.title)}</h3>
                        <p class="tut-summary">${esc(s.summary)}</p>
                        <div class="tut-do"><b>DO this:</b> ${esc(s.action)}</div>
                    </div>`;
            } else if (this.active && this.freePlay) {
                this.coachEl.innerHTML = `
                    <div class="tut-popup-head">
                        <span class="tut-badge">Training complete · free play unlocked</span>
                        <div class="tut-head-tools">
                            <button type="button" data-act="tutManual">Guide</button>
                            <button type="button" data-act="tutDismiss">Start Free Play ✕</button>
                        </div>
                    </div>
                    <div class="tut-bar"><i style="width:100%"></i></div>
                    <div class="tut-popup-body">
                        <h3 class="tut-title">All Tactical Controls Unlocked</h3>
                        <p class="tut-summary">Clear the shoot house and take the tower. Use Recon Scan, Observations (~est / last seen), Markers (!), Free-Aim (A/D), Grenades, Breaches, Overwatch, and Airstrike (R) to clear remaining hostiles.</p>
                    </div>`;
            } else {
                this.coachEl.innerHTML = '';
            }
        }

        if (this.manualEl) {
            this.manualEl.classList.toggle('hidden', !this.manualOpen);
            if (this.manualOpen) {
                const sec = MANUAL_SECTIONS.find(s => s.id === this.manualTab) || MANUAL_SECTIONS[0];
                this.manualEl.innerHTML = `
                    <div class="manual-card">
                        <div class="manual-head">
                            <div>
                                <span class="tut-badge">Tactical field manual · all techniques &amp; skills</span>
                                <h3>${esc(sec.headline)}</h3>
                            </div>
                            <button type="button" class="manual-close" data-act="tutCloseManual" aria-label="Close manual">✕</button>
                        </div>
                        <div class="manual-tabs" role="tablist">
                            ${MANUAL_SECTIONS.map(s => `<button type="button" role="tab" class="${s.id === sec.id ? 'on' : ''}" data-act="tutManualTab" data-arg="${esc(s.id)}">${esc(s.label)}</button>`).join('')}
                        </div>
                        <p class="manual-intro">${esc(sec.intro)}</p>
                        <div class="manual-grid">
                            ${sec.cards.map(c => `
                                <article class="manual-item">
                                    <div class="manual-item-head">
                                        <b>${esc(c.title)}</b>
                                        <span class="manual-keys">${(c.keys || []).map(k => `<kbd>${esc(k)}</kbd>`).join('')}</span>
                                    </div>
                                    <p>${esc(c.body)}</p>
                                </article>`).join('')}
                        </div>
                    </div>`;
            } else {
                this.manualEl.innerHTML = '';
            }
        }
    }
}
