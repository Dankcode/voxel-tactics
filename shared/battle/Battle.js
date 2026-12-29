import { reserveAmmo, consumeAmmo, inventoryMove, equipCargo, grantTestArsenal, itemCount, consumeItem, syncItems, storageOf, fitCargo } from '../inventory/Equipment.js';
import { INVENTORY_ITEMS } from '../inventory/Inventory.js';
import { shotPush, shotRange, traceDistance, FIRE_MODE_SPREAD, fireMode, fireModes, roundsFor, weaponBuild, armOf, reachSpread, projectileDamage } from './FireControl.js';
import { perksOf, skillOf } from './Perks.js';
import { applyKit } from './Kit.js';
import { validateWorldSkill, executeWorldSkill, hedgeSquares, drag } from './WorldSkills.js';
import { validateMark, putMark, settleMarks } from './Markers.js';
import { Hazards } from './Hazards.js';
import { WALKERS, occupiedCells, walkerReach, walkerFits, fitWalkerSpawn } from './Walker.js';
import { validateIntel, executeIntel, intelSpread, refreshDrones } from './IntelOps.js';
import { watchSector, inWatchSector, watchWeapon } from './WatchSector.js';
import { commanderStrike } from './Strikes.js';
import { aiTuningFrom } from '../session/Playstyle.js';
import { BIOME_PRIORS, blendLiveAdaptation, counterTuningFrom } from '../ai/AdaptivePolicy.js';
import { LightField } from '../lighting/LightField.js';

import { createRng, hashString } from '../util/Rng.js';
import { reachable, pathTo, nodeKey, stepKind, isWindowVault, leapOf } from '../world/PathSearch.js';
import { AGENT_PROFILES } from '../world/TraversalRules.js';
import { MAT, AIR, materialById, isSolidWallMaterial } from '../voxel/Materials.js';
import { elevationEdge, isSquare, sightRangeOf } from './Elevation.js';
import { castRay, fitArc, blocksSight, panesAlong } from '../voxel/Raycast.js';
import { voxelDamageMultiplier, damageVoxel, destroyVoxel, explodeVoxels, settleUnsupported, groundFloorLevels, scorchBlast, isProtectedFloor } from '../voxel/Destruction.js';
import { coverAgainst, coverAt, COVER } from '../voxel/Cover.js';
import { ElementField, elementStatusesFor, STATUS_DEFS } from '../elements/Elements.js';
import { WEAPONS, THROWABLES } from '../content/weapons.js';
import { gadgetHelps, useGadget } from './FieldItems.js';
import { acting, release, throwBlast, afterShot, afterSwing, heading, nerve, copy, modsOf, shaped, plan, ruinCost } from './Jewels.js';
import { validateWreck, executeWreck, smashThrough } from './Wreckers.js';
import { validateStrange, useStrange, onDeath, strangeRoundEnd } from './Strange.js';
import { ABILITIES } from '../content/units.js';
import { B } from '../content/balance.js';
import { createUnit, standX, standY, alive, foes, hasStatus, addStatus, removeStatus, accuracyMult, mobilityPerAp, partArmor, facingToward, FACING_VEC, EYE, CHEST } from './Units.js';
import { estimateShot, chooseMuzzle, chooseThrowOrigin, occupiedBy, sampleCone, sampleSalvoRay, recoilFrame, recoilStability, traceProjectile, traceCenterTrajectory, aimPointOf, partCentre, stepOutTiles, aimedUnit } from './Ballistics.js';
import { Formations } from './Formations.js';
import { validateDebug, applyDebug } from './DebugOps.js';
import { createObjective, inZone, extractionOpen } from './Objectives.js';
import { isPeekCell } from './Peek.js';
import { fitStand } from './Stand.js';

export const REJECT = Object.freeze(['not_your_turn', 'not_your_unit', 'unit_down', 'no_ap', 'unreachable', 'occupied', 'no_ammo', 'out_of_range',
    'no_item', 'no_target', 'bad_intent', 'no_will', 'battle_over', 'no_door', 'not_adjacent', 'formation_invalid', 'not_in_zone', 'formation_blocked', 'arms_disabled', 'legs_disabled',
    'magazine_full', 'no_reload_needed', 'invalid_peek', 'invalid_target', 'wrong_weapon', 'invalid_tile']);

export function detectionRadiusFor(battle, enemy, target = null) {
    if (!battle?.squadConcealed || enemy?.alerted) return B.sightRange;
    if (!target) return Math.ceil(B.sightRange * (B.concealSightMult || 0.6));
    const seen = perksOf(target).seen;
    const inCover = Object.values(coverAt(battle.store, target.x, target.y, target.z)).some(v => v > COVER.NONE);
    return Math.ceil(seen * (inCover ? (B.concealCoverRadius || 10) : Math.ceil(sightRangeOf(enemy, target) * (B.concealSightMult || 0.6))));
}

const PROFILE = AGENT_PROFILES.player;

export function deploymentFacing(mission, pos, side = 'player') {
    const route = mission.meta?.lineOfPlay?.main || [];
    if (route.length < 2) {
        const foes = (side === 'enemy' ? mission.spawns?.player : (mission.spawns?.enemy || []).map(e => e.pos || e.at)) || [];
        const pts = foes.filter(f => f && Number.isFinite(f.x));
        const cx = pts.length ? pts.reduce((a, f) => a + f.x, 0) / pts.length : (mission.width ?? mission.store?.W ?? 0) / 2;
        const cy = pts.length ? pts.reduce((a, f) => a + f.y, 0) / pts.length : (mission.depth ?? mission.store?.D ?? 0) / 2;
        return facingToward(cx - pos.x, cy - pos.y);
    }
    let nearest = 0, best = Infinity;
    route.forEach(([x, y], i) => {
        const d = (x - pos.x) ** 2 + (y - pos.y) ** 2;
        if (d < best) { best = d; nearest = i; }
    });
    const step = side === 'enemy' ? -1 : 1;
    const index = Math.max(0, Math.min(route.length - 1, nearest + step * Math.min(6, route.length - 1)));
    const target = route[index];
    return facingToward(target[0] - pos.x, target[1] - pos.y);
}

export class Battle {

    constructor({ mission, squad, seed = 1, controllers = { player: 'human', enemy: 'ai' }, enemies = null, debug = false, intel = false, tutorial = false, asyncCoop = false, support = 'carpet_bomb', testArsenal = false, aiProfile = null, aiTuning = null, playerProfile = null, playerTuning = null, biomeMemory = null }) {
        this.intelMode=intel; this.tutorial=!!tutorial; this.asyncCoop=asyncCoop; this.personalTurns={}; this.supportReady={}; this.supportChoices={player:support || 'carpet_bomb'}; this.contacts={}; this.markers=[];this.supportUsed=0; this.strikeReadyAt=this.tutorial ? 1 : 2; this.drones={}; this.detected=false; this.refreshOwner=null;
        this.mission = mission;
        this.debugEnabled = !!debug;
        this.store = mission.store;
        this.grenadeGroundLevels = groundFloorLevels(mission);

        this.field = new ElementField(this.store, { canBurn: (x, y, z) => z > this.grenadeGroundLevels[Math.floor(x + 0.5) + Math.floor(y + 0.5) * this.store.width] });
        this.light=new LightField(this.store,{timeOfDay:mission.meta?.timeOfDay||'day',decor:mission.visual?.decor||[],fires:this.field.fires});
        this.seed = seed; this.round = 1;
        this.hazards = new Hazards(this, mission.meta?.hazards);
        this.rng = createRng(hashString(`battle:${seed}:${mission.id || mission.name || ''}`));
        this.controllers = { ...controllers };
        this.units = [];
        this.round = 1;
        this.activeSide = 'player';
        this.seq = 0;
        this.log = [];
        this.outcome = null;
        this.objective = createObjective(mission.objective);
        this.revealedRooms = new Set();
        this.formations = new Formations(this);
        this.act = null; this.held = 0; this.fresh = null; this.later = []; this.fuses = []; this.ruinSpent = 0;
        this.stats = {
            weapons: {}, throwables: {}, voxelsDestroyed: 0, fires: 0, breaches: 0, reactions: 0, formations: {},
            undergroundSteps: 0, drops: 0, flankSteps: 0,
            turnEnds: { inCover: 0, exposed: 0, unseen: 0 },
            sideTurnEnds: {
                player: { inCover: 0, exposed: 0, unseen: 0, highGround: 0, indoor: 0 },
                enemy: { inCover: 0, exposed: 0, unseen: 0, highGround: 0, indoor: 0 }
            }
        };
        const rawPlot = typeof mission.meta?.plot === 'string' ? mission.meta.plot : (mission.meta?.plot?.family || null);
        this.biome = rawPlot && BIOME_PRIORS[rawPlot] ? rawPlot : null;
        const rawMem = biomeMemory || aiProfile?.biomeMemory || null;
        this.biomeMemory = rawMem && Object.keys(rawMem).length ? rawMem : null;
        this.aiTuningLocked = !!aiTuning;
        this.baseAiTuning = aiTuning ? { ...aiTuningFrom(null), ...aiTuning }
            : aiTuningFrom(aiProfile, { biome: this.biome, biomeMemory: this.biomeMemory });
        this.aiTuning = { ...this.baseAiTuning };
        this.aiAdaptation = { biome: this.biome, liveWeight: 0, detected: aiProfile?.headline ? [...aiProfile.headline] : [], shifts: [], events: [] };
        this._lastAdaptSig = '';
        this.playerTuning = playerTuning ? { ...aiTuningFrom(null), ...playerTuning }
            : (playerProfile ? counterTuningFrom(playerProfile, { biome: this.biome, biomeMemory: this.biomeMemory }) : aiTuningFrom(null));
        this.enemyIntel = {};

        const main=(mission.meta?.lineOfPlay?.main||[]);
        this.flankCells=new Set((mission.meta?.flanks||[]).flatMap(f=>f.cells).filter(([x,y])=>!main.some(([a,b])=>Math.max(Math.abs(a-x),Math.abs(b-y))<3)).map(([x,y])=>`${x},${y}`));
        const ps = mission.spawns.player;
        squad.forEach((s, i) => {
            const pos = ps[i % ps.length];
            const u=createUnit(s.type,'player',pos,`p${i}`,{owner:s.owner||'player',name:s.name,primary:s.primary,facing:deploymentFacing(mission,pos,'player')});
            if(s.inventory){u.inventory=structuredClone(s.inventory);syncItems(u);}
            fitCargo(u);applyKit(u,s.kit);
            if(testArsenal)grantTestArsenal(u);
            this.units.push(u);
        });
        (enemies || mission.spawns.enemy).forEach((e, i) => {
            this.units.push(createUnit(e.type, 'enemy', e.pos, `e${i}`, { group: e.group ?? 0, facing: e.facing || deploymentFacing(mission,e.pos,'enemy'), extra: e.alerted ? { alerted: true, scattered: true } : undefined }));
            this.units.at(-1).home = { x: e.pos.x, y: e.pos.y, z: e.pos.z };
        });

        for(const d of this.units)if(d.drone&&!d.techId){const t=this.units.filter(o=>o.type==='tech'&&o.group===d.group).sort((a,b)=>this.distance(a,d)-this.distance(b,d))[0];if(t)d.techId=t.id;}
        for(const u of [...this.units])if(WALKERS[u.type]){

            try{fitWalkerSpawn(this,u);u.footprint=occupiedCells(u,{x:u.x,y:u.y,z:u.z},this.store);}catch{this.units.splice(this.units.indexOf(u),1);}
        }
        this.squadConcealed = !this.unitsOf('enemy').some(e => e.alerted);
        this.startSide('player', true);
        for(const u of this.unitsOf('player')) this.revealRoom(this.roomOf(u),u);
        this.updateVisibility({initial:true});
    }

    get ruin() { return Math.max(0, Math.min(200, 30 + this.stats.voxelsDestroyed - this.ruinSpent)); }
    spendRuin(n) { this.ruinSpent += n + Math.max(0, 30 + this.stats.voxelsDestroyed - this.ruinSpent - 200); }
    unit(id) { return this.units.find(u => u.id === id) || null; }
    unitsOf(side) { return this.units.filter(u => u.side === side && alive(u)); }
    foes(a, b) { return foes(a, b); }
    enemiesOf(u) { return this.units.filter(o => foes(o, u) && alive(o)); }
    friendsOf(u) { return this.units.filter(o => o.side === u.side && !foes(o, u) && alive(o)); }
    get bands() { if (this._bands?.n !== this.units.length) this._bands = { n: this.units.length, list: [...new Set(this.units.map(u => u.band).filter(Boolean))] }; return this._bands.list; }
    get mixed() { return this.bands.length > 1; }
    occupant(x, y, z) { const near = this.store.build ? 0.9 : 1e-9; for (const u of this.units) if (u.footprint || WALKERS[u.type] ? alive(u) && occupiedCells(u).some(c => c.x === x && c.y === y && Math.abs(c.z - z) < near) : u.x === x && u.y === y && Math.abs(u.z - z) < near && alive(u)) return u; return null; }
    strayed(u, p) { return u.x !== p.x || u.y !== p.y || Math.abs(u.z - p.z) > 0.01; }
    eye(u) { return { x: standX(u), y: standY(u), h: u.z + 1 + (WALKERS[u.type]?WALKERS[u.type].height+.2:EYE) }; }
    chest(u) { return { x: standX(u), y: standY(u), h: u.z + 1 + (WALKERS[u.type]?.height??CHEST) }; }
    roomOf(u) { return this.store.roomAt(u.x, u.y, u.z + 1); }
    distance(a, b) { return Math.hypot(a.x - b.x, a.y - b.y, (a.z - b.z) * 0.8); }

    sightRange(a, b) { return Math.max(6, sightRangeOf(a, b) + this.hazards.sight + (a.overwatch ? Math.max(0, a.overwatch.range - B.sightRange) : 0)); }
    sightLine(from, to) {
        if (this.store.build && this.field.smoke.size && this.field.smokeBetween(from, to)) return false;
        const r = castRay(this.store, from, to, { blocks: (s, x, y, z) => blocksSight(s, x, y, z) || this.field.isSmoke(x, y, z) });
        return !r.hit;
    }
    sees(a, b) {
        if (this.distance(a, b) > this.sightRange(a, b)) return false;
        const head = { x: b.x + 0.5, y: b.y + 0.5, h: b.z + 1 + 1.5 }, chest = this.chest(b);
        const look = e => this.sightLine(e, head) || this.sightLine(e, chest);
        return look(this.eye(a)) || this.peekEyes(a, b).some(look);
    }
    sightBeam(a, b) {
        const eye = this.eye(a), chest = this.chest(b), head = { x: b.x + 0.5, y: b.y + 0.5, h: b.z + 1 + 1.5 }, line = pts => ({ id: b.id, open: true, points: pts });
        const far = this.distance(a, b) / this.sightRange(a, b);
        if (far <= 1) {
            for (const t of [chest, head]) if (this.sightLine(eye, t)) return line([eye, t]);
            for (const e of this.peekEyes(a, b)) for (const t of [chest, head]) if (this.sightLine(e, t)) return line([eye, e, t]);
        }
        const r = castRay(this.store, eye, chest, { blocks: (s, x, y, z) => blocksSight(s, x, y, z) || this.field.isSmoke(x, y, z) }), k = Math.min(1, 1 / far);
        const span = Math.hypot(chest.x - eye.x, chest.y - eye.y, chest.h - eye.h) || 1, t = r.hit ? Math.min(k, Math.hypot(r.point.x - eye.x, r.point.y - eye.y, r.point.h - eye.h) / span) : far > 1 ? k : 0.5;
        return { id: b.id, open: false, points: [eye, { x: eye.x + (chest.x - eye.x) * t, y: eye.y + (chest.y - eye.y) * t, h: eye.h + (chest.h - eye.h) * t }] };
    }

    peekEyes(a, b) {
        if (WALKERS[a.type] || !alive(a)) return [];

        if (a.side === 'player') { const r = this.roomOf(b); if (r >= 0 && r !== this.roomOf(a) && !this.revealedRooms?.has(r)) return []; }
        const eyes = [];
        const eye = EYE;

        const fx = (b.x ?? 0) - a.x, fy = (b.y ?? 0) - a.y;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            if (dx * fx + dy * fy <= 0) continue;
            const nx = a.x + dx, ny = a.y + dy;
            if (materialById(this.store.get(nx, ny, a.z + 2)).solid) continue;
            const isWin = this.store.get(nx, ny, a.z + 2) === MAT.glass
                || !!this.store.windowOpenings?.has(`${nx},${ny},${a.z}`)
                || materialById(this.store.get(nx, ny, a.z + 1)).solid;
            if (isWin) eyes.push({ x: a.x + 0.5 + dx * 0.85, y: a.y + 0.5 + dy * 0.85, h: a.z + 1 + eye });
        }
        const c = coverAt(this.store, a.x, a.y, a.z);
        if (Object.values(c).some(v => v === COVER.FULL)) {
            for (const t of stepOutTiles(this.store, a, { x: b.x + 0.5, y: b.y + 0.5 }, { occupied: occupiedBy(this, a) }).slice(0, 2)) {
                eyes.push({ x: t.x + 0.5, y: t.y + 0.5, h: t.z + 1 + eye });
            }
        }
        return eyes;
    }
    visibleEnemies(u) { return this.enemiesOf(u).filter(o => this.sees(u, o)); }

    seenBy(u) { return this.visibleTo(u.side, this.mixed ? u.band : null); }
    visibleTo(side, band = null) {
        const out = new Set();
        for (const u of this.unitsOf(side)) if (!band || u.band === band) for (const o of this.enemiesOf(u)) if (!out.has(o.id) && this.sees(u, o)) out.add(o.id);
        return out;
    }

    protectedCoverTile(t) {
        const s=this.store;

        if(s.get(t.x,t.y,t.z)===MAT.grate)return true;
        for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(let dz=-1;dz<=2;dz++) {
            const m=s.material(t.x+dx,t.y+dy,t.z+dz);
            if(m.part===4 || m.id===MAT.ladder || m.id===MAT.door || m.id===MAT.door_open)return true;
        }
        return false;
    }

    moveBudget(u) { return this.formations.groupBudget(u)??((u.ap + u.moveOnlyAp) * this.mobility(u)); }
    mobility(u) { return mobilityPerAp(u, this.formations.mobilityPenalty(u)); }
    reach(u, budget = this.moveBudget(u)) {
        if(WALKERS[u.type])return walkerReach(this,u,budget);
        return reachable(this.store, { x: u.x, y: u.y, z: u.z }, budget, PROFILE, {
            hard: u.side === 'player' && u.hp > 1,
            blocked: to => { const o = this.occupant(to.x, to.y, to.z); return (o && o.id !== u.id) || (u.side==='player' && (this.store.get(to.x,to.y,to.z+1)===MAT.door)); }
        });
    }
    route(u, to, via = null) {
        let from = u, cost = 0, path = null; for (const stop of [...(via || []), to]) {
            const search = this.reach(from), k = nodeKey(stop), c = search.costs.get(k); if (c == null) return null;
            const leg = pathTo(search, k); path = path ? [...path, ...leg.slice(1)] : leg; cost += c; from = { ...u, x: stop.x, y: stop.y, z: stop.z };
        }
        return { path, cost };
    }
    hardLanding(u, fall) { return fall ? Math.min(u.hp - 1, Math.round((fall - 3) * B.fallDamagePerLevel * 0.8)) : 0; }
    landingDamage(u, path) { return Math.round((perksOf(u).fall ?? 1) * path.reduce((n, p, i) => n + (i && path[i - 1].z - p.z > 4 ? this.hardLanding(u, leapOf(this.store, path[i - 1], p, stepKind(this.store, path[i - 1], p))?.fall) : 0), 0)); }
    apForCost(u, cost) { return cost <= 0 ? 0 : Math.ceil(cost / this.mobility(u) - 1e-9); }

    spreadFor(shooter, weapon, aimPoint, { reaction = false, breach = false, target = null, fireMode: requestedMode = null, suppress = false } = {}) {

        weapon=weaponBuild(shooter,weapon);
        const aimDist = Math.hypot(aimPoint.x - (shooter.x + 0.5), aimPoint.y - (shooter.y + 0.5));
        const dist = target ? Math.min(aimDist, Math.hypot(target.x - shooter.x, target.y - shooter.y)) : aimDist;
        const beyond = Math.max(0, dist / weapon.range - 1);
        const reach = reachSpread(weapon, dist, !shooter.movedThisTurn);
        const rangeFactor = 1 + B.rangeFalloff * (weapon.softRange ? Math.log1p(beyond) : beyond);
        if (this.intelMode) {
            const intel = intelSpread(shooter, weapon, this, target);
            if (weapon.softRange && rangeFactor > 1) {
                intel.spread *= rangeFactor;
                intel.mods.push(['range', +rangeFactor.toFixed(2)]);
            }
            if (reach !== 1) { intel.spread *= reach; intel.mods.push(['sights', +reach.toFixed(2)]); }
            return intel;
        }
        const mods = [];
        let s = weapon.spread / Math.max(0.2, accuracyMult(shooter));
        mods.push(['accuracy', +(1 / Math.max(0.2, accuracyMult(shooter))).toFixed(2)]);
        if (fireModes(weapon).length > 1) {
            const fm = fireMode(shooter, weapon, requestedMode);
            const fmK = FIRE_MODE_SPREAD[fm] ?? 1;
            if (fmK !== 1) { s *= fmK; mods.push([fm, fmK]); }
        }
        if (reach !== 1) { s *= reach; mods.push(['sights', +reach.toFixed(2)]); }
        if (suppress) { s *= 1.7; mods.push(['suppress', 1.7]); }
        if (rangeFactor > 1) { s *= rangeFactor; mods.push(['range', +rangeFactor.toFixed(2)]); }
        if (reaction) { const k = (this.formations.reactionSpreadMult(shooter) ?? B.reactionSpreadMult) * (weapon.watchSpread || 1) * (target ? perksOf(target).dodge : 1); s *= k; mods.push(['reaction', k]); }
        if (breach) { const k = 1 / (B.breachAccuracyMult * this.formations.breachAccuracyMult(shooter)); s *= k; mods.push(['breach', +k.toFixed(2)]); }
        if (shooter.buffs.deadeye) { const k = shooter.buffs.focus || 0.5; s *= k; mods.push(['deadeye', k]); }
        if (shooter.buffs.wild) { s *= shooter.buffs.wild; mods.push(['fan fire', shooter.buffs.wild]); }
        if (target) {
            if (elevationEdge(shooter, target) > 0) { s *= B.heightAccuracyBonus; mods.push(['height', B.heightAccuracyBonus]); }
            const room = this.roomOf(target), rec = this.mission.rooms?.[room];
            const lit = perksOf(shooter).lamp || perksOf(shooter).night || perksOf(target).lamp || weapon.thermal;
            if(!lit&&this.mission.meta?.imageGenerated&&dist>4&&this.light.dark(target.x,target.y,target.z)){s*=B.darkSpreadMult;mods.push(['darkness',B.darkSpreadMult]);}
            if (!lit && !this.mission.meta?.imageGenerated && room >= 0 && rec && !rec.lit && this.roomOf(shooter) !== room) { s *= B.dimRoomSpreadMult; mods.push(['dim room', B.dimRoomSpreadMult]); }
            const k = this.formations.defenseSpreadMult(target, shooter);
            if (k !== 1) { s *= k; mods.push(['formation', +k.toFixed(2)]); }
            if (hasStatus(target, 'marked')) { s *= STATUS_DEFS.marked.spreadMult; mods.push(['marked', STATUS_DEFS.marked.spreadMult]); }
            if (weapon.thermal) return { spread: s, mods };
            if (this.field.isSmoke(target.x, target.y, target.z + 1) || this.field.isSmoke(target.x, target.y, target.z + 2)) { s *= B.smokeSpreadMult; mods.push(['smoke', B.smokeSpreadMult]); }
        }
        return { spread: s, mods };
    }

    preview(intent) {
        const u = this.unit(intent.unitId);
        const why = this.validate(intent);
        if (why) return { ok: false, reason: why };
        switch (intent.type) {
            case 'move': {
                const { path, cost } = this.route(u, intent.to, intent.via), fall = this.landingDamage(u, path);
                return { ok: true, path, cost, ap: this.apForCost(u, cost), cover: coverAgainstAll(this, intent.to, u), ...(fall ? { fall } : {}) };
            }
            case 'shoot': {
                const w = armOf(u, intent.weaponId || u.weapon);
                const shooter = intent.from ? { ...u, ...intent.from } : u;
                const aimPoint = aimPointOf(this, intent.aim);
                const target = intent.aim.unitId ? this.unit(intent.aim.unitId) : aimedUnit(this, shooter, aimPoint);
                const { spread, mods } = this.spreadFor(shooter, w, aimPoint, { target, fireMode: intent.fireMode });
                const est = estimateShot(this, shooter, intent.aim, { weapon: w, spread, fireMode: intent.fireMode, samples: B.estimateSamples, allowStepOut: !intent.from });
                const cover = target ? coverAgainst(this.store, target.x, target.y, target.z, shooter.x, shooter.y, shooter.z) : null;
                return { ok: true, ap: this.shotAp(u, w), estimate: est, mods, cover, flanked: target ? cover === COVER.NONE : false };
            }
            case 'throw': {
                const t = THROWABLES[intent.itemId];
                const arc = this.throwArc(u, intent.to);
                return { ok: true, ap: this.throwAp(u, t), arc, radius: t.radius };
            }
            default: return { ok: true };
        }
    }
    shotAp(u, w) { return Math.max(1, weaponBuild(u, w).ap - (u.buffs.quickAim ? u.buffs.quickCut || 1 : 0)); }
    throwRange(u, t) { return t.range + (t.placed ? 0 : perksOf(u).throwRange); }
    skillCost(u, a) {
        const perk = perksOf(u), own = !a.relic && !a.commander && !a.support && !a.squad, wp = a.wp + (own || a.relic ? modsOf(u, 'skill')?.wp || 0 : 0);
        if (own && perk.echo && !u.buffs.echo) return { wp: 0, hp: 0 };
        return own && perk.blood ? { wp: 0, hp: wp * 2 } : { wp, hp: 0 };
    }
    throwAp(u, t) { return perksOf(u).liveFuse ? 0 : Math.max(Math.min(1, t.ap), t.ap + (u.buffs.thrown ? 0 : perksOf(u).throwAp)); }

    overwatchThreats(u, path) {
        const out = [];
        const watchers = this.enemiesOf(u).filter(w => alive(w) && w.overwatch && !hasStatus(w, 'surprised') && (u.side !== 'player' || this.visible?.has(w.id)));
        if (!watchers.length) return out;
        (path || []).forEach((c, index) => {
            if (index === 0) return;
            for (const w of watchers) {
                if (!inWatchSector(w, w.overwatch, c)) continue;
                if (!this.sightLine(this.eye(w), { x: c.x + 0.5, y: c.y + 0.5, h: c.z + 1 + 1.05 })) continue;
                out.push({ index, x: c.x, y: c.y, z: c.z, watcherId: w.id }); break;
            }
        });
        return out;
    }

    flankedBy(u) {
        if (!alive(u)) return [];
        return this.enemiesOf(u).filter(e => alive(e) && (u.side !== 'player' || this.visible?.has(e.id)) && this.distance(e, u) <= this.sightRange(e, u)
            && coverAgainst(this.store, u.x, u.y, u.z, e.x, e.y, e.z) === COVER.NONE && this.sees(e, u));
    }

    blueAp(u) {
        const w = armOf(u, u.weapon), ow = armOf(u, watchWeapon(u));
        if (w?.kind === 'melee') return w.ap;
        if (ow && (u.ammo[ow.id] ?? 0) >= (ow.perShot || 1)) return this.shotAp(u, ow);
        let best = Infinity;
        for (const id of u.weapons) {
            const x = armOf(u, id);
            if (x.kind === 'melee') best = Math.min(best, x.ap);
            else if ((u.ammo[id] ?? 0) >= (x.perShot || 1)) best = Math.min(best, this.shotAp(u, x));
            else if (x.ammo && reserveAmmo(u, x) > 0) best = Math.min(best, x.reloadAp);
        }
        for (const [id, n] of Object.entries(u.items || {})) if (n > 0 && THROWABLES[id]) best = Math.min(best, this.throwAp(u, THROWABLES[id]));
        return Number.isFinite(best) ? best : 1;
    }

    validate(intent) {
        if (this.outcome) return 'battle_over';
        if (intent.type === 'endTurn') return intent.side === this.activeSide ? null : 'not_your_turn';
        if (intent.type === 'personalEnd') return this.asyncCoop && this.activeSide==='player' && (!intent.by || intent.by==='*' || intent.by===intent.owner) && this.unitsOf('player').some(u=>u.owner===intent.owner) ? null : 'bad_intent';
        if (intent.type === 'owners') return intent.owners && typeof intent.owners === 'object' ? null : 'bad_intent';
        if (intent.type === 'debug') return validateDebug(this, intent);
        const u = this.unit(intent.unitId || (intent.type === 'formation_break' ? this.formations.list.get(intent.formationId)?.leaderId : null));
        if (!u) return 'bad_intent';
        if (!alive(u)) return 'unit_down';
        if (u.side !== this.activeSide) return 'not_your_turn';
        if (intent.by && intent.by !== '*' && u.owner !== intent.by) return 'not_your_unit';
        switch (intent.type) {
            case 'move': {
                const group = intent.group && this.formations.of(u);
                if (group && intent.by && intent.by !== '*' && this.formations.members(group).some(m => m.owner !== intent.by)) return 'not_your_unit';
                const t = intent.to; if (!t) return 'bad_intent';

                if (group && group.leaderId === u.id && this.formations.blockedAt(group, t)) return 'formation_blocked';
                const o = this.occupant(t.x, t.y, t.z); if (o && o.id !== u.id) return 'occupied';
                if(WALKERS[u.type] && occupiedCells(u,t,this.store).some(c=>{const v=this.occupant(c.x,c.y,c.z);return v&&v.id!==u.id;}))return 'occupied';
                if (intent.via != null && (!Array.isArray(intent.via) || intent.via.length > 6 || intent.via.some(v => ![v?.x, v?.y, v?.z].every(Number.isFinite)))) return 'bad_intent';
                const cost = intent.via?.length ? this.route(u, t, intent.via)?.cost : this.reach(u).costs.get(nodeKey(t));
                if (cost == null) return this.reach(u, this.moveBudget(u) * 4 + 8).costs.has(nodeKey(t)) ? 'no_ap' : 'unreachable';
                if (this.apForCost(u, cost) > u.ap + u.moveOnlyAp) return 'no_ap';
                return null;
            }
            case 'shoot': {
                const w = armOf(u, intent.weaponId || u.weapon);
                if (!w || !u.weapons.includes(w.id) || w.kind !== 'ballistic') return 'wrong_weapon';
                if (u.parts.armL.disabled && u.parts.armR.disabled && w.ap > 1 && w.id !== 'handcannon') return 'arms_disabled';
                if (u.ap < this.shotAp(u, w)) return 'no_ap';
                if ((u.ammo[w.id] ?? 0) < 1) return 'no_ammo';
                if(intent.fireMode&&!fireModes(w).includes(intent.fireMode))return 'bad_intent';
                if (intent.suppress) return 'bad_intent';
                if (!intent.aim || (!intent.aim.point && !this.unit(intent.aim.unitId))) return 'no_target';
                if (intent.aim.unitId) {
                    const target = this.unit(intent.aim.unitId);
                    if (!target || !alive(target) || !this.seenBy(u).has(target.id)) return 'no_target';
                }

                if (intent.from && !isPeekCell(this, u, intent.from)) return 'invalid_peek';
                const p = aimPointOf(this, intent.aim), o = intent.from || u;
                if(!p||![p.x,p.y,p.h].every(Number.isFinite))return 'invalid_target';
                if (Math.hypot(p.x - o.x - 0.5, p.y - o.y - 0.5) > shotRange(weaponBuild(u,w)) + 0.6) return 'out_of_range';
                return null;
            }
            case 'melee': {
                const w = armOf(u, intent.weaponId || u.weapons.find(id => WEAPONS[id].kind === 'melee'));
                if (!w || w.kind !== 'melee' || !u.weapons.includes(w.id)) return 'wrong_weapon';
                if (u.ap < w.ap) return 'no_ap';
                const t = this.unit(intent.targetId); if (!t || !alive(t)) return 'no_target';
                if (w.reachTiles > 1 && !this.sees(u, t)) return 'no_target';
                if (Math.min(...occupiedCells(u).flatMap(a=>occupiedCells(t).map(c=>Math.max(Math.abs(a.x-c.x),Math.abs(a.y-c.y))))) > (w.reachTiles || 1) || Math.abs(t.z - u.z) > 1) return 'not_adjacent';
                return null;
            }
            case 'throw': {
                const t = THROWABLES[intent.itemId];
                if (!t || t.kind==='gadget' || !itemCount(u,t.id,intent.cargo)) return 'no_item';
                if (u.ap < this.throwAp(u, t)) return 'no_ap';
                if (perksOf(u).liveFuse && u.hp <= 5) return 'too_hurt';
                const to = intent.to; if (!to) return 'invalid_tile';
                if (Math.hypot(to.x - u.x, to.y - u.y) > this.throwRange(u, t) + 0.01) return 'out_of_range';
                return null;
            }
            case 'overwatch': {
                const w = armOf(u, intent.weaponId || u.weapon);
                if (!w || w.kind !== 'ballistic' || !u.weapons.includes(w.id) || !watchSector(u, intent.toward, w.id)) return 'bad_intent';
                if (u.ap < w.ap) return 'no_ap';
                if ((u.ammo[w.id] ?? 0) < 1) return 'no_ammo';
                return null;
            }
            case 'setFireMode': {const w=armOf(u,intent.weaponId||u.weapon);return w&&u.weapons.includes(w.id)&&fireModes(w).includes(intent.mode)?null:'bad_intent';}
            case 'inventoryMove': return inventoryMove(u,intent)?'bad_intent':null;
            case 'equipCargo': {
                const slot = storageOf(u, intent.from)?.slots.find(s => s.id === intent.itemId);
                if (equipCargo(u, intent)) return 'bad_intent';
                if (INVENTORY_ITEMS[slot?.itemId]?.slot === 'armor' && u.ap < 1) return 'no_ap';
                return null;
            }
            case 'mark': return validateMark(this,u,intent);
            case 'reload': {
                const w = armOf(u, intent.weaponId || u.weapon);
                if (!w || !u.weapons.includes(w.id)) return 'wrong_weapon';
                if (!w.ammo || w.boltAction) return 'no_reload_needed';
                if (u.ammo[w.id] >= w.ammo) return 'magazine_full';
                if (reserveAmmo(u, w) < 1) return 'no_ammo';
                return u.ap < w.reloadAp ? 'no_ap' : null;
            }
            case 'gadget': {const item=THROWABLES[intent.itemId],target=this.unit(intent.targetId);
                if(item?.kind!=='gadget'||!itemCount(u,item.id,intent.cargo))return 'no_item';
                if(u.ap<item.ap)return 'no_ap';
                if(!target||!alive(target)||target.side!==u.side||!gadgetHelps(target,item))return 'no_target';
                return this.distance(u,target)<=item.range+perksOf(u).medRange && this.sees(u,target)?null:'out_of_range';}
            case 'wait': return u.ap + u.moveOnlyAp > 0 ? null : 'no_ap';
            case 'switchWeapon': return u.weapons.includes(intent.weaponId) ? null : 'wrong_weapon';
            case 'ability': {
                const a = skillOf(u, intent.abilityId);
                if (!a || !(u.abilities.includes(a.id)||(a.support && this.intelMode)||(a.commander&&u.side==='player')||(a.squad&&u.side==='player'))) return 'bad_intent';

                if (a.squad && this.round < (this.scanReadyAt ?? 1)) return 'support_cooldown';
                if (a.id === 'launch_drone') { if (this.round < (u.droneReadyAt ?? 0)) return 'support_cooldown'; if (this.dronesOf(u).length >= a.max) return 'occupied'; if (!this.droneSpot(u)) return 'unreachable'; }
                { const cost = this.skillCost(u, a); if (u.will < cost.wp || (cost.hp && u.hp <= cost.hp)) return 'no_will'; }
                if (u.ap < a.ap) return 'no_ap';
                if (hasStatus(u, 'panicked')) return 'no_will';
                if(a.commander){const t=intent.to;if(!t||!Number.isInteger(t.x)||!Number.isInteger(t.y)||(t.z!=null&&!isSquare(this.store,t))||!this.store.inBounds(t.x,t.y,0))return 'invalid_tile';if(intent.dir!=null&&!Number.isInteger(intent.dir))return 'bad_intent';if(this.round<this.strikeReadyAt)return 'support_cooldown';}
                if (a.id === 'dash' && u.parts.legs.disabled) return 'legs_disabled';
                if(a.intel)return validateIntel(this,u,intent);
                if (a.wreck) { if (this.ruin < ruinCost(u, a)) return 'no_ruin'; return validateWreck(this, u, a, intent); }
                if (a.world) return validateWorldSkill(this, u, a, intent);
                if (a.strange) return validateStrange(this, u, a, intent);
                if (a.id === 'earth_cover') {
                    const t = intent.to;
                    if (!t || !isSquare(this.store, t) || !this.store.inBounds(t.x, t.y, t.z + 2)) return 'invalid_tile';
                    if (this.distance(u, t) > a.range) return 'out_of_range';
                    if (this.occupant(t.x, t.y, t.z) || this.store.get(t.x,t.y,t.z+1) !== AIR || this.store.get(t.x,t.y,t.z+2) !== AIR) return 'occupied';
                    if (!this.store.surfaces(t.x,t.y).some(c => c.z === t.z && c.headroom >= 2) || this.store.material(t.x,t.y,t.z).liquid) return 'unreachable';

                    if ((!a.tall && this.store.get(t.x,t.y,t.z+3)!==AIR) || this.protectedCoverTile(t)) return 'unreachable';
                    if (!this.sightLine(this.eye(u), {x:t.x+.5,y:t.y+.5,h:t.z+1.5})) return 'no_target';
                }
                if (a.id === 'smash') {

                    const t = intent.to;
                    if (!t || !isSquare(this.store, t) || !this.store.inBounds(t.x, t.y, t.z)) return 'invalid_tile';
                    if (Math.abs(t.z - u.z) > 3) return 'out_of_range';
                    if (Math.min(...occupiedCells(u).map(c => Math.hypot(c.x - t.x, c.y - t.y))) > a.range) return 'out_of_range';
                }
                if (a.id === 'water_mend') {
                    const t = this.unit(intent.targetId);
                    if (!t || !alive(t) || foes(t, u) || (t.hp >= t.maxHp && !hasStatus(t,'burning'))) return 'no_target';
                    if (this.distance(u,t) > a.range) return 'out_of_range';
                    if (!this.sees(u,t)) return 'no_target';
                }
                if (a.id === 'suppress') {
                    const supW = this.suppressor(u);
                    if (!supW) return 'wrong_weapon';
                    const target = this.unit(intent.targetId);
                    if (!target || !alive(target) || !this.seenBy(u).has(target.id)) return 'no_target';
                    if ((u.ammo[supW.id] ?? 0) < 1) return 'no_ammo';
                    if (Math.hypot(target.x - u.x, target.y - u.y) > shotRange(supW)) return 'out_of_range';
                }
                if (a.id === 'mark_target') {
                    const target = this.unit(intent.targetId);
                    if (!target || !alive(target) || !foes(target, u) || !this.sees(u, target)) return 'no_target';
                    if (this.distance(u, target) > a.range) return 'out_of_range';
                }
                return null;
            }
            case 'door': {
                const d = intent.door; if (!d) return 'no_door';
                const id = this.store.get(d.x, d.y, d.z + 1);
                if (id !== MAT.door && id !== MAT.door_open) return 'no_door';
                if (Math.max(Math.abs(d.x - u.x), Math.abs(d.y - u.y)) > 1 || Math.abs(d.z - u.z) > 1) return 'not_adjacent';
                if (u.ap < 1) return 'no_ap';
                return null;
            }
            case 'breach': return this.validateBreach(intent);
            case 'formation_plan': return this.formations.validatePlan(intent);
            case 'formation': return this.formations.validate(intent);
            case 'formation_swap': return this.formations.validateSwap(intent);
            case 'formation_switch': return this.formations.validateSwitch(intent);
            case 'formation_break': {
                const f = this.formations.list.get(intent.formationId);
                if (!f || !f.members.includes(u.id)) return 'formation_invalid';
                if (intent.by && intent.by !== '*' && this.formations.members(f).some(m => m.owner !== intent.by)) return 'not_your_unit';
                return null;
            }
            case 'face': return null;
            case 'extract': {
                if (!extractionOpen(this.objective) || u.side !== 'player') return 'bad_intent';
                if (!inZone(this.objective.zone, u)) return 'not_in_zone';
                return u.ap < 1 ? 'no_ap' : null;
            }
            case 'recover': {
                const it = this.objective.kind === 'recover' && u.side === 'player' ? this.objective.item : null;
                if (!it || it.carrier || it.secured) return 'no_target';
                if (Math.max(Math.abs(it.x - u.x), Math.abs(it.y - u.y)) > 1 || Math.abs(it.z - u.z) > 1) return 'not_adjacent';
                return u.ap < 1 ? 'no_ap' : null;
            }
            default: return 'bad_intent';
        }
    }

    apply(intent) {
        const why = this.validate(intent);
        if (why) return { ok: false, reason: why, events: [] };
        const start = this.log.length, stood = this.stats.voxelsDestroyed;
        const u = this.unit(intent.unitId);
        switch (intent.type) {
            case 'personalEnd': this.refreshOwner=intent.owner; this.personalTurns[intent.owner]=(this.personalTurns[intent.owner]||0)+1; this.endTurn('player'); break;
            case 'endTurn': this.endTurn(intent.side); break;
            case 'debug': applyDebug(this, intent); break;
            case 'owners': Object.assign(this.supportChoices,intent.supports||{}); for (const [id, owner] of Object.entries(intent.owners)) { const x = this.unit(id); if (x && x.side === 'player') x.owner = owner; } this.emit({ t: 'owners', owners: intent.owners }); break;
            case 'move': this.doMove(u, intent.to, intent.via, intent.at); if (intent.group) this.formations.follow(u); break;
            case 'shoot': this.doShoot(u, intent); break;
            case 'melee': this.doMelee(u, intent); break;
            case 'throw': this.doThrow(u, intent); break;
            case 'overwatch': this.doOverwatch(u, intent); break;
            case 'reload': { const w = armOf(u, intent.weaponId || u.weapon); const n=Math.min(w.ammo-u.ammo[w.id],reserveAmmo(u,w));u.ap -= w.reloadAp; u.ammo[w.id] += consumeAmmo(u,w,n); this.emit({ t: 'reload', unitId: u.id, weaponId: w.id,rounds:n }); break; }
            case 'setFireMode': u.fireModes[intent.weaponId||u.weapon]=intent.mode;this.emit({t:'fireMode',unitId:u.id,mode:intent.mode});break;
            case 'inventoryMove': inventoryMove(u,intent,true);this.emit({t:'inventory',unitId:u.id});break;
            case 'equipCargo': {
                const slot = storageOf(u, intent.from)?.slots.find(s => s.id === intent.itemId);
                if (INVENTORY_ITEMS[slot?.itemId]?.slot === 'armor') u.ap = Math.max(0, u.ap - 1);
                equipCargo(u,intent,true);this.emit({t:'inventory',unitId:u.id});break;
            }
            case 'mark': putMark(this,u,intent);break;
            case 'gadget': {const item=THROWABLES[intent.itemId];u.ap-=item.ap;consumeItem(u,item.id,intent.cargo);useGadget(this,u,this.unit(intent.targetId),item);break;}
            case 'wait': u.ap=0;u.moveOnlyAp=0;this.emit({t:'wait',unitId:u.id});break;
            case 'switchWeapon': u.weapon = intent.weaponId; this.emit({ t: 'weapon', unitId: u.id, weaponId: u.weapon }); break;
            case 'ability': this.doAbility(u, intent); break;
            case 'door': this.doDoor(u, intent.door); break;
            case 'breach': this.doBreach(intent); break;
            case 'formation_plan': this.formations.plan(intent);break;
            case 'formation': this.formations.declare(intent); break;
            case 'formation_break': this.formations.dissolve(intent.formationId, 'ordered'); break;
            case 'formation_swap': this.formations.swap(intent); break;
            case 'formation_switch': this.formations.switchTemplate(intent); break;
            case 'face': u.facing = intent.facing; this.emit({ t: 'face', unitId: u.id, facing: u.facing }); break;
            case 'extract': this.doExtract(u); break;
            case 'recover': this.doRecover(u); break;
        }
        this.settleLater();
        this.stats.bestWreck = Math.max(this.stats.bestWreck || 0, this.stats.voxelsDestroyed - stood);
        this.afterAction();
        return { ok: true, events: this.log.slice(start) };
    }

    hold(fn) {
        if (this.held) { fn(); return []; }
        const outer = this.fresh, before = this.store.version; this.held = 1; this.fresh = [];
        const watch = this.store.build ? (p, what) => { if (what === 'broken' && !this.fresh.includes(p.id)) this.fresh.push(p.id); } : null;
        if (watch) this.store.partListeners.add(watch);
        let fallen = [];
        try { fn(); } finally { this.held = 0; if (watch) this.store.partListeners.delete(watch); this.fresh = outer; }
        if (this.store.version !== before) {
            const changes = this.store.record(() => { fallen = this.settle({ preserveFloors: true }) || []; });
            if (changes.length) this.emit({ t: 'voxels', changes });
        }
        this.checkFalls();
        return fallen;
    }
    arrive(u, at) {
        for (let r = 0; r <= 3; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
            const x = Math.floor(at.x) + dx, y = Math.floor(at.y) + dy, s = this.store.inBounds(x, y, 0) && this.store.surfaces(x, y).filter(q => q.headroom >= 2 && Math.abs(q.z + 1 - at.h) < 4).sort((p, q) => Math.abs(p.z + 1 - at.h) - Math.abs(q.z + 1 - at.h))[0];
            if (!s || this.occupant(x, y, s.z)) continue;
            const from = { x: u.x, y: u.y, z: u.z };
            if (this.formations.of(u)) this.formations.onUnitLost(u);
            Object.assign(u, { x, y, z: s.z }); u.overwatch = null;
            this.emit({ t: 'blink', unitId: u.id, from, to: { x, y, z: s.z } });
            this.checkReactions(u, [from, { x, y, z: s.z }]);
            return;
        }
    }
    settleLater() {
        for (let i = 0; i < 12 && this.later.length; i++) this.later.shift()();
        this.later.length = 0;
    }

    emit(e) { e.seq = ++this.seq; e.round = this.round; this.log.push(e); return e; }

    afterAction() {

        for(const u of this.units)for(const id of u.weapons){const w=WEAPONS[id];if(w.boltAction&&!u.ammo[id]&&reserveAmmo(u,w)>0)u.ammo[id]=consumeAmmo(u,w,1);}
        for(const u of this.units)if(WALKERS[u.type])u.footprint=occupiedCells(u,{x:u.x,y:u.y,z:u.z},this.store);
        settleMarks(this);
        this.updateVisibility();
        this.recordSightings();
        if(this.intelMode)refreshDrones(this);
        if(this.intelMode && this.unitsOf('enemy').some(e=>e.alerted))this.detected=true;
        this.checkOutcome();
    }

    startSide(side, first = false) {
        this.activeSide = side;
        for (const u of this.unitsOf(side)) {
            if(side==='player' && this.refreshOwner && u.owner!==this.refreshOwner)continue;

            for (const s of [...u.statuses]) {
                const def = STATUS_DEFS[s.id];
                if (def?.dotPerRound) this.dealDamage(u, 'torso', s.id === 'burning' ? B.burningDamage : def.dotPerRound, { pierce: 99, element: s.id === 'burning' ? 'pyro' : null, source: s.id, applyStatuses: false });
            }
            if (!alive(u)) continue;
            let ap = u.maxAp;
            if (hasStatus(u, 'frozen')) ap += STATUS_DEFS.frozen.apPenalty;
            if (hasStatus(u, 'stunned')) ap += STATUS_DEFS.stunned.apPenalty;
            if (hasStatus(u, 'surprised')) ap += STATUS_DEFS.surprised.apPenalty;
            if (hasStatus(u, 'floored')) ap += STATUS_DEFS.floored.apPenalty;
            if (hasStatus(u, 'panicked')) ap = Math.ceil(ap / 2);
            u.ap = first ? u.maxAp : Math.max(0, ap);
            u.moveOnlyAp = 0;
            u.overwatch = null;
            u.reactionsLeft = 1;
            u.recoilHeat = 0; if (!first) this.hazards.turnStart(u);
            this.clearSuppression(u);
            u.buffs = {};
            if (hasStatus(u, 'floored') && !first) this.emit({ t: 'stand', unitId: u.id });
            if (!first) u.will = Math.min(u.maxWill, u.will + B.willRegen + perksOf(u).willRegen);
            u.movedThisTurn = 0;
            if (u.kit?.relic === 'glass_hour') u.turnStart = { x: u.x, y: u.y, z: u.z };
            const mend = first ? 0 : Math.min(perksOf(u).regen, u.maxHp - u.hp);
            const burnout = first ? 0 : Math.min(perksOf(u).burnout, u.hp - 1);
            if (burnout > 0) { u.hp -= burnout; u.parts.torso.hp = Math.max(1, Math.min(u.parts.torso.hp, u.hp)); this.emit({ t: 'damage', unitId: u.id, part: 'torso', amount: burnout, element: null, source: 'keystone', armor: u.parts.torso.armor }); }
            if (mend > 0) { u.hp += mend; u.parts.torso.hp = Math.min(u.parts.torso.max, u.parts.torso.hp + mend); this.emit({ t: 'heal', unitId: u.id, sourceId: u.id, amount: mend }); }
            for (const s of u.statuses) s.rounds--;

            u.statuses = u.statuses.filter(s => s.rounds > 0 || (!STATUS_DEFS[s.id]?.untilOwnTurn && (STATUS_DEFS[s.id]?.noAbilities || STATUS_DEFS[s.id]?.rooted || STATUS_DEFS[s.id]?.accuracyMult)));
        }
        const refreshedOwner = side === 'player' ? this.refreshOwner : null;
        this.formations.onSideStart(side, refreshedOwner);
        if (side === 'player') this.refreshOwner = null;
        if (side === 'enemy' && !this.aiTuningLocked && this.round >= 2) {
            const live = blendLiveAdaptation(this.baseAiTuning, this, { biome: this.biome, biomeMemory: this.biomeMemory, side: 'player' });
            if (live.liveWeight > 0) {
                this.aiTuning = live.tuning;
                const sig = live.shifts.map(s => `${s.key}:${s.to}`).join(',');
                if (live.shifts.length && sig !== this._lastAdaptSig) {
                    this._lastAdaptSig = sig;
                    const ev = { round: this.round, biome: this.biome, liveWeight: live.liveWeight, detected: live.detected, shifts: live.shifts };
                    this.aiAdaptation = { biome: this.biome, liveWeight: live.liveWeight, detected: live.detected, shifts: live.shifts, events: [...this.aiAdaptation.events, ev].slice(-8) };
                    this.emit({ t: 'aiAdapt', ...ev });
                } else {
                    this.aiAdaptation = { ...this.aiAdaptation, liveWeight: live.liveWeight, detected: live.detected.length ? live.detected : this.aiAdaptation.detected };
                }
            }
        }
        this.emit({ t: 'turn', side, round: this.round, ...(refreshedOwner ? { owner: refreshedOwner } : {}) });
    }

    endTurn(side) {
        for (const u of this.unitsOf(side).filter(u=>side!=='player'||!this.refreshOwner||u.owner===this.refreshOwner)) u.statuses = u.statuses.filter(s => s.rounds > 0);
        if (side === 'player') {
            this.recordTurnEnds('player');
            this.formations.onSideEnd('player',this.refreshOwner);
            this.startSide('enemy');
        } else {
            this.recordTurnEnds('enemy');
            this.formations.onSideEnd('enemy');
            this.roundEnd();
            this.objectiveRoundEnd();

            for (const e of this.units) if (e.investigate && this.round - e.investigate.round >= (e.investigate.reached ? 2 : 3)) e.investigate = null;
            if (!this.outcome) { this.round++; this.startSide('player'); }
        }
    }

    roundEnd() {
        if (this.fuses.length) this.burnFuses();
        const before = this.store.version;
        const changes = this.store.record(() => {
            const { changes: ec, burnedOut, explosions } = this.field.tick(this.rng, { spreadChance: B.fireSpreadChance + this.hazards.spread, linger: this.hazards.lingers, douse: this.hazards.douses ? (x, y, z) => this.store.build && !this.store.roofed(x, y, z) : null });
            if (ec.length) this.emit({ t: 'elements', changes: ec });
            if (burnedOut.length) this.stats.voxelsDestroyed += burnedOut.length;
            for (const explosion of explosions) this.explode(explosion);
            if (burnedOut.length) this.settle();
        });
        if (changes.length) this.emit({ t: 'voxels', changes });

        for (const u of this.units.filter(alive)) {
            if (this.field.surfaceAt(u.x, u.y, u.z) === 'burning' || this.field.isBurning(u.x, u.y, u.z)) this.giveStatus(u, 'burning');
        }
        if (this.store.version !== before) this.checkFalls();
        this.hazards.roundEnd();
        this.settleLater();
        strangeRoundEnd(this);
    }

    checkOutcome() {
        if (this.outcome) return;
        const o = this.objective;
        const p = this.unitsOf('player').length, e = this.unitsOf('enemy').filter(u => !u.drone).length;
        let winner = null, reason = null;
        if (o.failed) { winner = 'enemy'; reason = 'timer'; }
        else if (o.kind === 'recover' && o.item.secured) { winner = 'player'; reason = 'recovered'; }
        else if (o.kind === 'hold' && o.held >= o.rounds) { winner = 'player'; reason = 'held'; }
        else if (!e && o.kind !== 'recover') { winner = 'player'; reason = 'eliminated'; }
        else if (!p) {
            const out = o.extracted.length >= o.needed && o.kind === 'extract';
            winner = out ? 'player' : 'enemy'; reason = out ? 'extracted' : 'squad lost';
        }
        if (winner) { this.outcome = { winner, round: this.round, reason }; this.emit({ t: 'outcome', ...this.outcome }); }
    }

    doExtract(u) {
        const o = this.objective;
        u.ap = 0; u.moveOnlyAp = 0; u.overwatch = null; u.extracted = true;
        o.extracted.push(u.id);
        const withItem = o.item?.carrier === u.id;
        if (withItem) o.item.secured = true;
        this.formations.onUnitLost(u);
        this.emit({ t: 'extract', unitId: u.id, item: withItem });
    }
    doRecover(u) {
        const it = this.objective.item;
        u.ap -= 1;
        it.carrier = u.id;
        if (!this.objective.zone) it.secured = true;
        this.emit({ t: 'recover', unitId: u.id, label: it.label, secured: it.secured });
        this.noise(u.x, u.y, u.z, 4, u);
    }

    objectiveRoundEnd() {
        const o = this.objective;
        if (o.kind === 'hold') {
            const squad = this.unitsOf('player').some(u => inZone(o.zone, u));
            const hostile = this.unitsOf('enemy').some(u => inZone(o.zone, u));
            if (squad && !hostile) o.held++;
            this.emit({ t: 'objective', kind: 'hold', held: o.held, rounds: o.rounds, contested: squad && hostile });
        }
        if (o.read && o.item?.carrier && !o.item.secured) {
            const u = this.unit(o.item.carrier), here = u && alive(u) && inZone(o.zone, u), hostile = this.unitsOf('enemy').some(e => inZone(o.zone, e));
            if (here && !hostile) o.held++; if (o.held >= o.read) o.item.secured = true; this.emit({ t: 'objective', kind: 'hold', held: o.held, rounds: o.read, contested: here && hostile });
        }
        if (o.turns && this.round >= o.turns && !this.outcome) o.failed = true;
        this.checkOutcome();
    }

    doMove(u, to, via = null, at = null) {
        u.at = null;
        const { path, cost } = this.route(u, to, via);
        let ap = this.apForCost(u, cost);
        const fromMoveOnly = Math.min(u.moveOnlyAp, ap);
        u.moveOnlyAp -= fromMoveOnly; ap -= fromMoveOnly;
        u.ap -= ap;

        if (u.overwatch) { u.overwatch = null; this.emit({ t: 'overwatchCancel', unitId: u.id, reason: 'moved' }); }
        this.clearSuppression(u);
        const walked = [path[0]], kinds = [], windowVaults=[], reacted=new Set();
        const movementEvent=this.emit({t:'move',unitId:u.id,path:walked,kinds,windowVaults,ap:ap+fromMoveOnly,...(via?.length?{via:via.map(v=>({x:v.x,y:v.y,z:v.z}))}:{})});
        let jumped = false; const leaps = [];
        for (let i = 1; i < path.length; i++) {
            const p = path[i];
            if ((WALKERS[u.type] ? occupiedCells(u, p, this.store) : [p]).some(c => { const o = this.occupant(c.x, c.y, c.z); return o && o.id !== u.id; })) break;
            const kind = WALKERS[u.type]&&p.z!==path[i-1].z?'climb':stepKind(this.store, path[i - 1], p);
            kinds.push(kind);
            windowVaults.push(kind==='vault'&&isWindowVault(this.store,path[i-1],p));
            if (kind === 'jump') {jumped = true;this.stats.drops++;this.noise(p.x,p.y,p.z,8,u);}
            if(this.mission.meta?.streetDatum&&p.z<this.mission.meta?.streetDatum)this.stats.undergroundSteps++;
            if(u.side==='player'&&this.flankCells.has(`${p.x},${p.y}`))this.stats.flankSteps++;
            this.openDoorsOnStep(u, path[i - 1], p);
            leaps.push(leapOf(this.store,path[i-1],p,kind));
            this.breakGlassOnStep(u,path[i-1],p,kind);
            u.facing = facingToward(p.x - u.x, p.y - u.y);
            u.x = p.x; u.y = p.y; u.z = p.z;
            if(WALKERS[u.type])u.footprint=occupiedCells(u,{x:u.x,y:u.y,z:u.z},this.store);
            walked.push(p); this.hazards.step(u); if (!alive(u)) break;
            if (leaps.at(-1)?.fall) this.dealDamage(u, 'legs', this.hardLanding(u, leaps.at(-1).fall), { pierce: 99, source: 'fall', applyStatuses: false });
            u.movedThisTurn = (u.movedThisTurn || 0) + 1;
            this.revealRoomOf(u);
            if(windowVaults.at(-1)&&u.side==='player')this.revealRoom(this.roomOf(u),u);

            this.updateVisibility({interior:false});
            if (this.strayed(u, p)) break;
            const before = alive(u);
            this.checkReactions(u, walked, reacted);
            if (before && !alive(u) || this.strayed(u, p)) break;
            if (u.statuses.some(s => s.id === 'frozen')) break;
        }
        movementEvent.kinds = kinds.slice(0,walked.length-1);
        const last = walked.at(-1);
        if (at && alive(u) && !WALKERS[u.type] && !u.drone && last.x === to.x && last.y === to.y && last.z === to.z && u.x === to.x && u.y === to.y && u.z === to.z) {
            const spot = fitStand(this.store, last, +at.ox, +at.oy, this.units.filter(o => o !== u && alive(o) && Math.abs(o.x - u.x) < 2 && Math.abs(o.y - u.y) < 2));
            if (spot.ox || spot.oy) { u.at = { x: u.x, y: u.y, z: u.z, ...spot }; movementEvent.stand = spot; } else u.at = null;
        }
        if (leaps.some(Boolean)) movementEvent.leaps = leaps.slice(0, walked.length - 1);
        if (alive(u) && jumped) this.giveStatus(u, 'staggered', 1);
        if (alive(u)) {
            const surf = this.field.surfaceAt(u.x, u.y, u.z);
            if (surf === 'burning') this.giveStatus(u, 'burning');
            if (surf === 'wet') this.giveStatus(u, 'wet');
        }
        this.formations.onMoved(u);

        if (u.investigate && !u.investigate.reached && Math.hypot(u.x - u.investigate.x, u.y - u.investigate.y) <= 2.5) { u.investigate.reached = true; u.investigate.round = this.round; }
        this.noise(u.x, u.y, u.z, 3, u);
    }

    breakGlassOnStep(u,from,to,kind='walk') {
        const steps=Math.max(1,Math.abs(to.x-from.x),Math.abs(to.y-from.y),Math.abs(to.z-from.z))*4;
        const changes=this.store.record(()=>{
            if(this.store.breakPanes){this.stats.voxelsDestroyed+=this.store.breakPanes(from,to);return;}
            for(let i=0;i<=steps;i++) {
                const t=i/steps,x=Math.floor(from.x+.5+(to.x-from.x)*t),y=Math.floor(from.y+.5+(to.y-from.y)*t);
                const z=Math.floor(from.z+(to.z-from.z)*t+(kind==='vault'?Math.sin(Math.PI*t):0));
                for(const cell of occupiedCells(u,{x,y,z},this.store))for(let h=1;h<=2;h++) {
                    if(this.store.get(cell.x,cell.y,cell.z+h)!==MAT.glass)continue;
                    this.store.set(cell.x,cell.y,cell.z+h,AIR);this.stats.voxelsDestroyed++;
                }
            }
        });
        if(changes.length)this.emit({t:'voxels',changes});
    }

    openDoorsOnStep(u, from, to) {
        for (let h = 1; h <= 2; h++) {
            if (this.store.get(to.x, to.y, to.z + h) === MAT.door) {
                const changes = this.store.record(() => { for (let k = 1; k <= 2; k++) if (this.store.get(to.x, to.y, to.z + k) === MAT.door) this.store.set(to.x, to.y, to.z + k, MAT.door_open); });
                this.emit({ t: 'door', x: to.x, y: to.y, z: to.z, open: true, kicked: u.side === 'enemy', unitId: u.id });
                this.emit({ t: 'voxels', changes });
                if (u.side === 'enemy') {
                    if (u.ap > 0) u.ap = Math.max(0, u.ap - 1);
                    this.noise(to.x, to.y, to.z, 6, u);
                }

                const nx = to.x + Math.sign(to.x - from.x), ny = to.y + Math.sign(to.y - from.y);
                this.revealRoom(this.store.roomAt(nx, ny, to.z + 1), u);
                break;
            }
        }
    }
    doDoor(u, d) {
        const open = this.store.get(d.x, d.y, d.z + 1) === MAT.door;
        u.ap -= 1;
        const changes = this.store.record(() => { for (let k = 1; k <= 2; k++) { const id = this.store.get(d.x, d.y, d.z + k); if (id === MAT.door || id === MAT.door_open) this.store.set(d.x, d.y, d.z + k, open ? MAT.door_open : MAT.door); } });
        this.emit({ t: 'door', ...d, open, kicked:open, unitId: u.id });
        this.emit({ t: 'voxels', changes });
        if (open) {
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) this.revealRoom(this.store.roomAt(d.x + dx, d.y + dy, d.z + 1), u);
            if (u.side === 'player') this.breakConcealment(u, 'door');
        }
    }

    settleObjective() {
        const o = this.objective, s = this.store, ok = c => c.headroom >= 2;
        const it = o.item;
        if (it && !it.carrier && !it.secured && !s.surfaces(it.x, it.y).some(c => c.z === it.z && ok(c))) {

            const accessible=new Set();
            for(const u of this.units.filter(u=>u.side==='player'&&alive(u))) {
                const floor=s.surfaces(u.x,u.y).filter(ok).sort((a,b)=>Math.abs(a.z-u.z)-Math.abs(b.z-u.z))[0];
                if(floor)for(const key of reachable(s,floor,Infinity,PROFILE).costs.keys())accessible.add(key);
            }
            let best = null;
            for (let r = 0; r <= 4 && !best; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
                if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
                const list = s.surfaces(it.x + dx, it.y + dy).filter(c => ok(c) && c.z <= it.z + 2 && (!accessible.size||accessible.has(nodeKey(c))));
                const c = list.filter(c => c.z <= it.z).at(-1) || list[0];
                if (c && (!best || Math.abs(c.z - it.z) < Math.abs(best.z - it.z) || (c.z === best.z && r === 0))) best = c;
            }
            if (best) { Object.assign(it, { x: best.x, y: best.y, z: best.z }); this.emit({ t: 'drop', unitId: null, x: best.x, y: best.y, z: best.z, label: it.label, collapse: true }); }
        }
        const z = o.zone;
        if (z && z.z != null) {
            const dz = z.dz ?? 1, levels = new Map();
            let held = false;
            for (let y = z.y0; y <= z.y1 && !held; y++) for (let x = z.x0; x <= z.x1; x++) {
                const list = s.surfaces(x, y).filter(ok);
                if (list.some(c => Math.abs(c.z - z.z) <= dz)) { held = true; break; }
                const c = list.filter(c => c.z < z.z).at(-1);
                if (c) levels.set(c.z, (levels.get(c.z) || 0) + 1);
            }
            if (!held && levels.size) {
                const [lz] = [...levels].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0];
                z.z = lz;
                this.emit({ t: 'zone', zone: { ...z }, collapse: true });
            }
        }
    }
    revealRoomOf(u) {  }
    revealRoom(id, by) {
        if (id == null || id < 0 || !by || by.side !== 'player' || this.revealedRooms.has(id)) return;
        this.revealedRooms.add(id);
        this.emit({ t: 'reveal', roomId: id });
    }

    checkReactions(mover, walked, reacted = new Set(), { exposedPoint = null } = {}) {
        for (const w of this.enemiesOf(mover)) {
            if (!alive(mover)) return;
            if (!w.overwatch || (w.reactionsLeft ?? 0) <= 0 || hasStatus(w, 'surprised')) continue;
            const ow = w.overwatch;
            if (!inWatchSector(w, ow, mover)) continue;
            const seesExposed = !!exposedPoint && (this.sightLine(this.eye(w), exposedPoint) || this.peekEyes(w, mover).some(e => this.sightLine(e, exposedPoint)));
            if (!this.sees(w, mover) && !seesExposed) continue;
            const weapon = WEAPONS[ow.weaponId];
            if (!w.weapons.includes(ow.weaponId) || (w.ammo[ow.weaponId] ?? 0) < 1) { w.overwatch = null; continue; }
            if (reacted.has(w.id)) continue;
            reacted.add(w.id);
            this.stats.reactions++;
            w.reactionsLeft = Math.max(0, (w.reactionsLeft ?? 1) - 1);
            this.emit({ t: 'reaction', watcherId: w.id, targetId: mover.id });
            this.fireWeapon(w, weapon, { unitId: mover.id, part: 'torso' }, { reaction: true });
            if (w.reactionsLeft <= 0 || (w.ammo[ow.weaponId] || 0) === 0) w.overwatch = null;
        }
    }

    doShoot(u, intent) {
        const w = armOf(u, intent.weaponId || u.weapon);
        u.ap -= this.shotAp(u, w);
        u.buffs.quickAim = false;

        const home = { x: u.x, y: u.y, z: u.z };
        const aimPoint = aimPointOf(this, intent.aim);
        const explicitHome = !!intent.from && intent.from.x === home.x && intent.from.y === home.y && intent.from.z === home.z;
        const { x: sx, y: sy, h: sh } = intent.stance || {}, standPoint = [sx, sy, sh].every(Number.isFinite) ? { x: sx, y: sy, h: sh } : aimPoint;
        const autoMuzzle = !intent.from ? chooseMuzzle(this.store, u, standPoint, { occupied: occupiedBy(this, u), allowStepOut: true }) : null;
        const step = intent.from && !explicitHome ? intent.from : autoMuzzle?.step;
        const from = step && (step.x !== home.x || step.y !== home.y || (step.z ?? home.z) !== home.z)
            ? { x: step.x, y: step.y, z: step.z ?? home.z, ...(step.via ? { via: step.via } : {}) }
            : null;
        let stepFrom = null;
        if (from) {
            stepFrom = { x: from.x, y: from.y, z: from.z };
            this.emit({ t: 'peek', unitId: u.id, from: home, to: from, aim: aimPoint, ...(autoMuzzle ? { muzzle: { x: autoMuzzle.x, y: autoMuzzle.y } } : {}) });
            Object.assign(u, stepFrom);
            u.facing = facingToward(aimPoint.x - u.x - 0.5, aimPoint.y - u.y - 0.5);
            this.updateVisibility({ interior: false });
            this.checkReactions(u, [home, stepFrom]);
            if (!alive(u)) { this.checkOutcome(); return; }
            if (this.strayed(u, stepFrom)) { u.ap += this.shotAp(u, w); this.checkOutcome(); return; }
        } else if (!explicitHome && (autoMuzzle?.lean || coverAt(this.store, home).best !== COVER.NONE)) {

            this.checkReactions(u, [home], new Set(), { exposedPoint: autoMuzzle });
            if (!alive(u)) { this.checkOutcome(); return; }
        }
        this.fireShot(u, w, intent, { allowStepOut: !from && !explicitHome, stepFrom, stepSide: autoMuzzle?.side || null, resolvedMuzzle: autoMuzzle });
        if (from && alive(u) && !this.strayed(u, stepFrom)) {
            const back = this.occupant(home.x, home.y, home.z);
            if (!back || back === u) {
                Object.assign(u, home);
                this.emit({ t: 'peekBack', unitId: u.id, from, to: { ...home, ...(from.via ? { via: from.via } : {}) } });
                this.updateVisibility({ interior: false }); this.checkFalls();
            }
        }
    }
    fireShot(u, w, intent, { allowStepOut = true, stepFrom = null, stepSide = null, resolvedMuzzle = null } = {}) {
        const targetIds = intent.aim.unitId ? [intent.aim.unitId] : [];
        {
            const aimPoint = aimPointOf(this, intent.aim);
            const rawMuzzle = resolvedMuzzle || chooseMuzzle(this.store, u, aimPoint, { occupied: occupiedBy(this, u), allowStepOut });
            const muzzle = stepFrom && !rawMuzzle.step ? { ...rawMuzzle, step: stepFrom, side: rawMuzzle.side || stepSide } : rawMuzzle;
            this.emit({ t: 'cutin', unitId: u.id, kind: w.cutIn || 'shot', weaponId: w.id, targetIds, aimPoint, muzzle });
        }
        this.fireWeapon(u, w, intent.aim, { fireMode: intent.fireMode, allowStepOut, stepFrom, stepSide, resolvedMuzzle });
        for (const k of ['deadeye', 'focus', 'calledShot', 'wild', 'quickCut']) if (u.buffs[k] !== undefined) u.buffs[k] = false;
    }

    fireWeapon(u, w, aim, opts = {}) { acting(this, u, 'gun', () => this.fireRounds(u, w, aim, opts), { weaponId: w.id }); }
    fireRounds(u, w, aim, { reaction = false, breach = false, fireMode: requestedMode = null, allowStepOut = true, suppress = false, stepFrom = null, stepSide = null, resolvedMuzzle = null } = {}) {
        const fm = fireMode(u, w, requestedMode);
        const rounds=roundsFor(u,w,fm);if(!rounds)return;
        u.ammo[w.id]-=rounds;
        if(perksOf(u).bloodChamber&&u.hp>2){u.ammo[w.id]+=rounds;u.hp-=2;u.parts.torso.hp=Math.max(1,Math.min(u.parts.torso.hp,u.hp));this.emit({t:'damage',unitId:u.id,part:'torso',amount:2,element:null,source:'keystone',armor:u.parts.torso.armor});}
        const pellets = w.pellets || 1;
        const count = rounds * (pellets > 1 ? pellets : (w.projectiles || 1));
        const target = aim.unitId ? this.unit(aim.unitId) : null;
        const aimPoint = aimPointOf(this, aim);
        u.facing = facingToward(aimPoint.x - u.x - 0.5, aimPoint.y - u.y - 0.5);
        w=weaponBuild(u,w);
        const rawMuzzle = resolvedMuzzle || chooseMuzzle(this.store, u, aimPoint, { occupied: occupiedBy(this, u), allowStepOut });
        const muzzle = stepFrom && !rawMuzzle.step ? { ...rawMuzzle, step: stepFrom, side: rawMuzzle.side || stepSide } : rawMuzzle;
        const center = aim.point ? traceCenterTrajectory(this, u, muzzle, aimPoint, w) : null;
        const spreadTarget = target || (center?.kind === 'unit' && foes(center.unit, u) ? center.unit : (aim.point ? aimedUnit(this, u, aim.point) : null));
        const { spread } = this.spreadFor(u, w, aimPoint, { reaction, breach, fireMode: fm, suppress, target: spreadTarget });
        const dv = [aimPoint.x - muzzle.x, aimPoint.y - muzzle.y, aimPoint.h - muzzle.h];
        const dist = Math.hypot(...dv) || 1;
        const dir = dv.map(c => c / dist);
        const maxDist = traceDistance(w, this.store);
        const projectiles = [];
        const ws = this.weaponStats(w.id);
        ws.shots++; ws.projectiles += count; ws.ap += reaction ? 0 : this.shotAp(u, w);
        u.stats.shots++;
        let targetHit = false;
        const threatened=new Map();
        const flankFrom = muzzle.step || u;
        const style = target ? { cover: coverAgainst(this.store, target.x, target.y, target.z, flankFrom.x, flankFrom.y, flankFrom.z), dist: +Math.hypot(target.x - u.x, target.y - u.y).toFixed(1) } : {};
        const shotEv = this.emit({ t: 'shot', unitId: u.id, weaponId: w.id, fireMode: fm, spread: +spread.toFixed(2), muzzle, aim: aimPoint, projectiles, reaction, breach, rounds, ...style });
        const frame = recoilFrame(dir);
        const stability = recoilStability(u, { highGround: !!(spreadTarget && u.z - spreadTarget.z >= 2) });
        const heat0 = u.recoilHeat || 0;
        let maxClimb = 0;
        const changes = this.store.record(() => {
            let roundDir = dir, roundSpread = spread, firstRay = dir;
            const shredded = new Set();
            const knockedBack = new Set(), inflicted = new Set();
            for (let i = 0; i < count; i++) {
                if (i % pellets === 0) {
                    shredded.clear();
                    const rIdx = Math.floor(i / pellets);
                    const sr = sampleSalvoRay(dir, spread, w, rIdx, this.rng, { heat: heat0, stability, frame });
                    roundDir = sr.recoilDir; roundSpread = sr.roundSpread; firstRay = sr.dir;
                    maxClimb = Math.max(maxClimb, sr.climbDeg);
                }
                const d = pellets === 1 ? firstRay : sampleCone(roundDir, roundSpread, this.rng);
                const res = traceProjectile(this, muzzle, d, maxDist, { ignore: u.id, energy: w.energy || 0, phase: w.phase || 0 });
                for (const [gx, gy, gz] of res.glass) if (this.store.get(gx, gy, gz) === MAT.glass) { this.store.set(gx, gy, gz, AIR); this.stats.voxelsDestroyed++; }
                const p = { to: res.point, kind: res.kind };
                const mult = this.demolishPower(u);

                if (res.pierced.length) {
                    p.pierced = res.pierced.map(q => ({ x: q.x, y: q.y, z: q.z, t: q.t }));
                    ws.pierced = (ws.pierced || 0) + 1;
                    for (const q of res.pierced) {
                        const mat = materialById(this.store.get(q.x, q.y, q.z));
                        if (mat.id === AIR || (!w.blast && !w.breaks && isSolidWallMaterial(mat.key)) || isProtectedFloor(this.store, q.x, q.y, q.z, this.grenadeGroundLevels)) continue;
                        const r = damageVoxel(this.store, q.x, q.y, q.z, w.breaks ? 9999 : (w.voxel || 0) * mult, { element: w.element });
                        if (r.destroyed) { this.stats.voxelsDestroyed++; ws.voxels = (ws.voxels || 0) + 1; }
                        if (r.explosion) this.explode({ ...r.explosion, by: u.id });
                    }
                }
                if (res.kind === 'unit') {
                    if(!reaction&&foes(res.unit,u)&&!threatened.has(res.unit.id))threatened.set(res.unit.id,{unit:res.unit,visible:this.sees(res.unit,u)});
                    p.unitId = res.unit.id; p.part = res.part;
                    const headK = res.part === 'head' && !res.unit.drone ? B.headshotMult : 1;
                    if (headK > 1) { p.headshot = true; ws.headshots = (ws.headshots || 0) + 1; }
                    const flanked = foes(res.unit, u) && coverAgainst(this.store, res.unit.x, res.unit.y, res.unit.z, flankFrom.x, flankFrom.y, flankFrom.z) === COVER.NONE;
                    const flankK = flanked ? (B.flankExposureMult || 1) : 1;
                    if (flanked) p.flanked = true;
                    const shredKey = `${res.unit.id}:${res.part}`;
                    const shredNow = !shredded.has(shredKey) ? (w.shred || 0) : 0;
                    shredded.add(shredKey);
                    const dmgK = suppress ? 0.5 : 1;
                    const dealt = this.dealDamage(res.unit, res.part, Math.round(projectileDamage(w, res.t, i) * dmgK * (res.scale ?? 1) * headK * flankK * perksOf(res.unit).shot), { pierce: w.pierce + (u.buffs.calledShot || 0), shred: shredNow, element: w.element, source: u.id });
                    if (w.inflicts && dealt > 0 && alive(res.unit) && !inflicted.has(res.unit.id)) { inflicted.add(res.unit.id); this.giveStatus(res.unit, w.inflicts); }
                    if (res.pierced.length) p.through = true;
                    p.damage = dealt;
                    ws.hits++; ws.damage += dealt; u.stats.hits++; u.stats.damage += dealt;
                    if (target && res.unit.id === target.id) targetHit = true;
                    if (w.element) this.elementImpact(w.element, res.point, 0.6);
                    const kbTiles = shotPush(w, res.t);
                    if (kbTiles && alive(res.unit) && !knockedBack.has(res.unit.id)) {
                        knockedBack.add(res.unit.id);
                        this.knockback(res.unit, res.unit.x - u.x, res.unit.y - u.y, kbTiles);
                        if (res.t <= 4 || w.id === 'anti_materiel') this.floor(res.unit);
                    } else if (!kbTiles && dealt >= 14 && alive(res.unit)) this.shake(res.unit);
                } else if (res.kind === 'voxel') {
                    const v = res.voxel;
                    p.voxel = v; p.material = this.store.get(v.x, v.y, v.z);
                    const hitMat = materialById(p.material);
                    if ((w.blast || w.breaks || !isSolidWallMaterial(hitMat.key)) && !isProtectedFloor(this.store, v.x, v.y, v.z, this.grenadeGroundLevels)) {
                        const r = damageVoxel(this.store, v.x, v.y, v.z, w.breaks ? 9999 : (w.voxel || 0) * mult, { element: w.element });
                        if (r.destroyed) { this.stats.voxelsDestroyed++; ws.voxels = (ws.voxels || 0) + 1; p.destroyed = true; }
                        if (r.explosion) this.explode({ ...r.explosion, by: u.id });
                    }
                    if (w.element) this.elementImpact(w.element, res.point, 0.8);
                }
                if (w.blast && !this.act?.mods.boom && (res.kind === 'unit' || res.kind === 'voxel')) {
                    this.explode({ x: res.point.x, y: res.point.y, h: res.point.h, ...w.blast, by: u.id, excludeUnits: res.kind === 'unit' ? [res.unit.id] : [] });
                }
                projectiles.push(p);
            }
        });
        u.recoilHeat = Math.min(6, heat0 + rounds * (w.recoil?.heat ?? 0.5));
        shotEv.recoilClimb = +maxClimb.toFixed(2);
        shotEv.heat = +u.recoilHeat.toFixed(2);
        const power = this.demolishPower(u);
        if(w.boltAction&&reserveAmmo(u,w)>0)u.ammo[w.id]+=consumeAmmo(u,w,1);
        if (changes.length) this.emit({ t: 'voxels', changes });
        if (target && alive(target) && !targetHit) this.addStress(target, B.stressOnNearMiss, 'near miss');
        this.noise(u.x, u.y, u.z, w.noise ?? 12, u, w.hidden);
        if (w.smoke && projectiles.length) { const at = projectiles[0].to, z = Math.floor(at.h - 0.5); this.emit({ t: 'smoke', x: at.x, y: at.y, h: at.h, radius: w.smoke, cells: this.field.addSmoke(at.x - 0.5, at.y - 0.5, z, w.smoke, 3) }); }
        if (u.side === 'player' && !reaction && this.squadConcealed && ((w.noise ?? 12) >= 6 || this.unitsOf('enemy').some(e => this.sees(e, u)))) {
            this.breakConcealment(u, 'gunfire');
        }
        if (this.store.build ? changes.length : changes.some(c => materialById(c[3]).structural)) this.settle({ preserveFloors: true });
        this.checkFalls();
        if (this.act && alive(u)) afterShot(this, this.act, w, muzzle, projectiles);
        if (power > 1) this.spendDemolish(u);
        for(const t of threatened.values())if(alive(t.unit))this.formations.onIncomingFire(t.unit,u,t.visible);
    }

    clearSuppression(u) {
        if (!u?.suppressing) return;
        const tid = u.suppressing; u.suppressing = null;
        const target = this.unit(tid);
        if (target && !this.units.some(o => o.id !== u.id && alive(o) && o.suppressing === tid)) removeStatus(target, 'suppressed');
    }

    doMelee(u, intent) { const id = intent.weaponId || u.weapons.find(id => WEAPONS[id].kind === 'melee'); acting(this, u, 'gun', () => this.swing(u, intent, id), { weaponId: id }); }
    swing(u, intent, id) {
        const w = armOf(u, id);
        const t = this.unit(intent.targetId);
        u.ap -= w.ap;
        u.facing = facingToward(t.x - u.x, t.y - u.y);
        this.emit({ t: 'cutin', unitId: u.id, kind: 'melee', weaponId: w.id, targetIds: [t.id] });
        const part = intent.part || 'torso';
        const strike = this.emit({ t: 'melee', unitId: u.id, targetId: t.id, part, weaponId: w.id });
        const dealt = this.dealDamage(t, part, w.damage, { pierce: w.pierce, shred: w.shred, source: u.id });
        const ws = this.weaponStats(w.id); ws.shots++; ws.hits++; ws.damage += dealt; ws.ap += w.ap; ws.projectiles++;
        strike.damage = dealt;
        if (w.knockback && alive(t)) this.knockback(t, t.x - u.x, t.y - u.y, w.knockback);
        if (w.knockback >= 2 && dealt > 0) this.floor(t);
        if (w.pull && alive(t)) drag(this, u, t, w.pull);
        if (w.inflicts && dealt > 0 && alive(t)) this.giveStatus(t, w.inflicts);
        if (w.stun && alive(t)) this.giveStatus(t, 'stunned', 1);
        if (this.act) afterSwing(this, this.act, w, t);
        this.noise(u.x, u.y, u.z, w.noise ?? 4, u);
        if (u.side === 'player') this.breakConcealment(u, 'melee');
    }

    dealDamage(t, part, amount, { pierce = 0, shred = 0, element = null, source = null, applyStatuses = true } = {}) {
        if (!alive(t)) return 0;
        if (t.god) amount = 0;
        const p = t.parts[part] || t.parts.torso;
        const armor = Math.max(0, partArmor(t, part) - pierce);

        if (amount > 0) {
            const perk = perksOf(t);
            if (source === 'fall') amount *= perk.fall;
            if (element === 'pyro' && t.id === this.hazards.reader) amount *= 2;
            if (perk.weak[element]) amount = Math.max(1, amount + perk.weak[element]);
        }
        const markBonus = hasStatus(t, 'marked') && amount > 0 ? STATUS_DEFS.marked.damageBonus : 0;
        const raw = Math.round(amount + markBonus);
        let dmg = Math.max(0, raw - armor, raw > 0 ? Math.ceil(raw * (B.armorMinDamage || 0)) : 0);
        if (element === 'pyro' && hasStatus(t, 'wet')) dmg = Math.max(0, dmg - 1);
        const guard = perksOf(t);
        if (shred && !guard.hard) p.armor = Math.max(0, p.armor - shred);
        if (guard.brittle && part === 'torso' && amount > 0 && p.armor > 0) p.armor -= 1;
        let disabledNow = false;
        if (dmg > 0) {
            t.lastPart = part;
            if (t.winding && dmg >= 8) this.loseBreath(t);
            t.overwatch=null;
            this.clearSuppression(t);
            p.hp = Math.max(0, p.hp - dmg);
            t.hp -= dmg;
            if (part === 'torso') t.parts.torso.hp = Math.max(0, t.hp);
            if (p.hp <= 0 && !p.disabled && part !== 'torso') {
                p.disabled = true;
                disabledNow = true;
                this.emit({ t: 'disabled', unitId: t.id, part });
                if (part === 'head') { t.maxWill = Math.max(1, t.maxWill - 2); t.will = Math.min(t.will, t.maxWill); }
            }
        }
        this.emit({ t: 'damage', unitId: t.id, part, amount: dmg, element, source, armor: p.armor });
        if (disabledNow && alive(t) && !t.drone) this.giveStatus(t, 'bleeding', B.bleedRounds);
        if (element && applyStatuses) for (const s of elementStatusesFor(element, t)) this.giveStatus(t, s);
        if (dmg > 0) this.addStress(t, B.stressOnWound, 'wounded');
        if (guard.deadman && t.hp <= 0 && (!t.spared || t.spared === 'now')) {
            if (!t.spared) this.later.push(() => this.lastWord(t));
            t.spared = 'now'; t.hp = 1; t.parts.torso.hp = 1;
        }
        if (dmg > 0 && t.hp > 0 && t.side === 'player' && t.nerve !== this.round && this.unit(source)?.side === 'enemy') { const id = nerve(t); if (id) { t.nerve = this.round; this.later.push(() => alive(t) && copy(this, t, id, this.chest(t), [t.id])); } }
        if (t.hp <= 0) this.kill(t, source);
        return dmg;
    }
    lastWord(t) {
        t.spared = 'used';
        if (!alive(t)) return;
        this.emit({ t: 'pulse', unitId: t.id, x: t.x, y: t.y, z: t.z, radius: 4 });
        acting(this, t, 'throw', a => release(this, a, { radius: 4, damage: 16, power: 34, knockback: 3 }, [{ x: t.x + 0.5, y: t.y + 0.5, h: t.z + 1.6 }], { dir: FACING_VEC[t.facing], skip: [t.id] }), { force: true });
    }
    kill(t, source) {
        t.hp = 0; t.dead = true; t.overwatch = null;
        this.clearSuppression(t);
        this.emit({ t: 'death', unitId: t.id, source });
        const it = this.objective.item;
        if (it?.carrier === t.id) { Object.assign(it, { carrier: null, x: t.x, y: t.y, z: t.z }); this.emit({ t: 'drop', unitId: t.id, x: t.x, y: t.y, z: t.z, label: it.label }); }
        this.formations.onUnitLost(t);
        const act = this.act && foes(this.act.u, t) ? this.act : null, killer = this.unit(source) || act?.u || null;
        if (act) { act.bodies.push({ x: t.x + 0.5, y: t.y + 0.5, h: t.z + 1.4 }); act.kills.push(t); }
        if (killer && foes(killer, t)) { killer.stats.kills++; this.addStress(killer, -B.stressRelieveOnKill, 'kill'); const ws = this.weaponStats(killer.weapon); ws.kills++; }
        if (!t.drone) for (const ally of this.friendsOf(t)) if (this.distance(ally, t) <= 8 && this.sees(ally, t)) this.addStress(ally, B.stressOnAllyDown, 'ally down');
        if (t.side === 'enemy') onDeath(this, t, killer);
        this.checkOutcome();
    }
    loseBreath(t) { if (!t.winding) return; t.winding = null; this.emit({ t: 'windbreak', unitId: t.id }); }
    floor(u) {
        if (!alive(u) || u.drone || WALKERS[u.type] || hasStatus(u, 'floored')) return false;
        const p = perksOf(u);
        if (p.rooted || hasStatus(u, 'braced') || (u.flooredAt != null && this.round - u.flooredAt < 2)) { this.shake(u); return false; }
        u.flooredAt = this.round;
        this.loseBreath(u); this.giveStatus(u, 'floored', 1);
        return true;
    }
    shake(u) {
        if (!alive(u) || u.drone || WALKERS[u.type] || hasStatus(u, 'shaken') || perksOf(u).resist.includes('shaken')) return;
        addStatus(u, 'shaken'); this.emit({ t: 'status', unitId: u.id, statusId: 'shaken', rounds: 1 });
    }
    giveStatus(u, id, rounds) {
        if (perksOf(u).resist.includes(id)) return;
        const s = addStatus(u, id, rounds);
        if (s) u.overwatch=null;
        if (s) this.emit({ t: 'status', unitId: u.id, statusId: id, rounds: s.rounds });
    }
    addStress(u, amount, why) {
        if (!alive(u) || !amount) return;
        if (amount > 0) amount = Math.round(amount * perksOf(u).calm);
        u.stress = Math.max(0, Math.min(B.breakdownAt, u.stress + amount));
        let breakdown = false;
        if (u.stress >= B.breakdownAt) {
            breakdown = true; u.stress = 60;
            u.statuses = u.statuses.filter(s => s.id !== 'panicked');
            u.statuses.push({ id: 'panicked', rounds: 1, stacks: 1 });
            u.overwatch = null;
            this.formations.onUnitLost(u);
        }
        this.emit({ t: 'stress', unitId: u.id, stress: u.stress, delta: amount, why, breakdown });
    }

    throwArc(u, to, { allowStepOut = true } = {}) {
        const surf = this.store.surfaceNear(to.x, to.y, to.z ?? Infinity);
        const land = { x: to.x + 0.5, y: to.y + 0.5, h: (surf ? surf.z + 1 : (to.z ?? 0) + 1) + 0.15 };
        return chooseThrowOrigin(this.store, u, land, { occupied: occupiedBy(this, u), allowStepOut, requestedApex: 2.8 });
    }
    doThrow(u, intent) { acting(this, u, 'throw', () => this.lob(u, intent)); }
    lob(u, intent) {
        const t = THROWABLES[intent.itemId], pay = () => {
            u.ap -= this.throwAp(u, t); if (perksOf(u).throwAp) u.buffs.thrown = true;
            if (!perksOf(u).liveFuse) { consumeItem(u, t.id, intent.cargo); return; }
            u.hp -= 5; u.parts.torso.hp = Math.max(1, Math.min(u.parts.torso.hp, u.hp)); this.emit({ t: 'damage', unitId: u.id, part: 'torso', amount: 5, element: null, source: 'keystone', armor: u.parts.torso.armor });
        };
        const ts = this.stats.throwables[t.id] ||= { thrown: 0, unitDamage: 0, voxels: 0 };
        ts.thrown++;
        this.emit({ t: 'cutin', unitId: u.id, kind: t.cutIn || 'throw', itemId: t.id, targetIds: [] });
        let centre;
        if (t.placed) {
            pay(); centre = { x: intent.to.x + 0.5, y: intent.to.y + 0.5, h: (intent.to.z ?? u.z) + 1.5 };
            this.emit({ t: 'throw', unitId: u.id, itemId: t.id, points: [this.chest(u), centre] });
        } else {
            const home = { x: u.x, y: u.y, z: u.z };
            const preArc = this.throwArc(u, intent.to);
            const step = preArc.step;
            const from = step && (step.x !== home.x || step.y !== home.y || (step.z ?? home.z) !== home.z)
                ? { x: step.x, y: step.y, z: step.z ?? home.z, ...(step.via ? { via: step.via } : {}) }
                : null;
            if (from) {
                const stepCell = { x: from.x, y: from.y, z: from.z };
                this.emit({ t: 'peek', unitId: u.id, from: home, to: from });
                Object.assign(u, stepCell);
                u.facing = facingToward(intent.to.x - u.x, intent.to.y - u.y);
                this.updateVisibility({ interior: false });
                this.checkReactions(u, [home, stepCell]);
                if (!alive(u)) { this.checkOutcome(); return; }
                if (this.strayed(u, stepCell)) { this.checkOutcome(); return; }
            }
            pay();
            const dist = Math.hypot(intent.to.x - home.x, intent.to.y - home.y);
            const scatter = dist * Math.tan(3.2 * Math.PI / 180) / Math.max(0.3, accuracyMult(u));
            const a = this.rng.next() * Math.PI * 2, r = Math.sqrt(this.rng.next()) * scatter;
            const tx = Math.round(intent.to.x + Math.cos(a) * r), ty = Math.round(intent.to.y + Math.sin(a) * r);
            const arc = from ? this.throwArc(u, { x: tx, y: ty, z: intent.to.z }, { allowStepOut: false }) : this.throwArc(u, { x: tx, y: ty, z: intent.to.z });
            centre = arc.ok ? arc.land : (arc.blockedAt || arc.land);
            const panes = panesAlong(this.store, arc.points);
            this.emit({ t: 'throw', unitId: u.id, itemId: t.id, points: arc.points, scatter: +r.toFixed(2), ...(panes.length ? { glass: panes[0] } : {}) });
            if (panes.length) { const changes = this.store.record(() => { for (const c of panes) { this.store.set(...c, AIR); this.stats.voxelsDestroyed++; } }); if (changes.length) this.emit({ t: 'voxels', changes }); }
            if (from && alive(u)) {
                const back = this.occupant(home.x, home.y, home.z);
                if (!back || back === u) {
                    Object.assign(u, home);
                    this.emit({ t: 'peekBack', unitId: u.id, from, to: home });
                    this.updateVisibility({ interior: false });
                }
            }
        }
        if (this.act) throwBlast(this, this.act, t, centre); else this.detonate(t, centre, u);
        if (u.side === 'player' && !t.smoke && !t.lure && !t.detects) this.breakConcealment(u, 'throw');
    }
    detonate(t, centre, by, { excludeUnits = [] } = {}) {
        if (t.smoke) {
            const cells = this.field.addSmoke(centre.x - 0.5, centre.y - 0.5, Math.floor(centre.h - 0.5), t.radius, t.smoke);
            this.emit({ t: 'smoke', x: centre.x, y: centre.y, h: centre.h, radius: t.radius, cells });
            this.afterBlast(t, centre, excludeUnits);
            return;
        }
        if (t.detects) { this.senseAround(centre, by, t); return; }
        if (t.lure) { this.emit({ t: 'burst', item: t.id, x: centre.x, y: centre.y, h: centre.h, radius: t.radius }); this.noise(Math.floor(centre.x), Math.floor(centre.y), Math.floor(centre.h), t.noise, null); return; }
        if (t.inflicts || t.pull) this.emit({ t: 'burst', item: t.id, x: centre.x, y: centre.y, h: centre.h, radius: t.radius });
        else this.explode({ x: centre.x, y: centre.y, h: centre.h, radius: t.radius, power: (t.power || 0) * this.demolishPower(by), damage: t.damage, element: t.element, shred: t.shred, knockback: t.knockback, by: by?.id, item: t.id, excludeUnits, deep: t.deep, quick: t.quick });
        if (by && !this.held) this.spendDemolish(by);
        this.afterBlast(t, centre, excludeUnits);
        this.noise(Math.floor(centre.x), Math.floor(centre.y), Math.floor(centre.h), t.noise ?? 14, by);
    }
    afterBlast(t, centre, excludeUnits = []) {
        if (!t.inflicts && !t.pull) return;
        const reached = this.units.filter(o => alive(o) && !excludeUnits.includes(o.id) && this.blastHit({ ...centre, radius: t.radius, damage: 0 }, o));
        if (t.pull) reached.sort((p, q) => Math.hypot(p.x + 0.5 - centre.x, p.y + 0.5 - centre.y) - Math.hypot(q.x + 0.5 - centre.x, q.y + 0.5 - centre.y));
        for (const o of reached) {
            for (const id of t.inflicts || []) this.giveStatus(o, id);
            const gap = Math.hypot(centre.x - o.x - 0.5, centre.y - o.y - 0.5);
            if (t.pull && gap >= 1) this.knockback(o, centre.x - o.x - 0.5, centre.y - o.y - 0.5, Math.min(t.pull, Math.floor(gap)));
        }
    }
    explode(b) {
        const floorGuard = (x, y, z) => !isProtectedFloor(this.store, x, y, z, this.grenadeGroundLevels);
        const under = (x, y, z) => z > (this.store.datum ?? this.grenadeGroundLevels[Math.floor(x + 0.5) + Math.floor(y + 0.5) * this.store.width]) + 1 || floorGuard(x, y, z);
        const canDamage = b.deep ? under : b.allowFloorBreach
            ? b.canDamage || null
            : (b.canDamage ? (x, y, z) => floorGuard(x, y, z) && b.canDamage(x, y, z) : floorGuard);
        const changes = this.store.record(() => {
            const { destroyed, explosions } = b.power > 0 ? explodeVoxels(this.store, b, { canDamage }) : { destroyed: [], explosions: [b] };
            this.stats.voxelsDestroyed += destroyed.length;
            if (b.item && this.stats.throwables[b.item]) this.stats.throwables[b.item].voxels += destroyed.length;
            for (const e of explosions) {
                if ((e.power > 0 || e.element === 'pyro') && e.element !== 'hydro' && !(e === b && b.blunt)) scorchBlast(this.store, e);
                this.emit({ t: 'explosion', x: e.x, y: e.y, h: e.h, radius: e.radius, element: e.element || null, source: e.source || b.item || null, ...(b.quick ? { quick: true } : {}) });
                this.blastUnits(e, b.by, b.item);
                if (e.element) this.elementImpact(e.element, e, e.radius);
                if (e.element !== 'pyro') this.hazards.blast(e);
            }
            if (destroyed.length && !this.held) this.settle({ preserveFloors: !b.allowFloorBreach && !b.deep });
        });
        if (changes.length) this.emit({ t: 'voxels', changes });
        if (!this.held) this.checkFalls();
    }

    blastHit(e, u) {
        const c = WALKERS[u.type]?occupiedCells(u).map(p=>({x:p.x+.5,y:p.y+.5,h:p.z+1.3})).concat([this.chest(u)]).sort((a,c)=>Math.hypot(a.x-e.x,a.y-e.y,a.h-e.h)-Math.hypot(c.x-e.x,c.y-e.y,c.h-e.h))[0]:this.chest(u);
        const clustered = this.formations.isClustered(u);
        const r = e.radius + (clustered ? B.clusteredRadiusBonus : 0);
        const d = Math.hypot(c.x - e.x, c.y - e.y, (c.h - e.h) * 0.8);
        if (d > r + 0.5) return null;
        const shielded = castRay(this.store, { x: e.x, y: e.y, h: e.h + 0.2 }, c, { blocks: (s, x, y, z) => materialById(s.get(x, y, z)).projectile !== 'pass' }).hit;
        const dmg = Math.round((e.damage || 0) * Math.max(0.25, 1 - d / (r + 0.5)) * (clustered ? B.clusteredDamageMult : 1) * (shielded ? 0.5 : 1));
        return { dmg, shielded, near: d <= r * 0.65 };
    }

    forecast(b, units = []) {
        const w = this.store; if (!w.unheld || !(b.power > 0)) return [];
        const gone = new Set();
        for (const [x, y, z, d, p] of w.blastCells(b)) {
            w.probe = { x, y, z, p }; const m = materialById(p.material), kept = !b.allowFloorBreach && isProtectedFloor(w, x, y, z, this.grenadeGroundLevels); w.probe = null; if (kept) continue;
            if (Math.round(b.power * (1 - d / (b.radius + 0.5)) * voxelDamageMultiplier(m, b.element)) >= p.hp) gone.add(p.id);
        }
        if (!gone.size) return [];
        const down = new Set([...gone, ...w.unheld(gone)]), pieces = [...down].filter(id => !gone.has(id)).map(id => w.parts[id]).map(p => {
            const box = w.boxOf(p), from = Math.min(...p.solids.map(q => q.z0)), h = Math.max(...p.solids.map(q => q.z1)), under = w.surfaces(Math.floor((box[0] + box[2]) / 2), Math.floor((box[1] + box[3]) / 2)).filter(q => q.z + 1 < from && !down.has(q.part)).at(-1);
            return { box, h, part: p.id, kind: p.kind, from, to: (under?.z ?? w.datum) + 1 };
        }), hits = this.crushHits(pieces), soft = (v, dmg, pierce) => { const armor = Math.max(0, partArmor(v, 'torso') - pierce); return dmg > 0 ? Math.max(dmg - armor, Math.ceil(dmg * (B.armorMinDamage || 0))) : 0; };
        for (const v of this.units.filter(alive)) {
            const here = w.surfaces(v.x, v.y).find(q => Math.abs(q.z - v.z) < 0.05), falls = !!here && down.has(here.part), low = falls ? w.belowFoot(v.x, v.y, v.z, down) : v.z;
            const drop = Math.max(0, Math.round((v.z - low - 1) * B.fallDamagePerLevel)), dmg = (falls ? drop : 0) + (hits.has(v) ? soft(v, this.crushDamage(hits.get(v)), 2) : 0); if (!falls && !hits.has(v)) continue;
            const had = units.find(q => q.id === v.id);
            if (had) { had.dmg += dmg; had.kill = had.dmg >= v.hp; had.falls = falls; } else units.push({ id: v.id, side: v.side, dmg, hp: v.hp, maxHp: v.maxHp, shielded: false, falls, kill: dmg >= v.hp });
        }
        return pieces.filter(q => q.kind === 'floor' || q.kind === 'roof');
    }
    throwPreview(u, itemId, to) {
        const t = THROWABLES[itemId]; if (!t || !to) return null;
        const arc = this.throwArc(u, to);
        const centre = t.placed ? { x: to.x + 0.5, y: to.y + 0.5, h: (to.z ?? u.z) + 1.5 } : (arc.ok ? arc.land : (arc.blockedAt || arc.land));
        const dist = Math.hypot(to.x - u.x, to.y - u.y);
        const scatter = t.placed ? 0 : dist * Math.tan(3.2 * Math.PI / 180) / Math.max(0.3, accuracyMult(u));
        const m = t.lure || t.detects ? null : modsOf(u, 'throw'), own = m?.follow ? u.id : null, k = m?.fuse ? 1.7 : 1, cast = m ? shaped(u, m, { ...t, radius: t.radius * k, damage: t.damage * (m.fuse ? 2 : 1), power: (t.power || 0) * (m.fuse ? 3 : 1) }) : t;
        const all = m ? plan(this, m, cast.radius, [centre], heading({ x: u.x + 0.5, y: u.y + 0.5 }, centre)) : [{ ...centre, k: 1, d: 1 }], each = 1 + (m?.again || 0), spots = all.slice(0, Math.ceil(all.length / each));
        const R = cast.radius || 0, cells = [], seen = new Set(), sum = new Map();
        const blocks = (s, x, y, z) => materialById(s.get(x, y, z)).projectile !== 'pass';
        for (const q of spots) {
            const r = R * q.k;
            for (let dy = -Math.ceil(r); dy <= Math.ceil(r); dy++) for (let dx = -Math.ceil(r); dx <= Math.ceil(r); dx++) {
                const x = Math.floor(q.x) + dx, y = Math.floor(q.y) + dy;
                if (!this.store.inBounds(x, y, 0)) continue;
                const surf = this.store.surfaceNear(x, y, Math.floor(q.h - 1)); if (!surf || Math.abs(surf.z + 1 - q.h) > r + 0.5) continue;
                const key = `${x},${y},${surf.z}`; if (seen.has(key)) continue;
                const p = { x: x + 0.5, y: y + 0.5, h: surf.z + 1.2 };
                if (Math.hypot(p.x - q.x, p.y - q.y, (p.h - q.h) * 0.8) > r + 0.25) continue;
                if (castRay(this.store, { x: q.x, y: q.y, h: q.h + 0.2 }, p, { blocks }).hit) continue;
                seen.add(key); cells.push({ x, y, z: surf.z });
            }
            if (!t.smoke) for (const v of this.units.filter(alive)) {
                if (v.id === own) continue;
                const h = this.blastHit({ x: q.x, y: q.y, h: q.h, radius: r, damage: cast.damage * q.d }, v); if (!h) continue;
                const armor = Math.max(0, partArmor(v, 'torso') - Math.ceil(partArmor(v, 'torso') / 2)), blast = h.dmg * perksOf(v).blast;
                const dmg = blast > 0 ? Math.max(blast - armor, Math.ceil(blast * (B.armorMinDamage || 0))) : 0, had = sum.get(v.id);
                sum.set(v.id, { v, dmg: (had?.dmg || 0) + dmg * each, shielded: (had?.shielded ?? true) && h.shielded });
            }
        }
        const units = [...sum.values()].map(({ v, dmg, shielded }) => ({ id: v.id, side: v.side, dmg: Math.round(dmg), hp: v.hp, maxHp: v.maxHp, shielded, kill: dmg >= v.hp }));
        const falling = !t.smoke && (arc.ok || t.placed) ? this.forecast({ ...centre, radius: R, power: (cast.power || 0) * (u.buffs ? this.demolishPower(u) : 1), element: cast.element, allowFloorBreach: t.allowFloorBreach }, units) : [];
        return { arc, centre, step: arc.step || null, blocked: !t.placed && !arc.ok && !!arc.blockedAt, scatter: +scatter.toFixed(2), radius: R, cells, units, falling, smoke: !!t.smoke, ...(m ? { blasts: all.length, spots: spots.slice(1).map(q => ({ x: q.x, y: q.y, h: q.h, r: +(R * q.k).toFixed(2) })) } : {}) };
    }
    blastUnits(e, by, item = null) {
        for (const u of this.units.filter(alive)) {
            if (e.excludeUnits?.includes(u.id)) continue;
            const hit = this.blastHit(e, u), heavy = !e.element || e.element === 'geo' || (e.knockback || 0) >= 2, strong = heavy && (e.damage || 0) >= 8 && (e.power || 0) >= 8;
            if (!hit) { if (strong && !u.drone && !this.held && this.inShock(e, u)) this.shake(u); continue; }
            const dmg = Math.round(hit.dmg * perksOf(u).blast);
            if (dmg > 0) {
                const dealt = this.dealDamage(u, 'torso', dmg, { pierce: Math.ceil(partArmor(u, 'torso') / 2), shred: e.shred || 0, element: e.element, source: by });
                if (item && this.stats.throwables[item]) this.stats.throwables[item].unitDamage += dealt;
            } else if (e.element) for (const s of elementStatusesFor(e.element, u)) this.giveStatus(u, s);
            if (e.knockback && (alive(u) || (this.store.build && u.dead && !u.gone))) this.knockback(u, u.x + 0.5 - e.x, u.y + 0.5 - e.y, e.knockback + (alive(u) ? 0 : 1));
            if (strong && alive(u)) { if (hit.near && !hit.shielded) this.floor(u); else this.shake(u); }
        }
    }
    inShock(e, u) {
        const c = this.chest(u), d = Math.hypot(c.x - e.x, c.y - e.y, (c.h - e.h) * 1.4);
        return d <= e.radius * 2 && !castRay(this.store, { x: e.x, y: e.y, h: e.h + 0.2 }, c, { blocks: (s, x, y, z) => materialById(s.get(x, y, z)).projectile !== 'pass' }).hit;
    }
    elementImpact(element, p, radius) {
        const changes = this.store.record(() => {
            const ec = this.field.applyArea(element, p.x, p.y, p.h, radius);
            if (ec.length) {
                if (ec.some(c => c.t === 'ignite')) this.stats.fires += ec.filter(c => c.t === 'ignite').length;
                this.emit({ t: 'elements', element, changes: ec });
            }
        });
        if (changes.length) this.emit({ t: 'voxels', changes });
        if (element === 'pyro') this.hazards.blast({ ...p, radius, element });
    }
    knockback(u, dx, dy, tiles) {
        if (WALKERS[u.type] || (!alive(u) && !u.dead) || perksOf(u).rooted) return;
        let vx = dx, vy = dy;
        let len = Math.hypot(vx, vy);
        if (len < 1e-6) {
            for (const [cx, cy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const dropSurf = this.store.surfaces(u.x + cx, u.y + cy).filter(s => s.z <= u.z - 2 && s.headroom >= 2).at(-1);
                if (dropSurf) { vx = cx; vy = cy; len = 1; break; }
            }
            if (len < 1e-6) {
                const fv = FACING_VEC[u.facing] || [0, 1];
                vx = -fv[0]; vy = -fv[1];
                len = Math.hypot(vx, vy) || 1;
            }
        }
        const sx = Math.round(vx / len), sy = Math.round(vy / len);
        if (!sx && !sy) return;
        if (this.store.build) { this.pushBuilt(u, sx, sy, tiles); return; }
        const path = [{ x: u.x, y: u.y, z: u.z }];
        let emitted = false;
        const findLandingAt = (lx, ly, belowZ, prevZ) => {
            const occ = this.occupant(lx, ly, belowZ);
            if (!occ || occ === u) return { x: lx, y: ly, z: belowZ, hitUnit: null };
            if (prevZ - belowZ >= 2) {
                for (const [ox, oy] of [[sx, sy], [-sy, sx], [sy, -sx], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
                    const ax = lx + ox, ay = ly + oy;
                    if (!this.store.inBounds(ax, ay, belowZ)) continue;
                    const s = this.store.surfaces(ax, ay).find(q => q.z === belowZ && q.headroom >= 2);
                    if (s && !this.occupant(ax, ay, belowZ)) return { x: ax, y: ay, z: belowZ, hitUnit: occ };
                }
            }
            return { blockedByUnit: true, hitUnit: occ };
        };
        const clearGlass = (gx, gy, gz) => {
            const changes = this.store.record(() => {
                for (const zOff of [1, 2]) {
                    if (this.store.get(gx, gy, gz + zOff) === MAT.glass) {
                        destroyVoxel(this.store, gx, gy, gz + zOff);
                        this.stats.voxelsDestroyed++;
                    }
                }
            });
            if (changes.length) this.emit({ t: 'voxels', changes });
        };
        for (let i = 0; i < tiles; i++) {
            const nx = u.x + sx, ny = u.y + sy;
            if (!this.store.inBounds(nx, ny, 0)) break;
            clearGlass(nx, ny, u.z);
            const m1 = this.store.material(nx, ny, u.z + 1);
            const m2 = this.store.material(nx, ny, u.z + 2);
            const b1 = m1.solid && m1.id !== MAT.glass;
            const b2 = m2.solid && m2.id !== MAT.glass;
            const occHere = this.occupant(nx, ny, u.z);
            if (b1 && !b2 && m1.key !== 'door_locked' && !occHere) {
                const lx = nx + sx, ly = ny + sy;
                if (this.store.inBounds(lx, ly, 0)) {
                    clearGlass(lx, ly, u.z);
                    const lb1 = this.store.material(lx, ly, u.z + 1);
                    const lb2 = this.store.material(lx, ly, u.z + 2);
                    const dropBelow = this.store.surfaces(lx, ly).filter(s => s.z <= u.z && s.headroom >= 2).at(-1);
                    if (dropBelow && u.z - dropBelow.z >= 2 && !(lb1.solid && lb1.id !== MAT.glass) && !(lb2.solid && lb2.id !== MAT.glass)) {
                        const land = findLandingAt(lx, ly, dropBelow.z, u.z);
                        if (!land.blockedByUnit) {
                            const prevZ = u.z, drop = prevZ - land.z;
                            u.x = land.x; u.y = land.y; u.z = land.z;
                            path.push({ x: nx, y: ny, z: prevZ, overLedge: true }, { x: land.x, y: land.y, z: land.z, fell: true });
                            this.emit({ t: 'knockback', unitId: u.id, path });
                            emitted = true;
                            const fallDmg = (drop - 1) * B.fallDamagePerLevel;
                            this.emit({ t: 'fall', unitId: u.id, from: prevZ, to: land.z, damage: fallDmg });
                            this.dealDamage(u, 'legs', fallDmg, { pierce: 99, source: 'fall' });
                            if (land.hitUnit && alive(land.hitUnit)) this.dealDamage(land.hitUnit, 'torso', B.impactDamage, { pierce: 99, source: 'impact' });
                            if (alive(u)) this.addStress(u, 8, 'fell');
                            break;
                        }
                    }
                }
                this.dealDamage(u, 'torso', B.impactDamage, { pierce: 99, source: 'impact' });
                break;
            }
            if (b1 || b2 || occHere) {
                this.dealDamage(u, 'torso', B.impactDamage, { pierce: 99, source: 'impact' });
                break;
            }
            const below = this.store.surfaces(nx, ny).filter(s => s.z <= u.z && s.headroom >= 2).at(-1);
            if (!below) break;
            const drop = u.z - below.z;
            if (drop > 1) {
                const land = findLandingAt(nx, ny, below.z, u.z);
                if (land.blockedByUnit) {
                    this.dealDamage(u, 'torso', B.impactDamage, { pierce: 99, source: 'impact' });
                    break;
                }
                const prevZ = u.z;
                u.x = land.x; u.y = land.y; u.z = land.z;
                path.push({ x: u.x, y: u.y, z: u.z, fell: true });
                this.emit({ t: 'knockback', unitId: u.id, path });
                emitted = true;
                const fallDmg = (drop - 1) * B.fallDamagePerLevel;
                this.emit({ t: 'fall', unitId: u.id, from: prevZ, to: u.z, damage: fallDmg });
                this.dealDamage(u, 'legs', fallDmg, { pierce: 99, source: 'fall' });
                if (land.hitUnit && alive(land.hitUnit)) this.dealDamage(land.hitUnit, 'torso', B.impactDamage, { pierce: 99, source: 'impact' });
                if (alive(u)) this.addStress(u, 8, 'fell');
                break;
            }
            const sameOcc = this.occupant(nx, ny, below.z);
            if (sameOcc && sameOcc !== u) {
                this.dealDamage(u, 'torso', B.impactDamage, { pierce: 99, source: 'impact' });
                break;
            }
            u.x = nx; u.y = ny; u.z = below.z;
            path.push({ x: u.x, y: u.y, z: u.z });
        }
        if (!emitted && path.length > 1) this.emit({ t: 'knockback', unitId: u.id, path });
    }

    pushBuilt(u, sx, sy, tiles) {
        const store = this.store, path = [{ x: u.x, y: u.y, z: u.z }], flung = !!this.act?.mods.fling; let fell = null, hurt = false, walls = 0;
        for (let i = 0; i < tiles && !hurt && !fell; i++) {
            const nx = u.x + sx, ny = u.y + sy, here = { x: u.x, y: u.y, z: u.z }; if (!store.inBounds(nx, ny, 0)) break;
            const below = store.surfaces(nx, ny).filter(q => q.z <= u.z + 0.5 && q.headroom >= 2).at(-1), level = below && u.z - below.z < 1 ? below : { x: nx, y: ny, z: u.z };
            let gap = store.between(here, level);
            if (gap.glass) { const changes = store.record(() => { for (const p of gap.panes) { store.breakPart(p); this.stats.voxelsDestroyed++; } }); if (changes.length) this.emit({ t: 'voxels', changes }); gap = store.between(here, level); }
            if (flung && walls < 3 && (gap.wall || gap.low - (u.z + 1) > 0.45) && smashThrough(this, here, level)) { walls++; gap = store.between(here, level); }
            const over = gap.low - (u.z + 1), drop = below ? u.z - below.z : 0;
            if (gap.wall || over > 0.45 && drop < 2 || drop <= 1 && this.occupant(nx, ny, level.z)) { hurt = true; break; }
            if (!below) break;
            if (drop > 1) { const spot = this.landing(u, nx, ny, below.z); fell = { from: u.z, spot }; u.x = spot.x; u.y = spot.y; u.z = spot.z; path.push({ x: u.x, y: u.y, z: u.z, fell: true }); break; }
            u.x = nx; u.y = ny; u.z = below.z; path.push({ x: u.x, y: u.y, z: u.z });
        }
        if (path.length > 1) this.emit({ t: 'knockback', unitId: u.id, path });
        if (fell) {
            const dmg = Math.round((fell.from - u.z - 1) * B.fallDamagePerLevel);
            this.emit({ t: 'fall', unitId: u.id, from: fell.from, to: u.z, damage: dmg, x: u.x, y: u.y });
            if (dmg > 0) this.dealDamage(u, 'legs', dmg, { pierce: 99, source: 'fall' });
            if (fell.spot.hit && alive(fell.spot.hit)) this.dealDamage(fell.spot.hit, 'torso', B.impactDamage, { pierce: 99, source: 'impact' });
            if (alive(u)) this.addStress(u, 8, 'fell');
        }
        if (hurt && tiles >= 2 || path.length > 3 || fell && fell.from - u.z > 1.2) this.floor(u);
        if (hurt || walls) this.dealDamage(u, 'torso', (hurt ? B.impactDamage : 0) + walls * 6, { pierce: 99, source: 'impact' });
        if (path.length > 1 && alive(u)) this.hazards.step(u);
    }

    settle(opts = {}) {
        const { fallen, removed } = settleUnsupported(this.store, opts);
        if (!removed) return [];
        this.stats.voxelsDestroyed += removed; this.stats.collapses = (this.stats.collapses || 0) + 1;
        const rubble = this.store.leaveRubble?.(fallen, s => this.units.some(u => alive(u) && Math.abs(u.x - s.x) < 2 && Math.abs(u.y - s.y) < 2)) || [];
        this.emit({ t: 'collapse', fallen, removed, rubble });
        this.bury(fallen);
        return fallen;
    }
    crushHits(pieces) {
        const hits = new Map();
        for (const f of pieces) {
            if (!f.box || !['floor', 'roof', 'wall', 'post'].includes(f.kind)) continue;
            for (const u of this.units) if (alive(u) && u.z + 2 < f.from + 0.9 && u.z + 1 >= f.to - 0.6 && u.x + 0.5 > f.box[0] - 0.3 && u.x + 0.5 < f.box[2] + 0.3 && u.y + 0.5 > f.box[1] - 0.3 && u.y + 0.5 < f.box[3] + 0.3) hits.set(u, (hits.get(u) || 0) + 1);
        }
        return hits;
    }
    crushDamage(n) { return Math.min(B.crushDamage * 2 + 2, B.crushDamage + 2 * (n - 1)); }
    bury(fallen) {
        const hits = this.crushHits(fallen);
        for (const u of this.units) if (hits.has(u) && alive(u)) {
            this.dealDamage(u, 'torso', this.crushDamage(hits.get(u)) * (this.act?.mods.crush || 1), { pierce: 2, source: 'crushed' });
            if (alive(u)) { this.addStress(u, 8, 'buried'); this.giveStatus(u, 'staggered', 1); }
        }
    }
    shoved(u) {
        for (let r = 1; r <= 3; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
            const s = this.store.surfaces(u.x + dx, u.y + dy).find(q => Math.abs(q.z - u.z) < 0.9 && q.headroom >= 2);
            if (!s || this.occupant(u.x + dx, u.y + dy, s.z)) continue;
            const from = u.z; u.x += dx; u.y += dy; u.z = s.z;
            this.emit({ t: 'fall', unitId: u.id, from, to: u.z, x: u.x, y: u.y });
            return true;
        }
        return false;
    }
    landing(u, x, y, z) {
        const at = (a, b, c) => this.units.find(o => o !== u && alive(o) && occupiedCells(o).some(q => q.x === a && q.y === b && Math.abs(q.z - c) < 0.9)), hit = at(x, y, z), from = { x, y, z };
        if (!hit) return { x, y, z };
        const walled = (a, b, c) => !!this.store.between && (Math.hypot(a - x, b - y) < 1.5 ? this.store.between(from, { x: a, y: b, z: c }).wall : !!castRay(this.store, { x: x + 0.5, y: y + 0.5, h: z + 2.2 }, { x: a + 0.5, y: b + 0.5, h: c + 2.2 }, { blocks: (s, p, q, r) => materialById(s.get(p, q, r)).solid }).hit);
        for (const [reach, up] of [[3, 0.6], [8, 0.6], [12, 9]]) for (let r = 1; r <= reach; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
            const s = this.store.surfaces(x + dx, y + dy).find(q => Math.abs(q.z - z) < up && q.headroom >= 2);
            if (s && !at(x + dx, y + dy, s.z) && !walled(x + dx, y + dy, s.z)) return { x: x + dx, y: y + dy, z: s.z, hit };
        }
        return { x, y, z, hit };
    }
    walkerDrop(u) {
        const from = u.z, blocked = c => { const o = this.occupant(c.x, c.y, c.z); return o && o.id !== u.id; }, fits = p => walkerFits(this.store, u, p, blocked), built = !!this.store.build, list = this.store.surfaces(u.x, u.y);
        const around = (z, reach, up, down) => { for (let r = 0; r <= reach; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
            const s = this.store.surfaces(u.x + dx, u.y + dy).filter(q => q.z <= z + up && q.z >= z - down).reverse().find(q => fits({ x: u.x + dx, y: u.y + dy, z: q.z }));
            if (s) return { x: u.x + dx, y: u.y + dy, z: s.z };
        } return null; };
        const floor = built ? list.filter(q => q.z <= from + 0.6).at(-1) : null; let to = null;
        if (built) to = floor ? around(floor.z, 4, 0.6, 0.6) : around(from, 4, 0.9, 99);
        else { for (let z = from - 1; z >= 0 && !to; z--) if (fits({ x: u.x, y: u.y, z })) to = { x: u.x, y: u.y, z }; to ||= around(from, 4, 0.9, 99); }
        const under = to ? null : list.filter(q => q.z <= from + 0.6).at(-1);
        if (under && Math.abs(from - under.z) < 0.05) return;
        if (under) to = { x: u.x, y: u.y, z: under.z };
        if (!to) { this.dealDamage(u, 'torso', u.maxHp + 100, { pierce: 99, source: 'fall' }); return; }
        u.x = to.x; u.y = to.y; u.z = to.z; u.footprint = occupiedCells(u, { x: u.x, y: u.y, z: u.z }, this.store);
        this.emit({ t: 'fall', unitId: u.id, from, to: u.z, x: u.x, y: u.y });
        if (from - u.z > 1) this.dealDamage(u, 'legs', Math.round((from - u.z - 1) * B.fallDamagePerLevel), { pierce: 99, source: 'fall' });
    }
    checkFalls() {
        this.settleObjective();
        for (const u of this.units.filter(alive)) {
            if(WALKERS[u.type]&&walkerFits(this.store,u))continue;
            const here = this.store.surfaces(u.x, u.y).find(s => s.z === u.z);
            if (here && here.headroom >= 2 && !WALKERS[u.type]) continue;
            if(WALKERS[u.type]){this.walkerDrop(u);continue;}
            const below = this.store.surfaces(u.x, u.y).filter(s => s.z < u.z && s.headroom >= 2).at(-1);
            const above = this.store.surfaces(u.x, u.y).filter(s => s.z > u.z && s.z <= u.z + 2 && s.headroom >= 2)[0];
            const from = u.z;
            if (!here && below) {
                const spot = this.landing(u, u.x, u.y, below.z); u.x = spot.x; u.y = spot.y; u.z = spot.z;
                const levels = from - u.z;
                this.emit({ t: 'fall', unitId: u.id, from, to: u.z, x: u.x, y: u.y });
                if (levels > 1) this.dealDamage(u, 'legs', Math.round((levels - 1) * B.fallDamagePerLevel), { pierce: 99, source: 'fall' });
                if (spot.hit && alive(spot.hit)) this.dealDamage(spot.hit, 'torso', B.impactDamage * 2, { pierce: 99, source: 'impact' });
                this.addStress(u, 8, 'fell');
            } else if (above) {
                u.z = above.z;
                this.emit({ t: 'fall', unitId: u.id, from, to: u.z });
                this.dealDamage(u, 'torso', B.crushDamage, { pierce: 99, source: 'crushed' });
            } else if (!here && this.shoved(u)) {
                continue;
            } else if (!here) {
                this.emit({ t: 'fall', unitId: u.id, from, to: -1 });
                this.kill(u, 'fall');
            }
        }
    }

    doOverwatch(u, intent) {
        const w = armOf(u, intent.weaponId || u.weapon);
        u.overwatch = watchSector(u, intent.toward, w.id);
        u.reactionsLeft = 1 + this.formations.extraReactions(u);
        u.facing = facingToward(u.overwatch.dx, u.overwatch.dy);
        u.ap = 0; u.moveOnlyAp = 0;
        this.emit({ t: 'overwatch', unitId: u.id, ...u.overwatch });
        this.formations.onOverwatch(u);
        u.reactionsLeft += perksOf(u).reactions;
    }
    doAbility(u, intent) {
        const a = skillOf(u, intent.abilityId);
        const cost = this.skillCost(u, a), own = !a.relic && !a.commander && !a.support && !a.squad, perk = perksOf(u);
        u.will -= cost.wp; u.ap -= a.ap;
        if (own && perk.echo) u.buffs.echo = true;
        if (own && perk.stride && !u.buffs.stride) { u.buffs.stride = true; u.moveOnlyAp += 1; }

        if (a.id !== 'suppress' && !a.commander && !a.support) this.emit({ t: 'cutin', unitId: u.id, kind: 'skill', abilityId: a.id, targetIds: intent.targetId ? [intent.targetId] : [] });
        this.emit({ t: 'ability', unitId: u.id, abilityId: a.id });
        if (cost.hp) { u.hp -= cost.hp; u.parts.torso.hp = Math.max(1, Math.min(u.parts.torso.hp, u.hp)); this.emit({ t: 'damage', unitId: u.id, part: 'torso', amount: cost.hp, element: null, source: 'blood_ledger', armor: u.parts.torso.armor }); }
        const second = own && perk.twin ? this.secondTarget(u, a, intent) : null;
        if (a.commander || a.support || a.squad) { this.useSkill(u, a, intent); return; }
        if (a.wreck) this.spendRuin(ruinCost(u, a));
        acting(this, u, 'skill', act => {
            this.useSkill(u, a, intent);
            if (second && alive(u)) this.useSkill(u, a, { ...intent, targetId: second.id });
            if (!act) return;
            const m = act.mods, spare = this.friendsOf(u).map(o => o.id);
            if (m.voice && alive(u) && !['swap_places', 'glass_hour', 'grapple', 'skyfall'].includes(a.id)) { if (a.id === 'demolish') u.buffs.demolishLeft = (u.buffs.demolishLeft || 1) * 2; else this.useSkill(u, a, intent); }
            if (!alive(u)) return;
            const here = { x: u.x + 0.5, y: u.y + 0.5, h: u.z + 1.6 }, t = intent.targetId ? this.unit(intent.targetId) : null, to = intent.to?.z != null ? intent.to : null;
            const at = t ? { x: t.x + 0.5, y: t.y + 0.5, h: t.z + 1.6 } : to && Math.hypot(to.x - u.x, to.y - u.y) > 1 ? { x: to.x + 0.5, y: to.y + 0.5, h: to.z + 1.6 } : here;
            if (m.quake) { this.emit({ t: 'pulse', unitId: u.id, x: u.x, y: u.y, z: u.z, radius: 3 }); release(this, act, { radius: 3.2, damage: 5, power: 24, knockback: 1 }, [here], { dir: FACING_VEC[u.facing], skip: spare }); }
            else if (m.boom && !a.wreck) release(this, act, { radius: 1.6, damage: 5, power: 14, knockback: 1 }, [at], { dir: heading(here, at) || FACING_VEC[u.facing], skip: spare });
        }, { force: !!a.wreck });
    }
    secondTarget(u, a, intent) {
        const first = this.unit(intent.targetId);
        if (!first || a.id === 'swap_places' || !(a.targeting === 'ally' || a.targeting === 'enemy' || a.id === 'suppress')) return null;
        const { ap, will, hp } = u;
        Object.assign(u, { ap: 99, will: 99, hp: 999 });
        const others = this.units.filter(o => alive(o) && o.id !== first.id && o.side === first.side && !this.validate({ type: 'ability', unitId: u.id, abilityId: a.id, targetId: o.id })).sort((p, q) => this.distance(first, p) - this.distance(first, q) || (p.id < q.id ? -1 : 1));
        Object.assign(u, { ap, will, hp });
        return others[0] || null;
    }
    useSkill(u, a, intent) {
        if(a.intel){executeIntel(this,u,intent);return;}
        if (a.wreck) { executeWreck(this, u, a, intent, this.act); return; }
        if (a.world) { executeWorldSkill(this, u, a, intent); return; }
        if (a.strange) { useStrange(this, u, a, intent); return; }
        switch (a.id) {
            case 'killstreak_strike':this.supportUsed++;this.strikeReadyAt=this.round+10;commanderStrike(this,u,intent.to,intent.dir??null);break;
            case 'recon_scan': this.reconScan(u, a); break;
            case 'launch_drone': this.launchDrone(u, a); break;
            case 'earth_cover': {
                const t = intent.to;
                const squares = a.wide ? hedgeSquares(this, u, t) : [t];
                const changes = this.store.record(() => { for (const s of squares) for (let h = 1; h <= (a.tall ? 2 : 1); h++) this.store.set(s.x, s.y, s.z + h, MAT.drystone); });
                this.emit({t:'voxels', changes});
                break;
            }
            case 'smash': {

                const t = intent.to, floor = t.z;
                this.stats.smashes = (this.stats.smashes || 0) + 1;
                for (const [h, damage] of [[t.z + 1.6, 12], [t.z + 3.1, 0]])
                    this.explode({ x: t.x + 0.5, y: t.y + 0.5, h, radius: 1.7, power: B.smashVoxelDamage, damage, knockback: damage ? 2 : 0, by: u.id, excludeUnits: [u.id], blunt: true, canDamage: (x, y, z) => z > floor });
                this.noise(t.x, t.y, t.z, 16, u);
                break;
            }
            case 'water_mend': {
                const t = this.unit(intent.targetId), amount = Math.min(a.heal, t.maxHp-t.hp);
                t.hp += amount;
                if (!t.parts.torso.disabled) t.parts.torso.hp = Math.min(t.parts.torso.max, t.parts.torso.hp + amount);
                removeStatus(t,'burning');
                removeStatus(t,'bleeding');
                if (a.chill) this.giveStatus(t, 'chilled', 1); else this.giveStatus(t,'wet',1);
                this.emit({t:'heal',unitId:t.id,sourceId:u.id,amount});
                break;
            }
            case 'dash':
                u.moveOnlyAp += a.steps || 1;
                if (a.smoke) this.emit({ t: 'smoke', x: u.x + 0.5, y: u.y + 0.5, h: u.z + 1, radius: a.smoke, cells: this.field.addSmoke(u.x, u.y, Math.floor(u.z + 1), a.smoke, 2) });
                break;
            case 'quick_aim': {
                u.buffs.quickAim = true;
                if (a.cut) { u.buffs.quickCut = a.cut; u.buffs.wild = a.wild; }
                const w = armOf(u, u.weapon);
                if (a.reload && w.ammo && !w.boltAction && u.ammo[w.id] < w.ammo) { const rounds = consumeAmmo(u, w, Math.min(w.ammo - u.ammo[w.id], reserveAmmo(u, w))); u.ammo[w.id] += rounds; this.emit({ t: 'reload', unitId: u.id, weaponId: w.id, rounds }); }
                break;
            }
            case 'deadeye': u.buffs.deadeye = true; if (a.focus) u.buffs.focus = a.focus; if (a.pierce) u.buffs.calledShot = a.pierce; break;
            case 'demolish': u.buffs.demolish = true; if (a.power) u.buffs.demolishPower = a.power; if (a.uses) u.buffs.demolishLeft = a.uses; break;
            case 'brace':
                for (const o of a.radius ? this.friendsOf(u).filter(o => alive(o) && this.distance(o, u) <= a.radius) : [u]) this.giveStatus(o, 'braced', 1);
                u.moveOnlyAp += a.step || 0;
                break;
            case 'rally':
                for (const ally of this.friendsOf(u)) if (this.distance(ally, u) <= a.radius) { this.addStress(ally, -25, 'rally'); ally.will = Math.min(ally.maxWill, ally.will + 1); if (a.step && ally !== u) ally.moveOnlyAp += a.step; if (a.clear) for (const id of ['panicked', 'suppressed']) removeStatus(ally, id); }
                break;
            case 'suppress': {
                const target = this.unit(intent.targetId);
                const supW = this.suppressor(u);
                if (target && alive(target) && supW) {
                    this.emit({ t: 'cutin', unitId: u.id, kind: 'burst', weaponId: supW.id, targetIds: [target.id] });
                    this.fireWeapon(u, supW, { unitId: target.id, part: 'torso' }, { suppress: true });
                    if (alive(target)) { u.suppressing = target.id; this.giveStatus(target, 'suppressed', 2); if (a.pin) { this.giveStatus(target, 'chilled', 2); this.giveStatus(target, 'chilled', 2); } }
                    if (a.rake) for (const o of this.enemiesOf(u)) if (o !== target && alive(o) && this.distance(o, target) <= a.rake) this.giveStatus(o, 'suppressed', 2);
                }
                break;
            }
            case 'mark_target': {
                const target = this.unit(intent.targetId);
                if (target && alive(target)) this.giveStatus(target, 'marked', STATUS_DEFS.marked.rounds);
                break;
            }
            case 'field_shield': {
                for (const ally of this.friendsOf(u)) {
                    if (alive(ally) && this.distance(ally, u) <= a.radius) this.giveStatus(ally, 'braced', 1);
                }
                break;
            }
        }
    }

    suppressor(u) { return armOf(u, ['lmg', 'crank_gun', 'squad_mg', 'thunderhead', 'repeater', 'battle_rifle'].find(id => u.weapons.includes(id))) || null; }
    demolishPower(u) { return u?.buffs.demolish ? u.buffs.demolishPower || 2 : 1; }
    spendDemolish(u) { if (!u.buffs.demolish) return; u.buffs.demolishLeft = (u.buffs.demolishLeft || 1) - 1; if (u.buffs.demolishLeft <= 0) u.buffs.demolish = false; }

    breachPoints(u) {
        const out = [];
        for (const r of this.mission.buildings || []) for (const d of r.doors) {
            const id = this.store.get(d.x, d.y, d.z + 1);
            if (id !== MAT.door) continue;
            if (Math.max(Math.abs(d.x - u.x), Math.abs(d.y - u.y)) > 2 || Math.abs(d.z - u.z) > 1) continue;
            const room = this.roomBeyond(d, u);
            if (room >= 0) out.push({ x: d.x, y: d.y, z: d.z, roomId: room, entry: 'door' });
        }
        if(itemCount(u,'breach_charge')>0)for(const [dx,dy] of [[1,0],[-2,0],[0,1],[0,-2]]) {
            const d={x:u.x+dx,y:u.y+dy,z:u.z,entry:'floor'};
            if(this.validFloorBreach(d))out.push(d);
        }
        return out;
    }
    validFloorBreach(d) {
        if(!isSquare(this.store,d)||d.z<3)return false;
        for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++) {
            const x=d.x+dx,y=d.y+dy,m=this.store.material(x,y,d.z);
            if(!this.store.inBounds(x,y,d.z)||!['oak_floor','concrete','ceramic','grate','stone_floor','plank','carpet','tile_dark'].includes(m.key)||!Number.isFinite(m.hp))return false;
            const room=this.mission.rooms[this.store.roomAt(x,y,d.z-1)];if(room?.gameplay===false)return false;
            if(!this.store.surfaces(x,y).some(s=>s.z>=d.z-4&&s.z<=d.z-2&&s.headroom>=2))return false;
        }
        return true;
    }
    roomBeyond(d, u) {
        const mine = this.roomOf(u);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const r = this.store.roomAt(d.x + dx, d.y + dy, d.z + 1);
            if (r >= 0 && r !== mine && this.mission.rooms[r]?.gameplay !== false) return r;
        }
        return -1;
    }
    validateBreach(intent) {
        const d = intent.door; if (!d) return 'no_door';
        const ids = intent.unitIds?.length ? intent.unitIds : [intent.unitId];
        if (new Set(ids).size !== ids.length || !ids.includes(intent.unitId)) return 'bad_intent';
        const units = ids.map(id => this.unit(id));
        if (intent.by && intent.by !== '*' && units.some(u => u && u.owner !== intent.by)) return 'not_your_unit';
        if (units.some(u => !u || !alive(u) || u.side !== this.activeSide || u.ap < 1)) return 'no_ap';
        if(intent.entry==='floor') {
            if(units.length!==1)return 'bad_intent';
            if(!itemCount(units[0],'breach_charge'))return 'no_item';
            if(Math.max(Math.abs(d.x-units[0].x),Math.abs(d.y-units[0].y))>2||d.z!==units[0].z)return 'not_adjacent';
            return this.validFloorBreach(d)?null:'no_door';
        }
        const doorId = this.store.get(d.x, d.y, d.z + 1);
        if (intent.entry === 'charge') {
            if (!units.some(u => itemCount(u,'breach_charge') > 0)) return 'no_item';
            if (doorId === AIR) return 'no_door';
        } else if (doorId !== MAT.door) return 'no_door';
        if (units.some(u => Math.max(Math.abs(d.x - u.x), Math.abs(d.y - u.y)) > 2 || Math.abs(d.z - u.z) > 1)) return 'not_adjacent';
        if (this.roomBeyond(d, units[0]) < 0) return 'no_door';
        return null;
    }
    doBreach(intent) {
        const d = intent.door;
        const ids = intent.unitIds?.length ? intent.unitIds : [intent.unitId];
        const units = ids.map(id => this.unit(id));
        if(intent.entry==='floor') {
            const u=units[0];u.ap--;consumeItem(u,'breach_charge');this.stats.breaches++;
            const changes=this.store.record(()=>{for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++)this.store.set(d.x+dx,d.y+dy,d.z,AIR);this.settle();});
            this.stats.voxelsDestroyed+=4;this.emit({t:'voxels',changes});this.emit({t:'breach',door:d,unitIds:[u.id],entry:'floor'});this.noise(d.x,d.y,d.z,14,u);this.checkFalls();return;
        }
        const roomId = this.roomBeyond(d, units[0]);
        const room = this.mission.rooms[roomId];
        this.stats.breaches++;
        this.emit({ t: 'cutin', unitId: units[0].id, kind: 'breach', group: units.map(u => u.id), targetIds: [] });
        const formationBonus = this.formations.breachNoiseMult(units[0]);
        if (intent.entry === 'charge') {
            const carrier = units.find(u => itemCount(u,'breach_charge') > 0);
            consumeItem(carrier,'breach_charge');
            this.detonate(THROWABLES.breach_charge, { x: d.x + 0.5, y: d.y + 0.5, h: d.z + 1.5 }, carrier, { excludeUnits: ids });
        } else {
            const changes = this.store.record(() => { for (let k = 1; k <= 2; k++) if (this.store.get(d.x, d.y, d.z + k) === MAT.door) this.store.set(d.x, d.y, d.z + k, MAT.door_open); });
            this.emit({ t: 'door', x: d.x, y: d.y, z: d.z, open: true, unitId: units[0].id });
            this.emit({ t: 'voxels', changes });
            this.noise(d.x, d.y, d.z, 12 * formationBonus, units[0]);
        }
        this.revealRoom(roomId, units[0]);

        const defenders = this.units.filter(e => alive(e) && e.side !== units[0].side && this.roomOf(e) === roomId);
        for (const e of defenders) {
            if (!e.alerted) { this.giveStatus(e, 'surprised', 1); e.overwatch = null; }
        }
        this.alertGroup(defenders.map(e => e.group), 'breach');
        this.emit({ t: 'breach', door: d, roomId, unitIds: units.map(u => u.id), entry: intent.entry || 'door', defenders: defenders.map(e => e.id) });

        const cells = (room?.cells || []).map(([x, y]) => ({ x, y, z: room.floorZ }))
            .sort((a, b) => Math.hypot(a.x - d.x, a.y - d.y) - Math.hypot(b.x - d.x, b.y - d.y));
        for (const u of units) {
            if (!alive(u)) continue;
            u.ap -= 1;
            const search = this.reach(u, 12);
            const cell = cells.find(c => search.costs.has(nodeKey(c)) && !this.occupant(c.x, c.y, c.z));
            if (cell) {
                const path = pathTo(search, nodeKey(cell));
                const walked = [path[0]],reacted=new Set();
                for (let i = 1; i < path.length && alive(u); i++) { this.openDoorsOnStep(u, path[i - 1], path[i]); Object.assign(u, path[i]); walked.push(path[i]); this.checkReactions(u, walked, reacted); if (this.strayed(u, path[i])) break; }
                this.emit({ t: 'move', unitId: u.id, path: walked, ap: 1, breach: true });
            }
            if (!alive(u)) continue;
            const targets = defenders.filter(e => alive(e) && this.sees(u, e)).sort((a, b) => a.hp - b.hp);
            const w = WEAPONS[u.weapon];
            if (targets.length && w.kind === 'ballistic' && (u.ammo[w.id] ?? 0) >= (w.perShot || 1)) {
                this.fireWeapon(u, w, { unitId: targets[0].id, part: 'torso' }, { breach: true });
            }
        }
        if (units[0]?.side === 'player') this.breakConcealment(units[0], 'breach');
        this.formations.onBreach(units);
    }

    burnFuses() {
        for (const f of this.fuses.splice(0)) {
            const u = this.unit(f.by), t = THROWABLES[f.item];
            acting(this, u, 'throw', a => { if (a) { a.from2 = f.from; throwBlast(this, a, t, { x: f.x, y: f.y, h: f.h }, { armed: true }); } else this.detonate(t, { x: f.x, y: f.y, h: f.h }, u); });
        }
        this.settleLater();
    }
    hearers(x, y, z, r) { return [...new Set(this.units.filter(e => alive(e) && e.side === 'enemy' && Math.hypot(e.x - x, e.y - y, e.z - z) <= r).map(e => e.band))].sort(); }
    noise(x, y, z, radius, by, hidden = false) {
        if (!radius) return;
        radius *= this.hazards.noise * (by ? perksOf(by).noise : 1);
        if (by && !hidden && by.side === 'player' && this.units.some(e => alive(e) && e.side === 'enemy' && Math.hypot(e.x - x, e.y - y, e.z - z) <= radius))
            this.enemyIntel[by.id] = { x, y, z, round: this.round, source: 'heard', ...(this.mixed ? { bands: this.hearers(x, y, z, radius) } : {}) };
        const groups = [], heard = new Set();

        const loud = radius >= 10, reach = loud ? radius * 1.75 : radius;
        for (const e of this.units) {
            if (!alive(e) || (by && !foes(e, by)) || e.side !== 'enemy') continue;
            let r = 1;
            const room = this.store.roomAt(e.x, e.y, e.z + 1);
            if (room >= 0 && room !== this.store.roomAt(x, y, z + 1)) r = 0.6;
            const d = Math.hypot(e.x - x, e.y - y, e.z - z);
            if (d <= radius * r && !e.alerted && by?.side !== 'enemy') groups.push(e.group);
            if (d <= reach * r && (loud || !e.alerted)) heard.add(e.group);
        }
        if (heard.size && !hidden) {
            const ids = [];
            for (const e of this.units) if (alive(e) && e.side === 'enemy' && heard.has(e.group) && (!by || foes(e, by))) { e.investigate = { x, y, z, round: this.round, reached: false, loud }; ids.push(e.id); }
            this.emit({ t: 'heard', unitIds: ids, at: { x, y, z }, loud, radius: reach });
        }
        if (groups.length) this.alertGroup(groups, 'noise');
    }

    dronesOf(u) { return this.units.filter(d => d.drone && alive(d) && d.techId === u.id); }

    droneSpot(u) {
        for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
            const x = u.x + dx, y = u.y + dy;
            if (!this.store.inBounds(x, y, u.z)) continue;
            const c = this.store.surfaces(x, y).find(c => Math.abs(c.z - u.z) <= 1 && c.headroom >= 2);
            if (c && !this.occupant(x, y, c.z) && this.sightLine(this.eye(u), { x: x + .5, y: y + .5, h: c.z + 1.5 })) return { x, y, z: c.z };
        }
        return null;
    }
    launchDrone(u, a) {
        const at = this.droneSpot(u); if (!at) return;
        const id = `d${this.units.length}`;
        const d = createUnit('search_drone', 'enemy', at, id, { group: u.group, facing: u.facing, extra: { alerted: u.alerted, techId: u.id, home: { x: u.x, y: u.y, z: u.z }, investigate: u.investigate ? { ...u.investigate } : null } });
        d.ap = 0;
        this.units.push(d);
        u.droneReadyAt = this.round + (a.cooldown ?? 3);
        this.emit({ t: 'spawn', unitId: id, side: 'enemy', unitType: 'search_drone', by: u.id });
        this.noise(u.x, u.y, u.z, 3, u);
    }

    senseAround(at, by, { id, detects: range }) {
        const contacts = this.units.filter(e => alive(e) && e.side !== by.side && Math.hypot(e.x + 0.5 - at.x, e.y + 0.5 - at.y) <= range).map(e => this.roughly(e, 2.2, `${id}:${this.round}`));
        contacts.sort((p, q) => p.x - q.x || p.y - q.y || p.z - q.z);
        this.emit({ t: 'scan', sense: 'guess', unitId: by.id, itemId: id, contacts, range, round: this.round, until: this.round + 1 });
    }
    roughly(e, r, salt) {
        const h = hashString(`${e.id}:${salt}`) >>> 0, ang = (h % 3600) / 3600 * Math.PI * 2, off = ((h >>> 12) % 1000) / 1000 * (r - 0.8);
        return { x: Math.round(e.x + Math.cos(ang) * off), y: Math.round(e.y + Math.sin(ang) * off), z: e.z, r, drone: !!e.drone };
    }
    reconScan(u, a) {
        this.scanReadyAt = this.round + Math.max(1, (a.cooldown ?? 3) + perksOf(u).scan);
        const contacts = [];
        for (const e of this.enemiesOf(u)) {
            if (this.distance(u, e) > a.range) continue;
            contacts.push(this.roughly(e, a.radius, `scan:${this.round}:${u.id}`));
        }
        contacts.sort((p, q) => p.x - q.x || p.y - q.y || p.z - q.z);
        this.emit({ t: 'scan', sense: 'guess', unitId: u.id, contacts, range: a.range, round: this.round, until: this.round + 2 });
    }
    alertGroup(groups, why) {
        const set = new Set(groups);
        const woke = [];
        for (const e of this.units) if (alive(e) && !e.alerted && set.has(e.group) && e.side === 'enemy') { e.alerted = true; woke.push(e.id); }
        if (woke.length) this.emit({ t: 'alert', unitIds: woke, why });
    }
    scatterPod(group) {
        const enemies=this.unitsOf('enemy').filter(e=>e.group===group&&!e.scattered);
        if(!enemies.length)return;
        enemies.forEach(e=>{e.scattered=true;e.alerted=true;e.overwatch=null;});
        this.emit({t:'discovery',group,unitIds:enemies.map(e=>e.id)});

        const seenPlayers=this.unitsOf('player').filter(p=>alive(p)&&enemies.some(e=>this.sees(e,p)||this.sees(p,e)));
        const fallbackPlayers=seenPlayers.length?seenPlayers:this.unitsOf('player').filter(p=>alive(p)&&enemies.some(e=>this.distance(e,p)<=B.sightRange));
        const taken=[];
        for(const e of enemies) {
            const watchers=fallbackPlayers.filter(p=>this.sees(e,p)||this.distance(p,e)<=B.sightRange);
            const target=(watchers.length?watchers:fallbackPlayers).sort((a,b)=>this.distance(e,a)-this.distance(e,b)||(a.id<b.id?-1:a.id>b.id?1:0))[0];
            if(!target)continue;
            const room=this.roomOf(e);
            const search=WALKERS[e.type]?walkerReach(this,e,6):reachable(this.store,{x:e.x,y:e.y,z:e.z},6,PROFILE,{vault:false,blocked:c=>{
                const o=this.occupant(c.x,c.y,c.z),r=this.store.roomAt(c.x,c.y,c.z+1);
                return (o&&o.id!==e.id)||this.store.get(c.x,c.y,c.z+1)===MAT.door||(r>=0&&r!==room&&!this.revealedRooms.has(r));
            }});
            const score=c=>{
                let cover=coverAgainst(this.store,c.x,c.y,c.z,target.x,target.y,target.z)*10;
                for(const p of watchers)if(p!==target&&coverAgainst(this.store,c.x,c.y,c.z,p.x,p.y,p.z)===COVER.NONE)cover-=6;
                const crowd=taken.filter(t=>t.z===c.z&&Math.max(Math.abs(t.x-c.x),Math.abs(t.y-c.y))<2).length;
                return cover+Math.min(10,this.distance(c,target))-.2*(search.costs.get(nodeKey(c))||0)-crowd*8;
            };
            const candidates=[...search.nodes.values()].filter(c=>(c.x!==e.x||c.y!==e.y||c.z!==e.z)&&this.distance(c,target)>2)
                .sort((a,b)=>score(b)-score(a)||a.z-b.z||a.y-b.y||a.x-b.x);
            const dest=candidates[0];if(!dest)continue;taken.push(dest);
            const path=pathTo(search,nodeKey(dest)),walked=[path[0]],kinds=[],leaps=[];
            const event=this.emit({t:'move',unitId:e.id,path:walked,kinds,ap:0,scatter:true});
            for(let i=1;i<path.length&&alive(e);i++) {
                const kind=WALKERS[e.type]&&path[i].z!==path[i-1].z?'climb':stepKind(this.store,path[i-1],path[i]);kinds.push(kind);leaps.push(leapOf(this.store,path[i-1],path[i],kind));this.breakGlassOnStep(e,path[i-1],path[i],kind);e.facing=facingToward(path[i].x-e.x,path[i].y-e.y);Object.assign(e,path[i]);if(WALKERS[e.type])e.footprint=occupiedCells(e,{x:e.x,y:e.y,z:e.z},this.store);walked.push(path[i]);this.checkReactions(e,walked);if(this.strayed(e,path[i]))break;
            }
            event.kinds=kinds.slice(0,walked.length-1);if(leaps.some(Boolean))event.leaps=leaps.slice(0,walked.length-1);
        }
    }
    breakConcealment(by = null, why = 'compromised') {
        if (!this.squadConcealed) return;
        this.squadConcealed = false;
        this.emit({ t: 'concealBroken', unitId: by?.id || null, why });
        this.updateVisibility({ interior: false });
    }
    spotsPlayer(e,p) {
        if(!this.sees(e,p))return false;
        if(this.squadConcealed && !e.alerted && this.distance(e,p)>detectionRadiusFor(this,e,p))return false;
        if(!this.intelMode || e.alerted || this.distance(e,p)<=2)return true;
        const [fx,fy]=FACING_VEC[e.facing]||[0,1],dx=p.x-e.x,dy=p.y-e.y;
        return dx*fx+dy*fy >= Math.hypot(dx,dy)*Math.hypot(fx,fy)*.5;
    }
    updateVisibility({initial=false,interior=true}={}) {
        const seen=this.visibleTo('player'),groups=[];
        let compromisedBy=null;
        for(const e of this.unitsOf('enemy'))if(!e.alerted&&this.unitsOf('player').some(p=>this.spotsPlayer(e,p))){groups.push(e.group);compromisedBy ||= e;}

        for(const d of this.unitsOf('enemy'))if(d.drone&&this.unitsOf('player').some(p=>this.sees(d,p))){compromisedBy ||= d;for(const e of this.unitsOf('enemy'))if(!e.alerted&&this.distance(e,d)<=14)groups.push(e.group);}
        if(compromisedBy && this.squadConcealed){this.squadConcealed=false;this.emit({t:'concealBroken',unitId:compromisedBy.id,why:compromisedBy.drone?'drone':'spotted'});}
        for(const id of seen){const e=this.unit(id);if(e&&!e.alerted&&!this.intelMode&&!this.squadConcealed)groups.push(e.group);if(initial&&e)e.scattered=true;}
        if(groups.length){this.alertGroup(groups,'spotted');if(this.intelMode)this.detected=true;}
        this.visible=seen;
        if(!initial&&!this.squadConcealed)for(const group of [...new Set([...seen].map(id=>this.unit(id).group))])if(!this.intelMode||this.unit([...seen].find(id=>this.unit(id).group===group))?.alerted)this.scatterPod(group);
        this.visible=this.visibleTo('player');
        if(interior)this.updateInteriorVision();
    }

    updateInteriorVision() {
        const seen=new Set(),observers=this.unitsOf('player').map(u=>({u,eye:this.eye(u)}));
        for(const room of this.mission.rooms||[])for(const [x,y] of room.cells) {
            const cell={x,y,z:room.floorZ};
            if(observers.some(({u,eye})=>this.distance(u,cell)<=this.sightRange(u,cell) && (this.sightLine(eye,{x:x+.5,y:y+.5,h:cell.z+2.05})||this.sightLine(eye,{x:x+.5,y:y+.5,h:cell.z+1.3}))))seen.add(`${x},${y},${cell.z}`);
        }
        const old=this.visibleInterior||new Set();
        if(old.size!==seen.size||[...seen].some(k=>!old.has(k)))this.emit({t:'vision',cells:[...seen]});
        this.visibleInterior=seen;
    }

    recordSightings() {
        const watchers = this.unitsOf('enemy').filter(e => e.alerted);
        if (!watchers.length) return;
        for (const p of this.unitsOf('player')) {
            if (this.mixed) { const by = [...new Set(watchers.filter(e => this.sees(e, p)).map(e => e.band))].sort(); if (by.length) { this.enemyIntel[p.id] = { x: p.x, y: p.y, z: p.z, round: this.round, source: 'seen', bands: by }; continue; } }
            else if (watchers.some(e => this.sees(e, p))) { this.enemyIntel[p.id] = { x: p.x, y: p.y, z: p.z, round: this.round, source: 'seen' }; continue; }

            const m = this.enemyIntel[p.id];
            if (m && m.source !== 'lost' && watchers.some(e => Math.hypot(e.x - m.x, e.y - m.y) <= 2 && Math.abs(e.z - m.z) <= 1)) m.source = 'lost';
        }
        for (const id of Object.keys(this.enemyIntel)) { const p = this.unit(id); if (!p || !alive(p)) delete this.enemyIntel[id]; }
    }

    recordTurnEnds(side = 'player') {
        const s = this.stats.sideTurnEnds?.[side] || this.stats.turnEnds;
        const datum = this.mission?.meta?.streetDatum ?? 1;
        for (const u of this.unitsOf(side)) {
            if (u.drone) continue;
            if (u.z > datum) s.highGround = (s.highGround || 0) + 1;
            if (this.roomOf(u) >= 0) s.indoor = (s.indoor || 0) + 1;
            const seen = this.visibleEnemies(u);
            if (!seen.length) {
                s.unseen++;
                if (side === 'player' && s !== this.stats.turnEnds) this.stats.turnEnds.unseen++;
                continue;
            }
            const worst = Math.min(...seen.map(e => coverAgainst(this.store, u.x, u.y, u.z, e.x, e.y, e.z)));
            if (worst > COVER.NONE) {
                s.inCover++;
                if (side === 'player' && s !== this.stats.turnEnds) this.stats.turnEnds.inCover++;
            } else {
                s.exposed++;
                if (side === 'player' && s !== this.stats.turnEnds) this.stats.turnEnds.exposed++;
            }
        }
    }
    weaponStats(id) { return this.stats.weapons[id] ||= { shots: 0, projectiles: 0, hits: 0, damage: 0, kills: 0, ap: 0, voxels: 0, headshots: 0 }; }

    hash() {
        const health = this.store.healthHash();
        const state = { squadConcealed:this.squadConcealed, supportUsed:this.supportUsed,strikeReadyAt:this.strikeReadyAt,scanReadyAt:this.scanReadyAt,marks:this.store.marksSnapshot?.(),markers:this.markers,squareCorners:[...this.store.squareCorners].sort(),curveCells:[...this.store.curveCells].sort(([a],[b])=>a<b?-1:a>b?1:0),windowOpenings:[...this.store.windowOpenings].sort(([a],[b])=>a<b?-1:a>b?1:0), intelMode:this.intelMode, asyncCoop:this.asyncCoop, personalTurns:this.personalTurns,supportReady:this.supportReady,supportChoices:this.supportChoices,contacts:this.contacts,drones:this.drones,detected:this.detected,refreshOwner:this.refreshOwner, units: this.units, round: this.round, activeSide: this.activeSide, outcome: this.outcome,
            revealedRooms: [...this.revealedRooms].sort((a, b) => a - b), field: this.field.snapshot(), ...(this.hazards.on && (this.hazards.weatherId || this.hazards.kinds.length || this.hazards.vines) ? { hazards: this.hazards.snapshot() } : {}),
            formations: this.formations.snapshot(), nextFormationId: this.formations.nextId,
            ...(this.fuses.length ? { fuses: this.fuses } : {}), ...(this.ruinSpent ? { ruinSpent: this.ruinSpent } : {}), objective: this.objective, enemyIntel: this.enemyIntel, aiTuning: this.aiTuning, rng: this.rng.state, debugEnabled: this.debugEnabled, controllers: this.controllers, seq: this.seq };
        return `${this.store.hash()}:${(health >>> 0).toString(16)}:${hashString(JSON.stringify(state)).toString(16)}`;
    }
}

function coverAgainstAll(battle, to, u) {
    let worst = 2;
    const chest = { x: to.x + 0.5, y: to.y + 0.5, h: to.z + 1 + CHEST };
    for (const e of battle.enemiesOf(u)) {
        if (u.side === 'player' && !battle.visible?.has(e.id)) continue;
        if (battle.distance(e, to) > battle.sightRange(e, to)) continue;
        if (!battle.sightLine(battle.eye(e), chest)) continue;
        worst = Math.min(worst, coverAgainst(battle.store, to.x, to.y, to.z, e.x, e.y, e.z));
    }
    return worst;
}
