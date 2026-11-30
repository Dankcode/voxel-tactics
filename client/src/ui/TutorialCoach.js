// Interactive HUD tutorial coach & tabbed Tactical Field Manual overlay.
// Teaches every game mechanic—with strong emphasis on recon & deducing hidden enemy positions—without
// pulling control away from the player or leaking exact concealed enemy tiles.
import { TUTORIAL_LESSONS, MANUAL_SECTIONS } from './TutorialData.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class TutorialCoach {
    constructor(coachEl = null, manualEl = null, game = null) {
        this.coachEl = coachEl;
        this.manualEl = manualEl;
        this.game = game;
        this.active = false;
        this.lessonIndex = 0;
        this.completed = new Set();
        this.collapsed = false;
        this.manualOpen = false;
        this.manualTab = MANUAL_SECTIONS[0].id;
        this.render();
    }

    activate(game = this.game) {
        this.game = game;
        this.active = true;
        this.lessonIndex = 0;
        this.completed.clear();
        this.collapsed = false;
        this.manualOpen = false;
        this.render();
        this.coachEl?.classList?.remove?.('hidden');
    }

    deactivate() {
        this.active = false;
        this.manualOpen = false;
        this.coachEl?.classList?.add?.('hidden');
        this.manualEl?.classList?.add?.('hidden');
        this.render();
    }

    currentLesson() {
        return TUTORIAL_LESSONS[Math.max(0, Math.min(TUTORIAL_LESSONS.length - 1, this.lessonIndex))];
    }

    lessonDone(lesson) {
        return lesson.tasks.every(t => this.completed.has(t.id));
    }

    totalProgress() {
        let done = 0, total = 0;
        for (const l of TUTORIAL_LESSONS) {
            for (const t of l.tasks) {
                total++;
                if (this.completed.has(t.id)) done++;
            }
        }
        return { done, total };
    }

    markTask(id) {
        if (!id || this.completed.has(id)) return false;
        this.completed.add(id);
        this.render();
        return true;
    }

    goTo(index) {
        const idx = Math.max(0, Math.min(TUTORIAL_LESSONS.length - 1, Number(index) || 0));
        this.lessonIndex = idx;
        this.collapsed = false;
        this.render();
        return idx;
    }

    prev() { return this.goTo(this.lessonIndex - 1); }
    next() { return this.goTo(this.lessonIndex + 1); }

    toggleCollapse() {
        this.collapsed = !this.collapsed;
        this.render();
        return this.collapsed;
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

    focusLessonArea() {
        const lesson = this.currentLesson();
        if (lesson?.focusCell && this.game?.focusLocation) {
            this.game.focusLocation(lesson.focusCell, { ping: true });
        }
    }

    onUiAction(action, detail = null) {
        if (!this.active) return;
        switch (action) {
            case 'rotateCamera': this.markTask('cam_rotate'); break;
            case 'changeFloor':
            case 'chooseFloor':
                this.markTask('cam_floor');
                break;
            case 'openSites':
                this.markTask('cam_sites');
                break;
            case 'focusLog':
            case 'focusBuilding':
                this.markTask('cam_sites');
                this.markTask('recon_log');
                break;
            case 'selectUnit':
            case 'nextReady':
                this.markTask('move_switch');
                break;
            case 'mode':
                if (detail?.kind === 'shoot') this.markTask('aim_enter');
                break;
            case 'enterShoot':
                this.markTask('aim_enter');
                break;
            case 'rotateAim':
            case 'aimPart':
                this.markTask('aim_rotate');
                break;
            case 'rotateStrike':
                this.markTask('dest_strike');
                break;
            case 'openFormation':
                this.markTask('tac_skill');
                break;
            case 'openInventory':
                this.markTask('tac_inv');
                break;
        }
    }

    onIntent(intent, result = { ok: true }) {
        if (!this.active || !intent || result?.ok === false) return;
        switch (intent.type) {
            case 'move':
                this.markTask('move_tile');
                break;
            case 'mark':
                this.markTask('recon_mark');
                break;
            case 'setFireMode':
                this.markTask('aim_rotate');
                break;
            case 'shoot':
                this.markTask('aim_enter');
                this.markTask('aim_fire');
                break;
            case 'throw':
            case 'gadget':
            case 'breach':
            case 'door':
                this.markTask('dest_blast');
                break;
            case 'overwatch':
                this.markTask('tac_overwatch');
                break;
            case 'formation_plan':
            case 'formation_switch':
                this.markTask('tac_skill');
                break;
            case 'endTurn':
                this.markTask('live_endturn');
                break;
            case 'ability':
                if (intent.abilityId === 'recon_scan') this.markTask('recon_scan');
                else if (['killstreak_strike', 'carpet_bomb', 'orbital_laser'].includes(intent.abilityId)) this.markTask('dest_strike');
                else {
                    if (intent.abilityId === 'demolish') this.markTask('dest_blast');
                    this.markTask('tac_skill');
                }
                break;
        }
    }

    onBattleEvents(events = []) {
        if (!this.active || !Array.isArray(events)) return;
        for (const ev of events) {
            if (ev?.t === 'voxels' && ev.cells?.length) this.markTask('dest_blast');
            if (ev?.t === 'death') {
                const u = this.game?.battle?.unit?.(ev.unitId);
                if (!u || u.side === 'enemy') this.markTask('live_kill');
            }
        }
    }

    render() {
        if (this.coachEl) {
            this.coachEl.classList.toggle('hidden', !this.active);
            this.coachEl.classList.toggle('collapsed', !!this.collapsed);
            if (this.active) {
                const l = this.currentLesson();
                const allDone = this.lessonDone(l);
                const prog = this.totalProgress();
                const isLast = this.lessonIndex >= TUTORIAL_LESSONS.length - 1;
                this.coachEl.innerHTML = `
                    <div class="tut-head">
                        <span class="tut-badge">${esc(l.badge)}</span>
                        <div class="tut-head-tools">
                            <span class="tut-progress" title="Overall training checklist">${prog.done}/${prog.total}</span>
                            <button type="button" data-act="tutToggle" title="${this.collapsed ? 'Expand training card' : 'Minimize training card'}">${this.collapsed ? '+' : '−'}</button>
                            <button type="button" data-act="tutDismiss" title="Hide training card (Guide stays in top bar)">✕</button>
                        </div>
                    </div>
                    <div class="tut-stepper" role="tablist" aria-label="Training lessons">
                        ${TUTORIAL_LESSONS.map((step, i) => `<button type="button" class="tut-step ${i === this.lessonIndex ? 'on' : ''} ${this.lessonDone(step) ? 'done' : ''}" data-act="tutLesson" data-arg="${i}" title="Lesson ${step.num}: ${esc(step.title)}">${step.num}</button>`).join('')}
                    </div>
                    <div class="tut-body">
                        <h4 class="tut-title">${l.num}. ${esc(l.title)}</h4>
                        <p class="tut-summary">${esc(l.summary)}</p>
                        <p class="tut-tip"><b>Tip:</b> ${esc(l.tip)}</p>
                        <ul class="tut-tasks">
                            ${l.tasks.map(t => {
                                const done = this.completed.has(t.id);
                                return `<li class="${done ? 'done' : ''}" title="${esc(t.hint)}"><span class="tut-check" aria-hidden="true">${done ? '✓' : '○'}</span><div><b>${esc(t.label)}</b><small>${esc(t.hint)}</small></div></li>`;
                            }).join('')}
                        </ul>
                        <div class="tut-actions">
                            <button type="button" data-act="tutFocus" title="Pan camera to practice landmark (never pinpoints stealth tiles)">Show Area</button>
                            <button type="button" data-act="tutManual" title="Open complete Field Manual covering every skill & mechanic">Field Manual</button>
                            <div class="tut-nav">
                                <button type="button" data-act="tutPrev" ${this.lessonIndex <= 0 ? 'disabled' : ''}>◀</button>
                                <button type="button" data-act="tutNext" class="${allDone ? 'ready' : ''}" ${isLast ? 'disabled' : ''}>${isLast ? 'Final' : allDone ? 'Next ✓ ▸' : 'Next ▸'}</button>
                            </div>
                        </div>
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
