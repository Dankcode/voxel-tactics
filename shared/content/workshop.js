import { RELICS } from './relics.js';
import { WEAPON_FAMILIES } from './arsenal.js';
import { WEAPONS } from './weapons.js';
import { GUN_PARTS, FAMILY_PARTS, partWorks } from './gunparts.js';

const trial = (id, name, how) => [id, Object.freeze({ id, name, how })];
export const TRIALS = Object.freeze(Object.fromEntries([
    trial('quiet', 'First strike', 'Kill an enemy before anyone knows you are there.'),
    trial('overwatch', 'Held lane', 'Hit two different enemies with overwatch shots.'),
    trial('breach', 'Through the door', 'Breach a room with someone inside.'),
    trial('collapse', 'Bring it down', 'Hurt an enemy with a fall or falling rubble.'),
    trial('elements', 'Cold snap', 'Freeze a wet enemy solid.'),
    trial('hold', 'Stood our ground', 'Win a hold mission.'),
    trial('recover', 'Carried home', 'Win a recovery mission.'),
    trial('extract', 'Everyone home', 'Win with nobody killed.'),
    trial('titan', 'Giant killer', 'Bring down a Wall Strider or a Siege Weaver.'),
    trial('crash', 'House of cards', 'Bring down 25 pieces of the map with one action.'),
    trial('level', 'Level the place', 'Break 150 pieces of the map in one mission.'),
    trial('buried', 'Buried', 'Kill two enemies with falls or falling rubble in one mission.'),
    trial('worlds', 'Other places', 'Win in one of the strange worlds, or in another dimension.')
]));

const fit = (id, name, trialId, on, gain, cost, effect) => [id, Object.freeze({ id, name, trial: trialId, on, gain, cost, ...effect })];
const slot = name => ({ slot: name }), skill = name => ({ skill: name }), RELIC = { slot: 'relic' };

export const FITTINGS = Object.freeze({ ...GUN_PARTS, ...Object.fromEntries([

    fit('ram_plates', 'Ram plates', 'breach', slot('armor'), 'Cannot be pushed, pulled or thrown', 'Slower', { perk: { rooted: true, move: -0.3 } }),
    fit('oilskin', 'Oilskin lining', 'elements', slot('armor'), 'Cannot be set on fire or chilled', '1 less armour on the chest', { perk: { resist: ['burning', 'chilled'], armor: { torso: -1 } } }),
    fit('extra_plate', 'Extra plate', 'hold', slot('armor'), '1 more armour on the chest and arms', '2.5 kg heavier and slower', { perk: { armor: { torso: 1, armL: 1, armR: 1 }, weight: 2.5, move: -0.3 } }),
    fit('strip_weight', 'Stripped down', 'extract', slot('armor'), 'Lighter and faster', '1 less armour on the arms', { perk: { armor: { armL: -1, armR: -1 }, weight: -1.5, move: 0.3 } }),
    fit('grey_cloth', 'Grey cloth', 'quiet', slot('helmet'), 'Enemies notice you later', '1 less armour on the head', { perk: { seen: 0.75, armor: { head: -1 } } }),
    fit('side_lenses', 'Side lenses', 'overwatch', slot('helmet'), 'Watches a wider lane', '1 less Will', { perk: { watch: 12, will: -1 } }),
    fit('trophy_bone', 'Trophy bone', 'titan', slot('helmet'), '2 more Will', 'Enemies notice you sooner', { perk: { will: 2, seen: 1.3 } }),
    fit('fall_straps', 'Fall straps', 'collapse', slot('rig'), 'Half damage from falling', 'Slightly slower', { perk: { fall: 0.5, move: -0.1 } }),
    fit('quick_loops', 'Quick loops', 'recover', slot('rig'), 'Your first throw each turn costs 1 less, never below 1', '1 less armour on the arms', { perk: { throwAp: -1, armor: { armL: -1, armR: -1 } } }),
    fit('hip_frame', 'Hip frame', 'recover', slot('backpack'), 'Carries 8 kg without slowing you', '1 less armour on the chest', { perk: { carry: 8, armor: { torso: -1 } } }),
    fit('blast_mat', 'Blast mat', 'collapse', slot('backpack'), 'A third less blast damage', 'Slower', { perk: { blast: 0.67, move: -0.2 } }),

    fit('long_stride', 'Long stride', 'extract', skill('dash'), 'Two moves instead of one', '1 more Will', { stats: { set: { steps: 2 }, add: { wp: 1 } } }),
    fit('smoke_heel', 'Smoke heel', 'quiet', skill('dash'), 'Leaves smoke where you started', '1 more Will', { stats: { set: { smoke: 1.5 }, add: { wp: 1 } } }),
    fit('high_wall', 'High wall', 'collapse', skill('earth_cover'), 'Twice as tall: full cover', 'Within 3 instead of 6', { stats: { set: { tall: true, range: 3 } } }),
    fit('long_wall', 'Long wall', 'hold', skill('earth_cover'), 'Three squares wide', '1 more Will', { stats: { set: { wide: true }, add: { wp: 1 } } }),
    fit('deep_mend', 'Deep mend', 'elements', skill('water_mend'), 'Heals 6 more', 'The friend is chilled for a turn', { stats: { add: { heal: 6 }, set: { chill: true } } }),
    fit('long_reach', 'Long reach', 'recover', skill('water_mend'), 'Within 14 instead of 6', 'Heals 3 less', { stats: { set: { range: 14 }, add: { heal: -3 } } }),
    fit('shaped_charge', 'Shaped charge', 'breach', skill('demolish'), 'Four times the damage to walls instead of double', '2 more Will', { stats: { set: { power: 4 }, add: { wp: 2 } } }),
    fit('second_charge', 'Second charge', 'collapse', skill('demolish'), 'Lasts for two shots or blasts', '1 more Will', { stats: { set: { uses: 2 }, add: { wp: 1 } } }),
    fit('raking_fire', 'Raking fire', 'hold', skill('suppress'), 'Also suppresses enemies within 3 of the target', '1 more action point', { stats: { set: { rake: 3 }, add: { ap: 1 } } }),
    fit('pinning_fire', 'Pinning fire', 'overwatch', skill('suppress'), 'The target is slowed too', '1 more Will', { stats: { set: { pin: true }, add: { wp: 1 } } }),
    fit('fan_fire', 'Fan fire', 'quiet', skill('quick_aim'), 'The next shot costs 2 less, never below 1', 'That shot is 40% wilder', { stats: { set: { cut: 2, wild: 1.4 } } }),
    fit('ready_hands', 'Ready hands', 'breach', skill('quick_aim'), 'Reloads the weapon as well', '1 more Will', { stats: { set: { reload: true }, add: { wp: 1 } } }),
    fit('held_breath', 'Held breath', 'overwatch', skill('deadeye'), 'A quarter of the spread instead of half', '1 more action point', { stats: { set: { focus: 0.25 }, add: { ap: 1 } } }),
    fit('called_shot', 'Called shot', 'titan', skill('deadeye'), 'The shot ignores 6 more armour', '1 more Will', { stats: { set: { pierce: 6 }, add: { wp: 1 } } }),
    fit('wide_shield', 'Wide shield', 'hold', skill('brace'), 'Covers friends next to you', '1 more Will', { stats: { set: { radius: 1.6 }, add: { wp: 1 } } }),
    fit('moving_wall', 'Moving wall', 'breach', skill('brace'), 'You get a free move', '1 more Will', { stats: { set: { step: 1 }, add: { wp: 1 } } }),
    fit('drill_voice', 'Drill voice', 'extract', skill('rally'), 'Friends also get a free move', '1 more action point', { stats: { set: { step: 1 }, add: { ap: 1 } } }),
    fit('old_hymn', 'Old hymn', 'worlds', skill('rally'), 'Also ends panic and suppression, within 10', '1 more Will', { stats: { set: { clear: true, radius: 10 }, add: { wp: 1 } } }),
    fit('keen_ear', 'Keen ear', 'quiet', skill('recon_scan'), 'Ready again a round sooner', '1 more Will', { stats: { add: { cooldown: -1, wp: 1 } } }),
    fit('deep_roots', 'Deep roots', 'recover', skill('seismic_sense'), 'Feels 20 squares instead of 14', '1 more Will', { stats: { set: { reach: 20 }, add: { wp: 1 } } }),
    fit('far_tide', 'Far tide', 'recover', skill('water_sense'), 'Feels 20 squares instead of 14', '1 more Will', { stats: { set: { reach: 20 }, add: { wp: 1 } } }),
    fit('long_battery', 'Long battery', 'recover', skill('scout_drone'), 'Flies 28 squares instead of 18', '1 more Will', { stats: { set: { range: 28 }, add: { wp: 1 } } }),
    fit('fine_saw', 'Fine saw', 'breach', skill('quiet_cut'), 'Cuts 6 squares away instead of 3', '1 more Will', { stats: { set: { range: 6 }, add: { wp: 1 } } }),
    fit('long_rope', 'Long rope', 'collapse', skill('grapple'), '11 squares instead of 7', '1 more Will', { stats: { set: { range: 11 }, add: { wp: 1 } } }),
    fit('muffled_bell', 'Muffled bell', 'quiet', skill('toll'), 'Nobody hears it but its targets', 'Reaches 4 instead of 7', { stats: { set: { noise: 0, radius: 4 } } }),
    fit('far_hand', 'Far hand', 'extract', skill('lend_hand'), 'Works on any friend within 8', '1 more Will', { stats: { set: { range: 8 }, add: { wp: 1 } } }),
    fit('spring_tide', 'Spring tide', 'elements', skill('flood'), 'Covers twice the area', '1 more Will', { stats: { set: { radius: 3.2 }, add: { wp: 1 } } }),
    fit('black_ice', 'Black ice', 'elements', skill('deep_freeze'), 'Covers twice the area', '1 more action point', { stats: { set: { radius: 3.2 }, add: { ap: 1 } } }),
    fit('any_door', 'Any door', 'worlds', skill('swap_places'), 'Works on enemies too', '1 more Will', { stats: { set: { foes: true }, add: { wp: 1 } } }),
    fit('long_shove', 'Long shove', 'breach', skill('shove'), 'Pushes 5 squares instead of 3', '1 more action point', { stats: { set: { push: 5 }, add: { ap: 1 } } }),

    fit('wide_open', 'Wide open', 'worlds', RELIC, 'Works half as far again', '1 more Will', { stats: { mul: { range: 1.5, radius: 1.5 }, add: { wp: 1 } } }),
    fit('one_breath', 'One breath', 'worlds', RELIC, 'Costs no action points and no Will', 'Works once per mission', { stats: { set: { ap: 0, wp: 0, once: true } } }),
    fit('at_peace', 'At peace', 'worlds', RELIC, 'Its price is gone', 'Takes 2 rounds longer to recover', { stats: { add: { cooldown: 2 } }, free: true }),
    fit('old_bargain', 'Old bargain', 'worlds', RELIC, 'Its price is gone', '1 less Will', { perk: { will: -1 }, free: true }),
    fit('wide_awake', 'Wide awake', 'worlds', RELIC, 'What it gives you is half as strong again', 'So is its price', { swell: 1.5 }),

    fit('knee_steel', 'Steel kneecaps', 'breach', slot('legs'), '1 more armour on the legs', '1.2 kg heavier, slightly slower', { perk: { armor: { legs: 1 }, weight: 1.2, move: -0.1 } }),
    fit('cut_loose', 'Cut loose', 'extract', slot('legs'), 'Faster', '1 less armour on the legs', { perk: { armor: { legs: -1 }, move: 0.25 } }),
    fit('felt_soles', 'Felt soles', 'quiet', slot('legs'), 'You make 30% less noise', 'Falls hurt a third more', { perk: { noise: 0.7, fall: 1.33 } }),
    fit('thigh_pouch', 'Thigh pouch', 'recover', slot('legs'), 'Two more pocket squares', 'Slightly slower', { perk: { takes: { pockets: -1 }, move: -0.1 } }),
    fit('side_pouches', 'Side pouches', 'recover', slot('armor'), 'Gives back a column of rig space', '1 less armour on the arms', { perk: { takes: { rig: -1 }, armor: { armL: -1, armR: -1 } } })
]) });

const FIT_LIST = Object.values(FITTINGS);
export const GEAR_SLOTS = Object.freeze(['armor', 'legs', 'helmet', 'rig', 'backpack']);
export const partSlots = id => WEAPONS[id].parts || FAMILY_PARTS[WEAPON_FAMILIES[id]] || [];
const relicFit = (f, r) => (r.kind === 'power' ? ['wide_open', 'one_breath', 'at_peace'].includes(f.id) && (f.id !== 'wide_open' || r.range || r.radius) : f.id === 'old_bargain' || (f.id === 'wide_awake' && r.kind === 'stat'));
export function fittingsFor(key) {
    if (GEAR_SLOTS.includes(key)) return FIT_LIST.filter(f => f.on.slot === key);
    if (RELICS[key]) return FIT_LIST.filter(f => f.on.slot === 'relic' && relicFit(f, RELICS[key]));
    const [arm, part] = key.split('.');
    if (WEAPONS[arm]) return part ? FIT_LIST.filter(f => f.on.part === part && partWorks(f, WEAPONS[arm])) : partSlots(arm).flatMap(s => fittingsFor(`${arm}.${s}`));
    return FIT_LIST.filter(f => f.on.skill === key);
}
export const fits = (key, id) => fittingsFor(key).some(f => f.id === id);
export const partKey = (key, id) => (WEAPONS[key] && FITTINGS[id]?.on.part ? `${key}.${FITTINGS[id].on.part}` : key);
export const relicsOf = shelf => Object.values(RELICS).filter(r => r.shelf === shelf);

const each = (obj, fn) => { for (const [k, v] of Object.entries(obj || {})) fn(k, v); };
export function applyStats(base, ...list) {
    list = list.filter(Boolean);
    if (!list.length) return base;
    const out = { ...base };
    const edit = (path, fn, missing) => {
        const [a, b] = path.split('.');
        if (b) { if (out[a]?.[b] != null) out[a] = { ...out[a], [b]: fn(out[a][b]) }; } else if (out[a] != null || missing) out[a] = fn(out[a] ?? 0);
    };
    for (const s of list) each(s.mul, (k, v) => edit(k, n => n * v));
    for (const s of list) each(s.add, (k, v) => edit(k, n => n + v, true));
    for (const s of list) { Object.assign(out, s.set); for (const k of ['near', 'far']) if (s[k]) out[k] = [...(out[k] || []), s[k]]; if (s.still) out.still = (out.still || 1) * s.still; }
    return out;
}
