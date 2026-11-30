// Restrictive single-popup tutorial coach & 4-tab Tactical Field Manual overlay.
// During guided training steps, unrelated HUD controls, hotkeys, and canvas actions are locked out
// while the exact target button(s) glow with a highlight border.
import { TUTORIAL_STEPS, MANUAL_SECTIONS } from './TutorialData.js';
import { WEAPONS } from '../../../shared/content/weapons.js';
import { watchWeapon } from '../../../shared/battle/WatchSector.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const PAN_KEYS = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright']);
const STRIKE_ABILITIES = new Set(['killstreak_strike', 'carpet_bomb', 'orbital_laser']);

function canFulfill(ensure, u, battle) {
    if (!u || u.dead) return false;
    if (ensure === 'recon') return (u.ap ?? 0) >= 1 && (u.will ?? 0) >= 1;
    if (ensure === 'ap1') return (u.ap ?? 0) >= 1;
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

export class TutorialCoach {
    constructor(coachEl = null, manualEl = null, game = null, hudRoot = null) {
        this.coachEl = coachEl;
        this.manualEl = manualEl;
        this.game = game;
        this.hudRoot = hudRoot;
        this.active = false;
        this.freePlay = false;
        this.stepIndex = 0;
        this.manualOpen = false;
        this.manualTab = MANUAL_SECTIONS[0].id;
        this.render();
    }

    activate(game = this.game, hudRoot = this.hudRoot || game?.hud?.root) {
        this.game = game;
        if (hudRoot) this.hudRoot = hudRoot;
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

    prepareStep() {
        const g = this.game;
        const step = this.currentStep();
        if (!this.isRestricted() || !step?.ensure || !g?.battle) return;
        const cur = g.selectedUnit?.();
        if (canFulfill(step.ensure, cur, g.battle)) return;
        const units = g.battle.unitsOf?.('player') || [];
        const match = units.find(u => canFulfill(step.ensure, u, g.battle));
        if (match && g.select) g.select(match.id, { snap: true });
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
        this.render();
        this.applyRestrictions();
    }

    focusLessonArea() {
        const step = this.currentStep();
        if (step?.focusCell && this.game?.focusLocation) {
            this.game.focusLocation(step.focusCell, { ping: true });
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
                done = action === 'openSites' || action === 'focusLog' || action === 'focusBuilding';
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
        // Re-render/re-apply dynamic highlights inside multi-click steps (Mark, Shoot, Gear, Formation, Inventory)
        if (['mode', 'openFormation', 'openGear', 'closePanel', 'mark'].includes(action)) {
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
                done = intent.type === 'move';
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

    applyRestrictions() {
        const root = this.hudRoot || this.game?.hud?.root;
        if (!root?.classList) return;
        const restricted = this.isRestricted();
        root.classList.toggle('tutorial-locked', restricted);
        if (!root.querySelectorAll) return;

        for (const el of root.querySelectorAll('.tut-highlight, .tut-allowed, .tut-locked')) {
            el.classList.remove('tut-highlight', 'tut-allowed', 'tut-locked');
        }
        if (!restricted) return;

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
                            <button type="button" data-act="tutFocus" title="Frame practice zone">Focus</button>
                            <button type="button" data-act="tutManual" title="Open full Field Manual">Guide</button>
                            <button type="button" data-act="tutSkip" title="Skip to next training step">Skip ▸</button>
                            <button type="button" data-act="tutFreePlay" title="Unlock all controls immediately">Free Play</button>
                        </div>
                    </div>
                    <div class="tut-bar"><i style="width:${pct}%"></i></div>
                    <div class="tut-popup-body">
                        <h3 class="tut-title">${esc(s.title)}</h3>
                        <p class="tut-summary">${esc(s.summary)}</p>
                        <div class="tut-do"><b>DO THIS:</b> ${esc(s.action)}</div>
                    </div>`;
            } else if (this.active && this.freePlay) {
                this.coachEl.innerHTML = `
                    <div class="tut-popup-head">
                        <span class="tut-badge">TRAINING COMPLETE · FREE PLAY UNLOCKED</span>
                        <div class="tut-head-tools">
                            <button type="button" data-act="tutManual">Guide</button>
                            <button type="button" data-act="tutDismiss">Start Free Play ✕</button>
                        </div>
                    </div>
                    <div class="tut-bar"><i style="width:100%"></i></div>
                    <div class="tut-popup-body">
                        <h3 class="tut-title">All Tactical Controls Unlocked</h3>
                        <p class="tut-summary">Use Recon Scan, Observations (~est / last seen), Markers (!), Free-Aim (A/D), Grenades, Breaches, Overwatch, and Airstrike (R) to clear the remaining hostiles.</p>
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
                                <span class="tut-badge">TACTICAL FIELD MANUAL · ALL TECHNIQUES &amp; SKILLS</span>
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
