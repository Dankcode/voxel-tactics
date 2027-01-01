import { contactUniform } from './build/Contact.js';
import { skyAt } from '../../shared/build/Hours.js';
import { plainView } from './ui/GraphicsStop.js';
import { applyScheme, TINT } from './ui/Palette.js';
import { Pace } from './render/Pace.js';
import { squareInfo, sightBeams } from '../../shared/battle/SquareInfo.js';
import { stairDirection } from './render/kit/KitView.js';
import { FORMATIONS } from '../../shared/content/formations.js';
import { VineView } from './build/Vines.js';
import { Atmosphere } from './render/Atmosphere.js';
import { marksOf } from '../../shared/battle/Strange.js';
import { WEATHERS, STRIKES as PERILS } from '../../shared/content/hazards.js';
import { TacticalMarks } from './render/TacticalMarks.js';
import { AreaMarks } from './render/AreaMarks.js';
import { SightingMarks } from './render/SightingMarks.js';
import { RoadMarkings } from './render/RoadMarkings.js';
import { updateReticle } from './ui/AimReticle.js';
import { AimController, aimTau, swayDegrees, aimDelta } from './ui/AimController.js';
import { AimPointer } from './ui/AimPointer.js';
import { floorCutLevels, floorStops, nextStop, sameStop, zoomCutLevel, unitCutLevel, STAIR_REACH } from './render/FloorCutaway.js';
import { BuildingView, BUILDING_VIEWS } from './render/BuildingView.js';
import { pickVisibleTile, pickReachableAlongRay } from './render/TilePicking.js';
import { footprint } from '../../shared/battle/IntelOps.js';
import { strikeAxis, strikeDirFromAxis, STRIKES } from '../../shared/battle/Strikes.js';
import { tagMissionBuildings, buildingDirectory, buildingCenter } from '../../shared/mission/BuildingTags.js';
import { playerLabel } from '../../shared/session/Scenarios.js';
import { InteriorVisibility } from './render/InteriorVisibility.js';
import { battleReport } from '../../shared/session/BattleReport.js';
import { recordSpoils } from './ui/WorkshopStore.js';
import { saveReport } from './ui/TestGroundStore.js';
import { recordLocalMatch } from './net/AiCache.js';
import { watchWeapon, watchSector } from '../../shared/battle/WatchSector.js';
import { weaponBuild, armOf, fireMode, shotRange, traceDistance } from '../../shared/battle/FireControl.js';
import { skillOf } from '../../shared/battle/Perks.js';
import { peekExposure } from '../../shared/battle/Peek.js';
import { toolTeardown, autoEndReady, migrateSettings } from './ui/ToolState.js';

import * as THREE from 'three';
import { Scene } from './render/Scene.js';
import { OpeningShot, sightToShow } from './render/OpeningShot.js';
import { BuildView } from './build/BuildView.js';
import { interiorStyle } from './build/Interiors.js';
import { BuildBuildingView } from './build/BuildBuildingView.js';
import { VoxelView } from './render/VoxelView.js';

import { setGroundStore } from './render/Ground.js';
import { MaterialLibrary } from './render/MaterialLibrary.js';
import { KitLibrary } from './render/kit/KitLibrary.js';
import { Overlays } from './render/Overlays.js';
import { LanternLights, LAMP_LEVEL } from './render/LanternLights.js';
import { AmbienceDirector } from './audio/Ambience.js';
import { themeProfile, themeLighting } from '../../shared/content/ThemeProfiles.js';
import { Fx } from './render/Fx.js';
import { loadSoldierKit } from './units/SoldierKit.js';
import { soldierSheets } from './units/Fuse.js';
import { UnitView } from './units/UnitView.js';
import { SoundPlayer } from './audio/SoundPlayer.js';
import { EventPlayer } from './anim/EventPlayer.js';
import { HelmetCam } from './anim/HelmetCam.js';
import { CutInDirector, CUTIN_MODES } from './anim/CutInDirector.js';
import { CameraDirector } from './anim/CameraDirector.js';
import { Hud } from './ui/Hud.js';
import { DebugTools } from './debug/DebugTools.js';
import { reasonText } from './ui/Reasons.js';
import { castRay } from '../../shared/voxel/Raycast.js';
import { barrelPoint, stanceSpot } from './anim/Barrel.js';
import { easePath } from './anim/Stride.js';
import { pickStand } from '../../shared/battle/Stand.js';
import { standX, standY } from '../../shared/battle/Units.js';
import { surfaceHeightAt } from './render/Ground.js';
import { PROPS } from '../../shared/build/Catalogue.js';
import { MAT, AIR, materialById } from '../../shared/voxel/Materials.js';
import { nodeKey, pathTo } from '../../shared/world/PathSearch.js';
import { estimateShotTelemetry, resolveAimPoint, rayUnit, partCentre, chooseMuzzle, occupiedBy, aimedUnit, traceProjectile, traceCenterTrajectory } from '../../shared/battle/Ballistics.js';
import { coverAt, coverAgainst, COVER } from '../../shared/voxel/Cover.js';
import { decide, formationIntents, aiOrder } from '../../shared/battle/Ai.js';
import { podRole } from '../../shared/battle/EnemyAi.js';
import { alive, FACING_VEC } from '../../shared/battle/Units.js';
import { WALKERS } from '../../shared/battle/Walker.js';
import { WEAPONS, THROWABLES } from '../../shared/content/weapons.js';
import { reserveAmmo } from '../../shared/inventory/Equipment.js';
import { ABILITIES } from '../../shared/content/units.js';
import { B } from '../../shared/content/balance.js';
import { MatchLog } from '../../shared/session/MatchLog.js';
import { CONTENT_CONTRACT } from '../../shared/session/ContentContract.js';

const wait = ms => new Promise(r => setTimeout(r, ms));

export function wearTint(mission) {
    const wear = mission?.visual?.wear; if (!wear) return null;
    const { width: W, depth: D } = mission.store, G = mission.meta?.streetDatum ?? 1;
    const ground = new Float32Array(W * D * 3).fill(1), walls = new Float32Array(W * D * 3).fill(1), built = new Uint8Array(W * D);
    for (const l of wear.lots) for (let y = l.y0; y <= Math.min(D - 1, l.y1); y++) for (let x = l.x0; x <= Math.min(W - 1, l.x1); x++) ground.set(l.tint, (x + y * W) * 3);
    for (const b of wear.buildings) for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) { walls.set(b.tint, (x + y * W) * 3); built[x + y * W] = 1; }
    return (x, y, z) => {
        if (x < 0 || y < 0 || x >= W || y >= D) return null;
        const i = x + y * W, src = built[i] && z > G ? walls : z <= G ? ground : null;
        return src ? [src[i * 3], src[i * 3 + 1], src[i * 3 + 2]] : null;
    };
}

function canSelectFromMap(game, unit, current) {
    return unit && alive(unit) && (game.mode.kind === 'move' || !current)
        && (!current || unit.side === current.side)
        && (unit.side === 'player' || game.controllable(unit));
}

const WHEEL_FLOOR = 0.4, WHEEL_STOP = 0.24, FLOOR_PAUSE = 240, AROUND = [[0, 0], [2.5, 0], [-2.5, 0], [0, 2.5], [0, -2.5]];

const QUIET = new Set(['inventoryMove', 'equipCargo', 'setFireMode', 'switchWeapon', 'mark', 'formation_plan', 'formation_swap']);
const PLAIN = plainView();
export class Game {
    constructor({ canvas, hudRoot, cutinRoot, floatRoot, onExit, onNextWorld, options = {} }) {
        let savedOptions={};try{savedOptions=JSON.parse(localStorage.getItem('tactics-settings')||'{}');}catch{}
        savedOptions=migrateSettings(savedOptions);
        this.options = { atmosphere:true,helmetCam:true,soundVolume:0.65,turnSpeed:1,rotateSpeed:1,aimSensitivity:0.5,aimSway:false,unitTags:'selected',showEnemyBars:true,confirmMoves:false,autoEndTurn: true, autoNext: true, followCamera: true, openingShot: true, edgeScroll: true, buildingView:'auto', ...savedOptions, ...options, characterMode:'3d' };
        applyScheme(this.options.scheme);
        this.audio = new SoundPlayer({ volume: this.options.soundVolume });
        this.ambience = new AmbienceDirector(this.audio);
        this.scene = new Scene(canvas);
        this.library = new MaterialLibrary(this.scene.renderer, this.scene.clipping);
        this.kit = new KitLibrary(this.library);
        this.scene.materialLibrary = this.library;
        this.libraryReady = Promise.all([this.library.load(), this.kit.load(), loadSoldierKit()]);
        this.overlays = new Overlays(this.scene); this.vineView = new VineView(this.scene);
        this.tacticalMarks=new TacticalMarks(this.scene);
        this.areaMarks=new AreaMarks(this.scene);this.areaMarks.onChange=ids=>this.hud?.chatlog?.setMarked(ids);
        this.sightings=new SightingMarks(this.scene);
        this.roadMarks=new RoadMarkings(this.scene);
        this.lanterns = new LanternLights(this.scene);
        this.fx = new Fx(this.scene, floatRoot);
        this.atmosphere = new Atmosphere(this.scene, this.fx.sprites?.light); this.fx.onTracer = (a, b) => this.atmosphere.shot(a, b);
        this.cameraDirector = new CameraDirector(this.scene);
        this.aim = new AimController();
        this.cutins = new CutInDirector(cutinRoot, this.cameraDirector);
        this.cutins.unitView = id => this.views.get(id);
        this.helmet = new HelmetCam(this.cameraDirector, this.scene);

        this.cameraDirector.onEnd = () => { this.helmet.leave(); this.cutins.endAim(); };
        this.cameraDirector.xray = cells => this.voxelView?.setXray(cells);
        this.player = new EventPlayer(this);this.player.speed=this.options.turnSpeed;
        this.hud = new Hud(hudRoot, this);
        this.debug = new DebugTools(this, hudRoot);
        this.onExit = onExit; this.onNextWorld = onNextWorld;
        this.views = new Map(); this.opening = null;
        this.mode = { kind: 'move' };
        this.fog = true; this.autoPlayer = false; this.cutLevel = Infinity; this.levelLocked = false; this.levelSource = null; this.preAimFloor = null;
        this.keys = new Set();
        this.bindInput(canvas);
        this.last = performance.now();
        this.time = 0;
        this.loop = this.loop.bind(this);
        this.running = false;
        this._rafId = null; this.pace = new Pace(); for (const k of ['pointermove', 'pointerdown', 'wheel', 'keydown']) globalThis.addEventListener?.(k, () => this.pace.touch(), { passive: true });
        this._savedTurnCamera = null;
        this._baseTurnCamera = null;
        this._preTopDownView = null;
        this._inEnemyTurn = false;
        this._lastEnemyFocusId = null;
        this._enemyTurnSwing = 1;
    }

    pause() {
        this.running = false;
        if (this._rafId != null) { cancelAnimationFrame(this._rafId); this._rafId = null; }
    }
    resume() {
        if (this.running) return;
        this.running = true;
        this.last = performance.now();
        this._rafId = requestAnimationFrame(this.loop);
    }

    async start(session, { progress = null } = {}) {
        this.pause();
        this.opening = null; this.hud?.titleCard?.(null);
        this.actionPending = false;
        this.aiRunning = false;
        this._savedTurnCamera = null;
        this._baseTurnCamera = null;
        this._preTopDownView = null;
        this._inEnemyTurn = false;
        this._lastEnemyFocusId = null;
        this._enemyTurnSwing = 1;
        this.cancelAutoEnd();
        if (this.player) { this.player.queue = []; this.player.busy = false; }
        this.aimTelemetryCache = null;
        this.partChanceCache = null;
        this._hoverAllyId = null;
        this.ambience.stop();
        this.audio.stopAll();
        this.audio.active = true;
        this.cameraDirector.end();
        this.session = session;
        this.startedAt = performance.now();
        this.battle = session.battle;
        const mm = this.battle?.mission?.meta || {};
        this.matchLog = new MatchLog({ matchId: session.roomId || session.desc?.id || null, contract: CONTENT_CONTRACT, mapHash: session.mapHash || null, theme: mm.theme || null, plot: mm.plot?.family || null, seed: session.desc?.seed ?? mm.plot?.seed ?? null,
            squad: (this.battle?.units || []).filter(u => u.side === 'player').map(u => ({ id: u.id, type: u.type, name: u.name })) });
        tagMissionBuildings(this.battle?.mission);
        this.voxelView?.dispose();this.tacticalMarks.clear();this.areaMarks.clear();this.turnSide=null;this.sightings.clear();this.roadMarks.clear();
        for (const v of this.views.values()) v.dispose();
        this.views.clear();
        this.overlays.clearRange(); this.overlays.clearPath(); this.overlays.clearAim(); this.overlays.clearDebugLayer();
        const store = this.battle.store;
        await progress?.('art');
        await this.libraryReady;
        await progress?.('world');
        this.scene.setBounds(store.width, store.depth, store.height); this.scene.rig.lastGround = null;
        this.scene.rig.ground = (x, z) => { if (!this.voxelView?.groundTop || this.buildingView?.under) return null; let n = 0, sum = 0; for (const [dx, dz] of AROUND) { const h = this.voxelView.groundTop(x + dx, z + dz); if (h != null) { sum += h; n++; } } return n ? sum / n : null; };
        this.scene.rig.resetTactical(); this.scene.syncPassCamera();
        this._baseTurnCamera = this.scene.rig.saveView?.() || null;
        this.scene.setMission(this.battle.mission);
        const built = !!store.build;
        this.voxelView = built ? new BuildView(this.scene.scene, store, this.library, this.kit, { map: this.battle.mission.map, traces: this.battle.mission.meta?.traces, interiors: interiorStyle() }) : new VoxelView(this.scene, store, this.library, this.options.kit === false ? null : this.kit);
        this.voxelView.onBeforeFlush = () => this.battle?.light?.flush(); this.voxelView.camera = () => this.scene.camera; this.voxelView.showing = () => !!this.opening;
        this.visualRevealedRooms = new Set(this.battle.revealedRooms);
        this.discoveryVisible = new Set();
        this.visualInterior=new Set(this.battle.visibleInterior);
        this.buildingView=built?new BuildBuildingView(this.battle.mission):new BuildingView(this.battle.mission);this.buildingViewKey=null;this.voxelView.buildingView=this.buildingView;this.scene.buildingView=this.buildingView;
        this.voxelView.interiorVisibility = new InteriorVisibility(this.battle.mission,this.visualRevealedRooms,()=>this.fog,this.visualInterior);
        this.overlays.visibleCell = c => !this.voxelView.interiorVisibility.hiddenAt(c.x,c.y,c.z+1)&&!this.buildingView.hiddenAt(c.x,c.y,c.z);
        const wear = wearTint(this.battle.mission);
        this.voxelView.tint = (x, y, z) => {
            let light = this.battle.light.tint(x, y, z);
            const w = wear?.(x, y, z);
            return w ? light.map((c, i) => c * w[i]) : light;
        };
        this.voxelView.lightAt = (x, y, z) => this.battle.light.tint(x, y, z);
        this.voxelView.vertexTint = (px, py, pz, nrm) => {
            const bx = Math.max(0, Math.min(store.width - 1, Math.floor(px)));
            const by = Math.max(0, Math.min(store.depth - 1, Math.floor(py)));
            const bz = Math.max(0, Math.min(store.height - 1, Math.floor(pz)));
            const sx = px + (nrm?.[0] || 0) * 0.22;
            const sy = py + (nrm?.[1] || 0) * 0.22;
            const sz = pz + (nrm?.[2] || 0) * 0.22;
            const light = this.battle.light.samplePoint(sx, sy, sz);
            const w = wear?.(bx, by, bz);
            return w ? light.map((c, i) => c * w[i]) : light;
        };
        setGroundStore(store);
        this.voxelView.setVisual(this.battle.mission?.visual);
        this.cutLevel = this.options.buildingView === 'exterior' ? Infinity : sameStop(this.battle.mission, zoomCutLevel(this.battle.mission, this.scene.rig.distanceTarget), this.battle.mission.meta?.build ? this.buildingsInView() : []);
        const rc = this.renderCut(this.cutLevel);
        this.voxelView.cutZ = rc; this.scene.setCut(rc);
        this.refreshBuildingView({ rebuild: false });
        const ringLights = this.placeRingLights();
        this.lanterns.scan(store, [...(this.battle.mission?.visual?.decor || []), ...ringLights], this.battle.mission.meta?.lab ? this.battle.mission.visual?.hints : null);
        const roadMarkOpts = { streetDatum: this.battle.mission.meta?.streetDatum ?? 1, overpass: this.battle.mission.meta?.terrain?.overpassBuilt || this.battle.mission.meta?.terrain?.overpass || this.battle.mission.meta?.backdrop?.overpass || null, parkingLots: this.battle.mission.meta?.backdrop?.parkingLots || null };
        this.roadMarks.setCut(rc); if (!built) this.roadMarks.build(store, this.battle.mission?.visual?.roadPaint, roadMarkOpts);
        this.cameraDirector.store = store;

        const meta = this.battle.mission.meta || {}, profile = themeProfile(meta.plot?.family, meta.theme);
        const timeOfDay = meta.timeOfDay || meta.lighting || 'day', lightTweaks = { ...themeLighting(profile, timeOfDay), ...skyAt(meta.sky, timeOfDay) }, gloom = WEATHERS[meta.hazards?.weather]?.dark;
        if (gloom && lightTweaks.sunI) lightTweaks.sunI *= gloom ** 3;
        if (!this.options.lighting) this.scene.setLighting(timeOfDay, Object.keys(lightTweaks).length ? lightTweaks : null);
        if (meta.build || meta.kind === 'build') { const bright = Math.min(1.1, 0.35 + (lightTweaks.sunI ?? 1.2) * 0.32); this.scene.setHaze?.(WEATHERS[meta.hazards?.weather]?.haze || null, meta.brief ? meta.sky?.fog ?? null : null, bright); const out = this.battle.mission.map?.outside; this.scene.setHorizon?.(!['void', 'dark', 'roofs'].includes(out), out === 'dark' ? null : lightTweaks, { seed: meta.seed || 0, weather: meta.hazards?.weather || null }); }
        contactUniform.value = ['night', 'night-ops', 'noir', 'dusk', 'dawn'].includes(timeOfDay) ? 1.2 : 1;
        this.atmosphere.setPlace(meta.hazards?.weather || null, WEATHERS[meta.hazards?.weather]?.haze || null, (meta.streetDatum ?? store.datum ?? 0) + 1);
        this.lanterns.setMode(meta.lightMode || profile.lightMode);
        if (this.voxelView.solids) await Promise.race([this.voxelView.solids, new Promise(r => setTimeout(r, 6000))]);
        this.voxelView.rebuildAll();
        await progress?.('squad');
        await Promise.all([...this.battle.units.map(u => this.addView(u)), Promise.race([this.voxelView.looks?.ready?.(), new Promise(r => setTimeout(r, 8000))])]); await Promise.race([soldierSheets.ready(), new Promise(r => setTimeout(r, 4000))]); soldierSheets.upload(this.scene.renderer);
        this.selected = null; this.mode = { kind: 'move' };
        this.intelOverlaySeq = null; this.overlays.showIntel(this.battle);
        const first = this.battle.unitsOf('player').find(u => this.controllable(u));
        this.scene.focus(store.width / 2, 2, store.depth / 2);
        const ahead = first && meta.build ? this.wayAhead(first) : null; this.scene.rig.lookAlong(ahead?.[0] || 0, ahead?.[1] || 0);
        if (first) this.select(first.id, { snap: true });
        if (ahead) { const L = Math.hypot(...ahead) || 1; this.scene.rig.target.x += ahead[0] / L * 3.5; this.scene.rig.target.z += ahead[1] / L * 3.5; this.scene.rig.clamp(); }
        this.fx.syncField(this.battle.field);
        this.updateEnemyVisibility();
        this.overlays.showObjective(this.battle); this.refreshHazards();
        session.onEvents = events => { this.opening?.finish(); this.player.enqueue(events); };
        session.onRemoteTurn = () => this.maybeRunAi();
        session.onTimers = () => this.hud?.updateTurnTimer?.();
        session.onTurnTimeout = m => {
            const who = m.label || (m.playerId ? playerLabel(m.playerId) : 'Squad');
            this.hud?.log?.(`${who} timed out — AI made the move`, 'warn', { tactical: true, kind: 'alert' });
            this.hud?.toast?.(`${who} timed out — AI moved`, 'warn');
        };
        session.onState = state => {
            this.hud.log(`Co-op: ${state === 'recovering' ? 'restoring authoritative battle' : state}`);
            this.hud.refresh();
        };
        session.onError = message => this.hud.log(`Co-op recovery failed: ${message}`);
        session.onRecovered = async () => { await this.player.whenIdle(); await this.start(session); };
        this.hud.reset();
        if (session.desc?.tutorial || this.battle?.tutorial) this.hud.tutorial?.activate(this);
        else this.hud.tutorial?.deactivate();
        this.hud.log(`${this.battle.mission.name}: ${this.battle.mission.objective?.text || ''}`);
        const taggedDirs = buildingDirectory(this.battle.mission);
        if (taggedDirs.length) {
            const objSite = taggedDirs.find(b => b.objective) || taggedDirs[0];
            this.hud.observe?.({
                kind: 'intel',
                prefix: 'Priority: ',
                tag: objSite.tag,
                suffix: '',
                text: `Priority: ${objSite.tag}`,
                location: { ...objSite.focus, buildingId: objSite.id, tag: objSite.tag, phrase: objSite.tag, estimated: true },
                dedupeKey: 'sector-init'
            });
        }
        const roundOpens = () => this.hud.banner(`ROUND ${this.battle.round}`, 'SQUAD PHASE', 'player');
        this.debug.onStart();
        this.levelLocked = false; this.levelSource = null; this.preAimFloor = null;
        this.applyZoomCut(); if (this.battle.mission.meta?.build) this.focusFloor(this.selectedUnit());
        this.refreshBuildingView({ rebuild: false });
        this.refreshRange();
        this.hud.refresh();
        await this.warmShaders();
        this.ambience.start(this.battle.mission);
        this.openWith(roundOpens);
        this.resume();
    }

    openWith(then) {
        const m = this.battle.mission, key = `${m.id}:${m.meta?.seed}`, at = m.meta?.build && this.battle.round === 1 && this._openedOn !== key && !this.autoPlayer && this.options.openingShot !== false && !this.battle.tutorial && !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? sightToShow(m) : null;
        if (!at) { then(); return; }
        const b = m.meta.brief, notes = [...(b?.conditions || []).filter(c => c.kind !== 'foes'), ...(b?.changes || [])].map(c => c.name), sky = WEATHERS[m.meta.hazards?.weather]?.name;
        this._openedOn = key; this.hud.titleCard?.({ code: b?.code || '', name: m.name, place: b?.ref || '', text: b?.text || m.meta.briefing || '', notes: b ? notes : sky ? [sky] : [] });
        this.opening = new OpeningShot(this.scene.rig, at, () => { this.opening = null; this.hud.titleCard?.(null); then(); });
    }

    wayAhead(u) {
        const m = this.battle.mission, z = m.objective?.zone, foes = this.battle.unitsOf('enemy'), c = m.objective?.item || (z && z.x1 > z.x0 ? { x: (z.x0 + z.x1) / 2, y: (z.y0 + z.y1) / 2 } : foes.length ? { x: foes.reduce((s, e) => s + e.x, 0) / foes.length, y: foes.reduce((s, e) => s + e.y, 0) / foes.length } : { x: m.store.width / 2, y: m.store.depth / 2 });
        return [c.x - u.x, c.y - u.y];
    }

    async warmShaders() {
        const renderer = this.scene?.renderer;
        if (!renderer?.compileAsync) return;
        const started = performance.now(), made = this.scene.ao, past = renderer.getRenderTarget();
        if (made && !this.scene.composer) this.scene.makeComposer();
        try {
            if (made) renderer.setRenderTarget(this.scene.composer.renderTarget1);
            await Promise.race([renderer.compileAsync(this.scene.scene, this.scene.camera), new Promise(r => setTimeout(r, 6000))]);
        } catch {  }
        renderer.setRenderTarget(past);
        this.shaderWarmMs = Math.round(performance.now() - started);
    }
    async addView(u) {
        if (this.views.has(u.id)) return this.views.get(u.id);
        const v = new UnitView(this.scene, u, null, this.battle.store, { characterMode: '3d' });
        v.statusLines = x => this.statusLines(x);
        const tint = u.side === 'enemy' && this.battle.mission.meta?.foeTint; if (tint) v.wash?.(tint);
        this.views.set(u.id, v);
        return v;
    }
    async rebuildCharacterViews() {
        if (!this.battle) return;
        const mode = this.options.characterMode || '3d';
        for (const u of this.battle.units) {
            if (u.drone || WALKERS[u.type]) continue;
            const prev = this.views.get(u.id);
            if (!prev || (prev.is3D ? '3d' : '2d') === mode) continue;
            const wasSelected = prev.selected;
            const wasHovered = prev.hovered;
            const wasActive = prev.activeActor;
            prev.dispose?.();
            this.views.delete(u.id);
            const next = await this.addView(u);
            next.setSelected?.(wasSelected);
            next.setHovered?.(wasHovered);
            next.activeActor = wasActive;
            next.drawBar?.();
            if (u.dead) next.animator?.play?.('down');
            if (this.cameraDirector?.hidden?.has?.(u.id) && next.is3D) this.cameraDirector.hidden.delete(u.id);
        }
        if (this.mode?.kind === 'shoot' && this.freeAim) {
            const u = this.selectedUnit();
            if (u) this.frameAim(u, this.freeAim, undefined, { preserveDirection: true });
        }
    }
    restart() { this.session.restart?.().then(s => this.start(s)).then(() => { if (this.autoPlayer) this.maybeRunAi(); }); }
    nextWorld() { const from = this.session.desc; this.pause(); this.ambience.stop(); this.aimPointer.setEnabled(false); this.audio.active = false; this.audio.stopAll(); this.onNextWorld?.(from); }
    exitToMenu(opts) { this.pause(); this.ambience.stop(); this.aimPointer.setEnabled(false); this.audio.active = false; this.audio.stopAll(); this.onExit?.(opts); }

    loop(now) {
        if (!this.running) { this._rafId = null; return; }

        if (!this.pace.due(now)) { this._rafId = requestAnimationFrame(this.loop); return; }
        const began = performance.now();
        try { this.frame(now); } catch (err) { if (!this.frameErrorAt || now - this.frameErrorAt > 2000) { this.frameErrorAt = now; console.warn('frame:', err); } }
        const scale = this.options.adaptive === false ? null : this.pace.scale(now, performance.now() - began); if (scale) this.scene.setScale(scale);
        if (this.running) this._rafId = requestAnimationFrame(this.loop);
    }
    frame(now) {

        const dt = Math.max(0, Math.min(0.05, (now - this.last) / 1000)); this.last = now;
        this.time += dt;
        this.handleKeysHeld(dt);
        this.opening?.update(dt);
        if(this.peekGlide){const g=this.peekGlide;g.t=Math.min(1,g.t+dt/g.dur);const p=g.from.clone().lerp(g.to,g.t*g.t*(3-2*g.t));g.view.setWorld(p.x,p.z,p.y);if(g.t>=1){this.peekGlide=null;if(g.home)g.view.snap();}}
        this.refreshBuildingView();
        const yaw = this.scene.yaw;
        this.stepAim(dt); if (this.mode?.kind === 'shoot' && this.cameraDirector?.gunSide) this.views.get(this.selected)?.setGunSide?.(this.cameraDirector.gunSide);
        this.cameraDirector.update(dt);
        this.returnFromEnemyFocus?.(dt);
        this.scene.rig.rotationSpeed=this.options.rotateSpeed;
        this.tacticalMarks.update(this.battle,this.cutLevel,this.time,this.selected);
        this.areaMarks?.update(this.cutLevel??Infinity,this.time,!this.helmet?.on&&!(this.cameraDirector.active&&this.cameraDirector.phase!=='prepare'));
        this.sightings.update(this,this.time,dt);
        this.hud?.tutorial?.tick?.(this.time);
        if(this.battle)updateReticle(this);
        const cine = this.cameraDirector.active; if (this.overlays?.debug) this.overlays.debug.visible = !cine;
        const charPoint = this.freeAim;
        const charAim = this.mode.kind === 'shoot' && charPoint ? new THREE.Vector3(charPoint.x, charPoint.h, charPoint.y) : null;
        const aimWorld = this.mode.kind === 'shoot' && this.freeAim ? new THREE.Vector3(this.freeAim.x, this.freeAim.h, this.freeAim.y) : null;
        const sel = this.selectedUnit();
        const camPos = this.cameraDirector.cam?.position;
        for (const v of this.views.values()) {
            v.swayEnabled=this.options.aimSway;
            if(v.tagMode!==this.options.unitTags){v.tagMode=this.options.unitTags;v.drawBar();}
            const isAimingShooter = cine && this.mode.kind === 'shoot' && v.id === this.selected;
            if (v.is3D) {
                const hold = !v.unit.dead && v.aimHold || null, taking = isAimingShooter || !!hold;
                v.setAimTarget?.(isAimingShooter ? charAim : hold);
                if (this.battle?.store && !v.unit.dead) {
                    const lean = isAimingShooter && this.aimStance?.unitId === v.id ? (this.aimStance.muzzle?.lean || null) : null;
                    const ckey = `${v.unit.x},${v.unit.y},${v.unit.z}:${this.battle.seq}:${taking ? 1 : 0}:${lean || ''}`;
                    if (v._coverKey !== ckey) {
                        v._coverKey = ckey;
                        const cv = coverAt(this.battle.store, v.unit);
                        const cover = taking && !lean ? 0 : cv.best;
                        v.setCoverStance?.(cover, lean, taking);
                    }
                }
            }
            v.aimed = isAimingShooter; v.update(dt, cine ? Math.atan2(this.cameraDirector.cam.position.x - v.pos.x, this.cameraDirector.cam.position.z - v.pos.z) : yaw, this.scene.camera, this.player.speed);
            v.bar.visible = !this.helmet?.on && (!cine || (this.mode.kind === 'shoot' && v.unit.side !== 'player') || !!v.activeActor) && !v.unit.dead && v.group.visible && (v.unit.side==='player'||this.options.showEnemyBars||!!v.activeActor);
            const blocksAim = cine && sel && v.unit.side === sel.side && v.id !== this.selected && (
                this.cameraDirector.obstructsAim?.(v.pos, aimWorld, { height: v.spriteHeight || 2.4 })
                || this.cameraDirector.foregroundUnit?.(v.pos)
            );
            const hideInAim = v.is3D
                ? (cine && this.cameraDirector.hidden?.has(v.id))
                : (cine && (this.cameraDirector.hidden?.has(v.id) || (this.mode.kind === 'shoot' && v.id === this.selected) || blocksAim));
            if (v.is3D) {
                let alpha = 1;
                if (cine && camPos) {
                    const dCam = camPos.distanceTo(v.pos);
                    if (blocksAim && !this.helmet?.on) alpha = 0.25;
                    else if (isAimingShooter && dCam < 1.15 && !this.helmet?.on) alpha = Math.max(0.28, (dCam - 0.35) / 0.8);
                }
                v.setOpacity?.(alpha);
            }
            v.sprite.visible = !hideInAim;
            if (v.beacon) v.beacon.visible = !cine && !v.unit.dead && (!!v.selected || !!v.activeActor);
        }

        this.helmet?.frame(dt); this.hud?.root?.classList?.toggle('helmet-cam', !!this.helmet?.on);
        this.updateLaser?.();
        this.overlays.pulse?.(this.time, dt);
        this.fx.update(dt);
        if (this.battle && this.atmosphere) { this.atmosphere.on = this.options.atmosphere !== false; this.atmosphere.update(dt, { cine, camera: this.scene.camera, target: this.scene.target, ground: cine && sel ? Math.min(this.views.get(sel.id)?.pos.y ?? 1, aimWorld?.y ?? Infinity) : null, cut: this.renderCut ? this.renderCut() : this.cutLevel, views: this.views.values() }); }
        if (this.battle) this.voxelView?.lookFrom?.(PLAIN ? null : this.groundPoint(cine), this.scene.camera, dt);
        this.voxelView?.tick?.(6); soldierSheets.upload(this.scene.renderer);
        this.library.update(dt);
        this.lanterns.update(dt, this.scene.target, this.renderCut ? this.renderCut() : this.cutLevel);
        this.kit?.setLampLevel?.(LAMP_LEVEL[this.scene.lightingName || 'day'] ?? 1);
        if (this.battle) {
            const t = this.scene.target, st = this.battle.store;
            this.ambience?.update(dt, { listener: { x: t.x, y: t.z }, indoor: st.roomAt(Math.floor(t.x), Math.floor(t.z), Math.floor(t.y) + 1) >= 0, field: this.battle.field });
        }
        if (this.pace) this.shadowTurn(now);
        if (this.cameraDirector.active) {
            this.scene.updateCamera(dt);
            this.scene.renderer.render(this.scene.scene, this.cameraDirector.cam);
        } else this.scene.render(dt);
        if(this.battle?.intelMode && this.intelOverlaySeq!==this.battle.seq){this.intelOverlaySeq=this.battle.seq;this.overlays.showIntel(this.battle);}
        this.hud.tick?.(dt);
    }

    shadowTurn(now) {
        this.pace.watch(this.views, this.player.busy || this.cameraDirector.active || !!this.opening || !!this.voxelView?.falling?.length);
        const shadows = this.scene.renderer.shadowMap; shadows.autoUpdate = false; if (this.pace.shadows(now, `${this.scene.sunStamp}:${this.voxelView?.batch?.version ?? this.voxelView?.revision ?? 0}:${this.voxelView?.falling?.length ? now : 0}`)) shadows.needsUpdate = true;
    }
    selectedUnit() { const u = this.battle?.unit(this.selected); return u && alive(u) ? u : null; }

    controllable(u) {
        if (!u || !alive(u) || u.side !== this.battle.activeSide) return false;
        if (u.side === 'player') return this.session.local || u.owner===this.session.playerId;
        return this.debug.manualEnemy;
    }
    isVisible(u) { return u.side==='player' || !this.fog || ((this.discoveryVisible.has(u.id) || this.battle.visible?.has(u.id)) && !this.voxelView?.interiorVisibility?.hiddenAt(u.x,u.y,u.z+1)); }
    updateEnemyVisibility() {
        for (const v of this.views.values()) {
            const u = v.unit;
            v.setVisible(!u.extracted && (u.side === 'player' || this.isVisible(u) || (u.dead && !this.fog)) && !(u.dead && u.gone));
        }
    }
    refreshOverwatch() {
        if (!this.battle || !this.overlays?.showOverwatch) return;
        this.overlays.showOverwatch(
            this.battle,
            this.battle.units.filter(u => alive(u) && (u.side === 'player' || this.isVisible(u))),
            { hidden: (x, y, z) => this.voxelView.interiorVisibility.hiddenAt(x, y, z) || !!this.buildingView?.hiddenAt(x, y, z), cutZ: this.renderCut ? this.renderCut() : this.cutLevel, focus: new Set([this.selected, this.watchHover]) }
        );
    }
    refreshHazards() {
        const h = this.battle?.hazards; if (!h?.on) { this.overlays.showHazards?.([]); this.vineView?.sync(null); this.hud.conditions?.([]); return; }
        this.vineView?.sync(h.vines, (x, y, z) => !!this.buildingView?.hiddenAt(x, y, z));
        const lit = (this.battle.fuses || []).map(q => ({ kind: 'fuse', lands: this.battle.round, x: Math.floor(q.x), y: Math.floor(q.y), z: q.h - 1.15, cells: h.disc(Math.floor(q.x), Math.floor(q.y), q.h - 1.15, (THROWABLES[q.item].radius || 2) * 1.7) }));
        const wound = marksOf(this.battle); this.overlays.showHazards?.([...h.pending, ...lit, ...wound], this.battle.round); const list = [];
        for (const m of wound) list.push({ name: m.name, text: 'Lands on their next turn. Leave the marked squares, or hurt it badly first.', color: '#ff8a5a', near: true });
        if (lit.length) list.push({ name: 'Slow fuse', text: 'Goes off once the enemy has moved.', color: '#ffb347', near: true });
        if (h.vines?.size) list.push({ name: h.angry ? 'Vines: fast this round' : 'Living vines', text: 'They gain two squares a round, and four after anyone uses fire. Whoever ends the round on them is hurt and held. They leave the person with the book alone.', color: '#8fb65a' });
        if (h.weather) list.push({ name: h.weather.name, text: h.weather.text, color: h.weather.particles?.[0]?.[1] || '#c9d3d6' });
        for (const kind of h.kinds) { const due = h.pending.filter(p => p.kind === kind), S = PERILS[kind]; list.push(due.length ? { name: `${S.name}: end of round ${due[0].lands}`, text: `${S.warn} at the end of round ${due[0].lands}.`, color: S.color, near: true } : { name: S.name, text: `${S.name}: the ground is marked one round before it hits.`, color: S.color }); }
        this.hud.conditions?.(list);
    }
    settleViews() {
        for (const v of this.views.values()) {
            v.aimHold = null; v.out = false;
            const aiming = this.mode?.kind === 'shoot' && v.id === this.selected && !v.unit.dead;
            if (!aiming && this.peekGlide?.view !== v) v.snap();
            v.drawBar(); if (v.unit.dead) v.animator?.play('down');
        }
        this.battle.light.flush();
        if (this.voxelView.flush()) this.lanterns.scan(this.battle.store);
        this.fx.syncField(this.battle.field);
        this.updateEnemyVisibility();
        if (this.refreshOverwatch) this.refreshOverwatch();
        else this.overlays.showOverwatch(this.battle,this.battle.units.filter(u => alive(u) && (u.side === 'player' || this.isVisible(u))),{hidden:(x,y,z)=>this.voxelView.interiorVisibility.hiddenAt(x,y,z)||!!this.buildingView?.hiddenAt(x,y,z),cutZ:this.renderCut ? this.renderCut() : this.cutLevel});
        this.overlays.showObjective(this.battle); this.refreshHazards?.();
        this.refreshRange();
        this.hud.refresh();
        this.debug.refresh();
    }

    minActionAp(u) { return this.battle.blueAp(u); }
    canStillAct(u) { return alive(u) && (u.ap + u.moveOnlyAp) > 0; }
    readyUnits() { return this.battle.unitsOf(this.battle.activeSide).filter(u => this.controllable(u) && this.canStillAct(u) && !u.overwatch); }

    select(id, { snap = false } = {}) {
        const u = this.battle.unit(id);
        if (!u || !alive(u) || !(u.side === 'player' || this.controllable(u))) return;
        for (const v of this.views.values()) v.setSelected(false);
        this.hud.cursorTip?.(null);
        this.selected = id;
        this.audio.play('uiSelect',{volume:.22});
        this.views.get(id)?.setSelected(true);
        this.focusFloor(u, { force: true });
        this.setMode({ kind: 'move' });
        this.focusUnit(u, !snap); this.refreshOverwatch?.();
        this.views.get(id)?.flashStatus?.();

        if (u.side === 'player' && this.lastAnnounced !== id) { this.lastAnnounced = id; this.hud.announceUnit?.(u); }
    }

    statusLines(u) {
        const w = armOf(u, u.weapon), lines = [];
        if (w?.kind === 'ballistic') lines.push(`${w.name}  ${u.ammo[w.id] ?? 0}/${w.ammo}${(() => { try { const r = reserveAmmo(u, w); return r ? `  +${r}` : ''; } catch { return ''; } })()}`);
        else if (w) lines.push(w.name);
        const items = Object.entries(u.items || {}).filter(([id, n]) => n > 0 && THROWABLES[id]).map(([id, n]) => `${THROWABLES[id].short || THROWABLES[id].name.split(' ')[0]} ${n}`);
        if (items.length) lines.push(items.join(' · '));
        return lines;
    }

    focusFloor(...units) {
        if (!this.battle?.mission) return;
        const last = units.at(-1);
        const opts = last && typeof last === 'object' && !('z' in last) ? units.pop() : {};
        const force = !!opts.force;
        if (this.options.buildingView === 'exterior') { if (!this.levelLocked) this.applyZoomCut(); return; }
        const u = units.filter(Boolean).sort((a, b) => b.z - a.z)[0];
        const cut = u ? unitCutLevel(this.battle.mission, u) : null;
        if (!force && this.levelLocked && this.levelSource === 'manual') {
            if (u && u.z >= this.cutLevel && cut !== null && cut !== this.cutLevel) this.setLevel(cut);
            return;
        }
        if (cut === null) {
            if (force) {
                this.levelLocked = false; this.levelSource = null;
                const next = sameStop(this.battle.mission, zoomCutLevel(this.battle.mission, this.scene.rig.distanceTarget), this.battle.mission.meta?.build ? this.buildingsInView() : []);
                const safe = u && Number.isFinite(next) && next <= u.z + 1 ? Math.max(next, u.z + 3) : next;
                if (safe !== this.cutLevel) this.setLevel(safe);
                return;
            }
            if (this.levelSource === 'unit' || !this.levelLocked) { this.levelSource = null; this.applyZoomCut(); }
            return;
        }
        this.levelLocked = true; this.levelSource = 'unit';
        if (cut !== this.cutLevel) this.setLevel(cut);
    }
    cycleUnit(d = 1) {
        const list = this.battle.unitsOf(this.battle.activeSide === 'player' ? 'player' : this.battle.activeSide).filter(u => this.controllable(u) || u.side === 'player');
        if (!list.length) return;
        const ready = list.filter(u => this.canStillAct(u));
        const pool = ready.length ? ready : list;
        const i = pool.findIndex(x => x.id === this.selected);
        this.select(pool[(i + d + pool.length) % pool.length].id);
    }
    focusUnit(u, glide = true) {
        if (!u) return;
        if (this.scene?.rig && this.scene.rig.minLayerHeight > u.z + 1) this.scene.rig.minLayerHeight = Math.max(1, u.z + 1);
        const t = new THREE.Vector3(u.x + 0.5, u.z + 1, u.y + 0.5);
        if (glide && this.options.followCamera) this.scene.glideTo(t, 5);
        else { this.scene.glide = null; this.scene.target.copy(t); this.scene.rig?.apply?.(); }
    }

    saveTurnCamera() {
        const rig = this.scene?.rig;
        if (!rig?.saveView) return;
        this._inEnemyTurn = true;
        if (this._savedTurnCamera) return;
        const view = rig.saveView();
        if (rig.topDownActive && this._preTopDownView) {
            view.yawTarget = this._preTopDownView.yawTarget;
            view.pitchOffsetTarget = this._preTopDownView.pitchOffsetTarget;
            view.distanceTarget = this._preTopDownView.distanceTarget;
            view.mode = this._preTopDownView.mode;
        }
        this._preTopDownView = null;
        this._savedTurnCamera = view;
    }

    focusEnemyAction(u, focusPos = null, opts = {}) {
        if (this.options?.followCamera === false || !this.scene?.rig) return;
        const rig = this.scene.rig;
        this.saveTurnCamera();
        const pos = focusPos || (u ? new THREE.Vector3(u.x + 0.5, u.z + 1, u.y + 0.5) : null);
        let yawDelta = opts.yawDelta ?? 0;
        if (!yawDelta && u?.id && u.id !== this._lastEnemyFocusId) {
            this._enemyTurnSwing = -(this._enemyTurnSwing || -1);
            const savedYaw = this._savedTurnCamera?.yawTarget ?? rig.yawTarget;
            const desiredYaw = Math.max(savedYaw - 0.42, Math.min(savedYaw + 0.42, rig.yawTarget + this._enemyTurnSwing * 0.22));
            yawDelta = desiredYaw - rig.yawTarget;
            this._lastEnemyFocusId = u.id;
        }
        rig.focusTopDown?.(pos, {
            distance: opts.distance ?? 18,
            pitchDeg: opts.pitchDeg ?? 68,
            yawDelta,
            speed: opts.speed ?? 6.5
        });
        if (u && !(this.levelLocked && this.levelSource === 'manual')) this.focusFloor?.(u);
    }

    returnFromEnemyFocus(dt) {
        if (!this._inEnemyTurn || this.battle?.activeSide !== 'player' || this.battle?.outcome || this.cameraDirector?.active) { this._enemyFocusIdle = 0; return; }
        if (this.player && !this.player.idle()) { this._enemyFocusIdle = 0; return; }
        this._enemyFocusIdle = (this._enemyFocusIdle || 0) + dt;
        if (this._enemyFocusIdle < ENEMY_FOCUS_LINGER) return;
        this._enemyFocusIdle = 0;
        this.restoreTurnCamera(this.selectedUnit() || this.readyUnits?.()?.[0] || null);
    }
    restoreTurnCamera(unit = null) {
        if (!this._inEnemyTurn && !this._savedTurnCamera) return;
        const saved = this._savedTurnCamera || this._baseTurnCamera;
        this._savedTurnCamera = null;
        this._inEnemyTurn = false;
        this._lastEnemyFocusId = null;
        this._preTopDownView = null;
        if (!saved || !this.scene?.rig?.restoreView) return;
        const target = unit ? new THREE.Vector3(unit.x + 0.5, unit.z + 1, unit.y + 0.5) : saved.target;
        this.scene.rig.restoreView(saved, { speed: 5.5, target });
        this.scene.syncPassCamera?.();
        if (unit && !(this.levelLocked && this.levelSource === 'manual')) this.focusFloor?.(unit);
    }

    focusLocation(loc, { ping = true } = {}) {
        if (!loc || !Number.isFinite(loc.x) || !Number.isFinite(loc.y) || !this.scene?.rig) return;
        if (this.cameraDirector?.active && this.mode?.kind !== 'shoot') this.cameraDirector.end();
        const datum = this.battle?.mission?.meta?.streetDatum ?? 1;
        const cell = { x: Math.floor(loc.x), y: Math.floor(loc.y), z: Math.floor(loc.z ?? datum) };
        if (this.battle?.mission && this.options?.buildingView !== 'exterior') {
            const cut = unitCutLevel(this.battle.mission, cell);
            if (Number.isFinite(cut) && this.setLevel) {
                this.levelLocked = true;
                this.levelSource = 'unit';
                if (cut !== this.cutLevel) this.setLevel(cut);
            } else {
                this.focusFloor?.(cell);
            }
        }
        const isRough = !!loc.estimated && !loc.lastSeen;
        const pos = new THREE.Vector3(cell.x + 0.5, cell.z + 1, cell.y + 0.5);
        if (!this.scene.rig.topDownActive && this.scene.rig.saveView) this._preTopDownView = this.scene.rig.saveView();
        this.scene.rig.focusTopDown?.(pos, {
            distance: isRough ? 27 : 18,
            pitchDeg: isRough ? 58 : 62,
            yawDelta: 0,
            speed: 7
        });
        if (ping && this.fx?.calloutRing) {
            const color = loc.lastSeen ? 0xffa857 : isRough ? 0xffc845 : 0x5fe0ff;
            const life = isRough ? 1.15 : 0.9;
            const radius = isRough ? Math.max(3, loc.radius || 4) : 1;
            this.fx.calloutRing(new THREE.Vector3(cell.x + 0.5, cell.z + 1.05, cell.y + 0.5), color, life, radius);
        }
    }

    focusBuilding(buildingId) {
        const b = this.battle?.mission?.buildings?.find(x => x.id === buildingId);
        if (!b) return;
        const center = buildingCenter(this.battle.mission, b, b.objective ? Math.max(0, (b.storeys || 1) - 1) : 0);
        this.focusLocation({ ...center, buildingId: b.id, tag: b.tag, phrase: b.tag, estimated: true }, { ping: true });
    }
    get logEntries() { return this.hud?.chatlog?.entries || []; }
    recolour() { for (const v of this.views?.values?.() || []) { v.drawBar(); v.beacon?.material.color.copy(TINT.accent.value); } this.refreshRange(); this.refreshOverwatch(); }
    setMode(m) {
        if(m.kind!=='move'&&(this.mode?.kind!==m.kind||this.mode?.weaponId!==m.weaponId||this.mode?.itemId!==m.itemId))this.audio.play('uiConfirm',{volume:.2});
        if (m.kind === 'shoot' && m.weaponId === 'handcannon' && (this.mode.kind !== 'shoot' || this.mode.weaponId !== m.weaponId)) this.audio.play('handgunClick', { volume: 0.5 });

        const td = toolTeardown(this.mode, m, { panelOpen: !this.hud.el('.panel').classList.contains('hidden'), locked: !!this.aimPointer?.locked });
        if (td.closePanel) this.hud.hidePanel();
        if (td.releaseLock) this.aimPointer.release();
        this.cancelAutoEnd();
        if (this._hoverAllyId) { this.views?.get?.(this._hoverAllyId)?.setHovered?.(false); this._hoverAllyId = null; }
        if (this.cameraDirector.phase === 'prepare') this.cameraDirector.end();
        const wasShooting=this.mode.kind==='shoot', shooterId=this.aimStance?.unitId||this.selected;
        if (m.kind === 'shoot' && !wasShooting) {
            this.preAimFloor = { cutLevel: this.cutLevel, levelLocked: this.levelLocked, levelSource: this.levelSource };
        }
        for (const k of ['a', 'd', 'arrowleft', 'arrowright']) this.keys?.delete?.(k);
        this.mode = m;this.aimDrag=null;this.rawAim=null;this.framedAimPoint=null;this.aimPick=null;this.framedTargetId=null;this.aimTelemetryCache=null;this.peekInfo=null;
        if (['throw','gadget','breach'].includes(m.kind)) this.views.get(this.selected)?.flashStatus?.(); this.freeAim=null;this.freeAimManual=false;this.moveConfirmation=null;this.aim.clear();this.aimStance=null;
        this.aimPointer?.setEnabled?.(m.kind === 'shoot');
        this.scene?.renderer?.domElement?.classList?.toggle('aiming',m.kind==='shoot');
        if(m.kind!=='shoot')this.hud.el('.aim-reticle')?.classList.add('hidden');
        this.overlays.clearAim();
        this.overlays.clearPath();
        this.overlays.showCover(this.battle?.store, null);
        if (m.kind === 'shoot') this.enterTargeting();
        else {
            if (m.kind === 'overwatch' && this.battle && this.overlays?.showWatchPreview) {
                const u = this.selectedUnit();
                if (u) {
                    const hostiles = this.visibleTargets?.(u) || [];
                    const [dx, dy] = FACING_VEC[u.facing] || [0, 1];
                    const fallback = hostiles[0]
                        ? { x: hostiles[0].x, y: hostiles[0].y, z: hostiles[0].z }
                        : { x: u.x + Math.round(dx) * 6, y: u.y + Math.round(dy) * 6, z: u.z };
                    const sector = watchSector(u, fallback, watchWeapon(u));
                    this.overlays.showWatchPreview(this.battle, u, sector, {
                        hidden: (x, y, z) => this.voxelView.interiorVisibility.hiddenAt(x, y, z) || !!this.buildingView?.hiddenAt(x, y, z),
                        cutZ: this.renderCut ? this.renderCut() : this.cutLevel
                    });
                }
            }
            if (wasShooting) {
                const saved = this.preAimFloor;
                this.preAimFloor = null;
                if (saved) {
                    this.levelLocked = saved.levelLocked;
                    this.levelSource = saved.levelSource;
                    if (saved.levelSource === 'manual') {
                        if (saved.cutLevel !== this.cutLevel) this.setLevel(saved.cutLevel);
                    } else {
                        this.focusFloor(this.selectedUnit());
                        if (this.cutLevel === Infinity && Number.isFinite(saved.cutLevel) && this.options.buildingView !== 'exterior') {
                            this.setLevel(saved.cutLevel);
                        }
                    }
                } else {
                    this.focusFloor(this.selectedUnit());
                }
                this.peekGlide = null;
                const sv = this.views?.get?.(shooterId);
                if (sv?.is3D) {
                    sv.setAimTarget?.(null);
                    sv.setOpacity?.(1);
                }
                if (sv) this.stepHome(sv);
            }
        }
        this.refreshRange();
        this.hud.refresh();
        this.hud?.tutorial?.onUiAction?.('mode', m);
    }
    viaOf(u) { const v = this.via; return v && v.unitId === u.id && v.key === `${u.x},${u.y},${u.z}` && v.cells.length ? v.cells : null; }
    addVia(u, c) { const cells = [...(this.viaOf(u) || []), { x: c.x, y: c.y, z: c.z }]; if (cells.length > 6) return; if (!this.battle.preview({ type: 'move', unitId: u.id, to: c, by: '*', via: cells.slice(0, -1) }).ok) { this.hud.toast?.('Too far for this soldier', 'warn'); return; } this.via = { unitId: u.id, key: `${u.x},${u.y},${u.z}`, cells }; this.overlays.showPath(this.battle.route(u, c, cells.slice(0, -1)).path, false, null, { store: this.battle.store, via: cells }); }
    groundPoint(cine = false) {
        const rig = this.scene.rig, t = rig?.target; if (!t || cine || this.mode?.kind === 'shoot' || this.helmet?.on || this.opening || this.options.buildingView === 'exterior' || this.hud?.equipment?.open || !Number.isFinite(this.cutLevel)) return null;
        const view = this.buildingView, under = view?.under, b = under ? view.byId.get(under.id) : view?.buildingAt?.(t.x, t.z), level = b && (under ? under.level : view.levels?.get(b.id)); if (b && level === undefined) return null;
        const s = b ? null : this.battle.store.surfaces(Math.floor(t.x), Math.floor(t.z)).filter(q => q.headroom >= 2 && q.z + 1 <= t.y + 0.8 && q.z + 1 > (this.voxelView?.groundTop?.(t.x, t.z) ?? -Infinity) - 1).at(-1);
        if (b) this.groundH = b.floors[level]; else if (s) this.groundH = s.z + 1; else if (!(Math.abs((this.groundH ?? Infinity) - t.y) < 4)) return null;
        return { x: t.x, y: t.z, h: this.groundH, r: Math.max(4, Math.min(8, rig.distance * 0.2)) };
    }
    refreshRange() {
        const u = this.selectedUnit();
        if (!u || this.mode.kind !== 'move' || !this.controllable(u) || (this.session.local && !this.player.idle()) || this.battle.outcome) { this.overlays.clearRange(); this.search = null; this.zones = null; return; }
        this.search = this.battle.reach(u);
        const store = this.battle.store;
        const datum = this.battle.mission?.meta?.streetDatum ?? 1;
        const renderTop = this.renderCut ? this.renderCut(this.cutLevel) : this.cutLevel;
        let viewZ = u.z;
        if (this.levelSource === 'manual' && Number.isFinite(this.cutLevel)) {
            const building = this.buildingView?.buildingAt(u.x, u.y);
            const floor = building && this.buildingView.active.get(building);
            viewZ = floor ?? (this.cutLevel <= datum && !this.battle.mission.meta?.lab ? Math.min(u.z, this.cutLevel - 1) : this.cutLevel - 3);
        }
        const inBuilding = (x, y) => !!this.buildingView?.buildingAt(x, y);
        const uInBld = inBuilding(u.x, u.y);
        const multiFloor = !store.build && (Number.isFinite(this.cutLevel) || uInBld || this.battle.mission?.buildings?.length > 0);
        const stairKeys = new Set(['stairs_stone', 'stairs_wood', 'steel_stair', 'sidewalk_stair']);
        const visibleStair = (x, y, z) => {
            if (!stairKeys.has(store.material(x, y, z).key) || z >= renderTop + STAIR_REACH) return false;
            let b = z; while (b > 0 && stairKeys.has(store.material(x, y, b - 1).key)) b--;
            return b < renderTop;
        };
        const isPlayableVisibleCell = (x, y, z) => {
            if (z >= renderTop && !visibleStair(x, y, z)) return false;
            if (this.buildingView?.hiddenAt?.(x, y, z)) return false;
            const b = this.buildingView?.buildingAt?.(x, y);
            if (b && !this.buildingView.active.has(b) && z < (b.top ?? Infinity) && renderTop > (b.top ?? Infinity) && store.roomAt(x, y, z + 1) >= 0) return false;
            if (!store.build && !store.isSolid(x, y, z)) return false;
            return store.surfaces(x, y).some(s => s.z === z && s.headroom >= 2 && s.info?.walkable !== false);
        };
        const minAct = this.minActionAp(u), zones = new Map(), inside = new Map(), portals = [], portalSeen = new Set(), ghost = new Map();
        const addPortal = (cell, dir) => {
            if (!cell) return;
            const pk = `${cell.x},${cell.y},${cell.z}:${dir}`;
            if (portalSeen.has(pk)) return;
            portalSeen.add(pk);
            portals.push({ x: cell.x, y: cell.y, z: cell.z, dir });
        };
        for (const [k, cost] of this.search.costs) {
            const ap = this.battle.apForCost(u, cost);
            if (ap < 1 || ap > u.ap + u.moveOnlyAp) continue;
            const n = this.search.nodes.get(k);
            if (!n) continue;
            const pKey = this.search.parents?.get(k);
            const p = pKey ? this.search.nodes.get(pKey) : null;
            const spentAp = Math.max(0, ap - u.moveOnlyAp);
            const zoneOf = u.ap - spentAp >= minAct ? 'blue' : 'yellow';
            const offFloor = () => { if (!this.buildingView?.hiddenAt?.(n.x, n.y, n.z) && (store.build || store.isSolid(n.x, n.y, n.z))) ghost.set(k, zoneOf); };
            if (store.build && !isPlayableVisibleCell(n.x, n.y, n.z)) { if (!this.buildingView?.hiddenAt?.(n.x, n.y, n.z)) inside.set(k, zoneOf); continue; }
            if (!isPlayableVisibleCell(n.x, n.y, n.z)) {
                if (p && isPlayableVisibleCell(p.x, p.y, p.z) && (Math.abs(n.z - p.z) >= 2 || store.build && this.buildingView?.hiddenAt?.(n.x, n.y, n.z))) {
                    addPortal(p, n.z > p.z ? 1 : -1);
                }
                if (Math.abs(n.z - viewZ) >= 2) offFloor();
                continue;
            }
            if (multiFloor) {
                if (n.z >= viewZ + 3 && !visibleStair(n.x, n.y, n.z) && (Number.isFinite(this.cutLevel) || uInBld || inBuilding(n.x, n.y))) {
                    if (p && p.z < viewZ + 3 && isPlayableVisibleCell(p.x, p.y, p.z)) addPortal(p, 1);
                    offFloor();
                    continue;
                }
                if (n.z <= viewZ - 3 && (uInBld || inBuilding(n.x, n.y) || viewZ > datum)) {
                    if (p && p.z > viewZ - 3 && isPlayableVisibleCell(p.x, p.y, p.z)) addPortal(p, -1);
                    offFloor();
                    continue;
                }
            }
            zones.set(k, zoneOf);
        }
        const inclines = inclineDirections(store, this.search.nodes, zones, new Set([...stairKeys, 'road_slope', 'cobble_slope']), this.voxelView?.kitView?.hints);
        this.zones = new Map([...zones, ...inside]);
        this.overlays.showZones(this.search.nodes, zones, portals, { inclines, ghost, from: u.z, store, taken: this.battle.unitsOf('player').filter(alive) });
    }

    renderCut(top = this.cutLevel) {
        if (!Number.isFinite(top)) return Infinity;
        const datum = this.battle?.mission?.meta?.streetDatum ?? 1;
        if (top <= datum) return top;
        if (this.buildingView?.buildings?.length) return Infinity;
        return top;
    }
    setLevel(top) {
        const prevCut = this.cutLevel;
        const rc = this.renderCut ? this.renderCut(top) : top;
        const changed=rc!==this.voxelView?.cutZ;
        this.cutLevel=top;this.scene.setCut(rc);if(this.cameraDirector)this.cameraDirector.cutZ=rc;this.roadMarks?.setCut(rc);
        const datum = this.battle.mission.meta?.streetDatum ?? 1;
        this.scene.rig.minLayerHeight = top <= datum ? 1 : 2;
        if(top===datum && !this.battle.mission.meta?.lab){
            const u=this.selectedUnit(),route=this.battle.mission.meta.underground?.route,p=u&&u.z<top?u:route?.[Math.floor(route.length/2)];
            this.scene.glide=null;if(p)this.scene.rig.target.set(p.x+.5,2,p.y+.5);else this.scene.rig.target.y=2;
        }

        const hasChunks = !!this.voxelView?.chunks?.size;
        this.refreshBuildingView({ rebuild: !changed && hasChunks });
        if (changed) {
            if (hasChunks) this.voxelView?.setCut(rc);
            else if (this.voxelView) this.voxelView.cutZ = rc;
            this.refreshRange();
        } else if (top !== prevCut) {
            this.refreshRange();
        }
        if (this.hud?.updateFloorLabel) this.hud.updateFloorLabel();
        else this.hud?.refresh?.();
        this.refreshOverwatch?.();
    }
    setBuildingView(mode) {
        if(!BUILDING_VIEWS.includes(mode))return;
        this.options.buildingView=mode;this.buildingViewKey=null;
        if(mode==='exterior')this.setLevel(Infinity);else this.applyZoomCut();
        this.refreshBuildingView();
        this.hud.refresh();this.hud.renderOptions();
    }
    cycleBuildingView(){this.setBuildingView(this.options.buildingView==='exterior'?'auto':'exterior');}
    applyZoomCut() {
        if(!this.battle)return;
        this.levelLocked=false;this.levelSource=null;
        const mission = this.battle.mission;
        const tops = mission.meta?.build && !mission.meta.lab ? floorCutLevels(mission).filter(Number.isFinite) : null; this.floorHeld = false;
        const next = this.options.buildingView === 'exterior' ? Infinity : tops?.length ? sameStop(mission, Number.isFinite(this.cutLevel) ? this.cutLevel : tops.at(-1), this.buildingsInView()) : mission.meta?.lab && this.selectedUnit()
            ? unitCutLevel(mission, this.selectedUnit()) : sameStop(mission, zoomCutLevel(mission, this.scene.rig.distanceTarget), mission.meta?.build ? this.buildingsInView() : []);
        this.setLevel(next);
        const rig=this.scene?.rig,store=this.battle.store;
        if(rig?.target){
            const datum=this.battle.mission.meta?.streetDatum??1;
            const at=mission.meta?.build&&rig.glide?.to||rig.target,tx=Math.floor(at.x),ty=Math.floor(at.z);
            const surfZ=store?.inBounds?.(tx,ty,0)?(store.surfaces(tx,ty).filter(s=>s.z<next).at(-1)?.z??datum):datum;
            const nextY=Math.max(rig.minLayerHeight??0,surfZ+1);
            if(rig.glideYTo)rig.glideYTo(nextY);else rig.target.y=nextY;
        }
    }

    zoomMap(factor, anchor = null) {
        const build = !!this.battle?.mission?.meta?.build, still = this.options.buildingView === 'exterior' || this.battle?.mission?.meta?.lab;
        if (build && !still) { this.zoomFloors(factor, anchor); return; }
        this.scene.zoom(factor, anchor); if (still) return;
        for (let n = Math.abs(this.wheelSteps(factor)); n > 0; n--) this.changeLevel(factor < 1 ? -1 : 1, { glide: true });
    }
    wheelSteps(factor, size = WHEEL_FLOOR) {
        const turn = Math.log(factor), run = Math.sign(turn) === Math.sign(this._zoomRun || 0) ? this._zoomRun + turn : turn, steps = Math.trunc(run / size); this._zoomRun = run - steps * size; return steps;
    }
    zoomFloors(factor, anchor) {
        const rig = this.scene.rig, inward = factor < 1, at = rig.distanceTarget, fit = this.floorDistance(), near = this.buildingsInView(), now = performance.now(); if (factor === 1) return; if (now - (this._floorAt || 0) < FLOOR_PAUSE) { this._zoomRun = 0; return; }
        if (inward ? at > fit * 1.02 : at < fit * 0.98) { this._zoomRun = 0; this.scene.zoom(inward ? Math.max(factor, fit / at) : Math.min(factor, fit / at), anchor); return; }
        const mission = this.battle.mission, next = near.length && !(inward && (this.floorHeld || this.levelSource === 'unit' || at < fit * 0.98)) ? nextStop(mission, this.cutLevel, inward ? -1 : 1, near) : null;
        if (next && !(inward && next.deep)) {
            if (!this.wheelSteps(factor, WHEEL_STOP)) return;
            this._floorAt = now; this._zoomRun = 0; this.chooseFloor(next.cut, { wheel: true }); return;
        }
        this._zoomRun = 0; this.scene.zoom(factor, anchor); if (!inward && rig.distanceTarget >= rig.farthest() - 0.5 && Number.isFinite(this.cutLevel)) this.chooseFloor(Infinity, { wheel: true });
    }
    floorBuilding() { const b = this.buildingsInView(6)[0]; return b && !b.buried ? b : null; }
    floorDistance() { const rig = this.scene.rig, b = this.floorBuilding(), high = b && !Number.isFinite(this.cutLevel) ? Math.max(0, b.floors.at(-1) - (rig.glide?.to || rig.target).y) * 1.1 : 0; return Math.min(rig.farthest() - 2, rig.fitDistance(b) + high); }
    floorHeight(stop) {
        const t = this.scene.rig.glide?.to || this.scene.rig.target, view = this.buildingView, under = view?.under && view.byId?.get(view.under.id), b = under || this.floorBuilding(), level = under ? view.under.level : b && view?.levels?.get(b.id);
        if (b && level !== undefined) return b.floors[level]; return stop?.floor ?? this.voxelView?.groundTop?.(t.x, t.z) ?? null;
    }
    lookedUnder(units) {
        const store = this.battle.store; this.underDecks = []; if (!store.overhead?.length || !Number.isFinite(this.cutLevel) || this.options.buildingView === 'exterior') return '';
        const at = this.scene.rig.target, u = this.selectedUnit(), low = [...(u ? [u] : []), ...units.filter(p => alive(p) && p !== u)]; this.underDecks = low; if (!u || !store.decksOver(u.x, u.y, u.z).length && !store.overheadAt(u.x + 0.5, u.y + 0.5, u.z + 1)) { const floor = store.surfaces(Math.floor(at.x), Math.floor(at.z))[0]; if (floor) this.underDecks = [...low, { x: at.x, y: at.z, z: floor.z }]; }
        return this.underDecks.map(p => `${store.decksOver(p.x, p.y, p.z).map(d => d.id)}/${store.overheadAt(p.x + 0.5, p.y + 0.5, p.z + 1)?.id ?? ''}`).join('|');
    }
    refreshBuildingView({rebuild=true}={}) {
        if(!this.battle||!this.buildingView||this.aiRunning)return;
        const u=this.selectedUnit(),units=this.battle.unitsOf('player'),key=`${u?.id}:${units.map(p=>`${p.id}:${p.x},${p.y},${p.z}`).join(';')}:${u?.x},${u?.y},${u?.z}:${this.cutLevel}:${this.levelSource==='manual'}:${this.options.buildingView}:${this.lookedUnder(units)}`;
        if(key===this.buildingViewKey)return;this.buildingViewKey=key;const peeled=!!this.buildingView.lift?.(this.underDecks);
        const changed=this.buildingView.update({unit:u,units,cutZ:this.cutLevel,manual:this.levelSource==='manual',mode:this.options.buildingView,zoomFloor:Number.isFinite(this.cutLevel)?Math.max(1,Math.round((this.cutLevel-(this.battle.mission.meta.streetDatum??1))/3)):0});
        const below=this.buildingView.under,buried=this.buildingView.buildings.find(b=>b.buried);this.scene.setBelow?.(!!below);if(below)this.lanterns?.setLayer(-Infinity,below.ceiling+0.4);else if(buried)this.lanterns?.setLayer(buried.floors.at(-1)-0.6);else this.lanterns?.setLayer();
        const ovHidden=!!this.buildingView.isOverpassHidden?.();
        const mtHidden=!!this.buildingView.isMetroHidden?.();
        this.roadMarks?.setOverpassVisible?.(!ovHidden);
        this.scene?.backdrop?.traverse?.(o => {
            if (o.userData?.isOverpassContinuation) o.visible = !ovHidden;
            if (o.userData?.isMetroContinuation) o.visible = !mtHidden;
        });
        if(peeled&&!changed){this.voxelView.applyVisibility?.();this.refreshRange();}
        if(changed){if(rebuild){if(this.voxelView.rebuildBoxes&&this.buildingView.lastChanged?.length)this.voxelView.rebuildBoxes(this.buildingView.lastChanged);else this.voxelView.rebuildAll();}this.refreshRange();}
    }
    changeLevel(d, opts) {
        const mission = this.battle.mission, levels = floorCutLevels(mission);
        const next = mission.meta?.build ? nextStop(mission, this.cutLevel, d, this.buildingsInView())?.cut : d < 0 ? levels.findLast(l => l < this.cutLevel) : levels.find(l => l > this.cutLevel);
        const at = next ?? (mission.meta?.build ? sameStop(mission, this.cutLevel, this.buildingsInView()) : null);
        if (at != null && at !== this.cutLevel) this.chooseFloor(at, opts);
    }
    buildingsInView(reach = Math.max(9, this.scene.rig.distanceTarget * 0.62)) {
        const at = this.scene.rig.glide?.to || this.scene.rig.target, gap = b => Math.hypot(Math.max(b.x0 - at.x, 0, at.x - b.x0 - b.w), Math.max(b.y0 - at.z, 0, at.z - b.y0 - b.d));
        return this.battle.mission.buildings.filter(b => !b.within && b.floors && gap(b) <= reach).sort((a, b) => gap(a) - gap(b));
    }
    chooseFloor(top, { glide = false, wheel = false } = {}) {
        if (!floorCutLevels(this.battle.mission).includes(top)) return;
        this.levelLocked=true;this.levelSource='manual';this.floorHeld = !wheel && Number.isFinite(top);
        if(this.options.buildingView==='exterior')this.options.buildingView='auto';
        const meta = this.battle.mission.meta;
        if (meta?.build) { this.setLevel(top); this.frameFloor(top); }
        else {
            const height = Number.isFinite(top) ? Math.max(1, top - 2) : meta?.lab ? meta.cutLevels.at(-2) + 1 : null;
            if (height != null) {
                const rig = this.scene.rig;
                if (!glide) rig.glide = null;
                const target = top < this.cutLevel ? Math.min(height, rig.target.y) : height;
                if (rig.glideYTo) rig.glideYTo(target);
                else rig.target.y = target;
            }
            this.setLevel(top);
        }
        this.refreshRange();this.hoverPick=null;this.hoverCell=null;
        this.hud?.tutorial?.onUiAction?.('changeFloor', top);
    }
    frameFloor(top) {
        const rig = this.scene.rig, stop = floorStops(this.battle.mission).find(q => q.cut === top), y = this.floorHeight(stop), b = this.floorBuilding(), fit = this.floorDistance();
        if (rig.distanceTarget < fit) rig.distanceTarget = fit;
        const to = (rig.glide?.to || rig.target).clone(); if (y != null) to.y = Math.max(1, y + 0.6);
        if (b && Number.isFinite(top) && fit < rig.farthest() - 2.5 && to.x > b.x0 - 1 && to.x < b.x0 + b.w + 1 && to.z > b.y0 - 1 && to.z < b.y0 + b.d + 1) { to.x = b.x0 + b.w / 2; to.z = b.y0 + b.d / 2; }
        rig.targetYTarget = null; rig.glideTo(to, 9);
    }

    defaultAimPoint(u) {
        const [dx,dy]=FACING_VEC[u.facing]||[0,1],len=Math.hypot(dx,dy)||1;
        return {x:u.x+.5+dx/len*8,y:u.y+.5+dy/len*8,h:u.z+2.1};
    }
    visibleTargets(u = this.selectedUnit()) {
        if (!u || !this.battle?.enemiesOf) return [];
        const s = u;
        const w = weaponBuild(u, WEAPONS[this.mode?.weaponId || u.weapon] || WEAPONS[u.weapon]);
        const maxRange = shotRange(w);
        const origin = this.aimOrigin(u);
        return this.battle.enemiesOf(u)
            .filter(t => alive(t) && this.isVisible(t))
            .map(t => {
                const c = partCentre(t, 'torso');
                const dist = Math.hypot(c.x - origin.x, c.y - origin.y, c.h - origin.h);
                const clear = this.battle.sightLine ? this.battle.sightLine(origin, c) : !shotBlocked(this.battle.store, origin, c);
                const inRange = dist <= maxRange;
                return { t, dist, clear, inRange };
            })
            .sort((a, b) => ((b.inRange && b.clear) - (a.inRange && a.clear)) || (b.inRange - a.inRange) || (b.clear - a.clear) || (a.dist - b.dist))
            .map(x => x.t);
    }

    bestTargetPart(u, t) {
        if (!this.battle?.store || t.drone) return { part: 'torso', point: partCentre(t, 'torso') };
        for (const part of ['torso', 'head', 'armL', 'armR', 'legs']) {
            if (t.parts?.[part]?.disabled && part !== 'torso') continue;
            const point = partCentre(t, part);
            const muzzle = this.aimMuzzle(u, point);
            if (!shotBlocked(this.battle.store, muzzle, point)) return { part, point };
        }
        return { part: 'torso', point: partCentre(t, 'torso') };
    }
    enterTargeting() {
        const u = this.selectedUnit(); if (!u) return;
        const targets = this.visibleTargets ? this.visibleTargets(u) : [];
        const rawW = WEAPONS[this.mode.weaponId] || WEAPONS[u.weapon];
        const w = weaponBuild(u, rawW);
        const fallback = this.defaultAimPoint(u);
        let p = fallback, initPart = 'torso';
        if (targets.length) {
            ({ part: initPart, point: p } = this.bestTargetPart ? this.bestTargetPart(u, targets[0]) : Game.prototype.bestTargetPart.call(this, u, targets[0]));
            this.framedTargetId = targets[0].id;
            this.freeAimManual = false;
        } else {
            const muzzle = this.aimMuzzle(u, fallback);
            p = this.battle?.store ? resolveAimPoint(this.battle, u, muzzle, fallback, traceDistance(w, this.battle.store)) : fallback;
            this.freeAimManual = true;
        }
        this.freeAim = { ...p };
        this.rawAim = { ...p };
        this.framedAimPoint = { ...p };
        this.aim.snap(this.freeAim);
        this.setLevel(Infinity);
        const m = this.aimMuzzle(u, this.freeAim);
        this.frameAim(u, this.freeAim, m);
        const origin = this.aimOrigin(u);
        this.updateAimPick(u, origin, this.freeAim);
        if (targets.length && !this.aimPick) this.aimPick = { unitId: targets[0].id, part: initPart };
        this.views?.get?.(u.id)?.face(this.freeAim.x - origin.x, this.freeAim.y - origin.y);
        this.cameraDirector?.track?.(new THREE.Vector3(this.freeAim.x, this.freeAim.h, this.freeAim.y), 0);
        if (globalThis.navigator?.userActivation?.isActive && this.aimPointer && !this.aimPointer.unavailable) this.aimPointer.request?.();
    }
    aimAtTarget(targetId, part = null) {
        const u = this.selectedUnit(), t = this.battle?.unit(targetId);
        if (!u || !t || !alive(t)) return;
        if (this.mode.kind !== 'shoot') {
            const weaponId = WEAPONS[u.weapon]?.kind === 'ballistic' ? u.weapon : u.weapons.find(id => WEAPONS[id]?.kind === 'ballistic');
            if (!weaponId) return;
            this.setMode({ kind: 'shoot', weaponId });
        }
        const chosen = part ? { part, point: partCentre(t, part) } : (this.bestTargetPart ? this.bestTargetPart(u, t) : Game.prototype.bestTargetPart.call(this, u, t));
        const p = chosen.point;
        this.framedTargetId = t.id;
        this.freeAim = { ...p };
        this.rawAim = { ...p };
        this.framedAimPoint = { ...p };
        this.framedAimPoint = { ...p };
        this.aim.snap(p);
        if (this.cameraDirector) this.cameraDirector.fixedDir = null;
        this.frameAim(u, p, this.aimMuzzle(u, p));
        const origin = this.aimOrigin(u);
        this.updateAimPick(u, origin, p);
        if (!this.aimPick) this.aimPick = { unitId: t.id, part: chosen.part };
        this.views?.get?.(u.id)?.face(p.x - origin.x, p.y - origin.y);
        this.cameraDirector?.track?.(new THREE.Vector3(p.x, p.h, p.y), 0);
        this.hud.renderTargets();
        this.hud.renderTarget();
    }
    aimAtPart(part) {
        const u = this.selectedUnit();
        const tid = this.aimPick?.unitId || this.framedTargetId;
        const t = tid && this.battle?.unit(tid);
        if (!u || !t || !alive(t)) return;
        const p = partCentre(t, part);
        this.framedTargetId = t.id;
        this.freeAim = { ...p };
        this.rawAim = { ...p };
        if (!this.framedAimPoint) this.framedAimPoint = { ...p };
        this.aim.snap(p);
        this.frameAim(u, p, this.aimMuzzle(u, p), { preserveDirection: true });
        const origin = this.aimOrigin(u);
        this.updateAimPick(u, origin, p);
        if (!this.aimPick) this.aimPick = { unitId: t.id, part };
        this.cameraDirector?.track?.(new THREE.Vector3(p.x, p.h, p.y), 0);
        this.hud.renderTargets();
        this.hud.renderTarget();
    }
    cycleTarget(d = 1) {
        const u = this.selectedUnit(); if (!u) return;
        const list = this.visibleTargets(u);
        if (!list.length) { this.hud.toast?.('No visible hostiles to target', 'warn'); return; }
        const curId = this.aimPick?.unitId || this.framedTargetId;
        const i = list.findIndex(t => t.id === curId);
        const next = i < 0 ? list[0] : list[(i + d + list.length) % list.length];
        this.aimAtTarget(next.id);
    }
    setAimFireMode(mode) {
        if (this.mode.kind !== 'shoot') return;
        this.mode.fireMode = mode;
        this.aimTelemetryCache = null;
        this.hud.renderTarget();
    }
    confirmFire() {
        if (this.mode.kind !== 'shoot') return;
        const u = this.selectedUnit(), w = WEAPONS[this.mode.weaponId];
        if (!u || !w) return;
        const stance = this.stanceFrom?.(u);
        if (this.mode.suppress) {
            const targetId = this.aimPick?.unitId || this.framedTargetId;
            const target = targetId && this.battle.unit(targetId);
            if (!target || target.side === u.side) { this.hud.toast('Put the reticle on an enemy to suppress', 'warn'); return; }
            return this.intent({ type: 'ability', abilityId: 'suppress', targetId: target.id });
        }
        if (this.freeAim) {
            const ref = u;
            const built = weaponBuild(u, w);
            let aimPoint = { ...this.freeAim };
            const horiz = Math.hypot(aimPoint.x - (ref.x + 0.5), aimPoint.y - (ref.y + 0.5));
            if (horiz > shotRange(built) + 0.6) {
                const tel = this.aimTelemetry?.();
                if (tel?.focusUnit && (tel.hit ?? 0) > 0) {
                    const origin = this.aimOrigin(u);
                    const dv = [aimPoint.x - origin.x, aimPoint.y - origin.y, aimPoint.h - origin.h];
                    const r = Math.max(1, (built.maxRange || 40) - 0.25);
                    const dx0 = origin.x - (ref.x + 0.5), dy0 = origin.y - (ref.y + 0.5);
                    const a = dv[0] * dv[0] + dv[1] * dv[1];
                    if (a > 1e-8) {
                        const b = 2 * (dx0 * dv[0] + dy0 * dv[1]);
                        const c = dx0 * dx0 + dy0 * dy0 - r * r;
                        const k = (-b + Math.sqrt(Math.max(0, b * b - 4 * a * c))) / (2 * a);
                        if (k > 0) aimPoint = { x: origin.x + dv[0] * k, y: origin.y + dv[1] * k, h: origin.h + dv[2] * k };
                    }
                } else {
                    this.hud.toast(`Target out of range (${horiz.toFixed(1)} / ${built.maxRange} m)`, 'warn');
                    return;
                }
            }
            const fm = this.mode.fireMode || fireMode(u, w);
            return this.intent({ type: 'shoot', weaponId: this.mode.weaponId, fireMode: fm, aim: { point: aimPoint }, ...(stance ? { stance } : {}) });
        }
    }

    keepsAim(u) { const w = WEAPONS[this.mode?.weaponId]; return !!(u && w && this.mode.kind === 'shoot' && u.id === this.selected && alive(u) && !this.battle.outcome && u.ap >= this.battle.shotAp(u, w) && (u.ammo?.[w.id] ?? 0) >= 1); }
    canAct() { return this.battle && !this.actionPending && !this.battle.outcome && this.player.idle() && this.session.canAct?.() !== false && (this.battle.activeSide === 'player' || this.debug.manualEnemy) && !this.aiRunning; }
    async intent(partial) {
        const u = this.selectedUnit();
        if (!this.canAct()) return { ok: false };
        this.actionPending=true;
        try {
            const intent = { unitId: u?.id, by: this.session.playerId || 'player', ...partial };
            this.overlays.clearRange(); this.overlays.clearPath(); this.overlays.showCover(this.battle.store, null); this.hud.cursorTip(null);
            const r = await this.session.submit(intent);
            if (!r.ok) { this.hud.toast(`Can't: ${reasonText(r.reason)}`, 'warn'); this.refreshRange(); return r; }
            if (!QUIET.has(partial.type)) this.areaMarks?.clear({ kept: false });
            this.hud?.tutorial?.onIntent?.(intent, r);
            this.hud?.tutorial?.onBattleEvents?.(r.events || []);
            this.player.enqueue(r.events || []);
            await this.player.whenIdle();
            this.aimTelemetryCache = null; this.partChanceCache = null;
            if (partial.type === 'reload' && u) this.views.get(u.id)?.flashStatus?.();
            if(['inventoryMove','equipCargo','setFireMode','mark','formation_plan'].includes(partial.type)){this.refreshRange();this.hud.refresh();return r;}
            if (this.battle.outcome) { this.teardownCombatUi?.(); return r; }
            const current = this.selectedUnit();
            if (current && current.id !== u?.id) {
                this.refreshRange();
                this.hud.refresh();
                return r;
            }
            const continuousAim=this.cameraDirector.phase==='prepare'&&this.cameraDirector.aimContinuity&&this.cameraDirector.aimUnitId===u?.id;
            if (partial.type === 'shoot' && this.keepsAim(u)) {
                if (!continuousAim) {
                    this.setMode({ kind: 'shoot', weaponId: this.mode.weaponId, ...(this.mode.fireMode ? { fireMode: this.mode.fireMode } : {}) });
                } else {
                    const prevFocus = this.framedTargetId || this.aimPick?.unitId;
                    if (prevFocus && !alive(this.battle.unit(prevFocus))) {
                        this.aimPick = null; this.framedTargetId = null; this.enterTargeting();
                    } else if (prevFocus && this.strayedAim(prevFocus)) this.aimAtTarget(prevFocus);
                    else if (this.freeAim) {
                        const from = this.aimStance?.from || this.freeAim; this.frameAim(u, this.freeAim, this.aimMuzzle(u, from), { preserveDirection: true, from });
                    }
                    this.hud.renderTargets?.(); this.hud.renderTarget?.();
                }
            } else this.setMode({ kind: 'move' });
            await this.afterUnitAction(u);
            return r;
        } finally { this.actionPending = false; }
    }

    async afterUnitAction(u) {
        if (this.battle.outcome || !this.options.autoNext) return;
        const side = this.battle.activeSide;
        if (u && alive(u) && this.canStillAct(u) && !u.overwatch && u.side === side) return;
        const ready = this.readyUnits();
        if (ready.length) {
            await wait(160);
            const current = this.selectedUnit();
            if (current && current.id !== u?.id) return;
            const next = ready.sort((a, b) => Math.hypot(a.x - (u?.x ?? 0), a.y - (u?.y ?? 0)) - Math.hypot(b.x - (u?.x ?? 0), b.y - (u?.y ?? 0)))[0];
            this.select(next.id);
            return;
        }
        if (side === 'player') {
            this.hud.squadSpent(true);

            if (this.options.autoEndTurn && !this.hud?.tutorial?.isRestricted?.() && autoEndReady(this.battle, u => this.controllable(u))) this.startAutoEnd();
        }
    }
    isStrikeMode() {
        const a = this.mode?.kind === 'ability' ? ABILITIES[this.mode.abilityId] : null;
        return !!(a && (a.support || a.commander));
    }
    refreshStrikePreview() {
        if (!this.isStrikeMode() || !this.battle) return;
        const u = this.selectedUnit(), a = skillOf(u, this.mode.abilityId);
        if (!u || !a) return;
        const to = this.hoverCell;
        if (!to) { this.overlays?.clearAim?.(); return; }
        const dir = this.mode.strikeDir ?? null;
        const reason = this.battle.validate({ type: 'ability', unitId: u.id, abilityId: a.id, to, dir, by: '*' });
        this.overlays?.showStrikeArea?.(
            footprint(this.battle, a.id, to, u, dir),
            !reason,
            this.strikePlaneY(),
            { to, axis: strikeAxis(to, u, dir), strike: STRIKES[a.id] }
        );
        if (this.mouse) {
            this.hud?.cursorTip?.(
                this.mouse.x,
                this.mouse.y,
                reason ? `${a.name} · ${reasonText(reason)}` : `${a.name} · R to rotate · click to cast · ${a.ap} AP / ${a.wp} WP`
            );
        }
    }
    rotateStrike(step = 1) {
        if (!this.isStrikeMode()) return;
        const u = this.selectedUnit();
        const cur = Number.isInteger(this.mode.strikeDir)
            ? this.mode.strikeDir
            : strikeDirFromAxis(strikeAxis(this.hoverCell || (u ? { x: u.x + 1, y: u.y, z: u.z } : { x: 1, y: 0, z: 0 }), u));
        this.mode.strikeDir = ((cur + step) % 4 + 4) % 4;
        this.audio?.play?.('uiSelect', { volume: 0.2 });
        this.refreshStrikePreview();
        this.hud?.tutorial?.onUiAction?.('rotateStrike');
    }
    useAbility(id) {
        const a = skillOf(this.selectedUnit(), id);
        if (a.targeting) { this.setMode({ kind: 'ability', abilityId: id }); return; }
        if (id === 'suppress') { this.setMode({ kind: 'shoot', weaponId: this.selectedUnit()?.weapons.find(w => WEAPONS[w].kind === 'ballistic'), suppress: true }); return; }
        this.intent({ type: 'ability', abilityId: id }).then(r => r.ok && this.hud.log(`${a.name}: ${a.text}`));
    }
    declareFormation(template) {const u=this.selectedUnit();if(!u)return;const f=this.battle.formations.of(u);
        if(f){this.intent({type:'formation_switch',template,facing:this.hoverFacing(u)});return;}
        this.intent({type:'formation_plan',template,facing:this.hoverFacing(u)});}

    formationSlotAt(u, c) {
        const f = c && this.battle.formations.of(u);
        if (!f || !FORMATIONS[f.template]?.slots) return -1;
        const asg = this.battle.formations.assignmentsOf(f);
        const i = this.battle.formations.slotTiles(f).findIndex(p => p.x === c.x && p.y === c.y && Math.abs(p.z - c.z) <= 1);
        if (i < 0) return -1;
        const holder = Object.keys(asg).find(id => asg[id] === i), hu = holder && this.battle.unit(holder);
        return i === asg[u.id] ? -1 : i >= Math.min(FORMATIONS[f.template].slots.length, FORMATIONS[f.template].max) ? -1 : (hu || !this.battle.occupant(c.x, c.y, c.z)) ? i : -1;
    }
    hoverFacing(u) {
        const h = this.hoverCell;
        let dx, dy;
        if (h && (h.x !== u.x || h.y !== u.y)) { dx = h.x - u.x; dy = h.y - u.y; }
        else { dx = -Math.sin(this.scene.yaw); dy = -Math.cos(this.scene.yaw); }
        return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'e' : 'w') : (dy > 0 ? 's' : 'n');
    }
    placeRingLights() {
        const ring = this.scene.backdrop?.children?.find(c => c.userData?.worldRing);
        const lights = ring?.userData?.lights || [];
        const parts = lights.length ? this.kit.piece('floodlight') : null;
        if (!parts) return [];
        for (const l of lights) {
            const g = new THREE.Group();
            g.position.set(l.x + 0.5, l.z, l.y + 0.5);
            g.rotation.y = l.yaw || 0;
            for (const part of parts) {
                const mesh = new THREE.Mesh(part.geometry, this.kit.material(part.slot, 'concrete', []));
                mesh.castShadow = true;
                g.add(mesh);
            }
            this.scene.backdrop.add(g);
        }
        return lights;
    }

    breachStack(u, pt) {
        if (!pt) return [u.id];
        return [u.id, ...this.battle.unitsOf(u.side).filter(o => o.id !== u.id && this.controllable(o) && o.ap >= 1 && Math.max(Math.abs(o.x - pt.x), Math.abs(o.y - pt.y)) <= 2 && Math.abs(o.z - pt.z) <= 1).map(o => o.id)];
    }
    doBreach(i, entry) {
        const u = this.selectedUnit(); if (!u) return;
        const pt = this.battle.breachPoints(u)[i]; if (!pt) return;
        this.intent({ type: 'breach', door: pt, unitIds: pt.entry==='floor'?[u.id]:this.breachStack(u, pt), entry });
    }
    nearestDoor(u) {
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const id = this.battle.store.get(u.x + dx, u.y + dy, u.z + 1);
            if (id === MAT.door || id === MAT.door_open) return { x: u.x + dx, y: u.y + dy, z: u.z };
        }
        return null;
    }
    toggleNearestDoor() { const u = this.selectedUnit(); const d = u && this.nearestDoor(u); if (d) this.intent({ type: 'door', door: d }); }

    startAutoEnd(ms = 900) {
        this.cancelAutoEnd();
        const token = this.autoEnd = { until: performance.now() + ms };
        this.hud.autoEndCountdown?.(ms);
        setTimeout(() => {
            if (this.autoEnd !== token) return;
            this.autoEnd = null; this.hud.autoEndCountdown?.(0);
            if (this.battle && !this.battle.outcome && this.battle.activeSide === 'player' && autoEndReady(this.battle, u => this.controllable(u))) this.endTurn();
        }, ms);
    }
    cancelAutoEnd() { if (!this.autoEnd) return false; this.autoEnd = null; this.hud?.autoEndCountdown?.(0); return true; }
    cycleTurnSpeed() {
        const speeds = [1, 2, 3];
        const cur = Number(this.player?.speed || this.options.turnSpeed || 1);
        const idx = speeds.findIndex(s => Math.abs(s - cur) < 0.25);
        const next = speeds[(idx + 1) % speeds.length];
        this.options.turnSpeed = next;
        if (this.player) this.player.speed = next;
        try { localStorage?.setItem?.('tactics-settings', JSON.stringify(this.options)); } catch {}
        this.hud?.refresh?.();
        this.hud?.toast?.(`Speed: ${next}×`);
        return next;
    }
    async endTurn() {
        this.cancelAutoEnd();
        if (!this.canAct()) return;
        const side = this.battle.activeSide;
        this.overlays.clearRange(); this.overlays.clearAim(); this.overlays.clearPath();
        this.hud.squadSpent(false);
        const r = await this.session.submit({ type: 'endTurn', side, by: this.session.playerId || 'player' });
        if (!r.ok) { this.hud.toast(r.reason === 'waiting_for_team' ? reasonText(r.reason) : `Can't end turn: ${reasonText(r.reason)}`, r.reason === 'waiting_for_team' ? '' : 'warn'); return; }
        if (side === 'player') this.saveTurnCamera();
        this.hud?.tutorial?.onIntent?.({ type: 'endTurn' }, r);
        this.player.enqueue(r.events || []);
        await this.player.whenIdle();
        await this.maybeRunAi();
    }

    async maybeRunAi() {
        if (this.aiRunning || !this.session.local) return;
        this.aiRunning = true;
        this.hud.refresh();
        try {
            for (let guard = 0; guard < 400 && this.battle && !this.battle.outcome; guard++) {
                const side = this.battle.activeSide;
                const aiSide = (side === 'enemy' && !this.debug.manualEnemy) || (side === 'player' && this.autoPlayer);
                if (!aiSide) break;
                for (const intent of formationIntents(this.battle, side)) {
                    const r = await this.session.submit(intent);
                    if (r.ok) { this.player.deferSettle = true; this.player.enqueue(r.events); await this.player.whenIdle(); }
                }
                for (const u of aiOrder(this.battle, side)) {
                    let looked = false, actedVisible = false;
                    for (let k = 0; k < 6 && alive(u) && !this.battle.outcome; k++) {
                        if (this.debug.paused) await this.debug.waitStep();
                        const intent = decide(this.battle, u, { formations: side === 'player' });
                        if (!intent) break;
                        const visibleAct = u.side === 'player' || this.isVisible(u);
                        if (!looked && this.options.followCamera && visibleAct) {
                            const unitPos = new THREE.Vector3(u.x + 0.5, u.z + 1, u.y + 0.5);
                            const panDist = this.scene?.target ? this.scene.target.distanceTo(unitPos) : 0;
                            if (u.side === 'enemy') this.focusEnemyAction(u, unitPos);
                            else this.focusUnit(u);
                            if (!(this.levelLocked && this.levelSource === 'manual')) this.focusFloor(u);
                            looked = true;
                            if (panDist > 3 || u.side === 'enemy') await wait(Math.min(220, Math.round(panDist * 14) + (u.side === 'enemy' ? 90 : 0)) / this.player.speed);
                        }
                        this.debug.aiLog?.(u, intent, u.side === 'enemy' ? podRole(this.battle, u) : null);
                        const r = await this.session.submit(intent);
                        if (!r.ok) break;
                        if (visibleAct) actedVisible = true;
                        this.player.deferSettle = !visibleAct;
                        this.player.enqueue(r.events);
                        await this.player.whenIdle();
                    }
                    if (actedVisible && !this.battle?.outcome) await wait(80 / this.player.speed);
                }
                if (this.battle.outcome) break;
                this.player.deferSettle = false;
                const r = await this.session.submit({ type: 'endTurn', side });
                this.player.enqueue(r.events || []);
                await this.player.whenIdle();
            }
        } finally { if (this.player) this.player.deferSettle = false; this.aiRunning = false; if (this.battle) this.settleViews(); }
        const u = this.readyUnits()[0] || this.battle.unitsOf('player')[0];
        this.restoreTurnCamera(u || null);
        if (u) this.select(u.id);
        this.hud.refresh();
    }

    onVision(cells) {
        this.visualInterior.clear();
        for (const k of cells) this.visualInterior.add(k);
        this.voxelView?.refreshConcealment?.();
        this.updateEnemyVisibility();
    }
    onReveal(roomId) {
        const room = this.battle.mission.rooms.find(r => r.id === roomId); if (!room) return;
        this.visualRevealedRooms.add(roomId);
        this.voxelView?.refreshConcealment?.();
        if (!this.levelLocked) this.applyZoomCut();
        this.updateEnemyVisibility(); this.overlays.showObjective(this.battle);
    }
    observed(entry) {
        const auto = entry?.location && (entry.kind === 'noise' || entry.kind === 'alert' || entry.kind === 'contact' && /^(shot|unk-hit):/.test(entry.dedupeKey || ''));
        if (auto && this.turnSide === 'enemy') this.areaMarks?.add(entry);
    }
    onTurn(e) {
        this.turnSide = e.side; if (e.side === 'enemy') this.areaMarks?.clear();
        this.player?.setActiveEnemy?.(null);
        if (e.side === 'enemy' && this.cameraDirector?.active) this.cameraDirector.end();
        if (this.battle?.asyncCoop && e.side === 'player' && e.owner && !this.session.local) {
            if (e.owner !== this.session.playerId) {
                this.hud?.log?.(`${playerLabel(e.owner)} turn refreshed`);
                this.hud?.refresh?.();
                return;
            }
        }
        if (e.side === 'player') {
            this.restoreTurnCamera(this.readyUnits?.()?.[0] || this.battle?.unitsOf?.('player')?.[0] || null);
        } else {
            this.saveTurnCamera();
            this._lastEnemyFocusId = null;
        }
        this.cutins.newTurn();
        this.hud.squadSpent(false);
        this.overlays.clearAim(); this.overlays.clearPath();
        if (e.side === 'player') this.hud.banner(this.battle.asyncCoop?(e.owner && !this.session.local ? `${playerLabel(e.owner).toUpperCase()} TURN` : `ENEMY BEAT ${e.round}`):`ROUND ${e.round}`, this.battle.asyncCoop?'INDEPENDENT TURNS':'SQUAD PHASE', 'player');
        else this.hud.banner('ENEMY ACTIVITY', 'HOSTILE PHASE', 'enemy');
        this.hud.log(e.side === 'player' ? `Round ${e.round}` : 'Enemy activity…');
    }
    teardownCombatUi() {
        this.aimPointer?.release?.();
        this.aimPointer?.setEnabled?.(false);
        this.cameraDirector?.end?.();
        this.mode = { kind: 'move' };
        this.freeAim = null;
        this.rawAim = null;
        this.framedAimPoint = null;
        this.aimPick = null;
        this.aimStance = null;
        this.aimDrag = null;
        this.framedTargetId = null;
        this.aimTelemetryCache = null;
        this.partChanceCache = null;
        this.peekGlide = null;
        this.moveConfirmation = null;
        this.aim?.clear?.();
        this.search = null;
        this.zones = null;
        this.hoverCell = null;
        this.hoverPick = null;
        this.hoverUnit = null;
        this.scene?.renderer?.domElement?.classList?.remove('aiming');
        this.overlays?.clearAim?.();
        this.overlays?.clearRange?.();
        this.overlays?.clearPath?.();
        this.overlays?.setHover?.(null);
        this.overlays?.showCover?.(this.battle?.store, null);
        this.overlays?.clearTutorialSpot?.();
        this.hud?.hidePanel?.();
        this.hud?.cursorTip?.(null);
        if (this.hud?.equipment?.open) this.hud.equipment.toggle();
        this.hud?.el?.('.aim-reticle')?.classList?.add('hidden');
        this.hud?.root?.querySelector?.('.aim-cover-mark')?.classList?.add('hidden');
        this.hud?.el?.('.target')?.classList?.add('hidden');
        this.keys?.clear?.();
        this.fx?.clearFloats?.();
        this.scene?.rig?.setPanIntent?.(0, 0);
    }
    onOutcome(e) {
        this.teardownCombatUi?.();
        this.hud.log(e.winner === 'player' ? 'Mission complete.' : 'Squad lost.');

        const report = battleReport(this.battle, this.session?.desc || {}, {
            at: new Date().toISOString(), durationMs: Math.round(performance.now() - (this.startedAt || performance.now())),
            mode: this.session?.local ? 'local' : 'online', autopilot: !!this.autoPlayer
        });
        this.lastReport = report;
        const spoils = this.autoPlayer || this.session?.desc?.test || this.session?.desc?.debugMap ? null : recordSpoils(this.battle, this.session?.desc || {});
        this.hud.showReport(report, { saved: saveReport(report), canEdit: !!this.session?.local, spoils });

        if (this.session?.local && !this.autoPlayer && report.playstyle && !this.session.desc?.debugMap) {
            const pLeft = this.battle.unitsOf('player').filter(u => !u.drone).length;
            const eLeft = this.battle.unitsOf('enemy').filter(u => !u.drone).length;
            recordLocalMatch(report.playstyle, {
                outcome: report.outcome.winner,
                scenario: report.scenario.id,
                biome: this.battle.biome || report.scenario.operation?.plot || null,
                tuning: this.battle.aiTuning || null,
                margin: Math.max(1, Math.abs(pLeft - eLeft))
            }).catch(err => console.warn('AI cache:', err.message));
        }
    }
    async onSpawn(e) { const u = this.battle.unit(e.unitId); if (u) { await this.addView(u); this.updateEnemyVisibility(); } }
    log(t) { this.hud.log(t); }

    bindInput(canvas) {
        this.aimPointer=new AimPointer(canvas,{
            changed:()=>this.hud.renderTarget(),
            failed:()=>{this.hud.renderTarget();this.hud.toast('Drag or use arrow keys to aim.','warn');}
        });
        canvas.addEventListener('pointerdown',e=>{
            if(e.button===0&&this.mode.kind==='shoot'&&this.aimPointer.unavailable&&!this.aimPointer.locked){
                this.aimDrag={x:e.clientX,y:e.clientY,id:e.pointerId};canvas.setPointerCapture(e.pointerId);
            }
        });
        const endAimDrag=()=>{this.aimDrag=null;};
        canvas.addEventListener('pointerup',endAimDrag);canvas.addEventListener('pointercancel',endAimDrag);
        canvas.addEventListener('lostpointercapture',endAimDrag);
        canvas.addEventListener('contextmenu', e => e.preventDefault());
        this.hud?.root?.addEventListener?.('contextmenu', e => {
            if (!['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target?.tagName)) e.preventDefault();
        });
        canvas.addEventListener('mousemove', e => this.onHover(e));

        canvas.addEventListener('mousedown', e => {
            if (this.mode.kind === 'shoot' || this.opening) return;
            this._suppressClickUntil = 0;
            if (e.button === 0 && this.debug?.tool) return;
            if (e.button !== 0 && e.button !== 1 && e.button !== 2) return;
            if (e.button === 1) { e.preventDefault(); return; }
            const mode = 'pan';
            const grab = mode === 'pan' ? this.scene.rig.groundPoint(this.scene.rayAt(e.clientX, e.clientY)) : null;
            this.dragging = { button: e.button, mode, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false, grab };
        });
        window.addEventListener('mouseup', e => {
            if (e.button === 0) {
                if (this.dragging?.button === 0) {
                    if (this.dragging.moved) this._suppressClickUntil = performance.now() + 120;
                    this.dragging = null;
                }
                return;
            }
            if (e.button === 2) { if (this.mode.kind === 'shoot') this.cancel(); else if (this.dragging && !this.dragging.moved) this.cancel(); this.dragging = null; }
        });
        canvas.addEventListener('click', e => this.onClick(e));
        canvas.addEventListener('wheel', e => {
            e.preventDefault(); if (this.opening) { this.opening.leave(); return; }
            const px = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
            if ((e.shiftKey || e.altKey) && this.mode.kind !== 'shoot') {
                this._floorWheelAccum = (this._floorWheelAccum || 0) + px;
                if (Math.abs(this._floorWheelAccum) >= 24) {
                    const step = this._floorWheelAccum > 0 ? -1 : 1;
                    this._floorWheelAccum = 0;
                    this.changeLevel(step);
                }
                return;
            }
            if(this.mode.kind==='shoot'&&this.cameraDirector.phase==='prepare'){this.cameraDirector.zoomAim(Math.exp(Math.max(-1,Math.min(1,px*.0015))));return;}
            const factor = Math.exp(Math.max(-1, Math.min(1, px * 0.0021)));
            const anchor = this.scene.rig.groundPoint(this.scene.rayAt(e.clientX, e.clientY));
            this.zoomMap(factor, anchor);
        }, { passive: false });
        window.addEventListener('keydown', e => this.onKey(e));
        window.addEventListener('keyup', e => this.keys.delete(e.key.toLowerCase()));

        window.addEventListener('mousemove', e => {
            this.edgePtr = { x: e.clientX, y: e.clientY, ui: !!e.target?.closest?.('button, input, select, textarea, .options, .panel, .target') };
            if (this.dragging) this.updateDrag(e);
        });
        document.addEventListener('mouseleave', () => { this.edgePtr = null; });
        window.addEventListener('blur', () => { this.edgePtr = null;this.aimDrag=null;this.dragging=null;this._suppressClickUntil=0;this.keys.clear();this.aimPointer.release(); });
    }
    updateDrag(e) {
        const d = this.dragging;
        if (!d) return;
        const thresh = d.button === 0 ? 6 : 3;
        if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) <= thresh) return;
        d.moved = true;
        const dx = e.clientX - d.x, dy = e.clientY - d.y;
        d.x = e.clientX; d.y = e.clientY;
        const rig = this.scene.rig;
        rig.glide = null;
        const p = d.grab && rig.groundPoint(this.scene.rayAt(e.clientX, e.clientY), d.grab.y);
        if (p) { rig.target.x += d.grab.x - p.x; rig.target.z += d.grab.z - p.z; rig.clamp(); rig.apply(); }
        else rig.pan(-dx * 0.05, dy * 0.05);
    }
    cancel() {
        this.aimDrag=null;
        { const u = this.selectedUnit(), via = this.mode?.kind === 'move' && u && this.viaOf(u); if (via) { via.pop(); this.overlays.clearPath(); if (via.length) this.overlays.showPath(this.battle.route(u, via.at(-1), via.slice(0, -1))?.path, false, null, { store: this.battle.store, via }); return; } }
        if (this.mode?.kind && this.mode.kind !== 'move') this.audio?.play?.('uiCancel');
        if(this.cancelAutoEnd())return;
        if(this.aimPointer.locked){this.aimPointer.release();return;}
        if(this.hud.equipment.open){this.hud.equipment.toggle();return;}
        if (this.hud.round?.full) { this.hud.round.call(false); return; }
        if (this.debug.tool) { this.debug.setTool(null); return; }
        if (this.mode.kind !== 'move') this.setMode({ kind: 'move' });
        this.hud.hidePanel();
    }

    squareInfo(u, c) {
        const b = this.battle, key = `${u.id}|${nodeKey(c)}|${b.store.version}|${[...(b.visible || [])].map(id => { const e = b.unit(id); return e && `${id}@${e.x},${e.y},${e.z}`; }).join()}`;
        if (this._square?.key !== key) this._square = { key, info: squareInfo(b, u, c, b.visible) };
        return this._square.info;
    }
    sightFrom(u, c, spot) {
        const b = this.battle, near = v => Math.round((v || 0) * 20) / 20, key = `${u.id}|${nodeKey(c)}|${near(spot?.ox)},${near(spot?.oy)}|${b.seq}|${b.store.version}|${[...(b.visible || [])].join()}`;
        if (this._sight?.key !== key) this._sight = { key, beams: sightBeams(b, u, c, b.visible, spot) };
        return this._sight.beams;
    }
    handleKeysHeld(dt) {
        if (this.battle?.outcome) { this.scene?.rig?.setPanIntent?.(0, 0); return; }
        const k = this.keys;

        let x = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
        let y = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0);
        if(this.mode.kind==='shoot'){
            this.scene.rig.setPanIntent(0,0);
            if(this.canAct()&&!this.hud.equipment.open){
                if(x){const rot=x;this.turnAimCamera(rot*520*dt*(this.options.rotateSpeed??1),dt);this.hud?.tutorial?.onUiAction?.('rotateAim');}
            }
            return;
        }
        const p = this.edgePtr, M = 12;
        if (p && !p.ui && this.options.edgeScroll && !this.dragging && !this.cameraDirector.active && document.hasFocus()) {
            const W = window.innerWidth, H = window.innerHeight;
            if (p.x <= M) x -= 1; else if (p.x >= W - 1 - M) x += 1;
            if (p.y <= M) y += 1; else if (p.y >= H - 1 - M) y -= 1;
        }
        this.scene.rig.setPanIntent(Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, y)));
    }
    onKey(e) {
        if (!this.battle || this.battle.outcome || ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
        const key = e.key.toLowerCase();
        if (this.opening) { this.opening.finish(); if (['escape', ' ', 'enter'].includes(key)) { e.preventDefault(); return; } }
        if (this.hud.tutorial?.manualOpen && key === 'escape') { e.preventDefault(); this.hud.tutorial.closeManual(); return; }
        if(this.hud.equipment.open){
            if(['i','escape','tab','r'].includes(key))e.preventDefault();
            if(key==='i'||key==='escape')this.hud.equipment.toggle();
            else if(key==='tab')this.cycleUnit(e.shiftKey?-1:1);
            else if(key==='r'&&this.hud.equipment.selected){this.hud.equipment.rotate();}
            return;
        }
        if (this.debug.onKey(e, key)) return;
        if (this.hud?.tutorial?.isRestricted?.() && !this.hud.tutorial.allowsKey(key, this.mode.kind)) return;
        if (key === ' ' && this.battle.activeSide !== 'player' && !this.debug.manualEnemy) {
            e.preventDefault();
            if (!e.repeat) this.cycleTurnSpeed();
            return;
        }
        if (this.mode.kind === 'shoot') {
            const turn = { a: -1, arrowleft: -1, d: 1, arrowright: 1 }[key];
            if (turn) {
                e.preventDefault();
                this.keys?.add?.(key);
                if (!e.repeat && this.canAct()) { this.turnAimCamera(turn * 45, 0.08); this.hud?.tutorial?.onUiAction?.('rotateAim'); }
                return;
            }
            if (['w', 's', 'arrowup', 'arrowdown'].includes(key)) { e.preventDefault(); return; }
            if (['pageup', 'pagedown', 'x', 'z', 'v'].includes(key)) { e.preventDefault(); return; }
            if (key === 'q' || key === 'e') { e.preventDefault(); if (this.canAct()) this.turnAimCamera(key === 'q' ? -90 : 90); return; }
            if (key === 'tab') { e.preventDefault(); this.cycleTarget(e.shiftKey ? -1 : 1); return; }
        }
        if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) { e.preventDefault(); this.keys.add(key); return; }
        const u = this.selectedUnit();
        switch (key) {
            case 'q': this.scene.rotate(-1); this.hud?.tutorial?.onUiAction?.('rotateCamera'); break;
            case 'e': this.scene.rotate(1); this.hud?.tutorial?.onUiAction?.('rotateCamera'); break;
            case 'x': case 'pageup': this.changeLevel(1); break;
            case 'z': case 'pagedown': this.changeLevel(-1); break;
            case 'tab': e.preventDefault(); this.cycleUnit(e.shiftKey ? -1 : 1); this.hud?.tutorial?.onUiAction?.('nextReady'); break;
            case 'enter': case ' ': e.preventDefault(); if (this.mode.kind === 'shoot') this.confirmFire(); else if (key === ' ') { if (u && this.canAct() && this.controllable(u)) this.intent({ type: 'wait' }); } else this.endTurn(); break;
            case 'backspace': case 'escape': this.cancel(); break;
            case 'h': case 'home': e.preventDefault(); this.focusUnit(u); this.focusFloor(u); break;
            case 'i': this.aimPointer.release();this.hud.equipment.toggle(); if (this.hud.equipment.open) this.hud?.tutorial?.onUiAction?.('openInventory'); break;
            case 'v': this.scene.toggleProjection(); this.hud.toast(this.scene.projection === 'ortho' ? 'Camera: isometric' : 'Camera: perspective'); break;
            case 'o': this.setMode({ kind: 'overwatch' }); break;
            case 'r': if(this.hud.equipment.open&&this.hud.equipment.selected){this.hud.equipment.rotate();}else if(this.isStrikeMode()){e.preventDefault();this.rotateStrike(1);}else if(u){const w=armOf(u,u.weapon);if(!w?.ammo||w.boltAction)this.hud.toast('Weapon does not need reloading','warn');else if((u.ammo[w.id]??0)>=w.ammo)this.hud.toast('Magazine already full','warn');else this.intent({ type: 'reload' });} break;
            case 't': if (u) { const id = Object.keys(u.items).find(k => u.items[k] > 0); if (id&& !THROWABLES[id].placed) this.setMode({ kind: THROWABLES[id].kind==='gadget'?'gadget':'throw', itemId: id }); } break;
            case 'f': this.hud.showFormationPanel(); this.hud?.tutorial?.onUiAction?.('openFormation'); break;
            case 'b': if (u && this.battle.breachPoints(u).length) this.hud.showBreachPanel(); break;
            default:
                if (/^[1-9]$/.test(key)) { if (!this.hud.pickPanelItem?.(+key)) this.hud.triggerSlot(+key); }
        }
        this.hud.refresh();
    }

    pick(px, py) {
        const ray = this.scene.rayAt(px, py);
        const store = this.battle.store, top = this.cutLevel;
        const renderTop = this.renderCut ? this.renderCut(top) : top;

        const seg = clipToBox(ray.ray.origin, ray.ray.direction, store);
        if (!seg) return null;
        const { from, to } = seg;
        const freePick = this.mode?.kind !== 'move';
        const origin = this.selectedUnit();
        const preferredFloor = this.levelSource === 'manual' ? top - 3 : origin?.z;
        const hit = pickVisibleTile(store, from, to, {
            cutZ: renderTop, buildingView: this.buildingView, origin, away: store.build && this.voxelView?.cutAway ? (x, y, h) => this.voxelView.cutAway(x, y, h) : null,
            preferredFloor: freePick || !Number.isFinite(renderTop) ? null : preferredFloor,
            reachable: freePick ? null : this.search?.costs
        });
        const visibleHit = hit?.cell && !this.buildingView?.hiddenAt?.(hit.cell.x, hit.cell.y, hit.cell.z) ? hit : null;

        if (!freePick && this.zones?.size && !(visibleHit?.cell && this.zones.has(nodeKey(visibleHit.cell)))) {
            const c = visibleHit?.cell;
            if (visibleHit?.firm) return visibleHit; const occupant = c && this.battle.occupant?.(c.x, c.y, c.z);
            if (occupant?.side === 'player' && this.views?.get(occupant.id)?.group.visible) return visibleHit;
            const through = pickReachableAlongRay(store, from, to, this.zones, { cutZ: renderTop, buildingView: this.buildingView });
            if (through) return through;
        }
        return freePick ? hit : visibleHit;
    }

    strikePlaneY() { const G = this.battle.mission.meta?.streetDatum ?? 1; return Number.isFinite(this.cutLevel) ? this.cutLevel - 2 : G + 1; }

    strikeCell(px, py) {
        const ray = this.scene.rayAt(px, py).ray, y = this.strikePlaneY(), s = this.battle.store;
        if (Math.abs(ray.direction.y) < 1e-4) return null;
        const t = (y - ray.origin.y) / ray.direction.y; if (t <= 0) return null;
        const x = Math.floor(ray.origin.x + ray.direction.x * t), cy = Math.floor(ray.origin.z + ray.direction.z * t);
        if (!s.inBounds(x, cy, 0)) return null;
        const cut = this.renderCut ? this.renderCut(this.cutLevel) : this.cutLevel, top = s.surfaces(x, cy).filter(q => q.z < cut - 1).at(-1)?.z ?? Math.max(0, s.topSolid(x, cy));
        return { x, y: cy, z: top };
    }
    throughWindow() {
        const u = this.selectedUnit(), store = this.battle?.store, ray = this.mouse && this.scene?.rayAt?.(this.mouse.x, this.mouse.y)?.ray; if (!u || !store?.castRay || !ray) return null;
        const o = { x: ray.origin.x, y: ray.origin.z, h: ray.origin.y }, d = [ray.direction.x, ray.direction.z, ray.direction.y], seen = (s, x, y, z) => !this.buildingView?.hiddenAt?.(x, y, z);
        const r = store.castRay(o, { x: o.x + d[0] * 90, y: o.y + d[1] * 90, h: o.h + d[2] * 90 }, { blocks: seen, skipStart: true }); if (r.part?.kind !== 'window') return null;
        const b = store.boxOf(r.part), wide = b[2] - b[0] > b[3] - b[1], cx = r.point.x, cy = r.point.y, side = Math.sign(wide ? cy - u.y - 0.5 : cx - u.x - 0.5) || 1, sill = Math.min(...r.part.solids.map(s => s.z0));
        for (const k of [1.6, 1, 2.4]) { const x = Math.floor(wide ? cx : cx + side * k), y = Math.floor(wide ? cy + side * k : cy), s = store.surfaces(x, y).filter(q => q.headroom >= 2 && q.z + 1 <= sill + 0.4 && q.z + 1 > sill - 1.6).at(-1); if (s) return { x, y, z: s.z }; }
        return null;
    }
    throwCell(p, unit) {
        const pane = unit ? null : this.throughWindow?.(); if (pane) return pane;
        if (p?.cell) return p.cell;
        if (unit) return { x: unit.x, y: unit.y, z: unit.z };
        if (p?.voxel) {
            const z = this.battle?.store?.surfaceNear?.(p.voxel.x, p.voxel.y, p.voxel.z)?.z ?? Math.max(0, p.voxel.z - 1);
            return { x: p.voxel.x, y: p.voxel.y, z };
        }
        return null;
    }
    unitAt(px, py, pickHint = null) {
        const ray = this.scene?.rayAt?.(px, py);
        if (!ray) return null;
        const renderTop = this.renderCut ? this.renderCut(this.cutLevel) : this.cutLevel;
        const visibleViews = [...this.views.values()].filter(v =>
            v.group.visible && alive(v.unit) && v.unit.z < renderTop
            && !this.buildingView?.hiddenAt?.(v.unit.x, v.unit.y, v.unit.z)
            && (this.mode?.kind !== 'move' || this.levelSource !== 'manual' || !Number.isFinite(this.cutLevel) || v.unit.z >= this.cutLevel - 3)
        );
        if (ray.ray && this.battle?.store) {
            const oVoxel = { x: ray.ray.origin.x, y: ray.ray.origin.z, h: ray.ray.origin.y };
            const dVoxel = [ray.ray.direction.x, ray.ray.direction.z, ray.ray.direction.y];
            let best = null, bestT = Infinity;
            for (const v of visibleViews) {
                const hit = rayUnit(oVoxel, dVoxel, v.unit, 250, this.battle.store);
                if (hit && hit.t < bestT) { bestT = hit.t; best = v.unit; }
            }
            if (best) return best;
            if (pickHint?.cell && this.battle?.occupant) {
                const occ = this.battle.occupant(pickHint.cell.x, pickHint.cell.y, pickHint.cell.z);
                if (occ && alive(occ) && visibleViews.some(v => v.unit === occ)) return occ;
            }
            if (this.mode.kind === 'move' && !this.debug?.tool) {
                const cursor = new THREE.Ray(ray.ray.origin, ray.ray.direction);
                const cell = pickHint?.cell;
                if (cell && this.zones?.has(nodeKey(cell))) {
                    const center = new THREE.Vector3(cell.x + 0.5, cell.z + 1, cell.y + 0.5);
                    if (cursor.distanceSqToPoint(center) < 0.22 ** 2) return null;
                }
                let nearest = 0.42 ** 2;
                for (const v of visibleViews) {
                    const u = v.unit;
                    if (u.side !== 'player' || u.drone || WALKERS[u.type] || u.id === this.selected) continue;
                    const feet = v.pos || new THREE.Vector3(u.x + 0.5, u.z + 1, u.y + 0.5);
                    const lower = feet.clone();
                    lower.y += 0.28;
                    const upper = feet.clone();
                    upper.y += 1.54;
                    const distance = cursor.distanceSqToSegment(lower, upper);
                    if (distance < nearest) { best = u; nearest = distance; }
                }
                return best;
            }
            return null;
        }
        const meshes = visibleViews.map(v => v.sprite);
        const hit = ray.intersectObjects?.(meshes, true)?.[0];
        return hit ? this.battle.unit(hit.object.userData.unitId) : null;
    }
    spotAt(u, p) {
        const cell = p?.cell, store = this.battle?.store; if (!cell || !store?.surfaces || !p.point || !this.zones?.has(nodeKey(cell))) return null;
        const near = (x, y, z) => { for (const s of store.surfaces(x, y)) if (Math.abs(s.z - z) < 0.5) { const c = { x, y, z: s.z }; if (this.zones.has(nodeKey(c))) return c; } return null; };
        const inside = Math.floor(p.point.x) === cell.x && Math.floor(p.point.y) === cell.y, point = inside ? p.point : { x: cell.x + 0.5, y: cell.y + 0.5 };
        return pickStand(store, cell, point, { allowed: near, snap: !this.loose, others: this.battle.units.filter(o => o !== u && alive(o) && Math.abs(o.x - cell.x) < 3 && Math.abs(o.y - cell.y) < 3) });
    }
    onHover(e) {
        this.loose = !!e.altKey;
        if (this.battle?.outcome || this.opening) return;
        if(this.mode.kind==='shoot'){
            if(this.canAct()&&!this.hud.equipment.open){
                if(this.aimPointer.locked)this.moveAim(e.movementX,e.movementY);
                else if(this.aimDrag){const p=this.aimDrag;this.moveAim(e.clientX-p.x,e.clientY-p.y);p.x=e.clientX;p.y=e.clientY;}
            }
            this.hud.cursorTip(null);return;
        }
        if (this.dragging) return;
        if (!this.battle) return;
        this.mouse = { x: e.clientX, y: e.clientY };
        if (this.areaMarks?.signAt(e.clientX, e.clientY)) { this.hoverCell = this.hoverUnit = null; this.overlays.setHover(null); this.overlays.clearPath(); this.hud.cursorTip(e.clientX, e.clientY, 'Click to take this mark off'); return; }
        const p = this.pick(e.clientX, e.clientY);
        const unit = this.unitAt(e.clientX, e.clientY, p);
        this.hoverCell = this.mode?.kind === 'throw' ? this.throwCell(p, unit) : (p?.cell || (unit ? { x: unit.x, y: unit.y, z: unit.z } : null));
        const ab = this.mode.kind === 'ability' ? ABILITIES[this.mode.abilityId] : null;
        if (ab && (ab.support || ab.commander)) this.hoverCell = this.strikeCell(e.clientX, e.clientY) || this.hoverCell;
        this.hoverPick = p;
        this.hoverUnit = unit;
        const watched = unit?.overwatch && !this.debug.tool ? unit.id : null; if ((this.watchHover ?? null) !== watched) { this.watchHover = watched; this.refreshOverwatch?.(); }
        const u = this.selectedUnit();
        const selecting = !this.debug.tool && canSelectFromMap(this, unit, u);
        if (selecting) this.hoverCell = null;
        this.hoverSpot = this.mode.kind === 'move' && !selecting && u ? this.spotAt(u, p) : null; if (this.hoverSpot) this.hoverCell = this.hoverSpot.cell;
        const hoverZone = this.mode.kind === 'move' && this.hoverCell && this.zones?.get?.(nodeKey(this.hoverCell));
        const hoverCol = 0xffffff;
        this.overlays.setHover(this.mode.kind === 'move' && !hoverZone ? null : this.hoverCell, hoverCol, this.hoverSpot);
        this.debug.onHover(p, unit);
        if (this.debug.tool) { this.hud.cursorTip(null); return; }
        if (this.onOwnBody(unit, u)) { this.overlays.setHover(null); this.overlays.clearPath(); this.overlays.showCover(this.battle.store, null); this.hud.cursorTip(this.hud.round?.full ? null : e.clientX, e.clientY, 'Click for his menu'); return; }
        const hoverId = selecting && unit.id !== u?.id ? unit.id : null;
        if (this._hoverAllyId !== hoverId) {
            this.views?.get(this._hoverAllyId)?.setHovered?.(false);
            this._hoverAllyId = hoverId;
            this.views?.get(hoverId)?.setHovered?.(true);
        }
        if (hoverId) {
            this.overlays.clearPath();
            this.overlays.showCover(this.battle.store, null);
            this.hud.cursorTip(e.clientX, e.clientY, `${unit.name} · ${unit.ap} AP · Click to select`);
            return;
        }
        if (!u || !this.canAct() || !this.controllable(u)) { this.overlays.clearPath(); this.hud.cursorTip(null); return; }
        switch (this.mode.kind) {
            case 'move': {
                const c = this.hoverCell;
                const k = c && nodeKey(c);
                const canMoveHere = !!(c && this.zones?.has(k));
                if (canMoveHere) {
                    const zone = this.zones.get(k);
                    const via = this.via ? this.viaOf(u) : null, pv = this.battle.preview({ type: 'move', unitId: u.id, to: c, by: '*', ...(via ? { via } : {}) });
                    const path = via ? pv.path || pathTo(this.search, k) : pathTo(this.search, k);
                    this.overlays.showPath(path, zone === 'yellow' || via && pv.ok && u.ap - Math.max(0, pv.ap - u.moveOnlyAp) < this.minActionAp(u), this.battle.store.links ? easePath(this.battle.store, path, null, { stand: this.hoverSpot, start: { x: standX(u), y: standY(u) }, keep: via }) : null, { store: this.battle.store, via });
                    if (via && !pv.ok) { this.overlays.showAlerts([]); this.hud.cursorTip(e.clientX, e.clientY, '<b class="flank">Too far over these points</b><br><span>Esc takes the last point off</span>'); return; }

                    const threats = this.battle.overwatchThreats(u, path);
                    this.overlays.showAlerts(threats);
                    const flanked = pv.ok && pv.cover === COVER.NONE && this.battle.enemiesOf(u).some(t => this.battle.visible?.has(t.id));
                    this.overlays.showCover(this.battle.store, c, { flanked, spot: this.hoverSpot, dark:this.battle.mission.meta.imageGenerated&&this.battle.light.dark(c.x,c.y,c.z) });
                    const coverText = pv.ok ? ['No cover', 'Half cover', 'Full cover'][Math.max(0, Math.min(2, pv.cover))] : '';
                    const q = this.squareInfo(u, c), dz = Math.round((c.z - u.z) * 10) / 10, plural = n => `${n} ${n === 1 ? 'enemy' : 'enemies'}`;
                    this.overlays.showViews(q.views);
                    this.overlays.showSight(this.sightFrom(u, c, this.hoverSpot), c.z);
                    const lines = [
                        q.full.length || q.half.length ? [q.full.length && `Full cover ${q.full.join(', ')}`, q.half.length && `Half cover ${q.half.join(', ')}`].filter(Boolean).join(' · ') : 'No cover here',
                        ...(q.hazards || []).map(h => `<b class="${h.kind === 'strike' ? 'flank' : 'down'}">${h.name}</b> ${h.text}`),
                        pv.fall ? `<b class="flank">Hard landing: about ${pv.fall} damage</b>` : '',
                        flanked ? '<i class="flank">Exposed to an enemy you can see</i>' : pv.ok && q.seenBy ? `${coverText} against ${plural(q.seenBy)} in view` : '',
                        q.above ? `<b class="up">▲ High ground on ${plural(q.above)}: shots ${q.aim}% tighter</b>` : '',
                        q.below ? `<b class="down">▼ ${plural(q.below)} above you: their shots are tighter</b>` : '',
                        q.height >= 0.5 ? `${q.height} m above the street · sees ${q.range} m${q.extra ? ` (+${q.extra})` : ''}` : `Street level · sees ${q.range} m`,
                        this.battle.mission.meta.imageGenerated && this.battle.light.dark(c.x, c.y, c.z) ? '☾ Dark: harder to hit from a distance' : ''
                    ].filter(Boolean);
                    this.hud.cursorTip(e.clientX, e.clientY, `<b>${q.name}</b> · <b class="${zone}">${pv.ap ?? '?'} AP</b>${zone === 'yellow' ? ' · Dash' : ''}${dz >= 0.5 ? ` · <b class="up">▲ ${dz} m</b>` : dz <= -0.5 ? ` · <b class="down">▼ ${-dz} m</b>` : ''}${threats.length ? ' · <b class="flank">! Overwatch</b>' : ''}<br>${lines.map(l => `<span>${l}</span>`).join('<br>')}`);
                } else {
                    this.overlays.clearPath(); this.overlays.showCover(this.battle.store, null);
                    if (unit && unit.side !== u.side && alive(unit) && this.isVisible(unit)) {
                        const bw = WEAPONS[u.weapon]?.kind === 'ballistic' ? WEAPONS[u.weapon] : u.weapons.map(id => WEAPONS[id]).find(w => w?.kind === 'ballistic');
                        const mw = u.weapons.map(id => WEAPONS[id]).find(w => w?.kind === 'melee');
                        const adj = Math.max(Math.abs(unit.x - u.x), Math.abs(unit.y - u.y)) <= 1 && Math.abs(unit.z - u.z) <= 1;
                        const flk = coverAgainst(this.battle.store, unit.x, unit.y, unit.z, u.x, u.y, u.z) === COVER.NONE;
                        const armsOut = bw && !!u.parts?.armL?.disabled && !!u.parts?.armR?.disabled && bw.ap > 1 && bw.id !== 'handcannon';
                        const act = bw && !armsOut && (u.ammo?.[bw.id] ?? 0) >= 1 && u.ap >= this.battle.shotAp(u, bw) ? 'Click to aim'
                            : mw && adj && u.ap >= mw.ap ? 'Click to melee'
                            : bw && (u.ammo?.[bw.id] ?? 0) < 1 ? '<span class="flank">Empty — press R to reload</span>'
                            : '<span>Not enough AP to attack</span>';
                        this.hud.cursorTip(e.clientX, e.clientY, `${unit.name} · ${unit.hp}/${unit.maxHp} HP${flk ? ' · <b class="flank">Flanked</b>' : ''}<br><span>${act}</span>`);
                    } else {
                        this.hud.cursorTip(null);
                    }
                }
                break;
            }
            case 'mark':this.hud.cursorTip(e.clientX,e.clientY,`Click a block to mark ${this.mode.color} · click the same marker to clear`);break;
            case 'throw': {
                const c = this.hoverCell; if (!c) break;
                const t = THROWABLES[this.mode.itemId];
                const inRange = Math.hypot(c.x - u.x, c.y - u.y) <= this.battle.throwRange(u, t);

                const key = `${u.id}:${t.id}:${c.x},${c.y},${c.z}:${this.battle.seq}`;
                if (this.throwPv?.key !== key) this.throwPv = { key, pv: this.battle.throwPreview(u, t.id, c) };
                const pv = this.throwPv.pv;
                this.overlays.showThrowPreview(pv, { inRange, store: this.battle.store, unitPos: id => { const v = this.views.get(id); return v && (v.unit.side === 'player' || this.isVisible(v.unit)) ? v.pos.clone() : null; } });
                const seen = (pv?.units || []).filter(h => h.side === 'player' || this.isVisible(this.battle.unit(h.id)));
                const foes = seen.filter(h => h.side !== u.side).length, friends = seen.filter(h => h.side === u.side).length;
                this.hud.cursorTip(e.clientX, e.clientY, !inRange ? '<i class="flank">Out of range</i>'
                    : `${t.name} · ${this.battle.throwAp(u, t)} AP${pv?.blasts > 1 ? ` · ${pv.blasts} blasts` : ''}${pv?.smoke ? '' : ` · ${foes} enem${foes === 1 ? 'y' : 'ies'}`}${friends ? ` · <b class="flank">${friends} all${friends === 1 ? 'y' : 'ies'} in blast</b>` : ''}${pv?.scatter > 0.2 ? ` · scatter ±${pv.scatter.toFixed(1)}` : ''}${pv?.blocked ? '<br><b class="flank">Hits cover — detonates AT the ✕</b>' : ''}`);
                break;
            }
            case 'gadget': {const reason=this.battle.validate({type:'gadget',unitId:u.id,itemId:this.mode.itemId,cargo:this.mode.cargo,targetId:unit?.id,by:'*'});this.overlays.showAbilityTile(unit,!reason);this.hud.cursorTip(e.clientX,e.clientY,reason?`${THROWABLES[this.mode.itemId].name} · ${reasonText(reason)}`:`${THROWABLES[this.mode.itemId].name} · click to use · ${THROWABLES[this.mode.itemId].ap} AP`);break;}
            case 'ability': {
                const a = skillOf(u, this.mode.abilityId);
                if (a.support || a.commander) {
                    this.refreshStrikePreview();
                } else {
                    const intent = { type: 'ability', unitId: u.id, abilityId: a.id, to: this.hoverCell, targetId: unit?.id, by: '*' };
                    const reason = this.battle.validate(intent);
                    this.overlays.showAbilityTile(a.targeting === 'ally' || a.targeting === 'enemy' ? unit : this.hoverCell, !reason);
                    this.hud.cursorTip(e.clientX, e.clientY, reason ? `${a.name} · ${reasonText(reason)}` : `${a.name} · click to cast · ${a.ap} AP / ${a.wp} WP`);
                }
                break;
            }
            case 'overwatch': {
                const toward = this.overwatchToward(u, e.clientX, e.clientY, p, unit);
                const sector = watchSector(u, toward, watchWeapon(u));
                this.overlays.setHover(null);
                this.overlays.showWatchPreview(this.battle,u,sector,{hidden:(x,y,z)=>this.voxelView.interiorVisibility.hiddenAt(x,y,z)||!!this.buildingView?.hiddenAt(x,y,z),cutZ:this.renderCut ? this.renderCut() : this.cutLevel});
                this.hud.cursorTip(e.clientX, e.clientY, sector ? `Watch here · ${Math.round(sector.halfAngle*360/Math.PI)}° · ${Math.round(sector.range)} m` : 'Choose a direction away from this soldier');
                break;
            }
            default: this.overlays.clearPath(); this.hud.cursorTip(null);
        }
    }

    stepAim(dt){
        if (this.battle?.outcome) return;
        const u=this.selectedUnit();
        if(!u||this.mode.kind!=='shoot'||!this.aim.current||this.player?.busy)return;
        let origin=this.aimOrigin(u);
        const p=this.aim.step(dt,{tau:aimTau(u,WEAPONS[this.mode.weaponId]),sway:this.options.aimSway?swayDegrees(u):0,origin,inertia:false});
        if(!p)return;
        this.freeAim=p;

        const st=this.aimStance;
        if(!st||st.unitId!==u.id){
            const m=this.aimMuzzle(u,p);
            this.frameAim(u,p,m);
        }else{
            const moved=p.x!==st.at.x||p.y!==st.at.y||p.h!==st.at.h;st.still=moved?0:(st.still||0)+dt;
            if(moved){st.at={...p};st.blocked=this.battle?.store?shotBlocked(this.battle.store,st.muzzle,p):false;}
            if(st.blocked&&st.still>.25&&!st.tried){st.tried=true;this.reachTarget();}
            if(moved)st.tried=false;
        }
        origin=this.aimOrigin(u);this.updateAimPick(u,origin,p);
    }
    strayedAim(id){const t=this.battle?.unit?.(id),p=this.freeAim;return !!t&&!!p&&alive(t)&&this.isVisible(t)&&Math.hypot(t.x+.5-p.x,t.y+.5-p.y)>.55;}
    holdsStance(v){return this.mode?.kind==='shoot'&&!!v&&this.aimStance?.unitId===v.id&&this.selected===v.id;}
    reachTarget(){
        const u=this.selectedUnit(),st=this.aimStance,p=this.freeAim;if(!u||!st||st.unitId!==u.id||!p||!this.battle?.store)return false;
        const t=this.aimTargetNear(p);if(!t||!alive(t)||t.side===u.side||!this.isVisible(t))return false;
        const m=this.aimMuzzle(u,p);if(shotBlocked(this.battle.store,m,p))return false;
        this.frameAim(u,p,m,{preserveDirection:true});this.cameraDirector?.track?.(new THREE.Vector3(p.x,p.h,p.y),0);
        this.aimTelemetryCache=null;this.updateAimPick(u,this.aimOrigin(u),p);this.hud?.renderTarget?.();return true;
    }
    stanceFrom(u){
        const st=this.aimStance;if(!st?.from||st.unitId!==u.id||!this.freeAim)return null;
        const m=this.aimMuzzle(u,st.from);if(Math.hypot(m.x-st.muzzle.x,m.y-st.muzzle.y,m.h-st.muzzle.h)>.01)this.frameAim(u,this.freeAim,m,{preserveDirection:true,from:st.from});
        return {...st.from};
    }
    underReticle(point){
        const cam=this.cameraDirector,store=this.battle?.store,u=this.selectedUnit();if(!store?.castRay||!u||!cam?.active||cam.phase!=='prepare'||!cam.following||!cam.shooter)return point;
        const o={x:cam.cam.position.x,y:cam.cam.position.z,h:cam.cam.position.y},v=[point.x-o.x,point.y-o.y,point.h-o.h],L=Math.hypot(...v);if(L<1e-3)return point;
        const d=v.map(c=>c/L),reach=64,skip=Math.max(0.2,(cam.shooter.x-o.x)*d[0]+(cam.shooter.z-o.y)*d[1]+(cam.shooter.y+1.4-o.h)*d[2]+0.7),at=t=>({x:o.x+d[0]*t,y:o.y+d[1]*t,h:o.h+d[2]*t}),from=at(skip);
        const wall=store.castRay(from,at(reach),{skipStart:true,blocks:(s,x,y,z)=>materialById(s.get(x,y,z)).projectile!=='pass'});let t=wall.hit?wall.t:reach-skip;
        for(const e of this.battle.units){if(!alive(e)||e.id===u.id||!this.isVisible(e))continue;const h=rayUnit(from,d,e,t,store);if(h&&h.t<t)t=h.t+0.1;}
        return at(skip+t);
    }
    aimBlock(){
        const t=this.aimTrace,p=this.freeAim;if(!t||!p||t.kind!=='voxel')return null;
        const o=this.aimOrigin(this.selectedUnit()),short=Math.hypot(p.x-o.x,p.y-o.y,p.h-o.h)-t.t;if(short<0.35)return null;
        const part=t.voxel?.part!=null?this.battle.store.parts?.[t.voxel.part]:null;
        return {point:t.point,name:!part?'Cover':part.kind==='wall'?(part.solids?.[0]?.z1-part.solids?.[0]?.z0<1.6?'Low wall':'Wall'):part.kind==='prop'?(PROPS[part.prop]?.label||'Cover'):{window:'Window frame',door:'Door',floor:'Floor edge',roof:'Roof',stair:'Stairs',railing:'Railing',ground:'Ground',post:'Post'}[part.kind]||'Cover'};
    }
    updateLaser(){
        const u=this.selectedUnit(),live=this.mode?.kind==='shoot'&&this.freeAim&&u&&!this.battle?.outcome&&this.cameraDirector?.active&&!this.hud?.equipment?.open;
        if(!live||this.player?.busy&&!this.firing){this.overlays?.hideLaser?.();return;}
        if(!this.firing){
            const o=this.aimOrigin(u),t=this.aimTrace,hidden=t?.unit&&!this.isVisible(t.unit),end=!t||hidden?this.freeAim:t.point;
            this.laserEnd=new THREE.Vector3(end.x,end.h,end.y);this.laserHome={...o};
        }
        const to=this.laserEnd,o=this.laserHome,view=this.views?.get?.(u.id);if(!to||!o)return;
        view?.pointGun?.(to);
        const g=barrelPoint(view,o,{x:to.x,y:to.z,h:to.y}),from=new THREE.Vector3(g.x,g.h,g.y);
        this.overlays.showLaser(from,to,{dim:this.aimBlock()?0.6:1});
    }

    aimTelemetry() {
        const u = this.selectedUnit(), w = WEAPONS[this.mode?.weaponId];
        if (!u || !w || this.mode.kind !== 'shoot' || !this.freeAim || !this.battle) return null;
        const s = u;
        const p = this.freeAim;
        const fm = this.mode.fireMode || fireMode(u, w);
        const origin = this.aimOrigin(u);
        const picked = this.aimPick?.unitId ? this.battle.unit(this.aimPick.unitId) : null;
        const near = this.aimTargetNear?.(p) || null;
        const spreadTarget = (picked && picked.side !== u.side ? picked : null) || (near && alive(near) ? near : null);
        const key = `${u.id}:${s.x},${s.y},${s.z}:${origin.x.toFixed(2)},${origin.y.toFixed(2)},${origin.h.toFixed(2)}:${p.x.toFixed(2)},${p.y.toFixed(2)},${p.h.toFixed(2)}:${w.id}:${fm}:${!!this.mode.suppress}:${u.recoilHeat || 0}:${spreadTarget?.id || ''}:${this.aimPick?.part || ''}:${this.battle.seq}`;
        if (this.aimTelemetryCache?.key === key) return this.aimTelemetryCache.value;
        const { spread, mods } = this.battle.spreadFor(s, w, p, { target: spreadTarget, fireMode: fm, suppress: !!this.mode.suppress });
        const built = weaponBuild(s, w);
        const est = estimateShotTelemetry(this.battle, s, { point: p }, { weapon: built, spread, fireMode: fm, samples: 72, muzzle: origin, suppress: !!this.mode.suppress });
        const trajUnit = est.targetId ? this.battle.unit(est.targetId) : null;
        const validTraj = trajUnit && alive(trajUnit) && trajUnit.side !== u.side && this.isVisible(trajUnit) ? trajUnit : null;
        const validNear = near && alive(near) && near.side !== u.side && this.isVisible(near) ? near : null;
        const focusUnit = validTraj || validNear;
        const dist = Math.hypot(p.x - origin.x, p.y - origin.y, p.h - origin.h);
        const block = this.aimBlock?.() || null, blocked = !!block;
        const outOfRange = !(validTraj && (est.hit ?? 0) > 0) && dist > shotRange(built) + 0.05;
        const value = { ...est, mods, fireMode: fm, weapon: built, blocked, block, outOfRange, focusUnit };
        this.aimTelemetryCache = { key, value };
        return value;
    }

    partChance(t,part){
        const u=this.selectedUnit(),w=WEAPONS[this.mode.weaponId];if(!u||!t||!w)return null;
        const fm=this.mode.fireMode||fireMode(u,w);
        const key=`${u.id}:${aimStanceKey(this.aimStance?.muzzle||{})}:${t.id}:${t.x},${t.y},${t.z}:${part}:${w.id}:${fm}:${this.battle.seq}`;
        if(this.partChanceCache?.key===key)return this.partChanceCache.value;
        const s=u,{spread}=this.battle.spreadFor(s,w,partCentre(t,part),{target:t,fireMode:fm,suppress:!!this.mode.suppress});
        const est=estimateShotTelemetry(this.battle,s,{unitId:t.id,part},{weapon:w,spread,fireMode:fm,samples:48});
        const value={part:Math.round((est.partHit??0)*100),any:Math.round((est.hit??0)*100)};
        this.partChanceCache={key,value};return value;
    }

    aimOrigin(u){const m=this.aimStance?.unitId===u.id?this.aimStance.muzzle:null,s=u;return m?{x:m.x,y:m.y,h:m.h}:{x:s.x+.5,y:s.y+.5,h:s.z+2.35};}
    updateAimPick(u,origin,p){
        const s=u;
        const rawW=WEAPONS[this.mode.weaponId]||WEAPONS[u.weapon];
        const weapon=rawW?weaponBuild(s,rawW):null;
        const delta=[p.x-origin.x,p.y-origin.y,p.h-origin.h];
        const length=Math.hypot(...delta);
        this.aimTrace=this.battle?.store&&weapon&&length>0
            ? traceCenterTrajectory(this.battle,s,origin,p,weapon)
            : null;
        const hit=this.aimTrace;
        this.aimPick=hit?.unit&&this.isVisible(hit.unit)?{unitId:hit.unit.id,part:hit.part}:null;
        const shown=this.aimPick?.unitId||this.framedTargetId||'';if(shown!==this.panelFor){this.panelFor=shown;this.aimTelemetryCache=null;this.hud?.renderTarget?.();}
    }

    aimTargetNear(p){const u=this.selectedUnit();return u&&p?aimedUnit(this.battle,u,p):null;}

    aimMuzzle(u,p){const s=u;return this.battle?.store?chooseMuzzle(this.battle.store,s,p,{occupied:occupiedBy(this.battle,u)}):{x:s.x+.5,y:s.y+.5,h:s.z+2.35};}

    overwatchToward(u, px, py, p = null, unit = null) {
        const direct = this.hoverCell || p?.cell || p?.voxel || (unit ? { x: unit.x, y: unit.y, z: unit.z } : null);
        if (direct && (direct.x !== u.x || direct.y !== u.y)) return direct;
        const sc = this.strikeCell?.(px, py);
        if (sc && (sc.x !== u.x || sc.y !== u.y)) return sc;
        const ray = this.scene?.rayAt?.(px, py)?.ray;
        if (ray && Math.abs(ray.direction.y) > 1e-4) {
            const t = (u.z + 1 - ray.origin.y) / ray.direction.y;
            if (t > 0) {
                const x = Math.floor(ray.origin.x + ray.direction.x * t);
                const y = Math.floor(ray.origin.z + ray.direction.z * t);
                if (x !== u.x || y !== u.y) return { x, y, z: u.z };
            }
        }
        return null;
    }
    frameAim(u,p,m=this.aimMuzzle(u,p),{preserveDirection=false,from=p}={}){
        const prevKey=this.aimStance?.unitId===u.id?this.aimStance.key:null;
        const wasFollowing=!!(this.cameraDirector?.active&&this.cameraDirector.phase==='prepare'&&this.cameraDirector.following);
        const v=this.views?.get?.(u.id);
        const tps3d=!!v?.is3D;
        const s=u,side=m.side||'right',sz=m.step?.z??s.z;
        const spot=stanceSpot(m,u,from),o=new THREE.Vector3(spot.x+.5,sz+1,spot.y+.5);
        this.aimStance={unitId:u.id,key:aimStanceKey(m),side,muzzle:m,at:{...p},from:{x:from.x,y:from.y,h:from.h},still:0,blocked:this.battle?.store?shotBlocked(this.battle.store,m,p):false};
        this.cameraDirector?.prepareAim?.(o,new THREE.Vector3(p.x,p.h,p.y),{side,preserveDirection,tps3d});
        if(wasFollowing&&prevKey!==this.aimStance.key&&(preserveDirection||!tps3d))this.cameraDirector?.track?.(new THREE.Vector3(p.x,p.h,p.y),0);
        if(v?.pos&&typeof v.setWorld==='function'){
            const to=new THREE.Vector3(spot.x+.5,(m.step?(m.step.z??u.z):u.z)+1,spot.y+.5);
            if(v.pos.distanceTo(to)>0.05)this.peekGlide={view:v,from:v.pos.clone(),to,t:0,dur:0.22};
        }
        if(this.cameraDirector&&!tps3d){this.cameraDirector.hidden||=new Set();this.cameraDirector.hidden.add(u.id);}
        else if(this.cameraDirector?.hidden&&tps3d)this.cameraDirector.hidden.delete(u.id);
    }

    moveAim(dx,dy,{clampToView=true}={}){
        const u=this.selectedUnit();if(!u||(!dx&&!dy))return;
        const focus=this.rawAim||this.aim.target||this.freeAim;if(!focus)return;
        const origin=this.aimOrigin(u);
        let step=aimDelta(focus,origin,dx,dy,{fov:this.cameraDirector.cam.fov,height:this.scene.renderer.domElement.clientHeight||innerHeight,sensitivity:this.options.aimSensitivity??.5});
        if(step&&clampToView&&this.cameraDirector?.active&&this.cameraDirector.phase==='prepare'&&this.cameraDirector.cam?.isPerspectiveCamera){
            const cam=this.cameraDirector.cam;
            cam.updateMatrixWorld();
            const v=new THREE.Vector3(step.x,step.h,step.y);
            const ndc=v.clone().project(cam);
            if(ndc.z<-1||ndc.z>1||Math.abs(ndc.x)>0.90||Math.abs(ndc.y)>0.84){
                const cx=THREE.MathUtils.clamp(ndc.x,-0.90,0.90),cy=THREE.MathUtils.clamp(ndc.y,-0.84,0.84);
                const camPos=cam.position,camDist=Math.max(2,camPos.distanceTo(new THREE.Vector3(focus.x,focus.h,focus.y)));
                const dir=new THREE.Vector3(cx,cy,0.5).unproject(cam).sub(camPos).normalize();
                const clamped=camPos.clone().addScaledVector(dir,camDist);
                step={x:clamped.x,y:clamped.z,h:clamped.y};
            }
        }
        if(step){
            step=this.underReticle(step);this.rawAim=step;this.updateAimPick(u,origin,step);
            this.aim.setTarget(step);
            this.freeAimManual=true;
        }
    }

    turnAimCamera(dx, dt = 0.16){
        const u=this.selectedUnit();if(!u||!dx)return;
        const focus=this.rawAim||this.aim.target||this.freeAim;if(!focus)return;
        const origin=this.aimOrigin(u);
        const step=aimDelta(focus,origin,dx,0,{
            fov:this.cameraDirector.cam.fov,
            height:this.scene.renderer.domElement.clientHeight||innerHeight,
            sensitivity:1
        });
        if(!step)return;
        this.framedTargetId=null;
        if(this.cameraDirector)this.cameraDirector.fixedDir=null;
        this.rawAim=step;
        this.framedAimPoint={...step};
        this.aim.snap(step);
        this.freeAim={...step};
        this.freeAimManual=true;
        this.updateAimPick(u,origin,step);
        this.views?.get?.(u.id)?.face(step.x-origin.x,step.y-origin.y);
        this.cameraDirector?.track?.(new THREE.Vector3(step.x,step.h,step.y),dt);
        const seen=this.underReticle(step);
        if(seen!==step){this.rawAim=seen;this.aim.snap(seen);this.freeAim={...seen};this.updateAimPick(u,origin,seen);}
    }

    stepHome(v){
        const u=v.unit,sx=standX(u),sy=standY(u),to=v.pos&&new THREE.Vector3(sx,surfaceHeightAt(sx,sy,u.z),sy),far=to?Math.hypot(to.x-v.pos.x,to.z-v.pos.z):0;
        if(typeof v.setWorld==='function'&&far>.05&&far<2.6)this.peekGlide={view:v,from:v.pos.clone(),to,t:0,dur:.22,home:true};
        else v.snap?.();
    }

    peekStatus(){
        const u=this.selectedUnit();if(!u||this.mode.kind!=='shoot')return null;
        const m=this.aimStance?.unitId===u.id?this.aimStance.muzzle:null;
        const effectiveCell=m?.step||{x:u.x,y:u.y,z:u.z};
        const stance=this.aimStance?.unitId===u.id?`${this.aimStance.key}:${m?.lean||'base'}`:'none';
        const key=`${u.id}:${effectiveCell.x},${effectiveCell.y},${effectiveCell.z}:${stance}:${this.battle.seq}`;
        if(this.peekInfo?.key!==key){
            const autoStep=!!m?.step,autoLean=!m?.step&&!!m?.lean;
            this.peekInfo={key,autoStep,autoLean,range:B.peekRange??1,...peekExposure(this.battle,u,effectiveCell,m)};
        }
        return this.peekInfo;
    }
    captureAim(){if(this.mode.kind==='shoot'&&!this.hud.equipment.open)this.aimPointer.request();}
    onOwnBody(unit, u) { return !!u && unit === u && this.mode.kind === 'move' && !this.debug?.tool && this.canAct() && this.controllable(u) && !this.viaOf?.(u); }
    onClick(e) {
        if (this.helmet?.on) { this.helmet.skipped = true; this.helmet.leave(); return; }
        if (this._suppressClickUntil && performance.now() < this._suppressClickUntil) { this._suppressClickUntil = 0; return; }
        this._suppressClickUntil = 0;
        if (this.opening) { this.opening.leave(); return; }
        if (!this.battle || this.battle.outcome || this.dragging?.moved || this.hud.equipment.open) return;
        if (this.hud?.tutorial?.isRestricted?.() && !this.hud.tutorial.allowsCanvas(this.mode.kind)) {
            this.hud.toast?.('Follow the highlighted step (or click Skip)', 'warn');
            return;
        }
        if(this.mode.kind==='shoot'&&!this.debug.tool){
            if(!this.canAct()||!this.controllable(this.selectedUnit()))return;
            if(!this.aimPointer.locked){if(!this.aimPointer.unavailable)this.captureAim();return;}
            this.confirmFire();return;
        }
        const area = !this.debug.tool && this.areaMarks?.signAt(e.clientX, e.clientY);
        if (area) { this.areaMarks.drop(area.id); this.hud.cursorTip(null); return; }
        const p = this.pick(e.clientX, e.clientY);
        const unit = this.unitAt(e.clientX, e.clientY, p);
        if (this.debug.tool) { this.debug.click(p, unit, e); return; }
        const u = this.selectedUnit();
        if (this.mode.kind === 'mark') {
            if (!this.canAct()) return;
            const markerUnit = (u && this.controllable(u)) ? u : this.battle.unitsOf('player').find(x => this.controllable(x));
            if (!markerUnit) return;
            if (unit && unit.side === 'enemy' && alive(unit) && this.isVisible(unit)) {
                this.intent({ type: 'mark', unitId: markerUnit.id, color: this.mode.color, targetId: unit.id, at: { x: unit.x, y: unit.y, z: unit.z } });
            } else if (p?.voxel) {
                this.intent({ type: 'mark', unitId: markerUnit.id, color: this.mode.color, at: p.voxel });
            }
            return;
        }
        if (u && unit && unit !== u && e.shiftKey && this.mode.kind === 'move' && this.battle.formations.of(u) && this.battle.formations.of(u) === this.battle.formations.of(unit)) {
            const asg = this.battle.formations.assignmentsOf(this.battle.formations.of(u));
            this.intent({ type: 'formation_swap', slot: asg[unit.id] }); return;
        }
        const spot = this.mode.kind === 'move' && u ? this.spotAt(u, p) : null, c = spot?.cell || p?.cell;
        const canMoveHere = !!(this.mode.kind === 'move' && u && this.canAct() && this.controllable(u) && c && this.zones?.has(nodeKey(c)));
        if (this.onOwnBody(unit, u)) { this.hud.round?.call(); return; }
        if (canSelectFromMap(this, unit, u)) { this.select(unit.id); return; }
        if (!u || !this.canAct() || !this.controllable(u)) return;
        switch (this.mode.kind) {
            case 'move': {
                if (!canMoveHere && unit && unit.side !== u.side && alive(unit) && this.isVisible(unit)) {
                    const bw = WEAPONS[u.weapon]?.kind === 'ballistic' ? WEAPONS[u.weapon] : u.weapons.map(id => WEAPONS[id]).find(w => w?.kind === 'ballistic');
                    const mw = u.weapons.map(id => WEAPONS[id]).find(w => w?.kind === 'melee');
                    const adj = Math.max(Math.abs(unit.x - u.x), Math.abs(unit.y - u.y)) <= 1 && Math.abs(unit.z - u.z) <= 1;
                    const armsOut = bw && !!u.parts?.armL?.disabled && !!u.parts?.armR?.disabled && bw.ap > 1 && bw.id !== 'handcannon';
                    if (bw && !armsOut && (u.ammo?.[bw.id] ?? 0) >= 1 && u.ap >= this.battle.shotAp(u, bw)) {
                        if (u.weapon !== bw.id) this.setMode({ kind: 'shoot', weaponId: bw.id });
                        this.aimAtTarget(unit.id);
                    } else if (mw && adj && u.ap >= mw.ap) {
                        this.intent({ type: 'melee', weaponId: mw.id, targetId: unit.id, part: 'torso' });
                    } else if (bw && (u.ammo?.[bw.id] ?? 0) < 1) {
                        this.hud.toast?.('Magazine empty — press R to reload', 'warn');
                    } else {
                        this.hud.toast?.('Not enough AP to attack', 'warn');
                    }
                    break;
                }
                { const slot = this.formationSlotAt(u, c); if (slot >= 0) { this.intent({ type: 'formation_swap', slot }); break; } }
                if(canMoveHere){if(this.hud?.tutorial?.isRestricted?.()&&!this.hud.tutorial.allowsMoveTarget(c)){this.hud.toast?.('Move to the highlighted gold marker!','warn');break;}const key=nodeKey(c);if(this.options.confirmMoves&&this.moveConfirmation!==key){this.moveConfirmation=key;this.hud.toast('Click the destination again to move');break;}const f=this.battle.formations.of(u);if (e.shiftKey) { this.addVia(u, c); break; } const via = this.via ? this.viaOf(u) : null; this.via = null; this.intent({type:'move',to:c,...(spot&&(spot.ox||spot.oy)?{at:{ox:spot.ox,oy:spot.oy}}:{}),group:!!f&&!f.assembling&&f.leaderId===u.id,...(via?{via}:{})});}
                break;
            }
            case 'melee': if (unit && unit.side !== u.side) this.intent({ type: 'melee', weaponId: this.mode.weaponId, targetId: unit.id, part: 'torso' }); break;
            case 'throw': { const to = this.throwCell(p, unit); if (to) this.intent({ type: 'throw', itemId: this.mode.itemId, cargo: this.mode.cargo, to }); break; }
            case 'gadget': this.intent({type:'gadget',itemId:this.mode.itemId,cargo:this.mode.cargo,targetId:unit?.id});break;
            case 'ability': this.intent({type:'ability',abilityId:this.mode.abilityId,to:this.hoverCell,targetId:unit?.id,...(Number.isInteger(this.mode.strikeDir)?{dir:this.mode.strikeDir}:{})}); break;
            case 'overwatch': { const toward = this.overwatchToward(u, e.clientX, e.clientY, p, unit); if(toward) this.intent({ type: 'overwatch', weaponId: watchWeapon(u), toward: {x:toward.x,y:toward.y} }); break; }
        }
    }
}

export function aimStanceKey(m){return m?.step?`step:${m.step.x},${m.step.y},${m.step.z??0}`:'home';}

export function shotBlocked(store,m,p){const r=castRay(store,m,p);return !!r.hit&&r.t<r.length-0.3;}

export function clipToBox(o, d, store) {
    const O = [o.x, o.z, o.y], Dv = [d.x, d.z, d.y], hi = [store.width, store.depth, store.height + 2];
    let t0 = 0, t1 = 2000;
    for (let i = 0; i < 3; i++) {
        if (Math.abs(Dv[i]) < 1e-9) { if (O[i] < 0 || O[i] > hi[i]) return null; continue; }
        let a = (0 - O[i]) / Dv[i], b = (hi[i] - O[i]) / Dv[i];
        if (a > b) [a, b] = [b, a];
        t0 = Math.max(t0, a); t1 = Math.min(t1, b);
        if (t0 > t1) return null;
    }
    const at = t => ({ x: O[0] + Dv[0] * t, y: O[1] + Dv[1] * t, h: O[2] + Dv[2] * t });
    return { from: at(Math.max(0, t0 - 0.01)), to: at(t1 + 0.01) };
}

export const ENEMY_FOCUS_LINGER = 0.6;

export function inclineDirections(store, nodes, zones, stairKeys, hints = null) {
    const out = new Map();
    for (const k of zones.keys()) {
        const n = nodes.get(k);
        if (!n || !stairKeys.has(store.material(n.x, n.y, n.z).key)) continue;
        const dir = stairDirection(store, n.x, n.y, n.z, hints?.[k] || null);
        if (dir.dx || dir.dy) out.set(k, dir);
    }
    return out;
}
