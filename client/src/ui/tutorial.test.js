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
    assert.equal(TUTORIAL_STEPS.length, 17);

    const corpus = JSON.stringify({ TUTORIAL_STEPS, MANUAL_SECTIONS });
    assert.equal(/xcom|phoenix\s*point/i.test(corpus), false, 'tutorial data never mentions XCOM or Phoenix Point');
    assert.equal(/riftborn|veteran|briefing|interloper/i.test(JSON.stringify(TUTORIAL_STEPS)), false, 'tutorial steps carry no story text');

    const [coachSrc, groundSrc] = await Promise.all([
        readFile(new URL('./TutorialCoach.js', import.meta.url), 'utf8'),
        readFile(new URL('../../../shared/mission/TutorialGrounds.js', import.meta.url), 'utf8')
    ]);
    assert.equal(/xcom|phoenix\s*point/i.test(coachSrc), false, 'TutorialCoach stays jargon-free');
    assert.equal(/xcom|phoenix\s*point/i.test(groundSrc), false, 'TutorialGrounds stays jargon-free');
    assert.equal(/crystal|MAT\.rock/.test(groundSrc), false, 'no rock or crystal pillars on the training ground');

    const ids = TUTORIAL_STEPS.map(s => s.id);
    assert.deepEqual(ids.slice(0, 3), ['move_cover', 'enter_shoot', 'free_aim_fire'], 'first seconds: move, aim, fire');
    for (const req of [
        'raise_cover', 'camera_floor', 'recon_scan', 'observations_menu', 'map_marker', 'stack_door', 'breach_door',
        'move_for_grenade', 'gear_destruction', 'overwatch_cone', 'commander_strike', 'formation_menu', 'inventory_menu', 'end_turn_finish'
    ]) assert.ok(ids.includes(req), `includes focused step ${req}`);
    assert.ok(ids.indexOf('stack_door') + 1 === ids.indexOf('breach_door'), 'stacks on the door right before breaching');
    assert.ok(ids.indexOf('move_for_grenade') < ids.indexOf('gear_destruction'), 'moves Grenadier into range before throwing grenade');
    for (const step of TUTORIAL_STEPS) {
        assert.ok(step.summary.length <= 110, `${step.id} summary reads in a glance`);
        assert.ok(step.action.length <= 70, `${step.id} action reads in a glance`);
    }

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

    const overlays = new Overlays({ scene: new THREE.Scene(), clipping: [] });
    overlays.showTutorialSpot({ x: 18, y: 26, z: 1 });
    assert.equal(overlays.tutSpot.visible, true);
    overlays.updateTutorialSpot(0.5);
    overlays.clearTutorialSpot();
    assert.equal(overlays.tutSpot.visible, false);

    const coach = new TutorialCoach(coachEl, manualEl, game, hudRoot);
    coach.activate(game, hudRoot);
    assert.equal(coach.isRestricted(), true);
    assert.equal(coach.currentStep().id, 'move_cover', 'the player acts on the very first screen');
    assert.equal(curUnit.type, 'vanguard');
    assert.ok(coach.activeSpot && coach.activeSpot.kind === 'move');
    assert.equal(coach.allowsMoveTarget(coach.activeSpot), true);
    assert.equal(coach.allowsMoveTarget({ x: 5, y: 5, z: 1 }), false, 'blocks off-target random moves during move step');
    assert.equal(coach.allowsHudAction('endTurn'), false);
    coach.tick(0.4);
    assert.equal(worldPinEl.classList.contains('hidden'), false, 'projects world pin above picked ground tile');
    assert.match(worldPinEl.innerHTML, /MOVE HERE/);

    const rReyes = battle.apply({ type: 'move', unitId: curUnit.id, to: { x: coach.activeSpot.x, y: coach.activeSpot.y, z: coach.activeSpot.z } });
    assert.equal(rReyes.ok, true);
    coach.onIntent({ type: 'move' }, { ok: true });
    assert.equal(coach.currentStep().id, 'enter_shoot');
    const target = battle.unitsOf('enemy').find(e => e.x === 18 && e.y === 21);
    assert.ok(target, 'range target stands where the tutorial points');
    const shot = battle.preview({ type: 'shoot', unitId: curUnit.id, weaponId: curUnit.weapon, aim: { unitId: target.id, part: 'torso' } });
    assert.ok(shot.ok && shot.estimate.hit >= 0.5, `first shot is a fair chance (${shot.estimate?.hit})`);
    assert.equal(btns[3].classList.contains('tut-highlight'), true);
    assert.equal(arrowEl.classList.contains('hidden'), false, 'shows pointer arrow toward highlighted button');
    coach.onUiAction('mode', { kind: 'shoot' });
    assert.equal(coach.currentStep().id, 'free_aim_fire');
    coach.onIntent({ type: 'shoot' }, { ok: true });

    assert.equal(coach.currentStep().id, 'raise_cover');
    assert.equal(curUnit.type, 'vanguard', 'keeps the Assault selected for Earth Cover');
    const coverSpot = coach.currentStep().spot;
    const rCover = battle.apply({ type: 'ability', unitId: curUnit.id, abilityId: 'earth_cover', to: { x: coverSpot.x, y: coverSpot.y, z: 1 } });
    assert.equal(rCover.ok, true, 'Earth Cover fills the sandbag gap');
    coach.onIntent({ type: 'ability', abilityId: 'earth_cover' }, { ok: true });

    assert.equal(coach.currentStep().id, 'camera_floor');
    assert.equal(btns[0].classList.contains('tut-highlight'), true);
    coach.onUiAction('changeFloor', 4);
    assert.equal(coach.currentStep().id, 'recon_scan');
    assert.equal(curUnit.type, 'marksman', 'selects Sharpshooter with AP/WP for Recon Scan');
    assert.equal(btns[4].classList.contains('tut-highlight'), true);
    coach.onIntent({ type: 'ability', abilityId: 'recon_scan' }, { ok: true });
    coach.onUiAction('focusLog');
    assert.equal(coach.currentStep().id, 'map_marker');
    coach.onIntent({ type: 'mark' }, { ok: true });

    assert.equal(coach.currentStep().id, 'stack_door');
    assert.equal(curUnit.type, 'warden', 'selects the Breacher to stack on the door');
    const rStack = battle.apply({ type: 'move', unitId: curUnit.id, to: { x: coach.activeSpot.x, y: coach.activeSpot.y, z: coach.activeSpot.z } });
    assert.equal(rStack.ok, true);
    coach.onIntent({ type: 'move' }, { ok: true });
    assert.equal(coach.currentStep().id, 'breach_door');
    const pts = battle.breachPoints(curUnit);
    assert.ok(pts.length > 0 && curUnit.ap >= 1, 'Breacher can breach the front door after stacking');
    assert.equal(battle.validate({ type: 'breach', unitId: curUnit.id, unitIds: [curUnit.id], door: pts[0], entry: 'charge' }), null);
    coach.onIntent({ type: 'breach' }, { ok: true });

    assert.equal(coach.currentStep().id, 'move_for_grenade');
    assert.equal(curUnit.type, 'grenadier');
    const rMove = battle.apply({ type: 'move', unitId: curUnit.id, to: { x: coach.activeSpot.x, y: coach.activeSpot.y, z: coach.activeSpot.z } });
    assert.equal(rMove.ok, true);
    assert.ok(curUnit.ap >= 2, 'Grenadier still has >= 2 AP after moving into throw range');
    coach.onIntent({ type: 'move' }, { ok: true });

    assert.equal(coach.currentStep().id, 'gear_destruction');
    assert.equal(btns[5].classList.contains('tut-highlight'), true);
    game.mode = { kind: 'throw', itemId: 'powder_bomb' };
    coach.onUiAction('mode', game.mode);
    assert.ok(battle.validate({ type: 'throw', unitId: curUnit.id, itemId: 'powder_bomb', to: coach.activeSpot }) === null, 'Grenadier throw at the fuel pit validates cleanly');
    coach.onIntent({ type: 'throw', itemId: 'powder_bomb' }, { ok: true });
    assert.equal(coach.currentStep().id, 'overwatch_cone');
    coach.onIntent({ type: 'overwatch' }, { ok: true });
    assert.equal(coach.currentStep().id, 'commander_strike');
    coach.onIntent({ type: 'ability', abilityId: 'killstreak_strike' }, { ok: true });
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

test('Shoot House passes all map invariants and starts tutorial battles with Round-1 Airstrike ready', () => {
    for (const seed of [1, 2, 3, 4]) {
        const m = buildTutorialGrounds({ seed });
        const failing = Object.entries(m.metrics.gates).filter(([, ok]) => !ok).map(([k]) => k);
        assert.deepEqual(failing.filter(k => !(k === 'spawnSafe' && m.meta.exposedTarget)), [], `seed ${seed} gates passed`);
        assert.ok(m.metrics.coverGap <= 6);
        const lane = m.spawns.enemy.find(e => e.pos.x === m.meta.layout.laneTarget.x && e.pos.y === m.meta.layout.laneTarget.y);
        assert.ok(lane, 'the first-shot target stays exposed on purpose');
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
