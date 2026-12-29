import test from 'node:test';
import assert from 'node:assert/strict';
import { Battle } from './Battle.js';
import { VoxelStore } from '../voxel/VoxelStore.js';
import { MAT, AIR } from '../voxel/Materials.js';
import { ARSENAL, WEAPON_FAMILIES, FIELD_GEAR, FIELD_THROWABLES, RECRUITS } from '../content/arsenal.js';
import { RELICS } from '../content/relics.js';
import { JEWELS, KEYSTONES } from '../content/jewels.js';
import { GEAR } from '../content/gear.js';
import { FITTINGS, TRIALS, fittingsFor } from '../content/workshop.js';
import { WEAPONS } from '../content/weapons.js';
import { CLASSES, ABILITIES, SQUADS } from '../content/units.js';
import { SHELVES } from '../build/Worlds.js';
import { WEAR, sanitizeKit, squadSkills, wearOptions } from './Kit.js';
import { armOf } from './FireControl.js';
import { perksOf, skillOf } from './Perks.js';
import { hasStatus, partArmor } from './Units.js';
import { validateLoadout, carryWeight, carryLimit, spaceOf, reserveAmmo } from '../inventory/Equipment.js';
import { sanitizeDesc, squadFor, createBattle } from '../session/Scenarios.js';
import { trialsWon, spoilsOf } from '../session/Trials.js';
import { detectionRadiusFor } from './Battle.js';

const kitted = (type, kit, primary) => ({ type, name: 'T', ...(primary ? { primary } : {}), ...(kit ? { kit: sanitizeKit(type, kit) } : {}) });
function field(squad, { foes = [{ x: 16, y: 16 }], prepare = null, seed = 5, objective = { kind: 'eliminate' }, buildings = [], rooms = [] } = {}) {
    const store = new VoxelStore(40, 40, 16); store.fill(0, 0, 0, 39, 39, 1, 'concrete'); prepare?.(store);
    const b = new Battle({ mission: { id: 'arsenal', name: 'Test', store, rooms, buildings, meta: {}, objective, spawns: { player: squad.map((s, i) => ({ x: 16 + i, y: 22, z: 1, ...s.at })), enemy: foes.map((f, i) => ({ type: f.type || 'cultist', group: i, pos: { x: f.x, y: f.y, z: f.z ?? 1 } })) } }, squad, seed, enemies: null });
    for (const e of b.unitsOf('enemy')) { e.hp = e.maxHp = 400; e.parts.torso.hp = e.parts.torso.max = 400; e.inventory = []; }
    b.updateVisibility();
    return b;
}
const go = (b, intent) => { const r = b.apply({ unitId: 'p0', ...intent }); assert.ok(r.ok, `${intent.type} ${intent.abilityId || intent.weaponId || intent.itemId || ''}: ${r.reason}`); return r.events; };
const cast = (b, abilityId, extra = {}) => go(b, { type: 'ability', abilityId, ...extra });

test('every item says what it does, belongs to a place, and every upgrade has a gain, a cost and a mechanic that opens it', () => {
    for (const [id, w] of Object.entries(ARSENAL)) { assert.ok(w.text && w.from && WEAPONS[id], id); assert.ok(Object.values(CLASSES).some(c => [...c.primaryOptions, ...c.sideOptions].includes(id)), `${id} can be carried`); }
    for (const [id, , slot, , , , extra] of FIELD_GEAR) { assert.ok(extra.from && extra.protection || extra.storage, id); assert.ok(extra.text || ['legs_light', 'legs_pads', 'legs_plate'].includes(id), id); assert.ok(WEAR[slot].includes(id), id); }
    for (const t of Object.values(FIELD_THROWABLES)) assert.ok(t.text && t.from, t.id);
    for (const r of Object.values(RELICS)) { assert.ok(r.text && r.asks.endsWith('?') && r.toll && Object.keys(r.price).length, r.id); assert.ok(r.kind === 'power' || r.skills || r.boon, r.id); assert.ok(SHELVES.includes(r.shelf), r.shelf); }
    for (const s of SHELVES) assert.equal(Object.values(RELICS).filter(r => r.shelf === s).length, 4, s);
    for (const f of Object.values(FITTINGS)) { assert.ok(f.gain && f.cost && (TRIALS[f.trial] || (f.on.part && f.trial === null)), f.id); assert.ok(f.stats || f.perk || f.swell, f.id); }
    for (const t of Object.keys(TRIALS)) assert.ok([FITTINGS, JEWELS, KEYSTONES, WEAPONS, GEAR].flatMap(o => Object.values(o)).filter(f => f.trial === t).length >= 4, `${t} opens at least four things`);
});

test('every weapon, piece of gear, skill and artifact a soldier can carry can be modified', () => {
    for (const c of Object.values(CLASSES)) {
        for (const w of [...c.primaryOptions, ...c.sideOptions, ...c.weapons]) { assert.ok(WEAPON_FAMILIES[w], w); assert.ok(fittingsFor(w).length >= 2, `${w} has two upgrades`); }
        for (const s of squadSkills(c.id)) assert.ok(fittingsFor(s).length >= 1, `${s} has an upgrade`);
    }
    for (const slot of Object.keys(WEAR)) assert.ok(fittingsFor(slot).length >= 2, slot);
    for (const r of Object.keys(RELICS)) assert.ok(fittingsFor(r).length >= 1, r);
});

test('every weapon upgrade really changes the weapon it goes on', () => {
    for (const id of Object.keys(WEAPON_FAMILIES)) for (const f of fittingsFor(id)) {
        const plain = armOf({ kit: null }, id), perk = f.perk;
        const u = { type: 'vanguard', equipment: {}, kit: { worn: {}, fits: { [`${id}.${f.slot}`]: f.id } } }, built = armOf(u, id);
        assert.notDeepEqual([{ ...built }, perk || null], [{ ...plain }, null], `${f.id} on ${id}`);
        for (const [k, v] of Object.entries(built)) if (typeof v === 'number') assert.ok(Number.isFinite(v) || k === 'range' && WEAPONS[id].kind === 'melee', `${id} ${f.id} ${k}`);
        assert.ok(built.ap >= 1 && (built.reloadAp ?? 0) >= 0, id);
    }
});

test('all gear and all four new soldiers make a valid, armed unit with ammunition that fits the rig', () => {
    for (const type of Object.keys(CLASSES)) for (const slot of Object.keys(WEAR)) for (const id of wearOptions(type, slot)) {
        const b = field([kitted(type, { worn: { [slot]: id } })]), u = b.unit('p0');
        assert.equal(validateLoadout(u), null, `${type} ${id}`); assert.equal(u.equipment[slot], id);
        for (const w of u.weapons) if (WEAPONS[w].ammoType) assert.ok(u.ammo[w] > 0 && reserveAmmo(u, WEAPONS[w]) > 0, `${type} ${id} ${w}`);
        assert.ok(b.mobility(u) > 0.5, `${type} ${id} can walk`); assert.ok(carryWeight(u) > 0);
    }
    for (const type of Object.keys(CLASSES)) for (const side of CLASSES[type].sideOptions) for (const primary of CLASSES[type].primaryOptions) {
        const u = field([kitted(type, { side }, primary)]).unit('p0');
        assert.ok(u.weapons.includes(side) && u.weapon === primary, `${type} ${primary} ${side}`);
        assert.equal(new Set(u.weapons).size, u.weapons.length);
    }
    assert.deepEqual(field([kitted('vanguard', { side: 'fire_axe' })]).unit('p0').weapons, ['blunderbuss', 'handcannon', 'fire_axe'], 'the axe replaces the knife, not the sidearm');
});

test('kits are checked, cleaned and carried from the mission description into the battle', () => {
    const desc = sanitizeDesc({ squad: 'expedition', kits: [{ worn: { rig: 'rig_tinker' }, relic: 'glass_hour', fits: { rib_bow: 'long_case', glass_hour: 'at_peace', dash: 'long_stride' }, junk: 1 }, null] });
    assert.deepEqual(Object.keys(desc.kits[0]).sort(), ['fits', 'relic', 'worn']); assert.equal(desc.kits[1], null);
    assert.deepEqual(sanitizeDesc(structuredClone(desc)).kits, desc.kits, 'cleaning twice changes nothing');
    assert.equal(squadFor(desc)[0].kit.relic, 'glass_hour');
    for (const kits of [[{ worn: { armor: 'pack_day' } }], [{ relic: 'constructor' }], [{ side: 'lmg' }], [{ fits: { rib_bow: 'long_choke' } }], [{ fits: { coach_gun: 'cut_short' } }], [1], [null, null, null, null, null]]) assert.throws(() => sanitizeDesc({ squad: 'expedition', kits }), /Invalid kit/);
    for (const squad of Object.keys(SQUADS)) assert.ok(squadFor(sanitizeDesc({ squad })).length === 4, squad);
});

test('a soldier without a kit is exactly the soldier the game had before', () => {
    const u = field([{ type: 'grenadier', name: 'T' }]).unit('p0');
    assert.equal(u.kit, undefined); assert.equal(u.turnStart, undefined);
    assert.equal(perksOf(u).noise, 1); assert.equal(armOf(u, 'repeater').ap, WEAPONS.repeater.ap); assert.equal(skillOf(u, 'demolish'), ABILITIES.demolish);
});

test('new guns: marks, poison, soaking, freezing, shoving and shooting through a standing wall', () => {
    const shoot = (type, primary, extra = {}, at = { x: 16, y: 16 }, n = 4, more = {}) => {
        const b = field([kitted(type, extra.kit, primary)], { foes: [at], ...more }), e = b.unit('e0');
        for (let i = 0; i < n && !extra.until?.(b, e); i++) { b.unit('p0').ap = 4; b.unit('p0').ammo[b.unit('p0').weapon] = Math.max(1, b.unit('p0').ammo[b.unit('p0').weapon]); b.updateVisibility(); go(b, { type: 'shoot', aim: { point: { x: e.x + 0.5, y: e.y + 0.5, h: e.z + 2 } }, fireMode: 'single' }); }
        return { b, e };
    };
    assert.ok(hasStatus(shoot('marksman', 'lamp_rifle').e, 'marked'));
    assert.ok(hasStatus(shoot('warden', 'thorn_rifle').e, 'poisoned'));
    const hosed = shoot('warden', 'hose_cannon', {}, { x: 16, y: 18 }, 1);
    assert.ok(hasStatus(hosed.e, 'wet')); assert.ok(hosed.e.y <= 15, `pushed to ${hosed.e.y}`);
    const cold = field([kitted('tidewright', null)]), foe = cold.unit('e0'); cold.giveStatus(foe, 'wet', 3);
    for (let i = 0; i < 4 && !hasStatus(foe, 'frozen'); i++) { cold.unit('p0').ap = 4; go(cold, { type: 'shoot', aim: { unitId: 'e0', part: 'torso' } }); }
    assert.ok(hasStatus(foe, 'frozen'));
    const wall = store => store.fill(10, 19, 2, 22, 19, 5, 'concrete_wall'), through = shoot('marksman', 'crystal_splitter', { until: (b, e) => e.hp < 400 }, { x: 16, y: 16 }, 6, { prepare: wall });
    assert.ok(through.e.hp < 400, 'the beam reaches someone behind a wall'); assert.equal(through.b.store.get(16, 19, 3), MAT.concrete_wall, 'and the wall still stands');
    const stopped = shoot('marksman', 'shortbow', {}, { x: 16, y: 16 }, 3, { prepare: wall }); assert.equal(stopped.e.hp, 400);
    const slung = shoot('grenadier', 'meteor_sling', { until: (b, e) => e.y < 16 }, { x: 16, y: 16 }, 4); assert.ok(slung.e.y < 16);
    const bare = shoot('vanguard', 'rivet_gun', { until: (b, e) => e.parts.torso.armor < 1 }); assert.equal(bare.e.parts.torso.armor, 0);
});

test('new melee weapons: bleeding, stun, and a two-square hook that pulls', () => {
    const near = { foes: [{ x: 16, y: 21 }] }, axe = field([kitted('vanguard', { side: 'fire_axe' })], near);
    go(axe, { type: 'melee', weaponId: 'fire_axe', targetId: 'e0' }); assert.ok(hasStatus(axe.unit('e0'), 'bleeding'));
    const bell = field([kitted('bellringer')], near); go(bell, { type: 'melee', weaponId: 'bell_hammer', targetId: 'e0' }); assert.ok(hasStatus(bell.unit('e0'), 'stunned'));
    const hook = field([kitted('climber')], { foes: [{ x: 16, y: 20 }] }); go(hook, { type: 'melee', weaponId: 'boat_hook', targetId: 'e0' }); assert.equal(hook.unit('e0').y, 21);
    assert.equal(field([kitted('climber')], { foes: [{ x: 16, y: 19 }] }).apply({ type: 'melee', unitId: 'p0', weaponId: 'boat_hook', targetId: 'e0' }).reason, 'not_adjacent');
});

test('new throwables: tar slows, spores poison, the jar pulls inwards, a splint mends a limb', () => {
    const at = { x: 16, y: 16, z: 1 }, load = (b, id) => { b.unit('p0').inventory = [{ id: 'x', itemId: id, x: 0, y: 0, rotated: false }]; };
    const lob = id => { const b = field([kitted('vanguard')], { foes: [{ x: 16, y: 16 }, { x: 18, y: 16 }] }); load(b, id); go(b, { type: 'throw', itemId: id, to: at }); return b; };
    const tar = lob('tar_jug'); assert.equal(tar.unit('e0').statuses.find(s => s.id === 'chilled').stacks, 2);
    assert.ok(hasStatus(lob('spore_puff').unit('e0'), 'poisoned'));
    const jar = lob('vortex_jar'); assert.ok(jar.log.some(e => e.t === 'knockback'), 'someone was dragged');
    const b = field([kitted('bellringer'), kitted('vanguard')]), hurt = b.unit('p1'); hurt.parts.legs.hp = 0; hurt.parts.legs.disabled = true;
    go(b, { type: 'gadget', itemId: 'splint', targetId: 'p1' }); assert.equal(hurt.parts.legs.disabled, false); assert.ok(hurt.parts.legs.hp > 0);
    assert.equal(b.apply({ type: 'gadget', unitId: 'p0', itemId: 'splint', targetId: 'p1' }).ok, false);
});

test('modern carried items', () => {
    const load = (b, id, unit = 'p0') => { b.unit(unit).inventory = [{ id: 'x', itemId: id, x: 0, y: 0, rotated: false }]; };
    const lob = (id, foes = [{ x: 16, y: 16 }]) => { const b = field([kitted('vanguard')], { foes }); load(b, id); return b; };
    const flash = lob('flashbang'); flash.unit('e0').overwatch = {}; go(flash, { type: 'throw', itemId: 'flashbang', to: { x: 16, y: 16, z: 1 } });
    assert.ok(hasStatus(flash.unit('e0'), 'suppressed')); assert.equal(flash.unit('e0').overwatch, null);
    const gas = lob('tear_gas'); go(gas, { type: 'throw', itemId: 'tear_gas', to: { x: 16, y: 16, z: 1 } }); assert.ok(gas.log.some(e => e.t === 'smoke')); assert.ok(hasStatus(gas.unit('e0'), 'staggered'));
    const lure = lob('noise_maker', [{ x: 22, y: 12 }]); lure.unit('e0').alerted = false; go(lure, { type: 'throw', itemId: 'noise_maker', to: { x: 14, y: 14, z: 1 } });
    const went = lure.unit('e0').investigate; assert.ok(went && Math.hypot(went.x - 14, went.y - 14) < 3); assert.notEqual(lure.enemyIntel.p0?.source, 'heard');
    const ping = lob('motion_sensor', [{ x: 16, y: 16 }, { x: 2, y: 2 }]); go(ping, { type: 'throw', itemId: 'motion_sensor', to: { x: 16, y: 14, z: 1 } });
    { const seen = ping.log.filter(e => e.t === 'scan').at(-1); assert.equal(seen.sense, 'guess'); assert.equal(seen.contacts.length, 1); assert.ok(seen.contacts.every(c => Math.hypot(c.x - 16, c.y - 16) <= c.r && !c.enemyId)); }
    const aid = (id, prepare) => { const b = field([kitted('vanguard')]), u = b.unit('p0'); load(b, id); const use = { type: 'gadget', unitId: 'p0', itemId: id, targetId: 'p0' }; assert.equal(b.apply(use).ok, id === 'stim', `${id} wasted`); if (id !== 'stim') { prepare(b, u); go(b, use); } return u; };
    const tied = aid('tourniquet', (b, u) => { b.giveStatus(u, 'bleeding'); u.hp = 10; }); assert.equal(tied.hp, 12); assert.ok(!hasStatus(tied, 'bleeding'));
    const awake = aid('salts', (b, u) => { b.giveStatus(u, 'suppressed'); u.stress = 20; }); assert.equal(awake.stress, 5); assert.ok(!hasStatus(awake, 'suppressed'));
    const patched = aid('plate_patch', (b, u) => { u.whole = u.parts.torso.armor; u.parts.torso.armor = 0; }); assert.equal(patched.parts.torso.armor, Math.min(2, patched.whole));
    const b = field([kitted('vanguard')]), u = b.unit('p0'); u.inventory = [0, 1].map(i => ({ id: `s${i}`, itemId: 'stim', x: i, y: 0, rotated: false })); const ap = u.ap, hp = u.hp, shot = { type: 'gadget', unitId: 'p0', itemId: 'stim', targetId: 'p0' };
    go(b, shot); assert.deepEqual([u.ap, u.hp], [ap + 1, hp - 5]); assert.equal(b.apply(shot).ok, false);
});

test('worn gear does what it says', () => {
    const wear = (slot, id, type = 'vanguard', fits = {}) => { const b = field([kitted(type, { worn: { [slot]: id }, fits })]); return { b, u: b.unit('p0') }; };
    const diver = wear('armor', 'armor_diver'); diver.b.giveStatus(diver.u, 'wet'); diver.b.giveStatus(diver.u, 'frozen'); assert.equal(diver.u.statuses.length, 0);
    const burn = id => { const { b, u } = wear('armor', id); u.parts.torso.armor = 0; const before = u.hp; b.dealDamage(u, 'torso', 10, { element: 'pyro', applyStatuses: false }); return before - u.hp; };
    assert.equal(burn('armor_furnace'), 6); assert.equal(burn('armor_bark'), 14); assert.equal(burn('armor_medium'), 10);
    const bark = wear('armor', 'armor_bark'); bark.u.hp = 20; bark.b.startSide('player'); assert.equal(bark.u.hp, 22);
    const blast = id => { const { b, u } = wear('armor', id); for (const p of Object.values(u.parts)) p.armor = 0; b.explode({ x: 16.5, y: 21.5, h: 2.5, radius: 2.5, power: 0, damage: 16 }); return 30 - u.hp; };
    assert.ok(blast('armor_bell') <= Math.ceil(blast('armor_medium') / 2));
    const heard = id => { const { b, u } = wear('armor', id); b.unit('e0').alerted = false; b.noise(u.x, u.y, u.z, 8, u); return b.unit('e0').alerted; };
    assert.equal(heard('armor_medium'), true); assert.equal(heard('armor_quilt'), false);
    const far = id => { const b = field([kitted('vanguard', { worn: { armor: id } })], { foes: [{ x: 1, y: 1 }] }); assert.equal(b.squadConcealed, true); return { b, u: b.unit('p0') }; }, quilt = far('armor_quilt'), plain = far('armor_medium'); assert.ok(detectionRadiusFor(quilt.b, quilt.b.unit('e0'), quilt.u) < detectionRadiusFor(plain.b, plain.b.unit('e0'), plain.u));
    const drop = (slot, id, fits) => { const { b, u } = wear(slot, id, 'vanguard', fits); b.dealDamage(u, 'legs', 10, { pierce: 99, source: 'fall' }); return 30 - u.hp; };
    assert.equal(drop('rig', 'rig_climber'), 0); assert.equal(drop('rig', 'rig_patrol'), 10); assert.equal(drop('rig', 'rig_patrol', { rig: 'fall_straps' }), 5);
    const tinker = wear('rig', 'rig_tinker', 'grenadier'); tinker.u.ammo.repeater = 0; const ap = tinker.u.ap; go(tinker.b, { type: 'reload' }); assert.equal(tinker.u.ap, ap);
    const ice = field([kitted('marksman', { worn: { backpack: 'pack_icebox' } })]); ice.unit('p0').hp = 5; go(ice, { type: 'gadget', itemId: 'medkit', targetId: 'p0' }); assert.equal(ice.unit('p0').hp, 18);
    const hood = wear('helmet', 'helmet_hood'); hood.b.addStress(hood.u, 20, 'x'); assert.equal(hood.u.stress, 10);
    const aim = (mine, reaction) => { const { b, u } = mine, e = b.unit('e0'); return b.spreadFor(e, WEAPONS.musket, { x: u.x, y: u.y, h: 2 }, { target: u, reaction }).spread; };
    assert.ok(aim(wear('armor', 'armor_mirror'), true) > 1.4 * aim(wear('armor', 'armor_medium'), true)); assert.equal(aim(wear('armor', 'armor_mirror'), false), aim(wear('armor', 'armor_medium'), false));
});

test('gear upgrades: rooted, plated, stripped, watching wider, cheaper first throw, lighter load', () => {
    const mk = (fits, worn = {}, type = 'vanguard') => { const b = field([kitted(type, { worn, fits })]); return { b, u: b.unit('p0') }; };
    const base = mk({}), ram = mk({ armor: 'ram_plates' }); ram.b.knockback(ram.u, 1, 0, 3); assert.equal(ram.u.x, 16); base.b.knockback(base.u, 1, 0, 3); assert.equal(base.u.x, 19);
    assert.equal(partArmor(mk({ armor: 'extra_plate' }).u, 'torso'), partArmor(mk({}).u, 'torso') + 1);
    assert.ok(mk({ armor: 'strip_weight' }).b.mobility(mk({ armor: 'strip_weight' }).u) > mk({}).b.mobility(mk({}).u));
    assert.equal(mk({ helmet: 'trophy_bone' }).u.maxWill, CLASSES.vanguard.will + 2); assert.equal(mk({ helmet: 'side_lenses' }).u.will, CLASSES.vanguard.will - 1);
    const half = m => { go(m.b, { type: 'overwatch', toward: { x: 16, y: 1 } }); return m.u.overwatch.halfAngle; }; assert.ok(half(mk({ helmet: 'side_lenses' })) > half(mk({})));
    const loops = mk({ rig: 'quick_loops' }); go(loops.b, { type: 'throw', itemId: 'fire_flask', to: { x: 16, y: 12, z: 1 } }); assert.equal(loops.u.ap, 3); assert.equal(loops.b.throwAp(loops.u, { ap: 2 }), 2);
    const heavy = { rig: 'rig_assault', backpack: 'pack_raid', armor: 'armor_heavy' }; const a = mk({ backpack: 'hip_frame' }, heavy, 'grenadier'), c = mk({}, heavy, 'grenadier'); assert.ok(a.b.mobility(a.u) > c.b.mobility(c.u));
    const steady = (id, reaction) => { const b = field([kitted('vanguard', { fits: { smg: id } }, 'smg')]), u = b.unit('p0'); return b.spreadFor(u, WEAPONS.smg, { x: 16, y: 16, h: 2 }, { reaction }).spread; };
    assert.ok(steady('steady_rest', true) < steady('deep_drum', true) * 0.7); assert.ok(steady('steady_rest', false) > steady('deep_drum', false));
});

test('skill upgrades change how the skill plays', () => {
    const with_ = (type, fits, opt) => { const b = field([kitted(type, { fits }), kitted('vanguard')], opt); return { b, u: b.unit('p0') }; };
    let m = with_('vanguard', { dash: 'long_stride' }); cast(m.b, 'dash'); assert.equal(m.u.moveOnlyAp, 2); assert.equal(m.u.will, 3);
    m = with_('vanguard', { dash: 'smoke_heel' }); cast(m.b, 'dash'); assert.ok(m.b.field.isSmoke(16, 22, 2));
    const to = { x: 16, y: 19, z: 1 };
    m = with_('vanguard', { earth_cover: 'high_wall' }); cast(m.b, 'earth_cover', { to }); assert.equal(m.b.store.get(16, 19, 3), MAT.drystone); assert.equal(m.b.apply({ type: 'ability', unitId: 'p0', abilityId: 'earth_cover', to: { x: 16, y: 17, z: 1 } }).reason, 'out_of_range');
    m = with_('vanguard', { earth_cover: 'long_wall' }); cast(m.b, 'earth_cover', { to }); for (const x of [15, 16, 17]) assert.equal(m.b.store.get(x, 19, 2), MAT.drystone);
    m = with_('grenadier', { water_mend: 'deep_mend' }); m.b.unit('p1').hp = 5; cast(m.b, 'water_mend', { targetId: 'p1' }); assert.equal(m.b.unit('p1').hp, 19); assert.ok(hasStatus(m.b.unit('p1'), 'chilled'));
    m = with_('grenadier', { demolish: 'shaped_charge' }); cast(m.b, 'demolish'); assert.equal(m.b.demolishPower(m.u), 4); go(m.b, { type: 'shoot', aim: { point: { x: 16, y: 10, h: 2 } } }); assert.equal(m.b.demolishPower(m.u), 1);
    m = with_('grenadier', { demolish: 'second_charge' }); cast(m.b, 'demolish'); go(m.b, { type: 'shoot', aim: { point: { x: 16, y: 10, h: 2 } } }); assert.equal(m.b.demolishPower(m.u), 2); go(m.b, { type: 'shoot', aim: { point: { x: 16, y: 10, h: 2 } } }); assert.equal(m.b.demolishPower(m.u), 1);
    const pair = { foes: [{ x: 16, y: 16 }, { x: 18, y: 16 }] };
    m = with_('grenadier', { suppress: 'raking_fire' }, pair); cast(m.b, 'suppress', { targetId: 'e0' }); assert.ok(hasStatus(m.b.unit('e1'), 'suppressed')); assert.equal(m.u.ap, 1);
    m = with_('grenadier', { suppress: 'pinning_fire' }, pair); cast(m.b, 'suppress', { targetId: 'e0' }); assert.ok(hasStatus(m.b.unit('e0'), 'chilled'));
    m = with_('marksman', { quick_aim: 'fan_fire' }); cast(m.b, 'quick_aim'); assert.equal(m.b.shotAp(m.u, WEAPONS.longrifle), 1); assert.ok(m.b.spreadFor(m.u, WEAPONS.longrifle, { x: 16, y: 16, h: 2 }).mods.some(([n]) => n === 'fan fire'));
    go(m.b, { type: 'shoot', aim: { unitId: 'e0', part: 'torso' } }); assert.equal(m.b.shotAp(m.u, WEAPONS.longrifle), 3);
    const quick = field([kitted('waykeeper', { fits: { quick_aim: 'ready_hands' } })]); quick.unit('p0').ammo.crossbow = 3; cast(quick, 'quick_aim'); assert.equal(quick.unit('p0').ammo.crossbow, 30);
    const eye = id => { const x = with_('marksman', id ? { deadeye: id } : {}); cast(x.b, 'deadeye'); return x.b.spreadFor(x.u, WEAPONS.longrifle, { x: 16, y: 16, h: 2 }).spread; }; assert.ok(Math.abs(eye('held_breath') - eye(null) / 2) < 1e-9);
    m = with_('marksman', { deadeye: 'called_shot' }); m.b.unit('e0').parts.torso.armor = 11; cast(m.b, 'deadeye'); go(m.b, { type: 'shoot', aim: { unitId: 'e0', part: 'torso' } }); const hit = m.b.log.find(e => e.t === 'damage' && e.unitId === 'e0'); assert.ok(!hit || hit.amount >= 30);
    m = with_('warden', { brace: 'wide_shield' }); cast(m.b, 'brace'); assert.ok(hasStatus(m.b.unit('p1'), 'braced'));
    m = with_('warden', { brace: 'moving_wall' }); cast(m.b, 'brace'); assert.equal(m.u.moveOnlyAp, 1);
    m = with_('warden', { rally: 'drill_voice' }); cast(m.b, 'rally'); assert.equal(m.b.unit('p1').moveOnlyAp, 1); assert.equal(m.u.moveOnlyAp, 0);
    m = with_('warden', { rally: 'old_hymn' }); m.b.giveStatus(m.b.unit('p1'), 'suppressed', 2); cast(m.b, 'rally'); assert.equal(hasStatus(m.b.unit('p1'), 'suppressed'), false);
    m = with_('warden', { recon_scan: 'keen_ear' }); cast(m.b, 'recon_scan'); assert.equal(m.b.scanReadyAt, 3);
});

test('the four new soldiers’ skills', () => {
    const roof = s => s.fill(14, 12, 2, 19, 17, 7, 'concrete');
    const climb = field([kitted('climber')], { foes: [{ x: 30, y: 5 }], prepare: roof }), up = { x: 16, y: 17, z: 7 }; cast(climb, 'grapple', { to: up }); assert.deepEqual([climb.unit('p0').x, climb.unit('p0').y, climb.unit('p0').z], [16, 17, 7]);
    assert.equal(climb.apply({ type: 'ability', unitId: 'p0', abilityId: 'grapple', to: { x: 16, y: 38, z: 1 } }).reason, 'out_of_range');
    const bell = field([kitted('bellringer'), kitted('vanguard')]); bell.unit('e0').overwatch = { weaponId: 'musket', dx: 0, dy: 1, halfAngle: 1, range: 20 }; cast(bell, 'toll'); assert.equal(bell.unit('e0').overwatch, null); assert.ok(hasStatus(bell.unit('e0'), 'staggered')); assert.equal(bell.unit('e0').alerted, true);
    cast(bell, 'lend_hand', { targetId: 'p1' }); assert.equal(bell.unit('p1').ap, 5); assert.equal(bell.unit('p0').ap, 2);
    const soft = field([kitted('bellringer', { fits: { toll: 'muffled_bell' } })], { foes: [{ x: 16, y: 19 }] }); assert.equal(cast(soft, 'toll').some(e => e.t === 'heard' || e.why === 'toll'), false); assert.ok(hasStatus(soft.unit('e0'), 'staggered'));
    const tide = field([kitted('tidewright')]), there = { x: 16, y: 16, z: 1 }; cast(tide, 'flood', { to: there }); assert.ok(hasStatus(tide.unit('e0'), 'wet')); cast(tide, 'deep_freeze', { to: there }); assert.ok(hasStatus(tide.unit('e0'), 'frozen'));
    const way = field([kitted('waykeeper'), kitted('vanguard')], { foes: [{ x: 16, y: 18 }] }); cast(way, 'swap_places', { targetId: 'p1' }); assert.equal(way.unit('p0').x, 17); assert.equal(way.unit('p1').x, 16);
    cast(way, 'shove', { targetId: 'e0' }); assert.ok(way.unit('e0').y <= 16);
    assert.equal(way.apply({ type: 'ability', unitId: 'p0', abilityId: 'swap_places', targetId: 'e0' }).reason, 'no_target');
    const any = field([kitted('waykeeper', { fits: { swap_places: 'any_door' } })], { foes: [{ x: 16, y: 18 }] }); cast(any, 'swap_places', { targetId: 'e0' }); assert.equal(any.unit('p0').y, 18); assert.equal(any.unit('e0').y, 22);
});

test('every artifact works, waits before it can be used again, and charges its price', () => {
    const hold = (relic, opt = {}, fits = {}, type = 'vanguard') => { const b = field([kitted(type, { relic, fits }), kitted('vanguard')], opt); return { b, u: b.unit('p0') }; };
    let m = hold('last_kettle'); m.b.giveStatus(m.b.unit('p1'), 'frozen', 2); cast(m.b, 'last_kettle'); assert.equal(m.b.unit('p1').statuses.length, 0); assert.equal(m.b.unit('p1').moveOnlyAp, 1);
    assert.equal(m.b.apply({ type: 'ability', unitId: 'p0', abilityId: 'last_kettle' }).reason, 'support_cooldown');
    m = hold('seed_tin'); cast(m.b, 'seed_tin', { to: { x: 16, y: 18, z: 1 } }); for (const x of [15, 16, 17]) assert.equal(m.b.store.get(x, 18, 2), MAT.hedge);
    m = hold('giants_knuckle', { prepare: s => s.fill(12, 20, 2, 20, 20, 5, 'brick') }); cast(m.b, 'giants_knuckle', { to: { x: 16, y: 20, z: 1 } }); assert.equal(m.b.store.get(16, 20, 2), AIR);
    m = hold('plumb_stone', { foes: [{ x: 16, y: 16, z: 5 }], prepare: s => { s.fill(12, 12, 5, 20, 18, 5, 'oak_floor'); s.fill(12, 12, 2, 12, 18, 4, 'concrete'); s.fill(20, 12, 2, 20, 18, 4, 'concrete'); } }); cast(m.b, 'plumb_stone', { to: { x: 16, y: 16, z: 5 } }); assert.equal(m.b.unit('e0').z, 1); assert.ok(m.b.unit('e0').hp < 400);
    m = hold('spare_door', { prepare: s => s.fill(12, 20, 2, 20, 20, 5, 'brick') }); assert.equal(cast(m.b, 'spare_door', { to: { x: 16, y: 20, z: 1 } }).some(e => e.t === 'heard'), false); assert.equal(m.b.store.get(16, 20, 2), AIR); assert.equal(m.b.store.get(16, 20, 3), AIR);
    m = hold('answering_machine'); cast(m.b, 'answering_machine', { to: { x: 26, y: 12, z: 1 } }); assert.equal(m.b.unit('e0').investigate.x, 26); assert.equal(m.b.unit('p0').ap, 3);
    m = hold('undertow_cord'); assert.equal(m.b.apply({ type: 'ability', unitId: 'p0', abilityId: 'undertow_cord' }).reason, 'no_target'); m.b.giveStatus(m.b.unit('e0'), 'wet', 2); cast(m.b, 'undertow_cord'); assert.equal(m.b.unit('e0').y, 19);
    m = hold('barnacle_crown'); cast(m.b, 'barnacle_crown'); assert.ok(hasStatus(m.u, 'braced') && hasStatus(m.b.unit('p1'), 'braced'));
    m = hold('lodestone_heart'); cast(m.b, 'lodestone_heart', { targetId: 'e0' }); assert.equal(m.b.unit('e0').y, 19);
    m = hold('glass_hour'); assert.equal(m.b.apply({ type: 'ability', unitId: 'p0', abilityId: 'glass_hour' }).ok, false); go(m.b, { type: 'move', to: { x: 13, y: 22, z: 1 } }); cast(m.b, 'glass_hour'); assert.equal(m.u.x, 16);
    m = hold('judges_mask'); cast(m.b, 'judges_mask'); assert.ok(hasStatus(m.b.unit('e0'), 'marked') && hasStatus(m.u, 'marked'));
    m = hold('martyrs_cup'); m.b.unit('p1').hp = 10; cast(m.b, 'martyrs_cup', { targetId: 'p1' }); assert.equal(m.b.unit('p1').hp, 20); assert.equal(m.u.hp, 20);
    m = hold('vacuum_jar'); m.b.field.addSmoke(16, 18, 2, 2, 3); assert.ok(m.b.field.isSmoke(16, 18, 2)); cast(m.b, 'vacuum_jar', { to: { x: 16, y: 18, z: 1 } }); assert.equal(m.b.field.smoke.size, 0);
    m = hold('visitors_ear'); const scan = cast(m.b, 'visitors_ear').find(e => e.t === 'scan'); assert.deepEqual([scan.contacts[0].x, scan.contacts[0].y], [16, 16]);
    for (const id of Object.keys(RELICS)) { const x = hold(id); assert.notDeepEqual({ ...perksOf(x.u) }, { ...perksOf(field([kitted('vanguard', {})]).unit('p0')) }, `${id} has a price`); if (RELICS[id].kind === 'power') assert.deepEqual({ ...perksOf(hold(id, {}, { [id]: 'at_peace' }).u) }, { ...perksOf(field([kitted('vanguard', {})]).unit('p0')) }, `${id} at peace`); }
    m = hold('barnacle_crown', {}, { barnacle_crown: 'one_breath' }); const ap = m.u.ap; cast(m.b, 'barnacle_crown'); assert.equal(m.u.ap, ap); m.b.round = 50; assert.equal(m.b.apply({ type: 'ability', unitId: 'p0', abilityId: 'barnacle_crown' }).reason, 'support_cooldown');
    assert.equal(skillOf(hold('lodestone_heart', {}, { lodestone_heart: 'wide_open' }).u, 'lodestone_heart').range, 15);
    assert.equal(field([kitted('vanguard')]).apply({ type: 'ability', unitId: 'p0', abilityId: 'glass_hour' }).reason, 'bad_intent');
});

test('two machines given the same kits and orders stay identical', () => {
    const run = () => { const b = field([kitted('waykeeper', { relic: 'lodestone_heart', worn: { armor: 'armor_bark' }, fits: { crossbow: 'rime_rounds', shove: 'long_shove' } }), kitted('tidewright', { relic: 'undertow_cord' })]); b.apply({ type: 'ability', unitId: 'p1', abilityId: 'flood', to: { x: 16, y: 16, z: 1 } }); b.apply({ type: 'ability', unitId: 'p1', abilityId: 'undertow_cord' }); b.apply({ type: 'ability', unitId: 'p0', abilityId: 'lodestone_heart', targetId: 'e0' }); b.apply({ type: 'shoot', unitId: 'p0', aim: { unitId: 'e0', part: 'torso' } }); b.apply({ type: 'endTurn', side: 'player' }); return b.hash(); };
    assert.equal(run(), run());
});

test('mechanics are recognised from what happened in a won fight, and only then', () => {
    const b = field([kitted('marksman'), kitted('vanguard')], { foes: [{ x: 1, y: 1 }, { x: 3, y: 1 }] });
    b.kill(b.unit('e0'), 'p0'); assert.deepEqual(trialsWon(b, {}), []);
    b.giveStatus(b.unit('e1'), 'frozen', 1); b.dealDamage(b.unit('e1'), 'legs', 5, { pierce: 99, source: 'fall' }); b.kill(b.unit('e1'), 'p0');
    assert.equal(b.outcome.winner, 'player'); assert.deepEqual(trialsWon(b, {}).sort(), ['collapse', 'elements', 'extract', 'quiet']);
    const desc = { scenario: 'world-whalefall' }, first = spoilsOf(b, desc, { trials: ['quiet'], relics: [] });
    assert.ok(first.won.includes('worlds')); assert.ok(!first.opened.includes('quiet')); assert.equal(RELICS[first.relic].shelf, 'Colossal things');
    assert.notEqual(spoilsOf(b, desc, { trials: [], relics: [first.relic] }).relic, first.relic);
    assert.equal(spoilsOf(b, desc, { trials: [], relics: Object.keys(RELICS) }).relic, null);
});

test('on a real map the Spare Door opens a wall you can then walk through, and Plumb Stone drops an upper floor', () => {
    const b = createBattle(sanitizeDesc({ scenario: 'operation', operation: { plot: 'suburb' }, seed: 2, squad: 'expedition', kits: [{ relic: 'spare_door' }, { relic: 'plumb_stone' }] })), u = b.unit('p0'), v = b.unit('p1');
    let opened = 0, through = 0, dropped = 0;
    for (let y = 4; y < b.store.depth - 4 && opened < 6; y++) for (let x = 4; x < b.store.width - 4 && opened < 6; x++) for (const s of b.store.surfaces(x, y)) {
        const n = b.store.surfaces(x + 1, y).find(q => Math.abs(q.z - s.z) < 0.1); if (!n || s.headroom < 2 || n.headroom < 2) continue;
        const from = { x, y, z: s.z }, to = { x: x + 1, y, z: n.z }; if (!b.store.between(from, to).wall) continue;
        Object.assign(u, from, { ap: 4, will: 6, relicReadyAt: 0 }); if (!b.apply({ type: 'ability', unitId: 'p0', abilityId: 'spare_door', to }).ok) continue;
        opened++; if (!b.store.between(from, to).wall) through++;
    }
    assert.ok(opened >= 4 && through >= opened - 2, `${through} of ${opened}`);
    for (let y = 4; y < b.store.depth - 4 && !dropped; y++) for (let x = 4; x < b.store.width - 4 && !dropped; x++) for (const s of b.store.surfaces(x, y)) { Object.assign(v, { x, y, z: s.z, ap: 4, will: 6 }); if (s.z > 2 && b.apply({ type: 'ability', unitId: 'p1', abilityId: 'plumb_stone', to: { x, y, z: s.z } }).ok) { dropped = 1; assert.ok(v.z < s.z, 'whoever stood there fell'); break; } }
    assert.equal(dropped, 1);
});

const cellAim = (b, u, y, reaction = false) => b.spreadFor(u, WEAPONS[u.weapon], { x: 16.5, y: y + 0.5, h: 2 }, { reaction }).spread;
const lane = (b, u) => { u.ap = 4; go(b, { type: 'overwatch', toward: { x: 16, y: 1 } }); return { range: u.overwatch.range, wide: u.overwatch.halfAngle * 360 / Math.PI }; };

test('attachments change overwatch range and width, and a scoped watcher really fires at that range', () => {
    const watch = (fits, primary = 'repeater', type = 'grenadier') => { const b = field([kitted(type, { fits }, primary)]); return lane(b, b.unit('p0')); };
    const plain = watch({}), scope = watch({ 'repeater.sight': 'long_glass' }), holo = watch({ 'repeater.sight': 'holo_sight' }), barrel = watch({ 'repeater.barrel': 'long_barrel', 'repeater.grip': 'bipod' });
    assert.equal(plain.range, 24); assert.equal(scope.range, 33); assert.ok(scope.wide < plain.wide - 10); assert.ok(holo.wide > plain.wide + 8 && holo.range < plain.range); assert.equal(barrel.range, 31);
    assert.ok(watch({}, 'short_carbine', 'warden').range < watch({}, 'bullpup', 'warden').range); assert.equal(watch({}, 'squad_mg').range, 28);
    const reacts = fits => { const b = field([kitted('grenadier', { fits })], { foes: [{ x: 10, y: 1 }] }), u = b.unit('p0'), e = b.unit('e0'); Object.assign(u, { x: 16, y: 36 }); lane(b, u); Object.assign(e, { x: 16, y: 7 }); b.checkReactions(e, [{ x: 15, y: 7, z: 1 }, { x: 16, y: 7, z: 1 }]); return b.log.some(q => q.t === 'reaction'); };
    assert.equal(reacts({}), false, '29 squares is too far for a plain rifle'); assert.equal(reacts({ 'repeater.sight': 'long_glass' }), true, 'but not with the 8x scope');
});

test('sights, bipods and rounds do what their text says', () => {
    const mk = (fits, type = 'grenadier', primary) => { const b = field([kitted(type, { fits }, primary)]); return { b, u: b.unit('p0') }; };
    const base = mk({}), dot = mk({ 'repeater.sight': 'red_dot' }), glass = mk({ 'repeater.sight': 'long_glass' });
    assert.ok(cellAim(dot.b, dot.u, 14) < cellAim(base.b, base.u, 14)); assert.ok(cellAim(dot.b, dot.u, 2) > cellAim(base.b, base.u, 2)); assert.ok(cellAim(glass.b, glass.u, 18) > cellAim(base.b, base.u, 18) * 1.5); assert.ok(cellAim(glass.b, glass.u, 3) < cellAim(base.b, base.u, 3) * 0.6);
    const pod = mk({ 'repeater.grip': 'bipod' }), still = cellAim(pod.b, pod.u, 10); pod.u.movedThisTurn = 1; assert.ok(still < cellAim(pod.b, pod.u, 10) * 0.65);
    const slug = mk({ 'blunderbuss.rounds': 'slug_rounds' }, 'vanguard'), w = armOf(slug.u, 'blunderbuss'); assert.equal(w.pellets, 1); assert.ok(w.damage > 25 && w.range > 11);
    go(slug.b, { type: 'shoot', aim: { point: { x: 16.5, y: 16.5, h: 3 } } }); assert.equal(slug.b.log.find(e => e.t === 'shot').projectiles.length, 1);
    const all = mk({ 'repeater.sight': 'scope_4x', 'repeater.muzzle': 'compensator', 'repeater.barrel': 'long_barrel', 'repeater.grip': 'foregrip', 'repeater.stock': 'padded_stock', 'repeater.magazine': 'extended_mag', 'repeater.rounds': 'ap_rounds' });
    const full = armOf(all.u, 'repeater'); assert.equal(all.u.ammo.repeater, full.ammo); assert.ok(full.ammo > 38 && full.pierce === 5 && full.range === 25); assert.ok(carryWeight(all.u) > carryWeight(base.u) + 2); assert.ok(full.recoil.climb < WEAPONS.repeater.recoil.climb * 0.3);
    const smoky = mk({ 'repeater.sight': 'thermal_sight' }); smoky.b.field.addSmoke(16, 16, 2, 2, 3); base.b.field.addSmoke(16, 16, 2, 2, 3); const at = m => m.b.spreadFor(m.u, WEAPONS.repeater, { x: 16.5, y: 16.5, h: 2 }, { target: m.b.unit('e0') }).mods.some(([n]) => n === 'smoke'); assert.equal(at(smoky), false); assert.equal(at(base), true);
    const heard = fits => { const m = mk(fits); m.b.unit('e0').investigate = null; go(m.b, { type: 'shoot', aim: { point: { x: 4, y: 22, h: 2 } } }); return !!m.b.unit('e0').investigate; }; assert.equal(heard({}), true); assert.equal(heard({ 'repeater.muzzle': 'flash_hider' }), false);
});

test('modern guns: smoke launcher, stun gun, riot launcher and light and heavy weapons', () => {
    const smoke = field([kitted('grenadier', {}, 'smoke_launcher')]); go(smoke, { type: 'shoot', aim: { point: { x: 16.5, y: 14.5, h: 1.2 } } }); assert.ok(smoke.field.smoke.size > 10);
    const stun = field([kitted('vanguard', { side: 'stun_gun' })], { foes: [{ x: 16, y: 19 }] }); go(stun, { type: 'switchWeapon', weaponId: 'stun_gun' }); for (let i = 0; i < 3 && !hasStatus(stun.unit('e0'), 'stunned'); i++) { stun.unit('p0').ammo.stun_gun = 1; stun.unit('p0').ap = 4; go(stun, { type: 'shoot', aim: { unitId: 'e0', part: 'torso' } }); } assert.ok(hasStatus(stun.unit('e0'), 'stunned'));
    const pace = primary => { const b = field([kitted('grenadier', {}, primary)]); return b.mobility(b.unit('p0')); }; assert.ok(pace('squad_mg') < pace('repeater') - 0.5);
    const quick = field([kitted('warden', {}, 'short_carbine')]), slow = field([kitted('warden', {}, 'bullpup')]); assert.ok(quick.mobility(quick.unit('p0')) > slow.mobility(slow.unit('p0')));
});

test('body armour covers the chest and arms, leg armour the legs; both cost weight, speed and space', () => {
    const mk = (worn, type = 'vanguard', fits = {}) => { const b = field([kitted(type, { worn, fits })]); return { b, u: b.unit('p0') }; };
    const parts = m => [m.u.parts.head.armor, m.u.parts.torso.armor, m.u.parts.armL.armor, m.u.parts.legs.armor];
    assert.deepEqual(parts(mk({ armor: 'armor_eod', legs: 'legs_light' })), [1, 4, 3, 0]); assert.deepEqual(parts(mk({ armor: 'armor_soft', legs: 'legs_full', helmet: 'helmet_visor' })), [4, 1, 0, 4]);
    const light = mk({ armor: 'armor_soft', legs: 'legs_runner', backpack: 'pack_hip' }), heavy = mk({ armor: 'armor_eod', legs: 'legs_full' });
    assert.ok(light.b.mobility(light.u) > heavy.b.mobility(heavy.u) * 2); assert.ok(carryWeight(heavy.u) > carryWeight(light.u) + 18);
    assert.deepEqual([spaceOf(heavy.u, 'backpack'), spaceOf(heavy.u, 'rig'), spaceOf(heavy.u, 'pockets')], [{ width: 6, height: 3 }, { width: 2, height: 3 }, { width: 2, height: 0 }]);
    assert.equal(spaceOf(mk({ legs: 'legs_cargo' }).u, 'pockets').height, 3); assert.equal(spaceOf(mk({ armor: 'armor_heavy' }).u, 'rig').width, 3); assert.equal(spaceOf(mk({ armor: 'armor_heavy' }, 'vanguard', { armor: 'side_pouches' }).u, 'rig').width, 4);
    for (const type of Object.keys(CLASSES)) for (const armor of wearOptions(type, 'armor')) for (const backpack of ['pack_hip', 'pack_day']) assert.equal(validateLoadout(mk({ armor, legs: 'legs_full', backpack }, type).u), null, `${type} ${armor} ${backpack}`);
    const hit = (worn, n = 1, shred = 0) => { const m = mk(worn); for (let i = 0; i < n; i++) m.b.dealDamage(m.u, 'torso', 2, { shred }); return m.u.parts.torso.armor; };
    assert.equal(hit({ armor: 'armor_ceramic' }, 2), 2); assert.equal(hit({ armor: 'armor_steel' }, 2, 1), 3); assert.equal(hit({ armor: 'armor_medium' }, 1, 1), 1);
    const frame = mk({ armor: 'armor_exo', backpack: 'pack_raid' }), bare = mk({ armor: 'armor_exo', backpack: 'pack_raid' }, 'vanguard', { armor: 'strip_weight' }); assert.equal(carryLimit(frame.u), 26); assert.ok(carryWeight(bare.u) < carryWeight(frame.u));
    const limp = worn => { const m = mk(worn), full = m.b.mobility(m.u); m.u.parts.legs.disabled = true; return m.b.mobility(m.u) / full; }; assert.ok(limp({ legs: 'legs_powered' }) > 0.8 && limp({ legs: 'legs_pads' }) < 0.55);
    const far = mk({ rig: 'rig_grenadier' }); assert.equal(far.b.apply({ type: 'throw', unitId: 'p0', itemId: 'fire_flask', to: { x: 16, y: 7, z: 1 } }).ok, true); assert.equal(mk({}).b.apply({ type: 'throw', unitId: 'p0', itemId: 'fire_flask', to: { x: 16, y: 7, z: 1 } }).reason, 'out_of_range');
    assert.equal(reserveAmmo(mk({ rig: 'rig_bearer' }, 'grenadier').u, WEAPONS.repeater), 180);
    const medic = field([kitted('bellringer', { worn: { backpack: 'pack_medic' } }), { ...kitted('vanguard') }]); Object.assign(medic.unit('p1'), { x: 20, hp: 5 }); go(medic, { type: 'gadget', itemId: 'medkit', targetId: 'p1' }); assert.equal(medic.unit('p1').hp, 13);
    const radio = mk({ backpack: 'pack_radio' }); cast(radio.b, 'recon_scan'); assert.equal(radio.b.scanReadyAt, 3);
});

test('artifacts change skills and stats', () => {
    const hold = (type, relic, opt, fits = {}) => { const b = field([kitted(type, { relic, fits }), kitted('vanguard')], opt); return { b, u: b.unit('p0') }; };
    const base = field([kitted('vanguard')]).unit('p0');
    let m = hold('vanguard', 'fathers_watch'); cast(m.b, 'earth_cover', { to: { x: 16, y: 19, z: 1 } }); assert.equal(m.u.moveOnlyAp, 1); cast(m.b, 'dash'); assert.equal(m.u.moveOnlyAp, 2);
    m = hold('grenadier', 'giants_marrow'); assert.ok(skillOf(m.u, 'water_mend').range > 9); assert.ok(skillOf(m.u, 'water_sense').reach > 20); assert.equal(skillOf(m.u, 'recon_scan').range, ABILITIES.recon_scan.range);
    m = hold('grenadier', 'name_tag'); cast(m.b, 'swap_places', { targetId: 'p1' }); assert.equal(m.u.x, 17);
    m = hold('marksman', 'tether_reel'); cast(m.b, 'grapple', { to: { x: 16, y: 18, z: 1 } }); assert.equal(m.u.y, 18);
    m = hold('marksman', 'echo_shell'); cast(m.b, 'deadeye'); assert.equal(m.u.will, m.u.maxWill); cast(m.b, 'quick_aim'); assert.equal(m.u.will, m.u.maxWill - 2);
    m = hold('marksman', 'blood_ledger'); m.u.will = 0; cast(m.b, 'deadeye'); assert.equal(m.u.hp, 24); m.u.hp = 4; assert.equal(m.b.apply({ type: 'ability', unitId: 'p0', abilityId: 'quick_aim' }).reason, 'no_will');
    m = hold('waykeeper', 'split_prism', { foes: [{ x: 16, y: 19 }, { x: 18, y: 19 }] }); cast(m.b, 'shove', { targetId: 'e0' }); assert.ok(m.b.unit('e0').y < 19 && m.b.unit('e1').y < 19); assert.equal(m.u.ap, 3); assert.equal(m.u.will, m.u.maxWill - 1);
    assert.equal(hold('vanguard', 'milk_tooth').u.maxHp, 40); assert.equal(hold('vanguard', 'milk_tooth', {}, { milk_tooth: 'wide_awake' }).u.maxHp, 45); assert.equal(hold('vanguard', 'exit_sign').u.hp, 26);
    m = hold('vanguard', 'milk_tooth', {}, { milk_tooth: 'old_bargain' }); assert.equal(m.u.maxHp, 40); assert.equal(perksOf(m.u).move, 0); assert.equal(m.u.maxWill, base.maxWill - 1);
    assert.ok(hold('vanguard', 'cold_eye').u.accuracy > base.accuracy * 1.1); assert.equal(hold('vanguard', 'saints_finger').u.parts.torso.armor, base.parts.torso.armor + 1); assert.equal(hold('vanguard', 'dog_tags').u.maxWill, base.maxWill + 2);
    m = hold('vanguard', 'rift_shard'); m.u.will = 1; m.b.startSide('player'); assert.equal(m.u.will, 3);
    m = hold('grenadier', 'sun_stone'); lane(m.b, m.u); assert.equal(m.u.reactionsLeft, 2);
});

test('upgrades saved under the older names still load', () => {
    assert.deepEqual(sanitizeKit('grenadier', { fits: { repeater: 'felt_wrap' } }).fits, { 'repeater.muzzle': 'felt_wrap' });
});
