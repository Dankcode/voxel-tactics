import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { TUTORIAL_LESSONS, MANUAL_SECTIONS } from './TutorialData.js';
import { TutorialCoach } from './TutorialCoach.js';
import { buildTutorialGrounds, TUTORIAL_GROUNDS_ID } from '../../../shared/mission/TutorialGrounds.js';
import { sanitizeDesc, createBattle } from '../../../shared/session/Scenarios.js';
import { reachable, nodeKey } from '../../../shared/world/PathSearch.js';
import { AGENT_PROFILES } from '../../../shared/world/TraversalRules.js';

function mockEl() {
    const classes = new Set(['hidden']);
    return {
        innerHTML: '',
        classes,
        classList: {
            toggle(c, on) {
                if (on === undefined) {
                    if (classes.has(c)) classes.delete(c); else classes.add(c);
                } else if (on) classes.add(c);
                else classes.delete(c);
            },
            add: c => classes.add(c),
            remove: c => classes.delete(c),
            contains: c => classes.has(c)
        }
    };
}

test('tutorial copy and manual contain zero XCOM or Phoenix Point references and cover every core technique', async () => {
    const corpus = JSON.stringify({ TUTORIAL_LESSONS, MANUAL_SECTIONS });
    assert.equal(/xcom|phoenix\s*point/i.test(corpus), false, 'tutorial data never mentions XCOM or Phoenix Point');

    const [coachSrc, groundSrc] = await Promise.all([
        readFile(new URL('./TutorialCoach.js', import.meta.url), 'utf8'),
        readFile(new URL('../../../shared/mission/TutorialGrounds.js', import.meta.url), 'utf8')
    ]);
    assert.equal(/xcom|phoenix\s*point/i.test(coachSrc), false, 'TutorialCoach UI stays jargon-free');
    assert.equal(/xcom|phoenix\s*point/i.test(groundSrc), false, 'TutorialGrounds stays jargon-free');

    assert.equal(TUTORIAL_LESSONS.length, 7);
    const taskIds = TUTORIAL_LESSONS.flatMap(l => l.tasks.map(t => t.id));
    assert.ok(taskIds.includes('recon_scan') && taskIds.includes('recon_mark') && taskIds.includes('recon_log'), 'teaches all enemy-finding & guessing tools');
    assert.ok(taskIds.includes('aim_rotate') && taskIds.includes('dest_blast') && taskIds.includes('dest_strike'), 'teaches free-aim rotation, destruction, breaching, and rotatable airstrikes');
    assert.ok(taskIds.includes('tac_overwatch') && taskIds.includes('tac_skill') && taskIds.includes('tac_inv'), 'teaches overwatch, formations, skills, and inventory');

    const manualBody = JSON.stringify(MANUAL_SECTIONS).toLowerCase();
    for (const phrase of [
        'recon scan', 'observations', 'hit from', 'map markers',
        'glass windows', 'fuel', 'breach charge', 'airstrike',
        'overwatch', 'wedge', 'crossfire', 'deadeye', 'demolition', 'shield wall', 'sprint'
    ]) {
        assert.ok(manualBody.includes(phrase), `manual explains ${phrase}`);
    }
});

test('TutorialCoach tracks progress across UI actions, intents, battle events, and manual tabs', () => {
    const coachEl = mockEl(), manualEl = mockEl();
    const focused = [];
    const mockGame = {
        battle: { unit: id => ({ id, side: id.startsWith('e') ? 'enemy' : 'player' }) },
        focusLocation: (loc, opts) => focused.push({ loc, opts })
    };

    // Works cleanly without DOM too
    const headless = new TutorialCoach(null, null, mockGame);
    headless.activate(mockGame);
    headless.onUiAction('rotateCamera');
    assert.equal(headless.completed.has('cam_rotate'), true);

    const coach = new TutorialCoach(coachEl, manualEl, mockGame);
    assert.equal(coachEl.classes.has('hidden'), true);
    coach.activate(mockGame);
    assert.equal(coachEl.classes.has('hidden'), false);
    assert.match(coachEl.innerHTML, /1\. Inspect the Compound &amp; Slice Floors/);

    coach.focusLessonArea();
    assert.equal(focused.length, 1);
    assert.equal(focused[0].loc.estimated, true);

    // Lesson progression via actions, intents, and events
    coach.onUiAction('rotateCamera');
    coach.onUiAction('changeFloor', 4);
    coach.onUiAction('openSites');
    assert.equal(coach.lessonDone(TUTORIAL_LESSONS[0]), true);

    coach.onIntent({ type: 'move' }, { ok: true });
    coach.onUiAction('nextReady');
    coach.onIntent({ type: 'ability', abilityId: 'recon_scan' }, { ok: true });
    coach.onIntent({ type: 'mark' }, { ok: true });
    coach.onUiAction('focusLog');
    coach.onUiAction('mode', { kind: 'shoot' });
    coach.onUiAction('rotateAim');
    coach.onIntent({ type: 'shoot' }, { ok: true });
    coach.onBattleEvents([{ t: 'voxels', cells: [{ x: 6, y: 15, z: 2 }] }]);
    coach.onUiAction('rotateStrike');
    coach.onIntent({ type: 'overwatch' }, { ok: true });
    coach.onIntent({ type: 'formation_plan' }, { ok: true });
    coach.onUiAction('openInventory');
    coach.onIntent({ type: 'endTurn' }, { ok: true });
    coach.onBattleEvents([{ t: 'death', unitId: 'e1' }]);

    assert.deepEqual(coach.totalProgress(), { done: 18, total: 18 });
    assert.equal(coach.next(), 1);
    assert.equal(coach.prev(), 0);
    assert.equal(coach.goTo(6), 6);
    assert.equal(coach.toggleCollapse(), true);
    assert.equal(coachEl.classes.has('collapsed'), true);

    coach.openManual('destruction');
    assert.equal(manualEl.classes.has('hidden'), false);
    assert.match(manualEl.innerHTML, /Shape the Battlefield/);
    coach.setManualTab('recon');
    assert.match(manualEl.innerHTML, /Deduce Hidden Hostiles/);
    coach.closeManual();
    assert.equal(manualEl.classes.has('hidden'), true);

    coach.deactivate();
    assert.equal(coachEl.classes.has('hidden'), true);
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
