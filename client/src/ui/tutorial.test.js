import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { TUTORIAL_STEPS, TUTORIAL_LESSONS, MANUAL_SECTIONS } from './TutorialData.js';
import { TutorialCoach } from './TutorialCoach.js';
import { Overlays } from '../render/Overlays.js';
import { buildTutorialGrounds, TUTORIAL_GROUNDS_ID } from '../../../shared/mission/TutorialGrounds.js';
import { sanitizeDesc, createBattle } from '../../../shared/session/Scenarios.js';
import { reachable, nodeKey } from '../../../shared/world/PathSearch.js';
import { AGENT_PROFILES } from '../../../shared/world/TraversalRules.js';
import { THROWABLES } from '../../../shared/content/weapons.js';
import * as THREE from 'three';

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
    return { innerHTML: '', classList: makeClassList(initial), style: {} };
}

function mockBtn({ act = null, arg = null, slotKey = null, sel = '', ancestor = null } = {}) {
    return {
        tagName: 'BUTTON',
        dataset: { ...(act ? { act } : {}), ...(arg != null ? { arg } : {}), ...(slotKey ? { slotKey } : {}) },
        classList: makeClassList(),
        closest: q => (ancestor && ancestor === q ? {} : null),
        _sel: sel
    };
}

test('choreographed tutorial steps and manual contain zero external-game jargon and plan grenade range after moving', async () => {
    assert.equal(TUTORIAL_LESSONS, TUTORIAL_STEPS);
    assert.equal(TUTORIAL_STEPS.length, 14);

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
        'enter_shoot', 'free_aim_fire', 'move_for_grenade', 'gear_destruction', 'commander_strike',
        'overwatch_cone', 'formation_menu', 'inventory_menu', 'end_turn_finish'
    ]) {
        assert.ok(ids.includes(req), `includes focused step ${req}`);
    }
    assert.ok(ids.indexOf('move_for_grenade') < ids.indexOf('gear_destruction'), 'moves Grenadier into range before throwing grenade');

    const damageStep = TUTORIAL_STEPS.find(s => s.id === 'enter_shoot');
    assert.match(damageStep.summary, /30 HP/);
    assert.match(damageStep.summary, /Limb Armor/i);

    const moveStep = TUTORIAL_STEPS.find(s => s.id === 'move_for_grenade');
    const grenadeStep = TUTORIAL_STEPS.find(s => s.id === 'gear_destruction');
    const dThrow = Math.hypot(grenadeStep.spot.x - moveStep.spot.x, grenadeStep.spot.y - moveStep.spot.y);
    assert.ok(dThrow <= THROWABLES.powder_bomb.range - 2, `grenadier staging spot (${dThrow.toFixed(1)}) is comfortably inside 11-tile throw range`);

    const manualBody = JSON.stringify(MANUAL_SECTIONS).toLowerCase();
    for (const phrase of [
        'recon scan', 'observations', 'hit from', 'map markers',
        'glass windows', 'fuel', 'breach charge', 'airstrike',
        'overwatch', 'wedge', 'crossfire', 'deadeye', 'demolition', 'shield wall', 'sprint'
    ]) {
        assert.ok(manualBody.includes(phrase), `manual explains ${phrase}`);
    }
});

test('TutorialCoach renders button arrows, resolves 3D + 2D world spots, enforces move targets, and unlocks Free Play', () => {
    const coachEl = mockEl(), manualEl = mockEl(), arrowEl = mockEl(), worldPinEl = mockEl();
    const btns = [
        mockBtn({ act: 'lvlDown', sel: '.camera-nav [data-act="lvlDown"]' }),
        mockBtn({ act: 'rotL', sel: '.camera-nav [data-act="rotL"]' }),
        mockBtn({ act: 'rotR', sel: '.camera-nav [data-act="rotR"]' }),
        mockBtn({ act: 'slot', arg: '0', slotKey: 'weapon:repeater', sel: '.slots .slot[data-slot-key^="weapon:"]' }),
        mockBtn({ act: 'slot', arg: '4', slotKey: 'ability:recon_scan', sel: '.slots .slot[data-slot-key="ability:recon_scan"]' }),
        mockBtn({ act: 'slot', arg: '5', slotKey: 'grenades:', sel: '.slots .slot[data-slot-key="grenades:"]' }),
        mockBtn({ act: 'endTurn', sel: '.turnbox [data-act="endTurn"]' }),
        mockBtn({ act: 'menu', sel: '[data-act="menu"]' }),
        mockBtn({ act: 'tutManual', sel: '[data-act="tutManual"]' })
    ];
    const hudRoot = {
        classList: makeClassList(),
        querySelector: s => (s === '.tut-arrow' ? arrowEl : s === '.tut-world-pin' ? worldPinEl : null),
        querySelectorAll: sel => {
            if (sel === '.tut-highlight, .tut-allowed, .tut-locked') return btns.filter(b => ['tut-highlight', 'tut-allowed', 'tut-locked'].some(c => b.classList.contains(c)));
            if (sel === '.tut-highlight') return btns.filter(b => b.classList.contains('tut-highlight'));
            if (sel === 'button') return btns;
            return btns.filter(b => b._sel === sel);
        }
    };

    const battle = createBattle({ scenario: TUTORIAL_GROUNDS_ID, seed: 1, squad: 'standard', tutorial: true });
    let curUnit = battle.unitsOf('player').find(u => u.type === 'vanguard');
    const spotCalls = [];
    const focused = [];
    const game = {
        mode: { kind: 'move' },
        battle,
        scene: { project: v => ({ x: v.x * 20, y: v.z * 15, visible: true }) },
        overlays: {
            showTutorialSpot: c => spotCalls.push(c ? { ...c } : null),
            clearTutorialSpot: () => spotCalls.push(null),
            updateTutorialSpot() {}
        },
        focusLocation: loc => focused.push(loc),
        selectedUnit: () => curUnit,
        select: id => { curUnit = battle.unit(id); },
        hud: { root: hudRoot }
    };

    // Overlays 3D tutorial spot beacon instantiates & animates cleanly
    const overlays = new Overlays({ scene: new THREE.Scene(), clipping: [] });
    overlays.showTutorialSpot({ x: 18, y: 26, z: 1 });
    assert.equal(overlays.tutSpot.visible, true);
    overlays.updateTutorialSpot(0.5);
    overlays.clearTutorialSpot();
    assert.equal(overlays.tutSpot.visible, false);

    // Step 1 (camera_floor): arrow points at highlighted floor/rotate button
    const coach = new TutorialCoach(coachEl, manualEl, game, hudRoot);
    coach.activate(game, hudRoot);
    assert.equal(coach.isRestricted(), true);
    assert.equal(coach.currentStep().id, 'camera_floor');
    assert.equal(btns[0].classList.contains('tut-highlight'), true);
    assert.equal(arrowEl.classList.contains('hidden'), false, 'shows pointer arrow toward highlighted button');
    assert.match(arrowEl.innerHTML, /CLICK HERE/);
    assert.equal(coach.allowsHudAction('endTurn'), false);

    // Step 2 (move_cover): resolves exact reachable tile for Reyes and places 3D + 2D beacon
    coach.onUiAction('changeFloor', 4);
    assert.equal(coach.currentStep().id, 'move_cover');
    assert.equal(curUnit.type, 'vanguard');
    assert.ok(coach.activeSpot && coach.activeSpot.kind === 'move');
    assert.equal(coach.allowsMoveTarget(coach.activeSpot), true);
    assert.equal(coach.allowsMoveTarget({ x: 5, y: 5, z: 1 }), false, 'blocks off-target random moves during move step');
    coach.tick(0.4);
    assert.equal(worldPinEl.classList.contains('hidden'), false, 'projects world pin above picked ground tile');
    assert.match(worldPinEl.innerHTML, /MOVE HERE/);

    // Advance through Recon -> Observations -> Map Marker -> Shoot -> Fire -> Move Grenadier -> Gear Grenade
    coach.onIntent({ type: 'move' }, { ok: true });
    assert.equal(coach.currentStep().id, 'recon_scan');
    assert.equal(curUnit.type, 'marksman', 'selects Sharpshooter with AP/WP for Recon Scan');
    assert.equal(btns[4].classList.contains('tut-highlight'), true);
    coach.onIntent({ type: 'ability', abilityId: 'recon_scan' }, { ok: true });
    coach.onUiAction('focusLog');
    coach.onIntent({ type: 'mark' }, { ok: true });
    coach.onUiAction('mode', { kind: 'shoot' });
    coach.onIntent({ type: 'shoot' }, { ok: true });

    // Step 8 (move_for_grenade): picks Grenadier Kowalski with 4 AP and places beacon at staging cover (16, 26, 1)
    assert.equal(coach.currentStep().id, 'move_for_grenade');
    assert.equal(curUnit.type, 'grenadier');
    assert.ok(coach.activeSpot && Math.hypot(coach.activeSpot.x - 16, coach.activeSpot.y - 26) <= 1.5);
    assert.ok(coach.activeSpot.x !== 16 || coach.activeSpot.y !== 30, 'resolved destination differs from start');

    // Simulate moving Kowalski to picked tile (cost <= 2 AP, leaving >= 2 AP for throw)
    const rMove = battle.apply({ type: 'move', unitId: curUnit.id, to: { x: coach.activeSpot.x, y: coach.activeSpot.y, z: coach.activeSpot.z } });
    assert.equal(rMove.ok, true);
    assert.ok(curUnit.ap >= 2, 'Grenadier still has >= 2 AP after moving into throw range');
    coach.onIntent({ type: 'move' }, { ok: true });

    // Step 9 (gear_destruction): keeps Kowalski selected; once in throw mode points beacon at red fuel drums (13, 22, 1)
    assert.equal(coach.currentStep().id, 'gear_destruction');
    assert.equal(curUnit.type, 'grenadier');
    assert.equal(btns[5].classList.contains('tut-highlight'), true);
    game.mode = { kind: 'throw', itemId: 'powder_bomb' };
    coach.onUiAction('mode', game.mode);
    assert.deepEqual({ x: coach.activeSpot.x, y: coach.activeSpot.y, z: coach.activeSpot.z }, { x: 13, y: 22, z: 1 });
    assert.ok(battle.validate({ type: 'throw', unitId: curUnit.id, itemId: 'powder_bomb', to: coach.activeSpot }) === null, 'Grenadier throw at marked drum validates cleanly');

    // Finish remaining steps -> Free Play
    coach.onIntent({ type: 'throw', itemId: 'powder_bomb' }, { ok: true });
    coach.onIntent({ type: 'ability', abilityId: 'killstreak_strike' }, { ok: true });
    coach.onIntent({ type: 'overwatch' }, { ok: true });
    coach.onIntent({ type: 'formation_plan' }, { ok: true });
    coach.onUiAction('openInventory');
    assert.equal(coach.currentStep().id, 'end_turn_finish');
    coach.onIntent({ type: 'endTurn' }, { ok: true });

    assert.equal(coach.freePlay, true);
    assert.equal(coach.isRestricted(), false);
    assert.equal(arrowEl.classList.contains('hidden'), true);
    assert.equal(worldPinEl.classList.contains('hidden'), true);
    assert.equal(spotCalls.at(-1), null);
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
