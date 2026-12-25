import { WALKERS, occupiedCells } from './Walker.js';
import { WEAPONS, THROWABLES } from '../content/weapons.js';
import { FIRE_MODES, fireModes, shotRange } from './FireControl.js';
import { ABILITIES } from '../content/units.js';
import { coverAgainst, hardCoverAgainst, COVER } from '../voxel/Cover.js';
import { alive, hasStatus } from './Units.js';
import { nodeKey, pathTo } from '../world/PathSearch.js';
import { reserveAmmo } from '../inventory/Equipment.js';
import { inWatchSector, watchSector } from './WatchSector.js';
import { MAT, materialById } from '../voxel/Materials.js';
import { evaluateBallisticShot } from './Ballistics.js';
import { DEFAULT_TUNING } from '../session/Playstyle.js';
import { B } from '../content/balance.js';
import { hashString } from '../util/Rng.js';
import { flushShot, blastCoverValue, FLUSH } from './FlushAi.js';
import { planRole, planFocus } from './PodPlanner.js';
import { isStrange, decideStrange } from './Strange.js';

const why = (intent, text) => { if (intent && !intent.why) intent.why = text; return intent; };

const dist2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const tuningOf = b => b.aiTuning || DEFAULT_TUNING;
const ballisticOf = u => u.weapons.map(id => WEAPONS[id]).find(w => w?.kind === 'ballistic') || null;

export function enemyThreats(battle, u) {
    const seen = battle.seenBy(u), out = [];
    const memory = 3 + Math.round(2 * (tuningOf(battle).hunt - 1));
    for (const e of battle.enemiesOf(u)) {
        if (battle.mixed && !u.alerted && e.side === 'player') continue;
        if (seen.has(e.id)) { out.push({ u: e, x: e.x, y: e.y, z: e.z, ghost: false, age: 0 }); continue; }
        const m = battle.enemyIntel?.[e.id];
        if (m && m.source !== 'lost' && (!m.bands || m.bands.includes(u.band)) && battle.round - m.round <= memory) out.push({ u: e, x: m.x, y: m.y, z: m.z, ghost: true, age: battle.round - m.round });
    }
    return out;
}

export function podRole(battle, u) {

    const planned = planRole(battle, u); if (planned) return planned;
    const pod = battle.units.filter(o => o.side === u.side && (o.group ?? 0) === (u.group ?? 0) && !WALKERS[o.type]).map(o => o.id).sort();
    const i = pod.indexOf(u.id);
    if (pod.length < 2) return 'anchor';
    return ['anchor', 'flanker', 'support'][i % 3];
}

export function decideEnemy(battle, u, policy) {
    const intent = decideEnemyCore(battle, u, policy);
    return why(intent, intent ? `${intent.type}` : null);
}
function decideEnemyCore(battle, u, policy) {
    const T = tuningOf(battle);
    if (WALKERS[u.type]) return decideMonster(battle, u);
    const threats = enemyThreats(battle, u), known = threats.filter(t => !t.ghost);
    if (isStrange(u)) return decideStrange(battle, u, threats);
    const guns = u.weapons.map(id => WEAPONS[id]).filter(w => w.kind === 'ballistic');
    const ranged = guns.find(w => (u.ammo[w.id] || 0) > 0) || guns.find(w => !w.boltAction && reserveAmmo(u, w) > 0);
    const melee = u.weapons.map(id => WEAPONS[id]).find(w => w.kind === 'melee');
    const role = podRole(battle, u);

    if (!ranged && melee) {
        const adj = known.find(t => cheb(t, u) <= 1 && Math.abs(t.z - u.z) <= 1);
        if (adj && u.ap >= melee.ap) return why({ type: 'melee', unitId: u.id, weaponId: melee.id, targetId: adj.u.id, part: 'torso' }, 'melee: adjacent');
        const g = gadget(battle, u, known, T, role);
        if (g) return g;
        const target = nearestOf(u, threats) || fallbackTarget(battle, u);
        if (!target) return null;
        const step = approachCovered(battle, u, target, Math.max(0, u.ap - melee.ap), threats);
        return step ? why(moveIntent(battle, u, step), 'melee: close in through cover') : null;
    }
    if (!ranged) return why(gadget(battle, u, known, T, role), 'gadget: no gun');

    const ammoOk = (u.ammo[ranged.id] ?? 0) >= 1;
    const canReload = !ranged.boltAction && reserveAmmo(u, ranged) > 0 && u.ap >= ranged.reloadAp;
    if (!ammoOk && canReload && !known.length) return { type: 'reload', unitId: u.id, weaponId: ranged.id };
    if (u.weapon !== ranged.id) return { type: 'switchWeapon', unitId: u.id, weaponId: ranged.id };
    const shotAp = battle.shotAp(u, ranged);

    if (known.length) { const g = gadget(battle, u, known, T, role); if (g) return why(g, `${role}: ${g.type === 'throw' ? 'grenade' : g.type} before the shots`); }
    if (!ammoOk && canReload) return { type: 'reload', unitId: u.id, weaponId: ranged.id };

    const shot = ammoOk && u.ap >= shotAp ? bestEnemyShot(battle, u, ranged, known, T) : null;

    const wounded = u.hp <= u.maxHp * 0.5;
    const near = battle.friendsOf(u).filter(o => o.id !== u.id && dist2(o, u) <= 10).length + 1;
    const outnumbered = !!B.aiHideWhenOutnumbered && known.length > near;
    const pod = battle.units.filter(o => o.side === u.side && (o.group ?? 0) === (u.group ?? 0) && !WALKERS[o.type]);
    const depleted = pod.length >= 2 && pod.filter(alive).length * 2 <= pod.length;
    const pushed = known.some(t => dist2(t, u) <= 6) && T.ambush >= 1.15 && u.hp < u.maxHp;
    const hide = (wounded || depleted || outnumbered || pushed) && !(shot && shot.kill && shot.effectiveHitRate >= 0.65);

    const inBuilding = battle.roomOf(u) >= 0;
    const exposed = known.some(t => coverAgainst(battle.store, u.x, u.y, u.z, t.x, t.y, t.z) === COVER.NONE);
    const strongShot = !u.movedThisTurn && exposed
        ? (shot && (shot.effectiveHitRate >= 0.72 || (shot.kill && shot.effectiveHitRate >= 0.50)))
        : inBuilding
            ? (shot && (shot.effectiveHitRate >= 0.35 || (shot.kill && shot.effectiveHitRate >= 0.30)))
            : (shot && (shot.effectiveHitRate >= 0.55 || (shot.kill && shot.effectiveHitRate >= 0.42)));
    if (!hide && strongShot)
        return why(shot.intent, `shot ${shot.chance}%${shot.kill ? ' (kill)' : ''}${shot.focus ? ' on pod focus' : ''}`);

    const formation = battle.formations.of(u);
    if (formation && formation.template !== 'crossfire' && formation.leaderId !== u.id) {
        if (!hide && shot && shot.effectiveHitRate >= 0.28) return shot.intent;
        const slot = battle.formations.slotsFor(formation)?.[formation.members.indexOf(u.id)];
        if (slot && !battle.formations.inSlot(u, slot) && !u.movedThisTurn && u.ap + u.moveOnlyAp >= 1) {
            const step = approachCovered(battle, u, slot, ammoOk ? ranged.ap : 0, threats);
            if (step) return { type: 'move', unitId: u.id, to: step };
        }
        return overwatchToward(battle, u, ranged, nearestOf(u, threats), { force: true }) || (shot ? shot.intent : null);
    }

    const flush = !hide && ammoOk && !(shot && shot.directHitRate >= FLUSH.hitBelow) ? flushShot(battle, u, ranged, threats, { T }) : null;
    if (flush && flush.breaksNow && (flush.follow || (T.coverBreakPriority ?? 1) >= 1.25)) return why(flush.intent, 'flush: break the cover for a pod-mate');

    if (!threats.length) {

        if (u.movedThisTurn) return ammoOk && u.ap >= ranged.ap ? overwatchToward(battle, u, ranged, u.investigate ? searchGoal(battle, u) : fallbackTarget(battle, u)) : null;

        const search = searchMove(battle, u, ammoOk ? ranged.ap : 0);
        if (search) return why(search, 'search: running down a sound');
        const t = fallbackTarget(battle, u);
        if (!t) return null;
        const tile = enemyTile(battle, u, ranged, [], Math.max(1, u.ap + u.moveOnlyAp - (ammoOk ? ranged.ap : 0)), { role, hide: false, T, ammoOk, sweep: t });
        if (tile && !same(tile, u)) return moveIntent(battle, u, tile);
        return ammoOk && u.ap >= ranged.ap ? overwatchToward(battle, u, ranged, t) : null;
    }

    const target = nearestOf(u, threats);
    if (u.ap + u.moveOnlyAp > (ammoOk && !hide ? shotAp : 0) && !u.movedThisTurn) {
        const budgetAp = Math.max(1, u.ap + u.moveOnlyAp - (ammoOk ? (hide ? ranged.ap : shotAp) : 0));
        const best = enemyTile(battle, u, ranged, threats, budgetAp, { role, hide, T, ammoOk, detail: true });

        const fullAp = u.ap + u.moveOnlyAp;
        if (!hide && target && fullAp > budgetAp && (!best || best.offense < B.aiDashIfOffenseBelow) && !(shot && shot.hitRate >= 0.28)) {
            const dash = enemyTile(battle, u, ranged, threats, fullAp, { role, hide: false, T, ammoOk, pursue: target, detail: true });
            if (dash && !same(dash.n, u) && dist2(dash.n, target) < dist2(u, target) - 1) return why(moveIntent(battle, u, dash.n), `dash: best reachable offense ${Math.round((best?.offense ?? 0) * 100)}% < ${Math.round(B.aiDashIfOffenseBelow * 100)}%`);
        }

        const keepCurrentShot = !hide && shot && shot.effectiveHitRate >= 0.25 && (!best || best.offense <= 0.05 || (!exposed && best.offense < shot.effectiveHitRate + 0.12));
        if (best && !same(best.n, u) && !keepCurrentShot) return why(moveIntent(battle, u, best.n), `${role}: ${hide ? 'fall back' : 'reposition'} (offense ${Math.round((best.offense ?? 0) * 100)}%, danger ${(best.danger ?? 0).toFixed(2)})`);
    }
    if (shot && (flush ? shot.directHitRate >= FLUSH.hitBelow : shot.effectiveHitRate >= 0.22)) return why(shot.intent, `shot ${Math.round(shot.hitRate * 100)}% after moving`);

    if (!hide && target && u.movedThisTurn && u.ap + u.moveOnlyAp >= 1 && (dist2(u, target) > ranged.range || (!shot && !flush))) {
        const keep = ammoOk && u.ap - shotAp >= 0 && u.ap + u.moveOnlyAp - shotAp >= 1 ? shotAp : 0;
        const step = enemyTile(battle, u, ranged, threats, Math.max(1, u.ap + u.moveOnlyAp - keep), { role, hide: false, T, ammoOk, pursue: target, detail: true });
        if (step && !same(step.n, u) && dist2(step.n, target) < dist2(u, target) - 1) return why(moveIntent(battle, u, step.n), 'pursue: still no shot');
    }

    const wall = earthCover(battle, u, known);
    if (wall) return why(wall, 'caught in the open: raise cover');

    if (flush && u.ap >= battle.shotAp(u, ranged)) return why(flush.intent, 'flush: dig them out');
    if (ammoOk && u.ap >= ranged.ap) return why(overwatchToward(battle, u, ranged, nearestOf(u, threats), { force: hide }), 'overwatch: no shot, nowhere better');
    if (!ammoOk && canReload) return { type: 'reload', unitId: u.id, weaponId: ranged.id };
    if (shot) return shot.intent;
    return null;
}

const same = (a, b) => a.x === b.x && a.y === b.y && a.z === b.z;

function moveIntent(battle, u, to) {
    const f = battle.formations.of(u);
    const group = !!f && !f.assembling && f.leaderId === u.id && f.template !== 'crossfire';
    if (group && battle.formations.blockedAt(f, to)) return { type: 'formation_break', unitId: u.id, formationId: f.id };
    return { type: 'move', unitId: u.id, to, ...(group ? { group: true } : {}) };
}
function nearestOf(u, list) { let b = null, bd = Infinity; for (const e of list) { const d = dist2(e, u); if (d < bd) { bd = d; b = e; } } return b; }

function fallbackTarget(battle, u) {
    const o = battle.objective;
    const obj = o?.zone ? { x: Math.round((o.zone.x0 + o.zone.x1) / 2), y: Math.round((o.zone.y0 + o.zone.y1) / 2), z: o.zone.z ?? u.z }
        : o?.item && o.item.x != null ? { x: o.item.x, y: o.item.y, z: o.item.z ?? u.z } : null;
    if (obj && dist2(u, obj) > 3) return obj;
    const pockets = battle.mission.meta?.pockets || [];
    if (pockets.length) {
        const p = pockets[Math.floor(unitHash(`${u.id}:sweep:${Math.floor(battle.round / 2)}`) * pockets.length)];
        if (p && dist2(u, p) > 3) return { x: p.x, y: p.y, z: battle.mission.meta?.streetDatum ?? u.z };
    }
    return u.home && dist2(u, u.home) > 2 ? u.home : null;
}

function overwatchToward(battle, u, w, t, { force = false } = {}) {
    if (!t || !w || (u.ammo[w.id] ?? 0) < 1 || u.ap < w.ap) return null;
    if (!force) {
        const podCap = (tuningOf(battle).ambush ?? 1) >= 1.25 ? 2 : 1;
        const sideCap = 3;
        const allies = battle.friendsOf(u).filter(o => o.id !== u.id && o.overwatch);
        const podWatchers = allies.filter(o => (o.group ?? 0) === (u.group ?? 0)).length;
        if (podWatchers >= podCap || allies.length >= sideCap) return null;
    }
    const toward = { x: t.x, y: t.y };
    return watchSector(u, toward, w.id) ? { type: 'overwatch', unitId: u.id, weaponId: w.id, toward } : null;
}

export function bestEnemyShot(battle, u, w, known, T = DEFAULT_TUNING) {
    let best = null;
    const focus = planFocus(battle, u);
    const apCost = Math.max(1, battle.shotAp(u, w));
    const modes = fireModes(w);
    const ammo = u.ammo?.[w.id] ?? 0;
    for (const t of known) {
        const e = t.u;
        const d = dist2(e, u);
        if (d > shotRange(w)) continue;
        if (!battle.sees(u, e)) continue;
        for (const m of modes) {
            const need = FIRE_MODES[m] || 1;
            if (m !== modes[0] && ammo < need) continue;
            const est = evaluateBallisticShot(battle, u, e, w, { fireMode: m, samples: 16 });
            const expDmg = est.expectedDamage;
            const kill = expDmg >= e.hp || (est.hitRate >= 0.65 && expDmg >= e.hp * 0.8);
            const climb = est.recoil?.totalClimbDeg ?? 0;
            const recoilPenalty = climb > 1.5 && est.hitRate < 0.45 ? 1 / (1 + (climb - 1.5) * 0.25 * (T.recoilDiscipline ?? 1)) : 1;

            let value = (expDmg / apCost) * recoilPenalty * (kill ? 1.35 : 1) * (hasStatus(e, 'frozen') ? 1.3 : 1);
            const friendly = battle.friendsOf(u).some(o => o.id !== u.id && segDist(u, e, o) < 0.7 && dist2(o, u) < dist2(e, u));
            if (friendly) value *= 0.2;
            if (focus && e.id === focus) value *= 1.18;
            if (e.hp < e.maxHp) value *= 1.1;
            if (!best || value > best.value) {
                best = {
                    value, hitRate: est.hitRate, directHitRate: est.directHitRate, effectiveHitRate: est.effectiveHitRate, chance: Math.round(est.hitRate * 100), expectedDamage: expDmg,
                    kill, fireMode: m, recoilClimb: climb,
                    intent: { type: 'shoot', unitId: u.id, weaponId: w.id, ...(modes.length > 1 ? { fireMode: m } : {}), aim: { unitId: e.id, part: 'torso' } },
                    focus: e.id === focus
                };
            }
        }
    }
    return best && best.value > 0.05 ? best : null;
}
function segDist(a, b, p) {
    const vx = b.x - a.x, vy = b.y - a.y, l2 = vx * vx + vy * vy || 1;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / l2));
    return Math.hypot(a.x + vx * t - p.x, a.y + vy * t - p.y);
}

export function enemyTile(battle, u, w, threats, budgetAp, { role = 'anchor', hide = false, T = DEFAULT_TUNING, ammoOk = true, sweep = null, pursue = null, detail = false } = {}) {
    const search = battle.reach(u, budgetAp * battle.mobility(u));
    const nodes = [...search.nodes.values()];
    if (!nodes.length) return null;
    const stride = Math.max(1, Math.floor(nodes.length / 260));
    const allies = battle.friendsOf(u).filter(o => o.id !== u.id);
    const pockets = battle.mission.meta?.pockets || [];
    const seen = battle.seenBy(u);
    const watchers = battle.enemiesOf(u).filter(p => alive(p) && p.overwatch && !hasStatus(p, 'surprised') && seen.has(p.id));
    const brawlers = battle.enemiesOf(u).filter(p => WEAPONS[p.weapon]?.kind === 'melee' || WEAPONS[p.weapon]?.range <= 8);
    const flankK = role === 'flanker' ? 1.8 : role === 'support' ? 0.6 : 1;
    const want = role === 'support' ? w.range * 0.85 : role === 'flanker' ? w.range * 0.5 : w.range * 0.7;
    const hasKnown = threats.some(t => !t.ghost);
    const scored = [];

    const lead = threats.length ? threats.reduce((a, t) => (dist2(t, u) < dist2(a, u) ? t : a), threats[0]) : null;
    for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const winPost = !hide && hasKnown && battle.roomOf(n) >= 0 && isWindowPost(battle.store, n);
        if (stride > 1 && i % stride && !winPost && !(lead && coverAgainst(battle.store, n.x, n.y, n.z, lead.x, lead.y, lead.z) !== COVER.NONE)) continue;
        if (battle.occupant(n.x, n.y, n.z) && !same(n, u)) continue;
        let s = 0;
        for (const t of threats) {
            const d = dist2(t, n);
            if (d > 30) continue;
            const ew = ballisticOf(t.u), hc = hardCoverAgainst(battle.store, n.x, n.y, n.z, t.x, t.y, t.z, ew?.energy || 6), c = hc.level;
            s += (c === COVER.FULL ? 14 : c === COVER.HALF ? 8 : -9 * T.flankGuard) * (c && hc.soft ? 0.5 : 1);
            if (!hide && d <= w.range && coverAgainst(battle.store, t.x, t.y, t.z, n.x, n.y, n.z) === COVER.NONE) s += 10 * flankK * T.flush;
            if (role === 'flanker' && !hide) {

                const side = Math.abs((t.x - u.x) * (n.y - u.y) - (t.y - u.y) * (n.x - u.x)) / (dist2(t, u) || 1);
                s += Math.min(6, side) * 0.8 * T.flush;
            }
        }
        const nearestD = Math.min(...threats.map(t => dist2(t, n)), 99);
        if (sweep) s -= dist2(n, sweep) * 0.9 * T.hunt;
        else if (hide) s += Math.min(nearestD, w.range) * 0.4;

        else s -= Math.abs(nearestD - want) * (nearestD > want ? 1.4 : 0.7) * (nearestD > 14 ? T.closeIn : 1);
        if (pursue) {

            const d = dist2(n, pursue) + Math.abs(n.z - pursue.z) * 0.7, gain = dist2(u, pursue) - d;
            s -= d * B.aiPursuitPerTile * T.hunt;
            if (gain < 0.4 * budgetAp * battle.mobility(u)) s -= 30;
        }
        s -= battle.hazards.danger(n);
        if (battle.field.surfaceAt(n.x, n.y, n.z) === 'burning' || battle.field.isBurning(n.x, n.y, n.z)) s -= 40;
        if (battle.field.surfaceAt(n.x, n.y, n.z) === 'wet') s -= 4;
        s -= allies.filter(o => cheb(o, n) <= 2).length * 4 * T.spread;
        if (role !== 'flanker') s += Math.min(2, allies.filter(o => cheb(o, n) <= 7).length) * 1.5 * T.flankGuard;
        if (threats.length) s += Math.max(0, n.z - Math.min(...threats.map(t => t.z))) * 2 * (T.highGroundBias ?? 1);
        if (pockets.length && pockets.some(p => Math.hypot(p.x - n.x, p.y - n.y) <= 2.5)) s += 2.5;
        if (battle.roomOf(n) >= 0) s += (hide ? 10 * T.ambush : 1.5) * (T.indoorBias ?? 1);
        if (winPost) s += 14;
        if (nextToDoor(battle, n)) s -= 6 * T.doorWatch;
        for (const p of brawlers) if (dist2(p, n) <= 3) s -= 5 * T.keepAway;
        for (const p of watchers) if (inWatchSector(p, p.overwatch, n)) s -= 14 * T.overwatchCaution;
        scored.push({ n, s });
    }
    scored.sort((a, b) => b.s - a.s);

    const top = scored.slice(0, 20);
    for (const c of top) {
        const n = c.n, chest = { x: n.x + 0.5, y: n.y + 0.5, h: n.z + 2.05 };
        let danger = 0, offense = 0, seenBy = 0;
        const nUnit = { ...u, x: n.x, y: n.y, z: n.z };
        for (const t of threats) {
            const d = dist2(t, n);
            const ew = ballisticOf(t.u);
            const tEye = { x: t.x + 0.5, y: t.y + 0.5, h: t.z + 2.55 };
            const los = d <= battle.sightRange(t, n) && battle.sightLine(tEye, chest);
            if (los) {
                seenBy++;
                if (ew && d <= shotRange(ew)) danger += evaluateBallisticShot(battle, t.u, u, ew, { from: t, at: n, samples: 10 }).effectiveHitRate * (t.ghost ? 0.6 : 1);
                else if (d <= 2) danger += 0.8;
            }
            if (ammoOk && !t.ghost && d <= shotRange(w) && battle.sees(nUnit, t.u))
                offense = Math.max(offense, evaluateBallisticShot(battle, u, t.u, w, { from: n, samples: 10 }).effectiveHitRate);
        }
        c.s += offense * (hide ? 6 : hasKnown ? 42 : 26) - danger * 28 * T.flankGuard * (role === 'flanker' ? 0.75 : 1);
        if (!hide && hasKnown) {
            if (offense >= 0.2 && battle.roomOf(n) >= 0) c.s += 8;
            if (offense <= 0) c.s -= 14;
        }
        if (!seenBy && (hide || !hasKnown)) c.s += hide ? 26 : 5 * T.closeIn;
        c.danger = danger; c.offense = offense;
    }
    top.sort((a, b) => b.s - a.s);

    if (watchers.length) for (const c of top.slice(0, 6)) {
        const path = pathTo(search, nodeKey(c.n));
        c.s -= battle.overwatchThreats(u, path).length * 20 * T.overwatchCaution;
    }
    top.sort((a, b) => b.s - a.s);
    return detail ? top[0] || null : top[0]?.n || null;
}
function nextToDoor(battle, n) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (battle.store.get(n.x + dx, n.y + dy, n.z + 1) === MAT.door) return true;
    return false;
}
function isWindowPost(store, n) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = n.x + dx, ny = n.y + dy;
        if (materialById(store.get(nx, ny, n.z + 2)).solid) continue;
        if (store.get(nx, ny, n.z + 2) === MAT.glass
            || store.windowOpenings?.has(`${nx},${ny},${n.z}`)
            || materialById(store.get(nx, ny, n.z + 1)).solid) return true;
    }
    return false;
}

function approachCovered(battle, u, target, keepAp, threats) {
    const budget = Math.max(1, u.ap + u.moveOnlyAp - keepAp) * battle.mobility(u);
    const search = battle.reach(u, budget);
    let best = null, bs = -Infinity;
    for (const n of search.nodes.values()) {
        const o = battle.occupant(n.x, n.y, n.z);
        if (o && o.id !== u.id) continue;
        let s = -(dist2(n, target) + Math.abs(n.z - target.z));
        for (const t of threats) if (!t.ghost && dist2(t, n) > 1.5 && coverAgainst(battle.store, n.x, n.y, n.z, t.x, t.y, t.z) === COVER.NONE) s -= 1.5;
        if (battle.field.isBurning(n.x, n.y, n.z)) s -= 20;
        if (s > bs) { bs = s; best = n; }
    }
    return best && !same(best, u) ? best : null;
}

export function patrolStep(battle, u) {
    const radius = B.aiPatrolRadius;
    if (!radius || WALKERS[u.type] || u.movedThisTurn || u.ap < 1 || u.formationId || hasStatus(u, 'frozen')) return null;
    const pod = battle.friendsOf(u).filter(o => (o.group ?? 0) === (u.group ?? 0) && !o.alerted && !WALKERS[o.type]).sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    const leader = pod[0], home = u.home || leader?.home || { x: u.x, y: u.y, z: u.z };
    const room = battle.store.roomAt(home.x, home.y, home.z + 1);
    const search = battle.reach(u, battle.mobility(u));
    const ok = n => !(battle.occupant(n.x, n.y, n.z) && !same(n, u)) && (room < 0 || battle.store.roomAt(n.x, n.y, n.z + 1) === room)
        && Math.hypot(n.x - home.x, n.y - home.y) <= radius && !battle.field.isBurning(n.x, n.y, n.z);
    let goal;
    if (leader && leader.id !== u.id) {
        if (cheb(u, leader) <= 2) return null;
        goal = leader;
    } else {
        const a = 2 * Math.PI * ((hashString(`${u.id}:patrol:${Math.floor(battle.round / 3)}`) >>> 0) / 4294967296);
        goal = { x: home.x + Math.cos(a) * radius * 0.7, y: home.y + Math.sin(a) * radius * 0.7, z: home.z };
    }
    let best = null, bd = Infinity;
    for (const n of search.nodes.values()) {
        if (!ok(n) || (leader && leader.id !== u.id && cheb(n, leader) < 1)) continue;
        const d = Math.hypot(n.x - goal.x, n.y - goal.y) + Math.abs(n.z - goal.z);
        if (d < bd - 1e-9) { bd = d; best = n; }
    }
    if (!best || same(best, u) || bd >= Math.hypot(u.x - goal.x, u.y - goal.y) + Math.abs(u.z - goal.z) - 0.5) return null;
    return { type: 'move', unitId: u.id, to: { x: best.x, y: best.y, z: best.z } };
}

export function gadget(battle, u, known, T = DEFAULT_TUNING, role = 'anchor') {
    if (!known.length) return null;
    const friends = battle.friendsOf(u);
    const wet = e => hasStatus(e, 'wet') || battle.field.surfaceAt(e.x, e.y, e.z) === 'wet';
    const plays = [];
    const inRange = (t, e) => dist2(e, u) <= t.range;
    const around = (c, r) => known.filter(t => dist2(t, c) <= r).map(t => t.u);
    const friendly = (c, r) => friends.filter(o => dist2(o, c) <= r + 0.5).length;
    const sideHasFrost = friends.some(o => (o.items?.frost_flask || 0) > 0);
    for (const [id, n] of Object.entries(u.items || {})) {
        const t = THROWABLES[id];
        if (!n || !t || t.placed || t.kind === 'gadget' || u.ap < t.ap) continue;
        if (id === 'smoke_pot') {

            const seers = known.filter(k => battle.sees(k.u, u));
            const open = seers.some(k => coverAgainst(battle.store, u.x, u.y, u.z, k.x, k.y, k.z) === COVER.NONE);
            if (open && !battle.field.isSmoke(u.x, u.y, u.z + 1) && (u.hp <= u.maxHp * 0.7 || u.movedThisTurn))
                plays.push({ score: 4 + seers.length, intent: { type: 'throw', unitId: u.id, itemId: id, to: { x: u.x, y: u.y, z: u.z } } });
            continue;
        }
        for (const k of known) {
            const e = k.u;
            if (!inRange(t, e)) continue;
            const hit = around(e, t.radius), own = friendly(e, t.radius);
            if (own) continue;
            let score = 0;
            if (t.element === 'cryo') {
                const soaked = hit.filter(wet).length, dry = hit.length - soaked;
                score = soaked * 5 + dry * 1.1 + (soaked ? 1 : 0);
            } else if (t.element === 'hydro') {

                const dry = hit.filter(x => !wet(x)).length;
                score = sideHasFrost ? dry * 1.6 : 0;
                if ((u.items.frost_flask || 0) > 0 && u.ap < t.ap + THROWABLES.frost_flask.ap) score *= 0.6;
            } else if (t.element === 'pyro') {
                const burnable = hit.filter(x => !wet(x) && !hasStatus(x, 'burning'));
                const dug = burnable.filter(x => coverAgainst(battle.store, x.x, x.y, x.z, u.x, u.y, u.z) === COVER.FULL).length;
                score = burnable.length * 1.2 + dug * 0.9 * T.flush;
            } else if (t.damage) {
                const dug = coverAgainst(battle.store, e.x, e.y, e.z, u.x, u.y, u.z) === COVER.FULL ? 1 : 0;
                const cp = T.coverBreakPriority ?? 1;
                score = hit.length + dug * 0.6 * T.flush * cp;

                const entrenched = known.filter(k => coverAgainst(battle.store, k.x, k.y, k.z, u.x, u.y, u.z) !== COVER.NONE);
                score += Math.min(1.5, 0.25 * blastCoverValue(battle.store, e, t.radius, t.power || 0, entrenched, u)) * T.flush * cp;
            }
            if (role === 'support') score *= 1.2;
            if (score >= 2.2 && battle.throwArc(u, { x: e.x, y: e.y, z: e.z }).ok) plays.push({ score, intent: { type: 'throw', unitId: u.id, itemId: id, to: { x: e.x, y: e.y, z: e.z } } });
        }
    }

    if ((u.items?.water_flask || 0) > 0 && u.ap >= THROWABLES.water_flask.ap) {
        const burning = friends.find(o => hasStatus(o, 'burning') && dist2(o, u) <= THROWABLES.water_flask.range && battle.throwArc(u, { x: o.x, y: o.y, z: o.z }).ok);
        if (burning) plays.push({ score: 3.5, intent: { type: 'throw', unitId: u.id, itemId: 'water_flask', to: { x: burning.x, y: burning.y, z: burning.z } } });
    }

    if (u.abilities?.includes('water_mend') && u.ap >= ABILITIES.water_mend.ap && u.will >= ABILITIES.water_mend.wp) {
        const injured = friends.filter(o => alive(o) && o.id !== u.id && (o.hp <= o.maxHp - 6 || hasStatus(o, 'burning')) && dist2(o, u) <= ABILITIES.water_mend.range && battle.sees(u, o))
            .sort((a, b) => a.hp - b.hp)[0];
        if (injured) plays.push({ score: 4.5, intent: { type: 'ability', unitId: u.id, abilityId: 'water_mend', targetId: injured.id } });
    }
    if (u.abilities?.includes('mark_target') && u.ap >= ABILITIES.mark_target.ap && u.will >= ABILITIES.mark_target.wp) {
        const focusId = planFocus(battle, u);
        const target = known.filter(k => !hasStatus(k.u, 'marked') && dist2(k, u) <= ABILITIES.mark_target.range && battle.sees(u, k.u))
            .sort((a, b) => (b.u.id === focusId ? 1 : 0) - (a.u.id === focusId ? 1 : 0) || dist2(a, u) - dist2(b, u))[0]?.u;
        if (target) plays.push({ score: 3.6, intent: { type: 'ability', unitId: u.id, abilityId: 'mark_target', targetId: target.id } });
    }
    if (u.abilities?.includes('field_shield') && u.ap >= ABILITIES.field_shield.ap && u.will >= ABILITIES.field_shield.wp) {
        const unbraced = friends.filter(o => alive(o) && !hasStatus(o, 'braced') && dist2(o, u) <= ABILITIES.field_shield.radius).length;
        if (unbraced >= 2) plays.push({ score: 3.3, intent: { type: 'ability', unitId: u.id, abilityId: 'field_shield' } });
    }
    if (u.abilities?.includes('rally') && u.ap >= ABILITIES.rally.ap && u.will >= ABILITIES.rally.wp) {
        const stressed = friends.filter(o => alive(o) && (o.stress || 0) >= 40 && dist2(o, u) <= ABILITIES.rally.radius).length;
        if (stressed >= 1) plays.push({ score: 3.1, intent: { type: 'ability', unitId: u.id, abilityId: 'rally' } });
    }
    if (u.abilities?.includes('suppress') && !u.suppressing && u.ap >= ABILITIES.suppress.ap && u.will >= ABILITIES.suppress.wp) {
        const supW = u.weapons.includes('lmg') ? WEAPONS.lmg : u.weapons.includes('repeater') ? WEAPONS.repeater : null;
        if (supW && (u.ammo[supW.id] ?? 0) >= 1) {
            const dugTarget = known.filter(k => !hasStatus(k.u, 'suppressed') && dist2(k, u) <= shotRange(supW)
                && coverAgainst(battle.store, k.x, k.y, k.z, u.x, u.y, u.z) !== COVER.NONE)[0]?.u;
            if (dugTarget) plays.push({ score: 2.8, intent: { type: 'ability', unitId: u.id, abilityId: 'suppress', targetId: dugTarget.id } });
        }
    }
    if (u.abilities?.includes('deadeye') && !u.buffs?.deadeye && u.ap >= 3 && u.will >= ABILITIES.deadeye.wp) {
        if (known.some(k => dist2(k, u) >= 12)) plays.push({ score: 3.0, intent: { type: 'ability', unitId: u.id, abilityId: 'deadeye' } });
    }
    plays.sort((a, b) => b.score - a.score);
    for (const p of plays) if (!battle.validate(p.intent)) return p.intent;
    return null;
}

export function earthCover(battle, u, known) {
    const a = ABILITIES.earth_cover;
    if (!u.abilities?.includes('earth_cover') || u.will < a.wp || u.ap < a.ap || !known.length) return null;
    const t = nearestOf(u, known.filter(k => battle.sees(k.u, u)));
    if (!t || coverAgainst(battle.store, u.x, u.y, u.z, t.x, t.y, t.z) !== COVER.NONE) return null;
    const dx = Math.sign(t.x - u.x), dy = Math.sign(t.y - u.y);
    for (const [ox, oy] of [[dx, dy], [dx, 0], [0, dy]]) {
        if (!ox && !oy) continue;
        const intent = { type: 'ability', unitId: u.id, abilityId: 'earth_cover', to: { x: u.x + ox, y: u.y + oy, z: u.z } };
        if (!battle.validate(intent)) return intent;
    }
    return null;
}

export function decideMonster(battle, u) {
    const threats = enemyThreats(battle, u);
    const prey = nearestOf(u, threats) || fallbackTarget(battle, u);
    if (!prey) return null;
    const claws = u.weapons.map(id => WEAPONS[id]).find(w => w?.kind === 'melee');
    if (claws && u.ap >= claws.ap) {
        const victims = battle.enemiesOf(u).filter(e => battle.sees(u, e) || threats.some(t => t.u === e && !t.ghost));
        victims.sort((a, b) => a.hp - b.hp || dist2(a, u) - dist2(b, u));
        for (const e of victims) {
            const intent = { type: 'melee', unitId: u.id, weaponId: claws.id, targetId: e.id, part: 'torso' };
            if (!battle.validate(intent)) return intent;
        }
    }
    const ranged = u.weapons.map(id => WEAPONS[id]).find(w => w?.kind === 'ballistic' && (u.ammo[w.id] || 0) > 0);
    if (ranged && u.ap >= battle.shotAp(u, ranged)) { const s = bestEnemyShot(battle, u, ranged, threats.filter(t => !t.ghost)); if (s && s.hitRate >= 0.35) return s.intent; }
    const keep = claws ? claws.ap : 0;
    const step = monsterStep(battle, u, prey, keep);
    const smash = u.abilities?.includes('smash') && u.ap >= ABILITIES.smash.ap ? smashToward(battle, u, prey) : null;

    if (smash && (!step || dist2(step, prey) > dist2(u, prey) - 2 || dist2(u, prey) <= 10)) return smash;
    if (step) return { type: 'move', unitId: u.id, to: step };
    return smash;
}
function monsterStep(battle, u, target, keepAp) {
    const budget = Math.max(1, u.ap + u.moveOnlyAp - keepAp) * battle.mobility(u);
    const search = battle.reach(u, budget);
    let best = null, bd = Infinity;
    for (const n of search.nodes.values()) {
        const o = battle.occupant(n.x, n.y, n.z);
        if (o && o.id !== u.id) continue;
        const d = Math.hypot(n.x - target.x, n.y - target.y) + Math.abs(n.z - target.z) * 0.7;
        if (d < bd) { bd = d; best = n; }
    }
    return best && !same(best, u) ? best : null;
}

export function smashToward(battle, u, prey) {
    const a = ABILITIES.smash, cells = occupiedCells(u);
    const dx = prey.x - u.x, dy = prey.y - u.y, d = Math.hypot(dx, dy) || 1;
    for (let r = 1.5; r <= a.range + 1.51; r += 0.5) {
        const x = Math.floor(u.x + 0.5 + dx / d * r), y = Math.floor(u.y + 0.5 + dy / d * r);
        if (cells.some(c => c.x === x && c.y === y)) continue;
        for (let dz = 1; dz <= 3; dz++) {
            const m = battle.store.get(x, y, u.z + dz);
            if (!battle.store.isSolid(x, y, u.z + dz) || m === MAT.bedrock) continue;
            const intent = { type: 'ability', unitId: u.id, abilityId: 'smash', to: { x, y, z: u.z } };
            if (!battle.validate(intent)) return intent;
        }
    }
    return null;
}

const unitHash = (s) => (hashString(s) >>> 0) / 4294967296;

export function searchGoal(battle, u) {
    const inv = u.investigate; if (!inv) return null;
    const r = inv.reached ? 4 : 1.5, a = 2 * Math.PI * unitHash(`${u.id}:search:${inv.reached ? battle.round : 0}`);
    return { x: Math.round(inv.x + Math.cos(a) * r), y: Math.round(inv.y + Math.sin(a) * r), z: inv.z };
}

export function searchMove(battle, u, keepAp = 0) {
    const goal = searchGoal(battle, u); if (!goal || u.movedThisTurn || hasStatus(u, 'frozen') || u.formationId) return null;
    const budgetAp = Math.max(1, u.ap + u.moveOnlyAp - keepAp);
    const search = battle.reach(u, budgetAp * battle.mobility(u));
    const d = n => Math.hypot(n.x - goal.x, n.y - goal.y) + Math.abs(n.z - goal.z) * 1.5;
    let best = null, bd = Infinity;
    for (const n of search.nodes.values()) {
        if (battle.occupant(n.x, n.y, n.z) && !same(n, u)) continue;
        if (battle.field?.isBurning?.(n.x, n.y, n.z)) continue;
        const v = d(n) - (u.drone ? 0 : 0.4 * coverAgainst(battle.store, n.x, n.y, n.z, goal.x, goal.y, goal.z));
        if (v < bd - 1e-9) { bd = v; best = n; }
    }
    if (!best || same(best, u) || d(best) >= d(u) - 0.75) return null;
    return { type: 'move', unitId: u.id, to: { x: best.x, y: best.y, z: best.z } };
}

export function investigateStep(battle, u) {
    if (!u.investigate || WALKERS[u.type]) return null;
    const guns = (u.weapons || []).map(id => WEAPONS[id]).filter(w => w?.kind === 'ballistic');
    return searchMove(battle, u, guns.length ? Math.min(2, guns[0].ap) : 0);
}

export function launchIntent(battle, u) {
    if (!u.abilities?.includes('launch_drone') || u.ap < 1) return null;
    const intent = { type: 'ability', unitId: u.id, abilityId: 'launch_drone' };
    return battle.validate(intent) ? null : intent;
}

export function decideDrone(battle, u) {
    if (hasStatus(u, 'frozen')) return null;
    const gun = (u.weapons || []).map(id => WEAPONS[id]).find(w => w?.kind === 'ballistic' && (u.ammo[w.id] ?? 0) > 0);
    const seen = battle.enemiesOf(u).filter(p => (u.alerted || !battle.mixed || p.side !== 'player') && battle.sees(u, p));
    if (gun && seen.length && u.ap >= battle.shotAp(u, gun)) {
        if (u.weapon !== gun.id) return { type: 'switchWeapon', unitId: u.id, weaponId: gun.id };
        const shot = bestEnemyShot(battle, u, gun, seen.map(p => ({ u: p, x: p.x, y: p.y, z: p.z, ghost: false, age: 0 })), tuningOf(battle));
        if (shot && (shot.effectiveHitRate >= 0.25 || shot.kill)) return why(shot.intent, 'drone: fire gun pod');
    }
    if (u.ap + u.moveOnlyAp < 1 || u.movedThisTurn) return null;
    const budget = (u.ap + u.moveOnlyAp) * battle.mobility(u);
    const nodes = () => [...battle.reach(u, budget).nodes.values()].filter(n => !(battle.occupant(n.x, n.y, n.z) && !same(n, u)));
    if (seen.length) {
        const near = nearestOf(u, seen);
        if (dist2(near, u) >= 5) return null;
        let best = null, bs = -Infinity;
        for (const n of nodes()) {
            const d = dist2(n, near); if (d < 5 || d > 10) continue;
            const s = (battle.sightLine({ x: n.x + .5, y: n.y + .5, h: n.z + 2.5 }, battle.chest(near)) ? 10 : 0) - Math.abs(d - 7);
            if (s > bs) { bs = s; best = n; }
        }
        return best && !same(best, u) ? { type: 'move', unitId: u.id, to: { x: best.x, y: best.y, z: best.z } } : null;
    }
    let goal = u.investigate ? searchGoal(battle, u) : null;
    if (!goal) { const ghost = enemyThreats(battle, u).sort((a, b) => a.age - b.age || dist2(a, u) - dist2(b, u))[0]; if (ghost) goal = { x: ghost.x, y: ghost.y, z: ghost.z }; }
    if (!goal) {
        const tech = battle.unit(u.techId), c = tech && alive(tech) ? tech : (u.home || u), a = 2 * Math.PI * unitHash(`${u.id}:sweep:${battle.round}`);
        goal = { x: Math.round(c.x + Math.cos(a) * 10), y: Math.round(c.y + Math.sin(a) * 10), z: c.z };
    }
    const d = n => Math.hypot(n.x - goal.x, n.y - goal.y) + Math.abs(n.z - goal.z);
    let best = null, bd = Infinity;
    for (const n of nodes()) { const v = d(n); if (v < bd - 1e-9) { bd = v; best = n; } }
    if (!best || same(best, u) || bd >= d(u) - 0.75) return null;
    return { type: 'move', unitId: u.id, to: { x: best.x, y: best.y, z: best.z } };
}
