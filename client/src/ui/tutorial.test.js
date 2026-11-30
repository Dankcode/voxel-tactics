import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { TUTORIAL_STEPS, TUTORIAL_LESSONS, MANUAL_SECTIONS } from './TutorialData.js';
import { TutorialCoach } from './TutorialCoach.js';
import { buildTutorialGrounds, TUTORIAL_GROUNDS_ID } from '../../../shared/mission/TutorialGrounds.js';
import { sanitizeDesc, createBattle } from '../../../shared/session/Scenarios.js';
import { reachable, nodeKey } from '../../../shared/world/PathSearch.js';
import { AGENT_PROFILES } from '../../../shared/world/TraversalRules.js';

function makeClassList(initial = []) {
    const set = new Set(initial);
    return {
        toggle(c, on) {
            if (on === undefined) {
                if (set.has(c)) set.delete(c); else set.add(c);
            } else if (on) set.add(c);
            else set.delete(c);
        },
        add: (...cs) => cs.forEach(c => set.add(c)),
        remove: (...cs) => cs.forEach(c => set.delete(c)),
        contains: c => set.has(c)
    };
}

function mockEl(initial = ['hidden']) {
    return { innerHTML: '', classList: makeClassList(initial) };
}

function mockBtn({ act = null, arg = null, slotKey = null, sel = '', ancestor = null } = {}) {
    return {
        dataset: { ...(act ? { act } : {}), ...(arg != null ? { arg } : {}), ...(slotKey ? { slotKey } : {}) },
        classList: makeClassList(),
        closest: q => (ancestor && ancestor === q ? {} : null),
        _sel: sel
    };
}

test('restrictive tutorial steps and manual contain zero external-game jargon and cover damage, menus, and enemy finding', async () => {
    assert.equal(TUTORIAL_LESSONS, TUTORIAL_STEPS);
    assert.equal(TUTORIAL_STEPS.length, 13);

    const corpus = JSON.stringify({ TUTORIAL_STEPS, MANUAL_SECTIONS });
    assert.equal(/xcom|phoenix\s*point/i.test(corpus), false, 'tutorial data never mentions XCOM or Phoenix Point');

    const [coachSrc, groundSrc] = await Promise.all([
        readFile(new URL('./TutorialCoach.js', import.meta.url), 'utf8'),
        readFile(new URL('../../../shared/mission/TutorialGrounds.js', import.meta.url), 'utf8')
    ]);
    assert.equal(/xcom|phoenix\s*point/i.test(coachSrc), false, 'TutorialCoach stays jargon-free');
    assert.equal(/xcom|phoenix\s*point/i.test(groundSrc), false, 'TutorialGrounds stays jargon-free');

    const ids = TUTORIAL_STEPS.map(s => s.id);
    for (const req of [
        'camera_floor', 'move_cover', 'recon_scan', 'observations_menu', 'map_marker',
        'enter_shoot', 'free_aim_fire', 'gear_destruction', 'commander_strike',
        'overwatch_cone', 'formation_menu', 'inventory_menu', 'end_turn_finish'
    ]) {
        assert.ok(ids.includes(req), `includes focused step ${req}`);
    }

    const damageStep = TUTORIAL_STEPS.find(s => s.id === 'enter_shoot');
    assert.match(damageStep.summary, /30 HP/);
    assert.match(damageStep.summary, /Limb Armor/i);
    assert.match(damageStep.summary, /Head, Torso, Arms, Legs/);

    const manualBody = JSON.stringify(MANUAL_SECTIONS).toLowerCase();
    for (const phrase of [
        'recon scan', 'observations', 'hit from', 'map markers',
        'glass windows', 'fuel', 'breach charge', 'airstrike',
        'overwatch', 'wedge', 'crossfire', 'deadeye', 'demolition', 'shield wall', 'sprint'
    ]) {
        assert.ok(manualBody.includes(phrase), `manual explains ${phrase}`);
    }
});

test('TutorialCoach enforces restrictive lockouts, highlights exact buttons, and steps sequentially into Free Play', () => {
    const coachEl = mockEl(), manualEl = mockEl();
    const btns = [
        mockBtn({ act: 'lvlDown', sel: '.camera-nav [data-act="lvlDown"]' }),
        mockBtn({ act: 'rotL', sel: '.camera-nav [data-act="rotL"]' }),
        mockBtn({ act: 'rotR', sel: '.camera-nav [data-act="rotR"]' }),
        mockBtn({ act: 'slot', arg: '0', slotKey: 'weapon:repeater', sel: '.slots .slot[data-slot-key^="weapon:"]' }),
        mockBtn({ act: 'slot', arg: '4', slotKey: 'ability:recon_scan', sel: '.slots .slot[data-slot-key="ability:recon_scan"]' }),
        mockBtn({ act: 'endTurn', sel: '.turnbox [data-act="endTurn"]' }),
        mockBtn({ act: 'menu', sel: '[data-act="menu"]' }),
        mockBtn({ act: 'tutManual', sel: '[data-act="tutManual"]' })
    ];
    const hudRoot = {
        classList: makeClassList(),
        querySelector: () => null,
        querySelectorAll: sel => {
            if (sel === '.tut-highlight, .tut-allowed, .tut-locked') return btns.filter(b => ['tut-highlight', 'tut-allowed', 'tut-locked'].some(c => b.classList.contains(c)));
            if (sel === 'button') return btns;
            return btns.filter(b => b._sel === sel);
        }
    };

    const selected = [];
    const squad = [
        { id: 'u0', side: 'player', dead: false, ap: 0, will: 6, weapon: 'repeater', ammo: { repeater: 9 }, items: { fire_flask: 1 } },
        { id: 'u1', side: 'player', dead: false, ap: 4, will: 6, weapon: 'repeater', ammo: { repeater: 9 }, items: { powder_bomb: 2 } }
    ];
    let curUnit = squad[0];
    const game = {
        mode: { kind: 'move' },
        battle: { round: 1, strikeReadyAt: 1, unitsOf: () => squad, unit: id => squad.find(u => u.id === id) },
        selectedUnit: () => curUnit,
        select: id => { curUnit = squad.find(u => u.id === id); selected.push(id); },
        hud: { root: hudRoot }
    };

    // Headless null DOM safety check
    const headless = new TutorialCoach(null, null, game, null);
    headless.activate(game, null);
    assert.equal(headless.isRestricted(), true);
    assert.equal(headless.allowsHudAction('endTurn'), false);

    const coach = new TutorialCoach(coachEl, manualEl, game, hudRoot);
    coach.activate(game, hudRoot);
    assert.equal(coach.isRestricted(), true);
    assert.equal(coach.currentStep().id, 'camera_floor');
    assert.equal(hudRoot.classList.contains('tutorial-locked'), true);
    assert.match(coachEl.innerHTML, /FIELD TRAINING · STEP 1 \/ 13/);

    // Step 1: only camera/floor buttons + menu/manual highlighted/allowed; weapon, recon, endTurn locked out
    assert.equal(btns[0].classList.contains('tut-highlight'), true);
    assert.equal(btns[3].classList.contains('tut-locked'), true);
    assert.equal(btns[5].classList.contains('tut-locked'), true);
    assert.equal(coach.allowsHudAction('lvlDown'), true);
    assert.equal(coach.allowsHudAction('slot', '0', { key: 'weapon:repeater' }), false);
    assert.equal(coach.allowsHudAction('endTurn'), false);
    assert.equal(coach.allowsHudAction('menu'), true);
    assert.equal(coach.allowsCanvas('shoot'), false);
    assert.equal(coach.allowsKey('enter'), false);
    assert.equal(coach.allowsKey('x'), true);

    // Step 1 -> Step 2 (move_cover)
    coach.onUiAction('changeFloor', 4);
    assert.equal(coach.currentStep().id, 'move_cover');
    assert.equal(coach.allowsCanvas('move'), true);
    assert.equal(coach.allowsCanvas('throw'), false);

    // Step 2 -> Step 3 (recon_scan): ensure() auto-selects u1 since u0 had 0 AP!
    coach.onIntent({ type: 'move' }, { ok: true });
    assert.equal(coach.currentStep().id, 'recon_scan');
    assert.equal(selected.at(-1), 'u1', 'prepareStep switches to soldier with AP/WP so highlighted button is usable');
    assert.equal(btns[4].classList.contains('tut-highlight'), true, 'Recon Scan slot highlighted');
    assert.equal(btns[0].classList.contains('tut-locked'), true, 'Camera buttons locked during Recon step');
    assert.equal(coach.allowsHudAction('slot', '4', { key: 'ability:recon_scan' }), true);
    assert.equal(coach.allowsHudAction('slot', '0', { key: 'weapon:repeater' }), false);

    // Walk remaining steps -> Free Play
    coach.onIntent({ type: 'ability', abilityId: 'recon_scan' }, { ok: true });
    assert.equal(coach.currentStep().id, 'observations_menu');
    coach.onUiAction('focusLog');
    assert.equal(coach.currentStep().id, 'map_marker');
    coach.onIntent({ type: 'mark' }, { ok: true });
    assert.equal(coach.currentStep().id, 'enter_shoot');
    coach.onUiAction('mode', { kind: 'shoot' });
    assert.equal(coach.currentStep().id, 'free_aim_fire');
    assert.equal(coach.allowsKey('a', 'shoot'), true);
    assert.equal(coach.allowsKey('d', 'shoot'), true);
    coach.onIntent({ type: 'shoot' }, { ok: true });
    assert.equal(coach.currentStep().id, 'gear_destruction');
    coach.onIntent({ type: 'throw', itemId: 'powder_bomb' }, { ok: true });
    assert.equal(coach.currentStep().id, 'commander_strike');
    coach.onIntent({ type: 'ability', abilityId: 'killstreak_strike' }, { ok: true });
    assert.equal(coach.currentStep().id, 'overwatch_cone');
    coach.onIntent({ type: 'overwatch' }, { ok: true });
    assert.equal(coach.currentStep().id, 'formation_menu');
    coach.onIntent({ type: 'formation_plan' }, { ok: true });
    assert.equal(coach.currentStep().id, 'inventory_menu');
    coach.onUiAction('openInventory');
    assert.equal(coach.currentStep().id, 'end_turn_finish');
    assert.equal(coach.allowsHudAction('endTurn'), true);
    coach.onIntent({ type: 'endTurn' }, { ok: true });

    // Free Play unlocks everything cleanly
    assert.equal(coach.freePlay, true);
    assert.equal(coach.isRestricted(), false);
    assert.equal(hudRoot.classList.contains('tutorial-locked'), false);
    assert.equal(coach.allowsHudAction('slot', '0', { key: 'weapon:repeater' }), true);
    assert.equal(coach.allowsCanvas('shoot'), true);
    assert.match(coachEl.innerHTML, /TRAINING COMPLETE · FREE PLAY UNLOCKED/);

    // Manual still opens/switches tabs/closes cleanly
    coach.openManual('destruction');
    assert.equal(manualEl.classList.contains('hidden'), false);
    coach.setManualTab('recon');
    assert.match(manualEl.innerHTML, /Deduce Hidden Hostiles/);
    coach.closeManual();
    assert.equal(manualEl.classList.contains('hidden'), true);

    coach.deactivate();
    assert.equal(coachEl.classList.contains('hidden'), true);
});

test('Field Training Compound passes all map invariants and starts tutorial battles with Round-1 Airstrike ready', () => {
    for (const seed of [1, 2, 3, 4]) {
        const m = buildTutorialGrounds({ seed });
        const failing = Object.entries(m.metrics.gates).filter(([, ok]) => !ok).map(([k]) => k);
        assert.deepEqual(failing, [], `seed ${seed} gates passed`);
        assert.ok(m.metrics.coverGap <= 6 && m.metrics.spawnSafe === 1);
        assert.ok(m.visual.decor.length > 10);
        const search = reachable(m.store, m.spawns.player[0], Infinity, AGENT_PROFILES.player);
        for (const r of m.rooms) {
            if (r.gameplay !== false) assert.ok(r.cells.some(([x, y]) => search.costs.has(nodeKey({ x, y, z: r.floorZ }))));
        }
        for (const e of m.spawns.enemy) {
            assert.ok(search.costs.has(nodeKey(e.pos)), `enemy ${e.type} reachable`);
        }
    }

    const desc = sanitizeDesc({ scenario: TUTORIAL_GROUNDS_ID, seed: 1, tutorial: true });
    assert.equal(desc.scenario, TUTORIAL_GROUNDS_ID);
    assert.equal(desc.tutorial, true);
    const battle = createBattle(desc);
    assert.equal(battle.tutorial, true);
    assert.equal(battle.strikeReadyAt, 1, 'Commander Strike is unlocked immediately in Field Training');
});
