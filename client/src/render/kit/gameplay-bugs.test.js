import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Battle } from '../../../../shared/battle/Battle.js';
import { VoxelStore, CHUNK } from '../../../../shared/voxel/VoxelStore.js';
import { MAT, AIR } from '../../../../shared/voxel/Materials.js';
import { destroyVoxel } from '../../../../shared/voxel/Destruction.js';
import { MAPS } from '../../../../shared/mission/Maps.js';
import { nodeKey } from '../../../../shared/world/PathSearch.js';
import { WEAPONS, THROWABLES } from '../../../../shared/content/weapons.js';
import { partCentre } from '../../../../shared/battle/Ballistics.js';
import { bulletDamageSummary, shotRange } from '../../../../shared/battle/FireControl.js';
import { Game } from '../../Game.js';
import { EventPlayer } from '../../anim/EventPlayer.js';
import { Hud } from '../../ui/Hud.js';
import { KitView } from './KitView.js';
import { buildAllPieces } from './KitPieces.js';
import { BuildingView } from '../BuildingView.js';
import { VoxelView } from '../VoxelView.js';
import { Fx } from '../Fx.js';
import { SightingMarks } from '../SightingMarks.js';
import { Overlays, ZONE } from '../Overlays.js';
import { LightField } from '../../../../shared/lighting/LightField.js';
import { unitCutLevel } from '../FloorCutaway.js';
import { updateReticle } from '../../ui/AimReticle.js';
import { pickReachableAlongRay } from '../TilePicking.js';

function droneArena() {
    const store = new VoxelStore(28, 28, 12);
    for (let y = 0; y < 28; y++) for (let x = 0; x < 28; x++) { store.set(x, y, 0, MAT.bedrock); store.set(x, y, 1, MAT.grass); }
    return new Battle({
        mission: { id: 'bug-arena', store, rooms: [], buildings: [], spawns: { player: [{ x: 10, y: 16, z: 1 }, { x: 12, y: 16, z: 1 }], enemy: [] } },
        squad: [{ type: 'grenadier' }, { type: 'marksman' }],
        enemies: [
            { type: 'search_drone', drone: true, pos: { x: 10, y: 11, z: 1 }, group: 1, alerted: true },
            { type: 'cultist', pos: { x: 12, y: 9, z: 1 }, group: 1, alerted: true }
        ],
        seed: 4
    });
}

test('Bug #1: clicking a reachable move tile near an ally moves instead of selecting that ally; clicking on the ally selects it', () => {
    const u0 = { id: 'p0', side: 'player', x: 10, y: 16, z: 1, dead: false, ap: 4, moveOnlyAp: 0, hp: 30, maxHp: 30 };
    const u1 = { id: 'p1', side: 'player', x: 12, y: 16, z: 1, facing: 'e', dead: false, ap: 4, moveOnlyAp: 0, hp: 30, maxHp: 30 };
    const tileNextToAlly = { x: 11, y: 16, z: 1 };
    const allyTile = { x: 12, y: 16, z: 1 };

    let pickCell = tileNextToAlly;
    let pickPoint = new THREE.Vector3(11.85, 2.5, 16.5);
    const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 100);
    camera.position.set(11.85, 20, 30);
    camera.lookAt(11.85, 2, 16.5);
    camera.updateMatrixWorld();

    const hoveredArgs = [];
    const actions = [];
    const fakeStore = { get: () => 0 };

    const g = {
        battle: {
            store: fakeStore,
            formations: { of: () => null },
            preview: () => ({ ok: true, ap: 1, cover: 1 }),
            overwatchThreats: () => [],
            enemiesOf: () => [],
            visible: new Set(),
            mission: { meta: {} }
        },
        mode: { kind: 'move' },
        dragging: null,
        hud: { equipment: { open: false }, cursorTip() {}, toast() {} },
        debug: { tool: null, onHover() {}, click() {} },
        options: { confirmMoves: false },
        zones: new Map([[nodeKey(tileNextToAlly), 'blue']]),
        search: { nodes: new Map([[nodeKey(tileNextToAlly), tileNextToAlly]]), parents: new Map([[nodeKey(tileNextToAlly), null]]) },
        selected: u0.id,
        cutLevel: 99,
        levelLocked: false,
        views: new Map([
            ['p0', { group: { visible: true }, unit: u0, setHovered: v => hoveredArgs.push(['p0', v]) }],
            ['p1', { group: { visible: true }, unit: u1, setHovered: v => hoveredArgs.push(['p1', v]) }]
        ]),
        overlays: { setHover() {}, clearPath() {}, showPath() {}, showAlerts() {}, showViews() {}, showSight() {}, showCover() {}, clearRange() {} },
        spotAt() { return null; },
        sightFrom: () => [],
        squareInfo: () => ({ name: 'A1', views: [], full: [], half: [], above: 0, below: 0, seenBy: 0, height: 0, range: 24, extra: 0, aim: 15 }),
        scene: {
            rayAt: () => {

                const origin = new THREE.Vector3(pickPoint.x, 12, pickPoint.z + 10);
                const target = pickPoint.clone();
                const direction = target.sub(origin).normalize();
                return { ray: { origin, direction }, intersectObjects: () => [] };
            }
        },
        selectedUnit: () => g.selected === 'p0' ? u0 : u1,
        canAct: () => true,
        controllable: () => true,
        pick: () => ({ cell: pickCell }),
        onOwnBody: Game.prototype.onOwnBody,
        unitAt(px, py, hint) { return Game.prototype.unitAt.call(this, px, py, hint); },
        formationSlotAt: () => -1,
        pathFor: () => [u0, tileNextToAlly],
        select(id) { actions.push({ type: 'select', id }); g.selected = id; },
        intent(i) { actions.push(i); }
    };

    g.onClick = e => Game.prototype.onClick.call(g, e);
    g.onClick({ clientX: 500, clientY: 400, shiftKey: false });
    assert.equal(actions[0]?.type, 'move', 'clicking reachable blue tile near ally moves instead of switching selection');
    assert.deepEqual(actions[0]?.to, tileNextToAlly);
    assert.equal(g.selected, 'p0', 'active character stayed selected');

    g.onHover = e => Game.prototype.onHover.call(g, e);
    g._hoverAllyId = 'p1';
    g.onHover({ clientX: 500, clientY: 400 });
    assert.equal(g._hoverAllyId, null, 'ally highlight cleared on reachable move destination');

    for (const x of [12.5, 12.88]) {
        actions.length = 0;
        g.selected = u0.id;
        pickPoint = new THREE.Vector3(x, 2.8, 16.5);
        g.onHover({ clientX: 520, clientY: 400 });
        assert.equal(g._hoverAllyId, u1.id);
        assert.equal(g.hoverCell, null);
        g.onClick({ clientX: 520, clientY: 400, shiftKey: false });
        assert.deepEqual(actions, [{ type: 'select', id: u1.id }]);
    }

    actions.length = 0;
    g.selected = u0.id;
    pickCell = allyTile;
    pickPoint = new THREE.Vector3(12.5, 2.8, 16.5);
    g.onClick({ clientX: 520, clientY: 400, shiftKey: false });
    assert.deepEqual(actions[0], { type: 'select', id: 'p1' }, 'clicking directly on ally tile selects that ally');
});

test('picking the edge of occupied ground stops at the teammate, even with a reachable tile behind', () => {
    const battle = droneArena(), ally = battle.unit('p1');
    const origin = new THREE.Vector3(12.96, 10, 24.5);
    const direction = new THREE.Vector3(0, -1, -1).normalize();
    const g = Object.assign(Object.create(Game.prototype), {
        battle, selected: 'p0', mode: { kind: 'move' }, cutLevel: 10,
        views: new Map([[ally.id, { unit: ally, group: { visible: true } }]]),
        scene: { rayAt: () => ({ ray: { origin, direction } }) },
        zones: new Map([['12,15,1', 'blue']])
    });
    const hit = g.pick(0, 0);
    assert.deepEqual(hit.cell, { x: 12, y: 16, z: 1 });
    assert.equal(g.unitAt(0, 0, hit), ally);

    ally.facing = 'e';
    origin.set(16.3, 10, 18.26);
    direction.set(-0.6, -1, -0.22).normalize();
    g.zones = new Map([['11,16,1', 'blue']]);
    const adjacent = g.pick(0, 0);
    assert.deepEqual(adjacent.cell, { x: 11, y: 16, z: 1 });
    assert.equal(g.unitAt(0, 0), ally, 'the ray grazes the padded selection area');
    assert.equal(g.unitAt(0, 0, adjacent), null, 'the neighboring tile center remains available');
});

test('switching characters during shot playback restores movement under an automatic camera cut', async () => {
    const battle = droneArena();
    const first = battle.unit('p0'), next = battle.unit('p1');
    const g = Object.assign(Object.create(Game.prototype), {
        battle, selected: first.id, mode: { kind: 'shoot' }, cutLevel: next.z + 9,
        options: { autoNext: true }, cameraDirector: {}, discoveryVisible: new Set(),
        session: { local: true, submit() {
            first.ap = 0;
            return { ok: true, events: [{ t: 'shot' }] };
        } },
        overlays: { clearRange() {}, clearPath() {}, showCover() {}, showZones() {} },
        hud: { cursorTip() {}, refresh() {} },
        settleViews() { this.refreshRange(); this.zonesAtSettle = this.zones; }
    });
    g.player = new EventPlayer(g);
    g.player.play = async () => {
        g.selected = next.id;
        g.mode = { kind: 'move' };
        g.refreshRange();
        assert.equal(g.zones, null);
    };
    await g.intent({ type: 'shoot' });
    assert.ok(g.zonesAtSettle?.size > 0);
    assert.equal(g.selected, next.id);
    assert.ok(g.canAct());
    const to = { x: next.x - 1, y: next.y, z: next.z };
    assert.ok(g.zones.has(nodeKey(to)));
    assert.ok(battle.apply({ type: 'move', unitId: next.id, to, by: '*' }).ok);

    g.selected = first.id;
    g.select = () => assert.fail('auto-next replaced a manual selection');
    const handoff = g.afterUnitAction(first);
    g.selected = next.id;
    await handoff;
});

test('both shotguns can hit beyond 15 cells with reduced damage and wider spread', () => {
    assert.equal(shotRange(WEAPONS.firelance), WEAPONS.firelance.maxRange);
    for (const weaponId of ['blunderbuss', 'auto_shotgun']) {
        const battle = droneArena(), u = battle.unit('p0');
        const w = WEAPONS[weaponId];
        const enemy = battle.units.find(t => t.side === 'enemy' && !t.drone);
        Object.assign(u, { x: 3, y: 20 });
        Object.assign(enemy, { x: 23, y: 20 });
        u.weapon = weaponId;
        u.weapons = [weaponId];
        u.ammo[weaponId] = w.ammo;
        const g = Object.assign(Object.create(Game.prototype), {
            battle, selected: u.id, mode: { kind: 'shoot', weaponId },
            freeAim: partCentre(enemy, 'torso'),
            intent: i => battle.apply({ ...i, unitId: u.id, by: '*' })
        });
        const tel = g.aimTelemetry();
        assert.equal(tel.outOfRange, false);
        assert.ok(tel.spread > battle.spreadFor(u, w, {x: 7, y: 20}).spread);
        assert.ok(bulletDamageSummary(w, 20).perRound < bulletDamageSummary(w, 15).perRound);
        assert.ok(bulletDamageSummary(w, 15).perRound < bulletDamageSummary(w, 5).perRound);
        const hp = enemy.hp;
        const result = g.confirmFire();
        assert.ok(result.ok, result.reason);
        const shot = result.events.find(e => e.t === 'shot');
        assert.deepEqual(shot.aim, g.freeAim);
        assert.equal(shot.projectiles.length, w.pellets);
        assert.ok(tel.anyHit > 0.3, `${weaponId} ${tel.anyHit}`);
    }
});

test('Bug #2: killing a Search Drone (animator: null) settles cleanly and allows immediate follow-up shooting', async () => {
    const b = droneArena();
    const u = b.unit('p0');
    const drone = b.units.find(x => x.drone && x.side === 'enemy');
    const cultist = b.units.find(x => !x.drone && x.side === 'enemy');
    assert.ok(drone && cultist);

    drone.hp = 1;
    drone.parts.torso.hp = 1;

    let hudRefreshes = 0, targetRefreshes = 0;
    let settled = false;
    const stubAnimator = { play() {} };
    const stubMesh = { position: { copy() {}, lerp() {}, set() {} }, visible: true, scale: { setScalar() {}, set() {} } };

    const views = new Map(b.units.map(unit => [
        unit.id,
        {
            unit,
            animator: unit.drone ? null : stubAnimator,
            group: { ...stubMesh },
            snap() {},
            drawBar() {},
            flash() {},
            flashStatus() {},
            face() {},
            worldPosition() { return new THREE.Vector3(unit.x + 0.5, unit.z + 1, unit.y + 0.5); },
            aimAt() {},
            stepOut() {},
            stepBack() {}
        }
    ]));

    const g = {
        battle: b,
        views,
        actionPending: false,
        aiRunning: false,
        discoveryVisible: new Set(),
        sightings: new Map(),
        mode: { kind: 'shoot', weaponId: 'repeater', fireMode: 'single' },
        selected: u.id,
        framedTargetId: drone.id,
        aimPick: { unitId: drone.id, part: 'torso' },
        aimTelemetryCache: new Map(),
        partChanceCache: new Map(),
        session: { submit(intent) { return b.apply(intent); } },
        scene: { flash() {}, shake() {}, hitStop() {} },
        audio: new Proxy({}, { get: () => () => {} }),
        fx: new Proxy({}, { get: () => () => {} }),
        cameraDirector: {
            beginAction() {},
            commitAim() {},
            completeAction: () => Promise.resolve(),
            focus() {},
            snap() {},
            phase: 'prepare'
        },
        cutins: null,
        voxelView: { flush() { return false; }, interiorVisibility: { hiddenAt: () => false } },
        lanterns: { scan() {} },
        overlays: { clearAll() {}, clearPath() {}, clearRange() {}, showCover() {}, showAlerts() {}, showPath() {}, setHover() {}, showOverwatch() {}, showObjective() {} },
        hud: {
            equipment: { open: false },
            refresh() { hudRefreshes++; this.renderTargets(); this.renderTarget(); },
            renderTargets() { targetRefreshes++; },
            renderTarget() { targetRefreshes++; },
            cursorTip() {},
            toast() {},
            autoEndBar() {}
        },
        debug: { refresh() {} },
        cancelAutoEnd() {},
        setLevel() {},
        onOutcome() {},
        afterUnitAction() {},
        updateEnemyVisibility() {},
        refreshZones() {},
        refreshRange() {},
        applyCutForUnit() {},
        updateReticle() {},
        isVisible: () => true,
        selectedUnit: () => b.unit(g.selected),
        canAct() { return Game.prototype.canAct.call(this); },
        keepsAim: Game.prototype.keepsAim,
        controllable: unit => unit?.side === 'player',
        visibleTargets: () => b.enemiesOf(u).filter(t => !t.dead),
        aimOrigin: unit => ({ x: unit.x + 0.5, y: unit.y + 0.5, h: unit.z + 2.4 }),
        aimMuzzle: (unit, pt) => ({ x: unit.x + 0.5, y: unit.y + 0.5, h: unit.z + 2.4 }),
        defaultAimPoint: unit => ({ x: unit.x + 0.5, y: unit.y - 4.5, h: unit.z + 2 }),
        aim: { snap() {}, clear() {} },
        frameAim() {},
        updateAimPick() {},
        enterTargeting() { Game.prototype.enterTargeting.call(this); },
        setMode(m) {
            this.mode = m;
            this.aimPick = null;
            this.framedTargetId = null;
            this.aimTelemetryCache = null;
            if (m.kind === 'shoot') this.enterTargeting();
        },
        settleViews() { settled = true; Game.prototype.settleViews.call(this); },
        freeAim: { x: drone.x + 0.5, y: drone.y + 0.5, h: drone.z + 2.8 }
    };
    g.player = new EventPlayer(g);

    const p1 = Game.prototype.intent.call(g, {
        type: 'shoot',
        unitId: u.id,
        weaponId: 'repeater',
        fireMode: 'single',
        aim: { point: partCentre(drone, 'torso') }
    });
    await p1;

    assert.ok(drone.dead, 'Search Drone was destroyed cleanly');
    assert.ok(settled, 'settleViews ran cleanly even with drone.animator === null');
    assert.equal(g.actionPending, false, 'actionPending returned to false (not locked)');
    assert.equal(g.player.busy, false, 'EventPlayer queue unlocked');
    assert.notEqual(g.framedTargetId, drone.id, 'dead drone cleared from framedTargetId');
    assert.equal(g.framedTargetId, cultist.id, 'targeting automatically shifted to surviving hostile');
    assert.ok(hudRefreshes > 0 && targetRefreshes > 0);
    assert.equal(g.canAct(), true, 'player can immediately act again after killing drone');

    g.cameraDirector.aimContinuity = true;
    g.cameraDirector.aimUnitId = u.id;
    assert.ok(u.ap >= b.shotAp(u, WEAPONS.repeater), 'soldier still has AP for follow-up shot');
    const hpBefore = cultist.hp;
    const p2 = Game.prototype.intent.call(g, {
        type: 'shoot',
        unitId: u.id,
        weaponId: 'repeater',
        fireMode: 'burst',
        aim: { unitId: cultist.id, part: 'torso' }
    });
    await p2;
    assert.equal(g.actionPending, false, 'follow-up shot resolved cleanly');
    assert.ok(cultist.hp < hpBefore || u.ammo.repeater < 29, 'follow-up shot actually fired and spent ammo');
});

test('fog-hidden enemy moves snap immediately without awaiting walk loops and enemy ballistic cut-ins stay live', async () => {
    const snaps = [];
    let vis = null;
    let cutinPlayed = 0;
    const enemy = { id: 'e0', side: 'enemy', x: 2, y: 2, z: 1, weapons: ['musket'], weapon: 'musket' };
    const view = {
        id: 'e0',
        unit: enemy,
        group: { scale: { y: 1 } },
        animator: { play() {} },
        face() {},
        setCell(x, y, z) { snaps.push({ x, y, z }); },
        setVisible(v) { vis = v; }
    };
    const g = {
        fog: true,
        discoveryVisible: new Set(),
        battle: { unit: id => (id === 'e0' ? enemy : null), unitsOf: () => [] },
        views: new Map([['e0', view]]),
        voxelView: { flush() {}, interiorVisibility: { hiddenAt: () => false } },
        fx: new Proxy({}, { get: () => () => {} }),
        audio: new Proxy({}, { get: () => () => {} }),
        hud: { log() {}, banner() {}, refresh() {} },
        options: { followCamera: false },
        cutins: { async play() { cutinPlayed++; } },
        isVisible: () => true,
        focusUnit() {},
        focusFloor() {},
        settleViews() {}
    };
    const player = new EventPlayer(g);
    const t0 = performance.now();
    await player.play({
        t: 'move',
        unitId: 'e0',
        path: [{ x: 2, y: 2, z: 1 }, { x: 5, y: 2, z: 1 }, { x: 8, y: 8, z: 1 }]
    });
    const elapsed = performance.now() - t0;
    assert.equal(snaps.length, 1, 'snaps directly to destination');
    assert.deepEqual(snaps[0], { x: 8, y: 8, z: 1 });
    assert.equal(vis, false, 'remains hidden in fog');
    assert.ok(elapsed < 80, `instant snap completed in ${elapsed.toFixed(1)}ms`);

    await player.play({ t: 'cutin', unitId: 'e0', weaponId: 'musket', kind: 'shot', targetIds: [] });
    assert.equal(cutinPlayed, 0, 'routine enemy shot does not trigger blocking 2D cut-in');
});

test('UX flow: clicking a visible enemy in move mode aims directly or warns when empty/spent; Skip Action sits last in slotsFor', () => {
    const b = droneArena();
    const u = b.unit('p0'), enemy = b.unit('e1');
    const aimed = [];
    const toasts = [];
    const g = {
        battle: b,
        mode: { kind: 'move' },
        selected: u.id,
        zones: new Map(),
        search: null,
        dragging: null,
        debug: { tool: null, manualEnemy: false },
        hud: { equipment: { open: false }, toast(msg) { toasts.push(msg); } },
        actionPending: false,
        aiRunning: false,
        session: { local: true },
        player: { idle: () => true },
        selectedUnit: () => u,
        canAct: () => true,
        controllable: unit => unit?.side === 'player',
        isVisible: () => true,
        pick: () => ({ cell: { x: enemy.x, y: enemy.y, z: enemy.z } }),
        onOwnBody: Game.prototype.onOwnBody,
        unitAt: () => enemy,
        nearestDoor: () => null,
        formationSlotAt: () => -1,
        setMode(m) { this.mode = m; },
        aimAtTarget(id) { aimed.push(id); },
        spotAt() { return null; },
        intent() {}
    };

    Game.prototype.onClick.call(g, { clientX: 400, clientY: 300, shiftKey: false });
    assert.deepEqual(aimed, [enemy.id], 'clicking a visible hostile in move mode frames shoulder aim on it');

    u.ammo[u.weapon] = 0;
    Game.prototype.onClick.call(g, { clientX: 400, clientY: 300, shiftKey: false });
    assert.match(toasts.at(-1), /reload/i);

    u.ammo[u.weapon] = 9;
    u.ap = 0;
    Game.prototype.onClick.call(g, { clientX: 400, clientY: 300, shiftKey: false });
    assert.match(toasts.at(-1), /AP/i);

    u.ap = 4;
    const slots = Hud.prototype.slotsFor.call({ game: g }, u);
    assert.equal(slots.at(-1).act, 'wait');
    assert.equal(slots.at(-1).name, 'Skip Action');
});

test('destroying a tree voxel prevents KitView from redrawing the intact whole tree piece (no tree regrowth)', () => {
    const pieces = buildAllPieces();
    const fakeKit = { piece: id => { id = id.replace(/@sharp$/, ''); return pieces.get(id) || pieces.get(`${id}#0`); }, material: () => new THREE.MeshBasicMaterial() };
    const m = MAPS.find(d => d.id === 'cedar-close').build({ seed: 1 });
    const entry = Object.entries(m.visual.hints).find(([, h]) => h.tree && h.cells?.length > 1);
    assert.ok(entry, 'cedar-close has a tree hint');
    const [ak, tree] = entry;
    const nonAnchor = tree.cells.find(c => c !== ak && m.store.get(...c.split(',').map(Number)) !== AIR);
    assert.ok(nonAnchor, 'tree has a foliage/non-anchor cell');

    const s2 = m.store.clone();
    const [fx, fy, fz] = nonAnchor.split(',').map(Number);
    destroyVoxel(s2, fx, fy, fz);
    const view = new KitView(fakeKit, []);
    view.setVisual(m.visual);

    const [ax, ay, az] = ak.split(',').map(Number);
    const cx = Math.floor(ax / CHUNK), cy = Math.floor(ay / CHUNK), cz = Math.floor(az / CHUNK);
    const meshes = view.buildChunk(s2, cx, cy, cz, { cutZ: Infinity });
    const wholeTreeGeos = new Set((pieces.get(tree.piece) || []).map(p => p.geometry));
    const drawnWholeTree = meshes.some(mesh => wholeTreeGeos.has(mesh.geometry));
    assert.equal(drawnWholeTree, false, 'scarred/damaged tree renders surviving fragments instead of the intact tree mesh');
});

test('BuildingView.lastChanged and VoxelView.rebuildBoxes only rebuild chunks around changed buildings', () => {
    const store = new VoxelStore(36, 20, 8);
    store.fill(0, 0, 0, 35, 19, 1, 'concrete');
    const b1 = { id: 'west', x0: 2, y0: 4, w: 6, d: 6, baseZ: 1, storeys: 2, top: 7 };
    const b2 = { id: 'east', x0: 24, y0: 4, w: 6, d: 6, baseZ: 1, storeys: 2, top: 7 };
    const bv = new BuildingView({ store, buildings: [b1, b2] });

    assert.ok(bv.update({ unit: { x: 1, y: 6, z: 1 }, mode: 'auto', cutZ: Infinity }));
    assert.deepEqual(bv.lastChanged.map(b => b.id), ['west']);

    const rebuilt = [];
    const vvStub = {
        store,
        deps: new Map(),
        rebuild(k) { rebuilt.push(k); },
        refreshConcealment() {},
        rebuildAll() { throw Error('should not rebuild whole map'); }
    };
    VoxelView.prototype.rebuildBoxes.call(vvStub, bv.lastChanged);
    assert.ok(rebuilt.length > 0, 'rebuilt chunks around changed building');
    assert.ok(rebuilt.every(k => Number(k.split(',')[0]) <= 1), `did not rebuild distant east building chunks (${rebuilt})`);
});

test('fog-hidden enemy shots/throws/deaths skip animation holds and elevated enemy cutin keeps target storey', async () => {
    const enemy = { id: 'e0', side: 'enemy', x: 2, y: 2, z: 7, weapons: ['shortbow'], weapon: 'shortbow' };
    const squad = { id: 'p0', side: 'player', x: 20, y: 20, z: 1, weapons: ['repeater'], weapon: 'repeater' };
    const focusFloorCalls = [];
    let tracerCalls = 0;
    const g = {
        fog: true,
        discoveryVisible: new Set(),
        battle: {
            unit: id => (id === 'e0' ? enemy : id === 'p0' ? squad : null),
            unitsOf: s => (s === 'player' ? [squad] : [enemy])
        },
        views: new Map([
            ['e0', { id: 'e0', unit: enemy, group: { scale: { y: 1 } }, animator: { play() {} }, drawBar() {}, worldPosition: () => new THREE.Vector3(2.5, 8, 2.5) }],
            ['p0', { id: 'p0', unit: squad, group: { scale: { y: 1 } }, animator: { play() {} }, drawBar() {}, worldPosition: () => new THREE.Vector3(20.5, 2, 20.5) }]
        ]),
        voxelView: { flush() {} },
        fx: { tracer() { tracerCalls++; }, flash() {}, impact() {}, defeat() {}, float() {}, syncField() {} },
        audio: new Proxy({}, { get: () => () => {} }),
        hud: { log() {}, banner() {}, refresh() {} },
        options: { followCamera: true },
        cutins: { async play() {} },
        isVisible: u => u.id === 'p0',
        focusUnit() {},
        focusFloor(...args) { focusFloorCalls.push(args); },
        settleViews() {}
    };
    const player = new EventPlayer(g);
    const t0 = performance.now();
    await player.play({ t: 'shot', unitId: 'e0', weaponId: 'shortbow', muzzle: { x: 2.5, y: 2.5, h: 9 }, aim: { x: 8, y: 8, h: 9 }, rounds: 1, projectiles: [{ to: { x: 8, y: 8, h: 9 }, kind: 'none' }] });
    await player.play({ t: 'throw', unitId: 'e0', points: [{ x: 2.5, y: 2.5, h: 9 }, { x: 5.5, y: 5.5, h: 8 }] });
    await player.play({ t: 'death', unitId: 'e0' });
    const elapsed = performance.now() - t0;
    assert.equal(tracerCalls, 0, 'no off-screen tracers spawned for hidden enemy shot');
    assert.ok(elapsed < 60, `hidden enemy actions resolved immediately in ${elapsed.toFixed(1)}ms`);

    await player.play({ t: 'cutin', unitId: 'e0', targetIds: ['p0'], weaponId: 'shortbow', kind: 'breach' });
    assert.equal(focusFloorCalls.length, 1);
    assert.deepEqual(focusFloorCalls[0].map(u => u?.id), ['p0'], 'cutin focuses targeted player floor instead of elevated shooter');
});

test('throw/overwatch picking reaches street tiles from Floor 2 (cutLevel = 7) and throwCell resolves obstacles/units', () => {
    const store = new VoxelStore(20, 20, 12);
    store.fill(0, 0, 0, 19, 19, 1, 'concrete');
    for (let y = 10; y <= 16; y++) for (let x = 10; x <= 16; x++) {
        store.setKey(x, y, 4, 'oak_floor');
        store.setKey(x, y, 7, 'roof');
    }
    store.setKey(4, 4, 2, 'tree_trunk');
    const origin = new THREE.Vector3(5.5, 10, 12);
    const target = new THREE.Vector3(5.5, 2, 5.5);
    const dir = target.clone().sub(origin).normalize();
    const g = {
        battle: { store },
        cutLevel: 7, levelSource: 'manual',
        buildingView: null,
        search: { costs: new Map() },
        zones: new Map(),
        mode: { kind: 'throw', itemId: 'frag_grenade' },
        selectedUnit: () => ({ id: 'p0', x: 2, y: 5, z: 1 }),
        scene: { rayAt: () => ({ ray: { origin, direction: dir } }) }
    };

    const throwHit = Game.prototype.pick.call(g, 400, 400);
    assert.deepEqual(throwHit?.cell, { x: 5, y: 5, z: 1 }, 'throw mode picks street ground tile under Floor 2 cut');

    g.mode = { kind: 'overwatch' };
    const watchHit = Game.prototype.pick.call(g, 400, 400);
    assert.deepEqual(watchHit?.cell, { x: 5, y: 5, z: 1 }, 'overwatch mode picks street ground tile under Floor 2 cut');

    g.mode = { kind: 'move' };
    const moveMiss = Game.prototype.pick.call(g, 400, 400);
    assert.equal(moveMiss, null, 'move mode preserves preferredFloor filtering when tile is unreachable');
    g.levelSource = null;
    assert.deepEqual(Game.prototype.pick.call(g, 400, 400)?.cell, throwHit.cell, 'automatic zoom keeps the street selectable');

    assert.deepEqual(
        Game.prototype.throwCell.call(g, { cell: null, voxel: { x: 4, y: 4, z: 2 } }, null),
        { x: 4, y: 4, z: 1 },
        'throwCell resolves solid obstacle voxel down to standable ground surface'
    );
    assert.deepEqual(
        Game.prototype.throwCell.call(g, null, { id: 'e0', x: 7, y: 6, z: 1 }),
        { x: 7, y: 6, z: 1 },
        'throwCell falls back to hovered unit cell'
    );
});

test('exiting 3D shoot mode and focusFloor preserve manual Floor 1 lock while lifting if unit climbs above cut', () => {
    const store = new VoxelStore(20, 20, 12);
    store.fill(0, 0, 0, 19, 19, 1, 'concrete');
    const mission = { meta: { streetDatum: 1, cutLevels: [4, 7, Infinity] }, store, buildings: [{ id: 'b0', x0: 10, y0: 10, w: 6, d: 6, storeys: 2 }] };
    const outdoorUnit = { id: 'p0', side: 'player', x: 2, y: 2, z: 1, facing: 'e', weapon: 'repeater', weapons: ['repeater'], ap: 4, ammo: { repeater: 30 } };
    const floor1Unit = { id: 'p1', side: 'player', x: 12, y: 12, z: 1, facing: 'e', weapon: 'repeater', weapons: ['repeater'], ap: 4, ammo: { repeater: 30 } };
    const floor2Unit = { id: 'p2', side: 'player', x: 12, y: 12, z: 4, facing: 'e', weapon: 'repeater', weapons: ['repeater'], ap: 4, ammo: { repeater: 30 } };

    const g = Object.create(Game.prototype);
    Object.assign(g, {
        battle: { mission, store, units: [outdoorUnit, floor1Unit, floor2Unit], enemiesOf: () => [], unit: () => null },
        options: { buildingView: 'auto', followCamera: true },
        mode: { kind: 'move' },
        selected: outdoorUnit.id,
        cutLevel: 4,
        levelLocked: true,
        levelSource: 'manual',
        preAimFloor: null,
        views: new Map(),
        overlays: { clearAim() {}, clearPath() {}, showCover() {}, clearRange() {} },
        hud: {
            el: () => ({ classList: { contains: () => true, add() {} } }),
            hidePanel() {},
            refresh() {}
        },
        audio: { play() {} },
        aimPointer: { locked: false, release() {}, setEnabled() {} },
        aim: { snap() {}, clear() {} },
        cameraDirector: { phase: null, prepareAim() {}, track() {}, end() {} },
        cutins: { beginAim() {} },
        scene: { setCut() {}, rig: { distanceTarget: 27, minLayerHeight: 2 }, renderer: { domElement: { classList: { toggle() {} } } } },
        cancelAutoEnd() {},
        refreshBuildingView() {},
        refreshRange() {},
        selectedUnit: () => outdoorUnit
    });

    g.setMode({ kind: 'shoot', weaponId: 'repeater' });
    assert.equal(g.cutLevel, Infinity, 'entering shoot mode shows full map (Infinity)');
    assert.deepEqual(g.preAimFloor, { cutLevel: 4, levelLocked: true, levelSource: 'manual' });

    g.setMode({ kind: 'shoot', weaponId: 'repeater', fireMode: 'single' });
    assert.equal(g.preAimFloor.cutLevel, 4);

    g.setMode({ kind: 'move' });
    assert.equal(g.cutLevel, 4);
    assert.equal(g.levelLocked, true);
    assert.equal(g.levelSource, 'manual');

    g.focusFloor(outdoorUnit);
    assert.equal(g.cutLevel, 4);
    assert.equal(g.levelSource, 'manual');
    g.focusFloor(floor1Unit);
    assert.equal(g.cutLevel, 4);
    assert.equal(g.levelSource, 'manual');

    g.focusFloor(floor2Unit);
    assert.equal(g.cutLevel, 7);
});

test('unitCutLevel returns null on open-sky canal/sunken basin terrain and triggers base cut only underground', () => {
    const mission = {
        meta: {
            streetDatum: 4,
            cutLevels: [4, 7, 10, Infinity],
            underground: { cells: [{ x: 18, y: 18 }] }
        },
        buildings: [{ x0: 2, y0: 2, w: 6, d: 6, storeys: 2 }]
    };
    assert.equal(unitCutLevel(mission, { x: 10, y: 12, z: 2 }), null, 'open-sky sunken basin does not clip buildings');
    assert.equal(unitCutLevel(mission, { x: 12, y: 12, z: 3 }), null, 'open-sky canal towpath does not clip buildings');
    assert.equal(unitCutLevel(mission, { x: 18, y: 18, z: 2 }), 4, 'underground subway tunnel triggers street datum cutaway');
    assert.equal(unitCutLevel(mission, { x: 10, y: 12, z: 1 }), 4, 'z <= 1 subsurface triggers street datum cutaway');
});

test('spotted enemy actions zoom and tilt to top-down turntable framing without 2D overlays, and hidden enemies stay ignored', async () => {
    const { CameraRig } = await import('../CameraRig.js');
    const enemy = { id: 'e0', side: 'enemy', name: 'Gunman', x: 6, y: 6, z: 1, facing: 's', weapons: ['musket'], weapon: 'musket' };
    const squad = { id: 'p0', side: 'player', name: 'Ranger', x: 14, y: 10, z: 1 };
    const rig = new CameraRig(16 / 9);
    rig.target.set(2, 2, 2);
    const saved = rig.saveView();
    const yaw0 = rig.yaw, pitch0 = rig.pitch(), dist0 = rig.distance;
    const actorCalls = [], animatorPlays = [], floorFocus = [];
    let cameraBegins = 0, cameraEnds = 0, cutinPlays = 0, visibleFlag = false;
    const enemySpan = { textContent: 'ENEMY ACTIVITY' };
    const eView = {
        id: 'e0', unit: enemy, pos: new THREE.Vector3(6.5, 2, 6.5), group: { scale: { y: 1 } },
        animator: { play: c => animatorPlays.push(c) },
        face() {}, drawBar() {}, worldPosition: () => new THREE.Vector3(6.5, 2, 6.5),
        setActiveActor: (mode, label) => actorCalls.push([mode, label])
    };
    const pView = {
        id: 'p0', unit: squad, pos: new THREE.Vector3(14.5, 2, 10.5), group: { scale: { y: 1 } },
        animator: { play() {} }, face() {}, drawBar() {}, worldPosition: () => new THREE.Vector3(14.5, 2, 10.5)
    };
    const g = {
        fog: true,
        discoveryVisible: new Set(['e0']),
        battle: {
            unit: id => (id === 'e0' ? enemy : id === 'p0' ? squad : null),
            unitsOf: s => (s === 'player' ? [squad] : [enemy])
        },
        views: new Map([['e0', eView], ['p0', pView]]),
        options: { followCamera: true },
        scene: { rig, target: rig.target, glideTo: (v, spd) => rig.glideTo(v, spd) },
        cameraDirector: {
            active: true, phase: 'action',
            begin() { cameraBegins++; },
            end() { cameraEnds++; this.active = false; this.phase = null; }
        },
        cutins: { async play() { cutinPlays++; } },
        fx: new Proxy({}, { get: () => () => {} }),
        audio: new Proxy({}, { get: () => () => {} }),
        hud: {
            el: s => (s === '.enemyturn span' ? enemySpan : null),
            log() {}, banner() {}, refresh() {},
            setEnemyActivity(text) { Hud.prototype.setEnemyActivity.call(this, text); }
        },
        isVisible: () => visibleFlag,
        focusFloor: u => floorFocus.push(u.id),
        settleViews() {}
    };
    const player = new EventPlayer(g);
    player.speed = 100;

    await player.play({ t: 'cutin', unitId: 'e0', weaponId: 'musket', kind: 'shot', targetIds: [] });
    rig.update(0.2);
    assert.equal(rig.topDownActive, false, 'hidden enemy does not activate top-down zoom');
    assert.equal(rig.distance, dist0);
    assert.equal(rig.pitch(), pitch0);

    visibleFlag = true;
    for (const kind of ['shot', 'burst', 'heavy', 'melee', 'throw', 'skill', 'breach']) {
        g.cameraDirector.active = true;
        await player.play({ t: 'cutin', unitId: 'e0', weaponId: 'musket', itemId: 'powder_bomb', abilityId: 'rally', kind, targetIds: ['p0'] });
    }
    rig.update(0.2);
    assert.equal(cutinPlays, 0, 'no 2D cut-in overlays for any enemy action kind');
    assert.equal(cameraBegins, 0, 'no cameraDirector angle switch on enemy cutins');
    assert.equal(cameraEnds, 8, 'active 3D cameraDirector is closed for enemy actions');
    assert.ok(animatorPlays.includes('aim'), 'ballistic enemy cutin poses shooter to aim');
    assert.ok(actorCalls.some(([m, l]) => m === 'shoot' && /gunman/i.test(l)), 'highlights shooting enemy');
    assert.match(enemySpan.textContent, /gunman/i);
    assert.ok(rig.target.x > 2 && rig.target.z > 2, 'overview camera glides smoothly toward enemy action');
    assert.equal(rig.topDownActive, true, 'spotted enemy activates top-down focus');
    assert.ok(rig.distance < dist0, 'spotted enemy zooms camera closer');
    assert.ok(rig.pitch() > pitch0, 'spotted enemy tilts camera steeper toward top-down');
    assert.ok(Math.abs(rig.yaw - yaw0) > 0.01, 'applies fluid dynamic turntable yaw motion');
    assert.ok(floorFocus.includes('p0'));

    rig.restoreView(saved);
    for (let i = 0; i < 6; i++) rig.update(0.25);
    assert.equal(rig.topDownActive, false);
    assert.ok(Math.abs(rig.yaw - yaw0) < 0.02);
    assert.ok(Math.abs(rig.pitch() - pitch0) < 0.02);
    assert.ok(Math.abs(rig.distance - dist0) < 0.25);
});

test('visible enemy shot highlights shooter with a callout ring and no line, then clears after queue drains; enemy moves track smoothly on overview', async () => {
    const enemy = { id: 'e0', side: 'enemy', name: 'Raider', x: 2, y: 4, z: 1, weapons: ['musket'], weapon: 'musket' };
    const actorCalls = [], pulses = [], rings = [], lines = [], tracers = [], glides = [];
    const eView = {
        id: 'e0', unit: enemy, pos: new THREE.Vector3(2.5, 2, 4.5), visualZ: 1,
        group: { scale: { y: 1 } },
        animator: { play() {} },
        face() {}, drawBar() {},
        setCell(x, y, z) { this.pos.set(x + 0.5, z + 1, y + 0.5); },
        setVisible() {},
        worldPosition() { return this.pos.clone(); },
        setActiveActor: (mode, label) => actorCalls.push([mode, label]),
        pulseAction: kind => pulses.push(kind)
    };
    const g = {
        fog: true,
        discoveryVisible: new Set(['e0']),
        battle: { unit: id => (id === 'e0' ? enemy : null), unitsOf: () => [] },
        views: new Map([['e0', eView]]),
        voxelView: { flush() {}, interiorVisibility: { hiddenAt: () => false } },
        cameraDirector: { phase: null, active: false },
        options: { followCamera: true },
        scene: { glideTo: (pos, spd) => glides.push({ pos, spd }), shake: 0 },
        fx: {
            calloutRing: (...a) => rings.push(a),
            shotLine: (...a) => lines.push(a),
            tracer: (...a) => tracers.push(a),
            flash() {}, impact() {}, float() {}
        },
        audio: new Proxy({}, { get: () => () => {} }),
        hud: { log() {}, banner() {}, refresh() {}, setEnemyActivity(t) { g.hudText = t; } },
        isVisible: () => true,
        focusFloor() {},
        settleViews() {}
    };
    const player = new EventPlayer(g);
    player.speed = 500;
    player.enqueue([
        { t: 'move', unitId: 'e0', path: [{ x: 2, y: 4, z: 1 }, { x: 4, y: 4, z: 1 }, { x: 6, y: 4, z: 1 }] },
        { t: 'shot', unitId: 'e0', weaponId: 'musket', muzzle: { x: 6.5, y: 4.5, h: 2.3 }, aim: { x: 12.5, y: 4.5, h: 2.0 }, rounds: 1, projectiles: [{ to: { x: 12.5, y: 4.5, h: 2.0 }, kind: 'none' }] }
    ]);
    await player.whenIdle();
    assert.ok(glides.length >= 1, 'visible enemy movement tracks via overview glide');
    assert.equal(rings.length, 1, 'emits overview calloutRing on enemy shot');
    assert.equal(lines.length, 0, 'only the tracer flies, no line is drawn over the shot');
    assert.equal(tracers.length, 1);
    assert.ok(pulses.includes('fire'), 'triggers sprite fire recoil pulse');
    assert.ok(actorCalls.some(([m]) => m === 'shoot'), 'highlighted enemy shooter');
    assert.equal(actorCalls.at(-1)[0], null, 'pump() clears active enemy highlight when queue finishes');
    assert.equal(g.activeEnemyLabel, null);
    assert.equal(g.hudText, null);
});

test('R rotates strike orientation through 4 directions, EventPlayer never plays 2D player cut-ins, and Fx/LightField/VoxelView stay fast & pooled', async () => {

    let shownArgs = null, refreshed = 0;
    const g = Object.create(Game.prototype);
    const u = { id: 'p0', side: 'player', x: 10, y: 10, z: 1 };
    Object.assign(g, {
        battle: { round: 2, unit: id => (id === 'p0' ? u : null), store: new VoxelStore(24, 24, 8), mission: { meta: { streetDatum: 1 } }, validate: () => null },
        mode: { kind: 'ability', abilityId: 'carpet_bomb', strikeDir: 0 },
        hoverCell: { x: 18, y: 18, z: 1 },
        cutLevel: Infinity,
        selectedUnit: () => u,
        overlays: { showStrikeArea: (cells, valid, y, meta) => { shownArgs = { cells, valid, y, meta }; } },
        hud: { equipment: { open: false }, refresh() { refreshed++; }, pickPanelItem() { return false; }, triggerSlot() {} },
        debug: { onKey: () => false },
        aimPointer: { release() {} }
    });
    assert.equal(g.isStrikeMode(), true);
    const ePrev = { key: 'r', preventDefault() { this.prevented = true; }, target: { tagName: 'CANVAS' }, ctrlKey: false, metaKey: false };
    g.onKey(ePrev);
    assert.equal(g.mode.strikeDir, 1);
    assert.ok(ePrev.prevented && Math.abs((shownArgs?.meta?.axis?.ax ?? 0) - Math.SQRT1_2) < 1e-6);
    g.onKey({ ...ePrev }); g.onKey({ ...ePrev }); g.onKey({ ...ePrev });
    assert.equal(g.mode.strikeDir, 0, 'cycles 0 -> 1 -> 2 -> 3 -> 0');

    let cutinCalls = 0;
    const clips = [];
    const pView = { unit: u, animator: { play: c => clips.push(c) }, face() {}, worldPosition: () => new THREE.Vector3(10.5, 2, 10.5) };
    const player = new EventPlayer({
        battle: { unit: id => (id === 'p0' ? u : null) },
        views: new Map([['p0', pView]]),
        cutins: { play() { cutinCalls++; } },
        fx: { calloutRing() {}, shotLine() {} },
        scene: { glideTo() {} },
        options: { followCamera: false },
        hud: { log() {}, refresh() {} },
        focusFloor() {},
        settleViews() {}
    });
    player.speed = 100;
    await player.play({ t: 'cutin', unitId: 'p0', kind: 'throw', itemId: 'powder_bomb' });
    assert.equal(cutinCalls, 0, 'no 2D sprite cut-ins for player actions');
    assert.ok(clips.includes('throw'), 'plays 3D throw clip on HumanoidModel animator');

    const sceneObj = new THREE.Scene();
    const fx = new Fx({ scene: sceneObj, clipping: [], shake: 0 }, null);
    const lightsBefore = sceneObj.children.filter(c => c.isPointLight).length;
    fx.explosion({ x: 5, y: 5, h: 2 }, 3, 'fire');
    fx.explosion({ x: 7, y: 7, h: 2 }, 3, 'fire');
    fx.explosion({ x: 9, y: 9, h: 2 }, 3, 'fire');
    fx.explosion({ x: 11, y: 11, h: 2 }, 3, 'fire');
    assert.equal(sceneObj.children.filter(c => c.isPointLight).length, lightsBefore, 'explosion lights reuse fixed pool');

    const store = new VoxelStore(24, 24, 8);
    store.fill(0, 0, 0, 23, 23, 1, 'concrete');
    store.set(5, 5, 2, MAT.lantern);
    const lf = new LightField(store);
    lf.flush();
    assert.ok(lf.at(5, 5, 2) > 0, 'LightField computes lantern emissive propagation');

    const vv = new VoxelView({ scene: new THREE.Scene(), clipping: [] }, store, null);
    vv.pendingChunks.add('0,0,0'); vv.pendingChunks.add('1,0,0');
    const order = [];
    vv.rebuild = k => { order.push(k); const t = performance.now(); while (performance.now() - t < 1.5) {} };
    vv.flush({ maxMs: 0.2, priority: ['1,0,0'] });
    assert.equal(order.length, 1, 'maxMs budget stops flush after at least 1 prioritized chunk');
    assert.equal(order[0], '1,0,0', 'rebuilds chunk closest to priority first');
    vv.tick(10);
    assert.equal(vv.pendingChunks.size, 0, 'tick finishes queued pendingChunks across frames');
});

test('bottom action bar keeps a static slot list across item/door/breach/formation changes and patches DOM nodes in place without flashing', () => {
    let curFormation = null, doorCell = null, breaches = [];
    const store = new VoxelStore(8, 8, 6);
    const unit = {
        id: 'p0', side: 'player', type: 'grenadier', owner: 'p1', name: 'Ash',
        x: 2, y: 2, z: 1, ap: 4, moveOnlyAp: 0, will: 4, weapon: 'repeater',
        weapons: ['repeater'], ammo: { repeater: 12 }, rigInventory: [],
        items: { powder_bomb: 1 }, abilities: ['brace'], statuses: [], parts: {}
    };
    const battle = {
        round: 2, intelMode: false, strikeReadyAt: 1, scanReadyAt: 1,
        shotAp: () => 2,
        skillCost: (u, a) => ({ wp: a.wp, hp: 0 }),
        breachPoints: () => breaches,
        formations: { of: () => curFormation },
        objective: null,
        store
    };
    const fakeHud = { openPanelKind: null, game: { battle, mode: { kind: 'move' }, nearestDoor: () => doorCell } };

    const baseSlots = Hud.prototype.slotsFor.call(fakeHud, unit);
    const keys0 = baseSlots.map(s => s.key);
    assert.equal(baseSlots.at(-1).act, 'wait');
    assert.ok(keys0.includes('grenades:') && keys0.includes('door:') && keys0.includes('breach:') && keys0.includes('formation:'));

    unit.items = {};
    doorCell = { x: 2, y: 3, z: 1 };
    breaches = [{ entry: 'door', x: 2, y: 3, z: 1 }];
    curFormation = { id: 'f1', template: 'wedge' };
    const changedSlots = Hud.prototype.slotsFor.call(fakeHud, unit);
    assert.deepEqual(changedSlots.map(s => s.key), keys0, 'slot keys stay identical without adding or removing buttons');
    assert.equal(changedSlots.find(s => s.key === 'grenades:').disabled, true, 'empty gear stays visible and disabled');
    assert.equal(changedSlots.find(s => s.key === 'door:').disabled, false, 'door slot enables cleanly in place');
    assert.equal(changedSlots.find(s => s.key === 'breach:').disabled, false, 'breach slot enables cleanly in place');
    assert.equal(changedSlots.find(s => s.key === 'formation:').sub, 'Wedge', 'formation slot updates label in place');

    const prevDoc = globalThis.document;
    try {
        const makeNode = tag => {
            const node = {
                tagName: tag.toUpperCase(),
                children: [],
                dataset: {},
                className: '',
                disabled: false,
                attrs: {},
                _html: '',
                _text: '',
                append(...kids) { for (const k of kids) this.children.push(k); },
                appendChild(k) { this.children.push(k); return k; },
                removeChild(k) { const idx = this.children.indexOf(k); if (idx >= 0) this.children.splice(idx, 1); },
                setAttribute(k, v) { this.attrs[k] = String(v); },
                get innerHTML() { return this._html; },
                set innerHTML(v) { this._html = String(v); },
                get textContent() { return this._text; },
                set textContent(v) { this._text = String(v); }
            };
            Object.defineProperty(node, 'lastChild', { get: () => node.children[node.children.length - 1] || null });
            Object.defineProperty(node, 'lastElementChild', { get: () => node.lastChild });
            return node;
        };
        globalThis.document = { createElement: makeNode };
        const container = makeNode('div');
        container.innerHTMLCalls = 0;
        Object.defineProperty(container, 'innerHTML', {
            get: () => '',
            set: () => { container.innerHTMLCalls++; }
        });
        Hud.prototype.renderSlots(container, baseSlots);
        const firstBtns = [...container.children];
        assert.equal(firstBtns.length, baseSlots.length);
        assert.equal(container.innerHTMLCalls, 0);

        Hud.prototype.renderSlots(container, changedSlots);
        assert.equal(container.children.length, changedSlots.length);
        for (let i = 0; i < firstBtns.length; i++) {
            assert.equal(container.children[i], firstBtns[i], `slot button ${i} DOM element reused without flicker`);
        }
        assert.equal(container.innerHTMLCalls, 0, 'container.innerHTML is never wiped on refresh');
    } finally {
        globalThis.document = prevDoc;
    }
});

test('THROWABLES use simple names, Fx.float staggers overlapping labels, and sensing marks an exact body or a rough area', () => {
    assert.equal(THROWABLES.fire_flask.name, 'Fire Grenade');
    assert.equal(THROWABLES.frost_flask.name, 'Freeze Grenade');
    assert.equal(THROWABLES.water_flask.name, 'Water Grenade');
    assert.equal(THROWABLES.gale_flask.name, 'Stun Grenade');
    assert.equal(THROWABLES.powder_bomb.name, 'Frag Grenade');
    assert.equal(THROWABLES.smoke_pot.name, 'Smoke Grenade');
    assert.equal(THROWABLES.breach_charge.name, 'Breach Charge');
    assert.equal(THROWABLES.medkit.name, 'Medkit');

    const prevDoc = globalThis.document;
    try {
        const rootChildren = [];
        globalThis.document = {
            createElement: () => ({ className: '', textContent: '', style: {}, remove() {} })
        };
        const fx = new Fx({ scene: new THREE.Scene(), clipping: [], shake: 0 }, { appendChild: el => rootChildren.push(el) });
        const at = new THREE.Vector3(5.5, 2, 5.5);
        fx.float(at, '-4 TORSO', '#ff8a8a', 40);
        fx.float(at, 'BURNING', '#ffe08a', 8);
        assert.equal(fx.floats.length, 2);
        assert.equal(fx.floats[0].el.style.fontSize, '16px', 'clamps large float font size');
        assert.equal(fx.floats[1].el.style.fontSize, '10px', 'clamps small float font size');
        assert.ok(fx.floats[1].pos.y > fx.floats[0].pos.y + 0.3, 'staggers overlapping floating labels vertically');
    } finally {
        globalThis.document = prevDoc;
    }

    const sm = new SightingMarks({ scene: new THREE.Scene() }), count = () => { let bodies = 0; const areas = []; sm.group.traverse(o => { if (o.userData.traceBody) bodies++; if (o.userData.guess) areas.push(o.userData.guess); }); return { bodies, areas }; };
    sm.showScan({ sense: 'guess', until: 5, contacts: [{ x: 8, y: 8, z: 1, r: 3, drone: false }, { x: 10, y: 10, z: 1, r: 2.2, drone: true }] });
    assert.deepEqual(count(), { bodies: 0, areas: [3, 2.2] }, 'a rough scan never shows a body');
    sm.clearScan(); assert.deepEqual(count(), { bodies: 0, areas: [] });
    const battle = { round: 1, seq: 1, units: [], store: null }, game = { battle, views: new Map(), isVisible: () => false };
    sm.showScan({ sense: 'trace', until: 2, contacts: [{ enemyId: 'e1', x: 6, y: 6, z: 1 }, { enemyId: 'e2', x: 9, y: 6, z: 1 }] }, game);
    assert.deepEqual(count(), { bodies: 2, areas: [] }, 'an exact sense shows the bodies');
    sm.showSense([{ enemyId: 'e3', x: 2, y: 2, z: 1 }], game);
    assert.equal(count().bodies, 1, 'only the last one sensed keeps its body'); assert.equal(count().areas.length, 2, 'the older ones turn into areas');
    battle.units = ['e1', 'e2', 'e3'].map(id => ({ id, side: 'enemy', hp: 5, x: 0, y: 0, z: 1 })); battle.round = 3; sm.refresh(game);
    assert.equal(count().bodies, 0, 'a body goes stale'); assert.ok(count().areas.every(r => r > 3), 'and the area grows with time');
    battle.round = 4; sm.refresh(game); assert.deepEqual(count(), { bodies: 0, areas: [] });

    const ov = new Overlays({ scene: new THREE.Scene(), clipping: [] });
    const nodes = new Map([
        ['2,2,1', { x: 2, y: 2, z: 1 }],
        ['3,2,1', { x: 3, y: 2, z: 1 }],
        ['2,3,1', { x: 2, y: 3, z: 1 }],
        ['4,2,1', { x: 4, y: 2, z: 1 }]
    ]);
    const zones = new Map([
        ['2,2,1', 'blue'],
        ['3,2,1', 'blue'],
        ['2,3,1', 'blue'],
        ['4,2,1', 'yellow']
    ]);
    ov.showZones(nodes, zones);
    const borders = [];
    ov.rangeGroup.traverse(c => { if (c.userData.connectedZoneBorder) borders.push(c.userData.connectedZoneBorder); });
    assert.deepEqual(borders.sort(), ['blue', 'yellow']);
    ov.clearRange();
    ov.showZones(nodes, zones);
    assert.ok(ov.rangeGroup.children.length >= 4, 're-shows movement zones cleanly after clearRange');
    ov.setHover({ x: 3, y: 2, z: 1 }, ZONE.blue);
    assert.equal(ov.hover.visible, true);
    assert.equal(ov.hover.material.color.getHex(), ZONE.blue);
    ov.pulse(1.0, 0.016);
});

test('the feed shows floor-tagged observations from events and zooms to the estimated location', async () => {
    const { TacticalLog } = await import('../../ui/TacticalLog.js');
    const { CameraRig } = await import('../CameraRig.js');

    const rootEl = {
        classes: new Set(),
        innerHTML: '',
        classList: {
            toggle(c, on) { if (on === undefined) { if (this.contains(c)) rootEl.classes.delete(c); else rootEl.classes.add(c); } else if (on) rootEl.classes.add(c); else rootEl.classes.delete(c); },
            contains: c => rootEl.classes.has(c)
        },
        querySelector: () => null
    };
    const log = new TacticalLog(rootEl);

    const mission = {
        store: { width: 32, depth: 32, surfaces: () => [{ z: 1 }, { z: 4 }] },
        meta: { streetDatum: 1, cutLevels: [4, 7, Infinity] },
        buildings: [
            { id: 'b0', program: 'office', x0: 8, y0: 8, w: 8, d: 8, baseZ: 1, storeys: 2, top: 7, rooms: [] }
        ]
    };
    const enemy = { id: 'e0', side: 'enemy', name: 'Scout', x: 9, y: 9, z: 4, facing: 's', dead: false };
    const squad = { id: 'p0', side: 'player', name: 'Ranger', x: 9, y: 14, z: 4, dead: false };
    const rig = new CameraRig(16 / 9);
    rig.target.set(2, 2, 2);
    const levels = [], rings = [];
    const eView = {
        id: 'e0', unit: enemy, pos: new THREE.Vector3(9.5, 5, 9.5), group: { scale: { y: 1 } },
        animator: { play() {} }, face() {}, drawBar() {}, setCell() {}, setVisible() {},
        worldPosition: () => new THREE.Vector3(9.5, 5, 9.5), setActiveActor() {}
    };
    let canSee = true;
    const g = {
        fog: true,
        discoveryVisible: new Set(),
        options: { followCamera: false, buildingView: 'auto' },
        battle: {
            round: 2,
            mission,
            unit: id => (id === 'e0' ? enemy : squad),
            unitsOf: s => (s === 'player' ? [squad] : [enemy]),
            sees: () => canSee
        },
        views: new Map([['e0', eView]]),
        scene: { rig, target: rig.target, glideTo: (v, s) => rig.glideTo(v, s) },
        fx: { calloutRing: (...args) => rings.push(args) },
        audio: new Proxy({}, { get: () => () => {} }),
        hud: {
            chatlog: log,
            log(text, cls, meta) { return log.push({ text, cls, round: g.battle.round, ...(meta || {}) }); },
            observe(obs) { return log.push({ round: g.battle.round, ...obs }); },
            refresh() {}, setEnemyActivity() {}
        },
        setLevel(lvl) { levels.push(lvl); this.cutLevel = lvl; },
        isVisible: () => canSee,
        settleViews() {}
    };

    const player = new EventPlayer(g);
    player.speed = 100;

    await player.play({ t: 'move', unitId: 'e0', path: [{ x: 9, y: 9, z: 4 }, { x: 10, y: 10, z: 4 }] });
    assert.equal(log.entries.length, 1);
    assert.match(log.entries[0].text, /Movement spotted on the 2nd floor of Office A/);
    assert.equal(log.entries[0].location.estimated, false);
    assert.match(rootEl.innerHTML, /data-act="focusLog" data-arg="1"/);
    assert.match(rootEl.innerHTML, /class="feed-place">Office A</);

    canSee = false;
    await player.play({ t: 'move', unitId: 'e0', path: [{ x: 9, y: 9, z: 4 }, { x: 9, y: 10, z: 4 }] });
    assert.equal(log.entries.length, 2);
    assert.match(log.entries[1].text, /Movement heard near .* on the 2nd floor of Office A \(~est\)/);
    assert.equal(log.entries[1].location.estimated, true);
    assert.equal(log.entries[1].location.x, 12);
    assert.equal(log.entries[1].location.y, 12);
    assert.equal(log.entries[1].location.z, 4);

    g.focusLocation = Game.prototype.focusLocation;
    g.focusLocation(log.entries[1].location, { ping: true });
    rig.update(0.4);
    assert.ok(rig.target.x > 8 && rig.target.z > 8, 'camera glides toward estimated building location');
    assert.equal(rig.topDownActive, true);
    assert.equal(levels.at(-1), 7, 'cuts building cleanly to reveal 2nd floor');
    assert.equal(rings.length, 1, 'pings the focused estimated location');

    assert.ok(rootEl.classes.has('fresh'), 'a new line lights the feed up');
    log.rest(); assert.ok(!rootEl.classes.has('fresh'), 'then it goes faint');
    assert.doesNotMatch(rootEl.innerHTML, /~est|<button[^>]*>(Close log|Copy|Sites)/, 'plain text, no menu');
    log.setMarked([2]); assert.match(rootEl.innerHTML, /feed-spot rough on" data-act="toggleMark" data-arg="2"/);
    assert.match(log.toText(), /\[R2 · INTEL\] Movement spotted on the 2nd floor of Office A/);
});

test('area marks come from the enemy turn, go when the player acts, and stay only when the player put them there', async () => {
    const { AreaMarks } = await import('../AreaMarks.js');
    const root = new THREE.Scene(), marks = new AreaMarks({ scene: root }), seen = [];
    marks.onChange = ids => seen.push(ids.join());
    const g = Object.assign(Object.create(Game.prototype), { areaMarks: marks, turnSide: 'enemy' });
    const entry = (id, kind, x, more = {}) => ({ id, kind, text: 'Gunfire heard near Reyes', dedupeKey: '', location: { x, y: 4, z: 1, estimated: true, radius: 3 }, ...more });
    g.observed(entry(1, 'noise', 5)); g.observed(entry(2, 'contact', 9, { dedupeKey: 'unk-hit:p0:e0' })); g.observed(entry(3, 'contact', 20, { dedupeKey: 'spot:e1' })); g.observed({ id: 4, kind: 'noise', text: 'x', location: null });
    assert.deepEqual(marks.ids, [1, 2], 'shots and noises are marked; people in view already have their own sign');
    g.observed(entry(5, 'noise', 5)); assert.deepEqual(marks.ids, [2, 5], 'the same place is not marked twice');
    marks.toggle(entry(6, 'intel', 30)); marks.clear({ kept: false });
    assert.deepEqual(marks.ids, [6], 'the first action clears what the enemy turn left');
    g.turnSide = 'player'; g.observed(entry(7, 'alert', 12)); assert.deepEqual(marks.ids, [6], 'the squad does not mark its own noise');
    marks.toggle(entry(6, 'intel', 30)); assert.deepEqual(marks.ids, []); assert.equal(marks.group.children.length, 0);
    assert.equal(seen.at(-1), '');
});

test('unknown-direction friendly hits log incoming compass origin, side blasts emit directional 2D shards, and upper building slabs render slim flush walls', async () => {
    const { TacticalLog } = await import('../../ui/TacticalLog.js');
    const { isBuildingSlab, slabWallInfo, KitView } = await import('./KitView.js');
    const { meshChunk } = await import('../ChunkMesher.js');

    const prevDoc = globalThis.document;
    let unknownFloatText = null;
    try {
        globalThis.document = { createElement: () => ({ className: '', textContent: '', style: {}, remove() {} }) };
        const mission = {
            store: { width: 32, depth: 32, height: 10 },
            meta: { streetDatum: 1 },
            buildings: [{ id: 'b0', program: 'office', x0: 12, y0: 4, w: 6, d: 6, baseZ: 1, storeys: 2, top: 7, rooms: [] }]
        };
        const shooter = { id: 'e0', side: 'enemy', name: 'Sniper', x: 13, y: 5, z: 4, dead: false };
        const victim = { id: 'p0', side: 'player', name: 'Ranger', x: 15, y: 18, z: 1, dead: false };
        const log = new TacticalLog(null);
        const fx = new Fx({ scene: new THREE.Scene(), clipping: [], project: v => ({ x: v.x, y: v.y }) }, { appendChild() {} });
        const origFloat = fx.float.bind(fx);
        fx.float = (p, t, c, s) => { if (String(t).startsWith('HIT FROM')) unknownFloatText = t; return origFloat(p, t, c, s); };
        const pView = { id: 'p0', unit: victim, pos: new THREE.Vector3(15.5, 2, 18.5), animator: { play() {} }, drawBar() {}, worldPosition: () => new THREE.Vector3(15.5, 2, 18.5), pulseAction() {} };
        const eView = { id: 'e0', unit: shooter, pos: new THREE.Vector3(13.5, 5, 5.5), animator: { play() {} }, drawBar() {}, face() {}, worldPosition: () => new THREE.Vector3(13.5, 5, 5.5) };
        const g = {
            fog: true,
            discoveryVisible: new Set(),
            options: { followCamera: false },
            battle: { round: 1, mission, unit: id => (id === 'e0' ? shooter : victim), unitsOf: s => (s === 'player' ? [victim] : [shooter]) },
            views: new Map([['p0', pView], ['e0', eView]]),
            scene: { scene: new THREE.Scene(), clipping: [], target: new THREE.Vector3(15, 2, 18), glideTo() {} },
            fx,
            audio: new Proxy({}, { get: () => () => {} }),
            hud: { chatlog: log, log() {}, observe: o => log.push({ round: 1, ...o }), refresh() {}, setEnemyActivity() {} },
            isVisible: u => u.side === 'player',
            voxelView: { flush() {} },
            cutins: {}
        };
        const player = new EventPlayer(g);
        player.speed = 100;
        await player.play({ t: 'damage', unitId: 'p0', source: 'e0', amount: 4, part: 'torso' });
        assert.equal(unknownFloatText, 'HIT FROM NORTH');
        assert.equal(log.entries.length, 1);
        assert.match(log.entries[0].text, /Ranger hit from the north — est\. on the 2nd floor of Office A \(~est\)/);
        assert.equal(log.entries[0].location.estimated, true);
        assert.deepEqual({ x: log.entries[0].location.x, y: log.entries[0].location.y, z: log.entries[0].location.z }, { x: 15, y: 7, z: 4 });

        fx.debris({ x: 8.5, y: 6.5, h: 2.5 }, { color: 0xe5e3da }, { x: 6.5, y: 6.5, h: 2.5 });
        const shards = fx.items.filter(it => it.kind === 'debris');
        assert.ok(shards.length >= 3);
        for (const sh of shards) {
            assert.equal(sh.obj.geometry.type, 'ShapeGeometry', 'uses flat 2D polygonal shard geometry');
            assert.equal(sh.obj.userData.is2DShard, true);
            assert.ok(sh.v.x > 0, 'shards fly outward away from west side blast');
        }
        for (let i = 0; i < 18; i++) fx.update(0.05);
        const landed = fx.items.filter(it => it.kind === 'debris' && it.settled);
        assert.ok(landed.length >= 1, '2D shards settle flat onto the floor');
        assert.ok(Math.abs(landed[0].obj.rotation.x + Math.PI / 2) < 1e-5);
    } finally {
        globalThis.document = prevDoc;
    }

    const s = new VoxelStore(16, 16, 10);
    for (let y = 4; y <= 7; y++) for (let x = 4; x <= 7; x++) {
        s.set(x, y, 1, MAT.oak_floor);
        if (x === 4 || y === 4 || x === 7 || y === 7) {
            s.set(x, y, 2, MAT.stucco);
            s.set(x, y, 3, MAT.stucco);
        }
        s.set(x, y, 4, MAT.concrete);
    }
    assert.equal(isBuildingSlab(s, 4, 4, 1), false, 'street floor stays grounded');
    assert.equal(isBuildingSlab(s, 4, 4, 4), true, 'roof slab above wall column is classified as slim slab');
    assert.equal(isBuildingSlab(s, 5, 5, 4), true, 'roof slab over air interior is classified as slim slab');
    assert.equal(slabWallInfo(s, 4, 4, 4)?.wallKey, 'stucco');

    const parts = meshChunk(s, 0, 0, 0, { kit: (st, x, y, z) => (MAT.stucco === st.get(x, y, z) ? 'wall' : null) });
    const conc = parts.find(p => p.key === 'concrete');
    assert.ok(conc && conc.positions.length > 0);
    for (let i = 0; i < conc.positions.length; i += 3) {
        const px = conc.positions[i], py = conc.positions[i + 1], pz = conc.positions[i + 2];
        assert.ok(py >= 4.79 && py <= 5.01, `upper slab at z=4 has slim 0.2 height, got y=${py}`);
        assert.ok(px >= 4.29 && px <= 7.71 && pz >= 4.29 && pz <= 7.71, `exterior roof deck is flush-inset inside flush wall instead of poking out (${px}, ${pz})`);
    }
    const { buildAllPieces } = await import('./KitPieces.js');
    const pieces = buildAllPieces();
    const mat = new THREE.MeshBasicMaterial();
    const kv = new KitView({ piece: id => pieces.get(id) || [], material: () => mat }, []);
    const kvMeshes = kv.buildChunk(s, 0, 0, 0, {});
    assert.ok(kvMeshes.length > 0 && kvMeshes.some(m => m.userData.kit), 'KitView emits slim facade wall spandrels across slab band');
});

test('clicking estimated outdoor/noise chatlog entries focuses rough search zone or lastSeen spot, never exact hidden tile', async () => {
    const { TacticalLog } = await import('../../ui/TacticalLog.js');
    const { CameraRig } = await import('../CameraRig.js');

    const mission = {
        store: { width: 40, depth: 40, surfaces: () => [{ z: 1 }] },
        meta: { streetDatum: 1, cutLevels: [Infinity] },
        buildings: [{ id: 'b0', program: 'shop', x0: 18, y0: 4, w: 6, d: 6, baseZ: 1, storeys: 1, top: 4, rooms: [] }]
    };
    const hiddenEnemy = { id: 'e1', side: 'enemy', name: 'Raider', x: 16, y: 7, z: 1, dead: false };
    const squad = { id: 'p0', side: 'player', name: 'Scout', x: 16, y: 16, z: 1, dead: false };
    const seen = new Map();
    const log = new TacticalLog(null);
    const rig = new CameraRig(16 / 9);
    const ringCalls = [];
    const topDownCalls = [];
    const origFocusTopDown = rig.focusTopDown.bind(rig);
    rig.focusTopDown = (pos, opts) => { topDownCalls.push({ pos, opts }); return origFocusTopDown(pos, opts); };

    const g = {
        fog: true,
        discoveryVisible: new Set(),
        options: { followCamera: false, buildingView: 'auto' },
        battle: { round: 2, mission, unit: id => (id === 'e1' ? hiddenEnemy : squad), unitsOf: s => (s === 'player' ? [squad] : [hiddenEnemy]), sees: () => false },
        views: new Map([
            ['e1', { id: 'e1', unit: hiddenEnemy, pos: new THREE.Vector3(16.5, 2, 7.5), animator: { play() {} }, drawBar() {}, setCell() {}, setVisible() {}, worldPosition: () => new THREE.Vector3(16.5, 2, 7.5), setActiveActor() {} }],
            ['p0', { id: 'p0', unit: squad, pos: new THREE.Vector3(16.5, 2, 16.5), animator: { play() {} }, drawBar() {}, worldPosition: () => new THREE.Vector3(16.5, 2, 16.5), pulseAction() {} }]
        ]),
        sightings: { seen },
        scene: { rig, target: rig.target, glideTo: (v, s) => rig.glideTo(v, s) },
        fx: new Proxy({ calloutRing: (...args) => ringCalls.push(args) }, { get: (o, k) => (k in o ? o[k] : () => Promise.resolve()) }),
        audio: new Proxy({}, { get: () => () => {} }),
        hud: { chatlog: log, log() {}, observe: o => log.push({ round: 2, ...o }), refresh() {}, setEnemyActivity() {} },
        isVisible: u => u.side === 'player',
        voxelView: { flush() {} },
        cutins: {}
    };
    g.focusLocation = Game.prototype.focusLocation;

    const player = new EventPlayer(g);
    player.speed = 100;

    await player.play({
        t: 'shot', unitId: 'e1', weaponId: 'rifle',
        muzzle: { x: 16.5, y: 7.5, h: 2 },
        projectiles: [{ to: { x: 16.5, y: 16.5, h: 2 }, unitId: 'p0' }]
    });
    assert.equal(log.entries.length, 1);
    const roughLoc = log.entries[0].location;
    assert.equal(roughLoc.estimated, true);
    assert.equal(roughLoc.lastSeen, false);
    assert.ok(Math.hypot(roughLoc.x - hiddenEnemy.x, roughLoc.y - hiddenEnemy.y) >= 3, `rough focus (${roughLoc.x},${roughLoc.y}) does not pinpoint exact hidden cell`);
    g.focusLocation(roughLoc, { ping: true });
    assert.equal(topDownCalls.at(-1).opts.distance, 27, 'zooms wider for rough area estimate');
    assert.ok((ringCalls.at(-1)[3] || 0) >= 3, 'uses wide search-zone ring for rough area');

    seen.set('e1', { x: 15, y: 9, z: 1, round: 1, drone: false });
    hiddenEnemy.x = 17;
    hiddenEnemy.y = 5;
    await player.play({ t: 'move', unitId: 'e1', path: [{ x: 16, y: 7, z: 1 }, { x: 17, y: 5, z: 1 }] });
    assert.equal(log.entries.length, 2);
    const seenLoc = log.entries[1].location;
    assert.equal(seenLoc.lastSeen, true);
    assert.deepEqual({ x: seenLoc.x, y: seenLoc.y, z: seenLoc.z }, { x: 15, y: 9, z: 1 }, 'focuses previously spotted tile rather than hidden destination');
    g.focusLocation(seenLoc, { ping: true });
    assert.equal(topDownCalls.at(-1).opts.distance, 18);
    assert.equal(ringCalls.at(-1)[3], 1);
});

test('enemy turn completion resets full camera yaw, pitch, distance, and mode back to original player angle', async () => {
    const { CameraRig } = await import('../CameraRig.js');
    const squad = { id: 'p0', side: 'player', name: 'Scout', x: 8, y: 12, z: 1, dead: false };
    const enemy = { id: 'e0', side: 'enemy', name: 'Raider', x: 20, y: 6, z: 1, dead: false };
    const rig = new CameraRig(16 / 9);
    rig.rotate(1);
    rig.orbit(40, -30);
    rig.zoom(0.9);
    rig.update(0);
    const origYaw = rig.yawTarget, origPitchOffset = rig.pitchOffsetTarget, origPitch = rig.pitch(), origDist = rig.distanceTarget;

    const g = {
        options: { followCamera: true, buildingView: 'auto' },
        battle: { unitsOf: s => (s === 'player' ? [squad] : [enemy]), store: { width: 40, depth: 40, surfaces: () => [{ z: 1 }] }, mission: { meta: { streetDatum: 1, cutLevels: [Infinity] }, buildings: [] } },
        scene: { rig, syncPassCamera() {}, setCut() {}, aspect: 16 / 9 },
        hud: { banner() {}, log() {}, squadSpent() {}, refresh() {} },
        overlays: { clearAim() {}, clearPath() {} },
        player: { setActiveEnemy() {} },
        cutins: { newTurn() {} },
        readyUnits: () => [squad],
        focusFloor() {},
        _savedTurnCamera: null,
        _baseTurnCamera: rig.saveView(),
        _preTopDownView: null,
        _inEnemyTurn: false,
        _lastEnemyFocusId: null,
        _enemyTurnSwing: 1
    };
    g.saveTurnCamera = Game.prototype.saveTurnCamera;
    g.focusEnemyAction = Game.prototype.focusEnemyAction;
    g.restoreTurnCamera = Game.prototype.restoreTurnCamera;
    g.focusLocation = Game.prototype.focusLocation;
    g.onTurn = Game.prototype.onTurn;

    g.focusLocation({ x: 20, y: 6, z: 1, estimated: false, lastSeen: true }, { ping: false });
    rig.update(0.3);
    assert.equal(rig.topDownActive, true);
    assert.ok(Math.abs(rig.pitch() - origPitch) > 0.1);

    g.onTurn({ side: 'enemy', round: 1 });
    g.focusEnemyAction(enemy, new THREE.Vector3(20.5, 2, 6.5));
    for (let i = 0; i < 4; i++) rig.update(0.25);
    assert.ok(Math.abs(rig.yaw - origYaw) > 0.05, 'enemy action swings yaw');
    assert.ok(Math.abs(rig.distance - origDist) > 1, 'enemy action zooms distance');

    g.onTurn({ side: 'player', round: 2 });
    for (let i = 0; i < 20; i++) rig.update(0.1);
    assert.equal(rig.topDownActive, false);
    assert.ok(Math.abs(rig.yaw - origYaw) < 0.01, `expected yaw ${origYaw}, got ${rig.yaw}`);
    assert.ok(Math.abs(rig.pitchOffsetTarget - origPitchOffset) < 1e-4);
    assert.ok(Math.abs(rig.pitch() - origPitch) < 0.01, `expected pitch ${origPitch}, got ${rig.pitch()}`);
    assert.ok(Math.abs(rig.distance - origDist) < 0.1, `expected dist ${origDist}, got ${rig.distance}`);
    assert.ok(Math.hypot(rig.target.x - 8.5, rig.target.z - 12.5) < 0.1, 'target focuses player unit');

    g.onTurn({ side: 'enemy', round: 2 });
    rig.orbit(120, 80);
    for (let i = 0; i < 4; i++) rig.update(0.2);
    assert.ok(Math.abs(rig.yaw - origYaw) > 0.2);
    g.onTurn({ side: 'player', round: 3 });
    for (let i = 0; i < 20; i++) rig.update(0.1);
    assert.ok(Math.abs(rig.yaw - origYaw) < 0.01, 'manual enemy-turn orbit still resets back to original player yaw');
    assert.ok(Math.abs(rig.pitch() - origPitch) < 0.01, 'manual enemy-turn orbit still resets back to original player pitch');
});

test('Game.refreshRange scopes active floor zone cleanly using search.parents and collects stair boundary portals', () => {
    const b = droneArena();
    const u = b.unit('p0');
    const upZ = u.z + 3;
    b.store.set(u.x + 1, u.y, u.z + 1, MAT.stair);
    b.store.set(u.x + 2, u.y, upZ, MAT.concrete);
    b.store.set(u.x + 3, u.y, upZ, MAT.concrete);
    let capturedPortals = [];
    const g = {
        battle: b,
        mode: { kind: 'move' },
        selected: u.id,
        cutLevel: u.z + 3,
        buildingView: { buildingAt: () => null, active: new Map() },
        session: { local: true },
        player: { idle: () => true },
        overlays: {
            clearRange() {},
            showZones(nodes, zones, portals) { capturedPortals = portals; }
        },
        selectedUnit: () => u,
        controllable: unit => unit?.side === 'player',
        minActionAp: Game.prototype.minActionAp
    };
    Game.prototype.refreshRange.call(g);
    assert.ok(g.zones instanceof Map && g.zones.size > 0);
    assert.ok(capturedPortals.every(p => p.z === upZ || p.z <= u.z - 3));
});

test('refreshRange excludes hidden second-floor tiles and pickReachableAlongRay rejects invisible cells', () => {
    const store = new VoxelStore(20, 20, 12);
    store.fill(0, 0, 0, 19, 19, 0, 'bedrock');
    store.fill(0, 0, 1, 19, 19, 1, 'concrete');
    for (let y = 4; y <= 12; y++) for (let x = 4; x <= 12; x++) {
        store.set(x, y, 4, MAT.oak_floor);
        if (x === 4 || x === 12 || y === 4 || y === 12) for (let z = 2; z <= 3; z++) store.set(x, y, z, MAT.brick);
    }
    store.set(8, 12, 2, MAT.door_open); store.set(8, 12, 3, MAT.door_open);
    store.set(8, 6, 2, MAT.stairs_stone);
    store.set(8, 7, 3, MAT.stairs_stone);
    store.set(8, 8, 4, MAT.stairs_stone);
    const bld = { id: 'b0', x0: 4, y0: 4, w: 9, d: 9, baseZ: 1, storeys: 2, top: 7 };
    const b = new Battle({
        mission: { id: 'range-hide', store, rooms: [], buildings: [bld], meta: { streetDatum: 1 }, spawns: { player: [{ x: 8, y: 10, z: 1 }], enemy: [{ type: 'cultist', pos: { x: 18, y: 18, z: 1 }, group: 0 }] } },
        squad: [{ type: 'grenadier' }],
        seed: 1
    });
    const bv = new BuildingView(b.mission);
    const u = b.unit('p0');
    bv.update({ unit: u, units: [u], cutZ: 4, mode: 'auto', zoomFloor: 1 });
    let capturedPortals = [];
    const g = {
        battle: b,
        mode: { kind: 'move' },
        selected: u.id,
        cutLevel: 4,
        levelSource: 'manual',
        buildingView: bv,
        session: { local: true },
        player: { idle: () => true },
        overlays: { clearRange() {}, showZones(nodes, zones, portals) { capturedPortals = portals; } },
        selectedUnit: () => u,
        controllable: unit => unit?.side === 'player',
        minActionAp: Game.prototype.minActionAp
    };
    Game.prototype.refreshRange.call(g);
    assert.ok(g.zones.size > 0);
    for (const k of g.zones.keys()) {
        const z = Number(k.split(',')[2]);
        assert.ok(z < 4, `tile ${k} on hidden 2nd floor must not be highlighted`);
    }
    assert.ok(capturedPortals.every(p => p.z < 4 && !bv.hiddenAt(p.x, p.y, p.z)), 'portal marker stays on visible lower stair cell');
    const rayPick = pickReachableAlongRay(store, { x: 8.5, y: 9.5, h: 10 }, { x: 8.5, y: 9.5, h: 0 }, new Set(['8,9,4', '8,9,1']), { cutZ: Infinity, buildingView: bv });
    assert.equal(rayPick.cell.z, 1, 'picker skips hidden 2nd-floor cell and picks visible ground cell');
});

test('teardownCombatUi and updateReticle hide aiming reticle and combat overlays when match ends', () => {
    const cls = init => {
        const set = new Set(init);
        return { add: (...a) => a.forEach(x => set.add(x)), remove: (...a) => a.forEach(x => set.delete(x)), toggle: (x, f) => (f === undefined ? (set.has(x) ? set.delete(x) : set.add(x)) : f ? set.add(x) : set.delete(x)), contains: x => set.has(x) };
    };
    const reticle = { classList: cls([]), style: {}, querySelector: () => ({ textContent: '' }) };
    const coverMark = { classList: cls([]), style: {} };
    const targetEl = { classList: cls([]) };
    const hudRoot = { classList: cls(['shooter-mode']), querySelector: s => (s === '.aim-cover-mark' ? coverMark : null) };
    let clearedAim = false, clearedRange = false, released = false, enabled = true, camEnded = false;
    const g = {
        battle: { outcome: { winner: 'player', reason: 'eliminated' }, store: new VoxelStore(8, 8, 6) },
        mode: { kind: 'shoot', weaponId: 'repeater' },
        freeAim: { x: 4, y: 4, h: 2 },
        selected: 'p0',
        selectedUnit: () => ({ id: 'p0', side: 'player', dead: false, hp: 30 }),
        aimPointer: { release() { released = true; }, setEnabled(v) { enabled = v; } },
        cameraDirector: { end() { camEnded = true; } },
        aim: { clear() {} },
        scene: { renderer: { domElement: { classList: cls(['aiming']) } }, rig: { setPanIntent() {} } },
        overlays: { clearAim() { clearedAim = true; }, clearRange() { clearedRange = true; }, clearPath() {}, setHover() {}, showCover() {}, clearTutorialSpot() {} },
        hud: {
            root: hudRoot,
            equipment: { open: false },
            el: s => (s === '.aim-reticle' ? reticle : s === '.target' ? targetEl : null),
            hidePanel() {}, cursorTip() {}
        },
        keys: new Set(['w'])
    };
    updateReticle(g);
    assert.ok(reticle.classList.contains('hidden'), 'updateReticle hides reticle once battle outcome is set');
    assert.ok(coverMark.classList.contains('hidden'), 'updateReticle hides cover mark once battle outcome is set');
    Game.prototype.teardownCombatUi.call(g);
    assert.equal(g.mode.kind, 'move');
    assert.equal(g.freeAim, null);
    assert.equal(released, true);
    assert.equal(enabled, false);
    assert.equal(camEnded, true);
    assert.equal(clearedAim, true);
    assert.equal(clearedRange, true);
    assert.ok(reticle.classList.contains('hidden'));
    assert.ok(targetEl.classList.contains('hidden'));
    assert.ok(!g.scene.renderer.domElement.classList.contains('aiming'));
});
