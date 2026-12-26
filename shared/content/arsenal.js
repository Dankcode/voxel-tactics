import { UNIQUE_ARMS, UNIQUE_GEAR, UNIQUE_PRIMARY, UNIQUE_SIDE } from './uniques.js';
import { MODERN_ARMS, MODERN_GEAR, MODERN_ITEMS, MODERN_PRIMARY, MODERN_SIDE } from './modern.js';

export const ARSENAL = Object.freeze({
    rivet_gun: { name: 'Rivet Gun', family: 'rifle', from: 'The works', kind: 'ballistic', ammoType: 'ar', ammo: 12, fireModes: ['single', 'burst'], defaultMode: 'burst',
        ap: 2, damage: 7, pierce: 1, voxel: 3, energy: 4, velocity: 300, shred: 1, spread: 1.9, range: 10, maxRange: 18, reloadAp: 1, noise: 13, weight: 3.6, minRangeMult: 0.5,
        recoil: { climb: 0.3, drift: 0.2, bloom: 0.25, heat: 0.35 }, cutIn: 'burst', text: 'Each rivet that lands tears off a point of armour. Weak on its own; the next gun does the killing.' },
    coach_gun: { name: 'Coach Gun', family: 'shotgun', from: 'Dry places', kind: 'ballistic', ammoType: 'shotgun', ammo: 2, pellets: 10, projectiles: 10, softRange: true,
        ap: 1, damage: 2.6, pierce: 0, voxel: 1, energy: 1, velocity: 340, shred: 1, knockback: 2, spread: 4.4, range: 5, maxRange: 13, reloadAp: 2, noise: 16, weight: 3, minRangeMult: 0.3,
        recoil: { climb: 1.6, drift: 0.5, bloom: 0.6, heat: 0.8 }, cutIn: 'shot', text: 'Two barrels, one action point each. Then two action points to reload.' },
    thorn_rifle: { name: 'Thorn Rifle', family: 'rifle', from: 'Overgrowth', kind: 'ballistic', ammoType: 'ar', ammo: 10, inflicts: 'poisoned',
        ap: 1, damage: 5, pierce: 3, voxel: 1, energy: 2, velocity: 220, shred: 0, spread: 1.2, range: 16, maxRange: 28, reloadAp: 1, noise: 3, weight: 2.4, minRangeMult: 0.7,
        recoil: { climb: 0.2, drift: 0.1, bloom: 0.2, heat: 0.3 }, cutIn: 'shot', text: 'Quiet and quick. The thorn does little; the poison works for three turns.' },
    rib_bow: { name: 'Rib Bow', family: 'precision', parts: ['sight', 'grip', 'rounds'], from: 'Colossal things', kind: 'ballistic', ammoType: 'high', ammo: 1,
        ap: 2, damage: 22, pierce: 5, voxel: 2, energy: 4, velocity: 90, shred: 0, spread: 0.8, range: 16, maxRange: 28, reloadAp: 1, noise: 0, weight: 2.2, minRangeMult: 0.7,
        recoil: { climb: 0.1, drift: 0.1, bloom: 0.2, heat: 0.2 }, cutIn: 'shot', text: 'Makes no sound at all. One arrow, then draw the next.' },
    lamp_rifle: { name: 'Lighthouse Rifle', family: 'precision', from: 'Deep and cold', kind: 'ballistic', ammoType: 'high', ammo: 5, scoped: true, inflicts: 'marked',
        ap: 2, damage: 9, pierce: 2, voxel: 2, energy: 6, velocity: 800, shred: 0, spread: 0.6, range: 28, maxRange: 46, reloadAp: 1, noise: 12, weight: 4.6, minRangeMult: 0.9,
        recoil: { climb: 0.5, drift: 0.2, bloom: 0.3, heat: 0.4 }, cutIn: 'shot', text: 'Whoever it hits shines: easier to hit, and hurt more by every shot, for two rounds.' },
    crystal_splitter: { name: 'Crystal Splitter', family: 'precision', parts: ['sight', 'barrel', 'grip', 'stock', 'magazine'], from: 'Rift country', kind: 'ballistic', ammoType: 'high', ammo: 2,
        ap: 3, damage: 17, pierce: 2, voxel: 0, energy: 60, phase: 14, velocity: 900, shred: 0, spread: 0.55, range: 20, maxRange: 38, reloadAp: 2, noise: 10, weight: 5, minRangeMult: 0.8,
        recoil: { climb: 0.4, drift: 0.2, bloom: 0.3, heat: 0.5 }, cutIn: 'heavy', text: 'Its beam goes through walls and leaves them standing. You still have to know who is behind them.' },
    crank_gun: { name: 'Crank Gun', family: 'heavy', from: 'The works', kind: 'ballistic', ammoType: 'ar', ammo: 50, fireModes: ['auto'], defaultMode: 'auto',
        ap: 2, damage: 8, pierce: 1, voxel: 2, energy: 5, velocity: 640, shred: 0, spread: 2.2, range: 18, maxRange: 30, reloadAp: 4, noise: 18, weight: 8, minRangeMult: 0.65,
        recoil: { climb: 0.35, drift: 0.3, bloom: 0.3, heat: 0.4 }, cutIn: 'burst', text: 'Five rounds every pull and fifty in the drum. Reloading takes a whole turn.' },
    meteor_sling: { name: 'Meteor Sling', family: 'heavy', parts: ['sight', 'grip', 'stock'], from: 'Off-world', kind: 'ballistic', ammoType: 'high', ammo: 3,
        ap: 2, damage: 3, pierce: 0, voxel: 2, energy: 3, velocity: 90, shred: 0, spread: 1.5, range: 16, maxRange: 26, reloadAp: 2, noise: 14, weight: 5, minRangeMult: 1,
        blast: { radius: 1.8, power: 2, damage: 5, knockback: 4 }, recoil: { climb: 0.6, drift: 0.2, bloom: 0.3, heat: 0.5 }, cutIn: 'heavy', text: 'Barely hurts. Throws everyone near the impact four squares, so look at what is behind them.' },
    hose_cannon: { name: 'Pump Hose', family: 'element', from: 'Winter and flood', kind: 'ballistic', ammoType: 'shotgun', ammo: 12, element: 'hydro', knockback: 3,
        ap: 1, damage: 4, pierce: 0, voxel: 0, energy: 0, velocity: 120, shred: 0, spread: 2, range: 6, maxRange: 11, reloadAp: 1, noise: 7, weight: 7, minRangeMult: 0.6,
        recoil: { climb: 0.2, drift: 0.4, bloom: 0.3, heat: 0.3 }, cutIn: 'shot', text: 'Shoves people three squares, soaks them and puts fires out. Wet people freeze solid.' },
    cold_lance: { name: 'Cold Lance', family: 'element', from: 'Winter and flood', kind: 'ballistic', ammoType: 'high', ammo: 4, element: 'cryo',
        ap: 2, damage: 13, pierce: 3, voxel: 1, energy: 4, velocity: 420, shred: 0, spread: 1.1, range: 16, maxRange: 26, reloadAp: 1, noise: 8, weight: 4, minRangeMult: 0.7,
        recoil: { climb: 0.4, drift: 0.2, bloom: 0.3, heat: 0.4 }, cutIn: 'shot', text: 'Slows whoever it hits. If they are wet, they freeze where they stand.' },
    flare_pistol: { name: 'Flare Pistol', family: 'pistol', parts: ['sight', 'grip', 'magazine'], from: 'The signal', kind: 'ballistic', ammoType: 'shotgun', ammo: 1, element: 'pyro',
        ap: 1, damage: 5, pierce: 0, voxel: 1, energy: 0, velocity: 110, shred: 0, spread: 1.8, range: 12, maxRange: 22, reloadAp: 1, noise: 10, weight: 0.8, minRangeMult: 0.8,
        recoil: { climb: 0.4, drift: 0.3, bloom: 0.3, heat: 0.4 }, cutIn: 'shot', text: 'One flare. It burns whatever it lands on, so check what they are standing on.' },
    fire_axe: { name: 'Fire Axe', family: 'blade', from: 'Lost Earths', kind: 'melee', ap: 1, damage: 9, pierce: 1, shred: 1, reach: 1.5, voxel: 6, noise: 6, inflicts: 'bleeding', weight: 2.6, cutIn: 'melee',
        text: 'Opens armour and leaves a wound that bleeds for three turns.' },
    bell_hammer: { name: 'Bell Hammer', family: 'blade', from: 'The faithful', kind: 'melee', ap: 2, damage: 13, pierce: 3, shred: 0, reach: 1.5, voxel: 4, stun: true, knockback: 1, noise: 22, weight: 4, cutIn: 'melee',
        text: 'Stuns whoever it hits. Everyone in the street hears it.' },
    boat_hook: { name: 'Boat Hook', family: 'blade', from: 'Deep and cold', kind: 'melee', ap: 1, damage: 6, pierce: 1, shred: 0, reach: 2.6, reachTiles: 2, pull: 1, voxel: 1, noise: 3, weight: 2, cutIn: 'melee',
        text: 'Reaches two squares and drags them one square closer, off a roof edge or out of cover.' },
    ...Object.fromEntries(Object.entries(MODERN_ARMS).map(([id, w]) => [id, { from: 'Modern', ...w }])),
    ...Object.fromEntries(Object.entries(UNIQUE_ARMS).map(([id, w]) => [id, { from: 'One of a kind', ...w }]))
});

export const WEAPON_FAMILIES = Object.freeze({
    handcannon: 'pistol', repeater: 'rifle', musket: 'rifle', crossbow: 'rifle', smg: 'smg', blunderbuss: 'shotgun', auto_shotgun: 'shotgun', longrifle: 'precision', shortbow: 'precision', anti_materiel: 'precision',
    lmg: 'heavy', grenade_launcher: 'heavy', firelance: 'element', sword: 'blade', maul: 'blade', shock_baton: 'blade',
    ...Object.fromEntries(Object.entries(ARSENAL).map(([id, w]) => [id, w.family]))
});

export const FIELD_THROWABLES = Object.freeze({
    tar_jug: { id: 'tar_jug', name: 'Tar Jug', ap: 1, range: 11, radius: 2.4, damage: 0, power: 0, element: null, inflicts: ['chilled', 'chilled'], noise: 5, cutIn: 'throw', from: 'The works', size: [1, 2], short: 'TAR', text: 'Everyone in it moves at a crawl for two turns.' },
    spore_puff: { id: 'spore_puff', name: 'Spore Puff', ap: 1, range: 10, radius: 2.2, damage: 0, power: 0, element: null, inflicts: ['poisoned'], noise: 3, cutIn: 'throw', from: 'Overgrowth', size: [1, 1], short: 'SPORE', text: 'Poisons everyone in the cloud for three turns, friends too.' },
    vortex_jar: { id: 'vortex_jar', name: 'Vortex Jar', ap: 2, range: 11, radius: 3.4, damage: 0, power: 0, element: null, pull: 2, noise: 12, cutIn: 'throw', from: 'Rift country', size: [1, 1], short: 'VORTEX', text: 'Drags everyone nearby two squares towards the middle. Follow it with something that explodes.' },
    splint: { id: 'splint', name: 'Splint', kind: 'gadget', ap: 2, range: 1.5, heal: 0, mends: true, from: 'Lost Earths', size: [1, 2], short: 'SPLINT', text: 'Makes a disabled arm, leg or head usable again. Restores no hit points.' },
    ...MODERN_ITEMS
});

const worn = (id, name, slot, w, h, weight, from, text, extra) => [id, name, slot, w, h, weight, { from, text, ...extra }];
export const FIELD_GEAR = Object.freeze([
    worn('armor_diver', 'Diving Dress', 'armor', 3, 4, 13, 'Deep and cold', 'Cannot be soaked, chilled or frozen. Very slow.', { protection: { torso: 2, armL: 1, armR: 1 }, move: -0.3, perk: { resist: ['wet', 'chilled', 'frozen'] } }),
    worn('armor_furnace', 'Furnace Apron', 'armor', 3, 3, 8, 'The works', 'Fire does not catch on it and burns do 4 less damage.', { protection: { torso: 2, armL: 1, armR: 1 }, move: -0.2, perk: { resist: ['burning'], weak: { pyro: -4 } } }),
    worn('armor_bark', 'Bark Coat', 'armor', 3, 3, 6, 'Overgrowth', 'Grows back: heals 2 at the start of each turn. Fire does 4 more damage.', { protection: { torso: 1, armL: 1, armR: 1 }, perk: { regen: 2, weak: { pyro: 4 } } }),
    worn('armor_quilt', 'Quilted Coat', 'armor', 3, 3, 2, 'Lost Earths', 'Halves the noise you make, and enemies notice you later. Stops nothing.', { protection: { torso: 0, armL: 0, armR: 0 }, move: 0.2, perk: { noise: 0.5, seen: 0.75 } }),
    worn('armor_bell', 'Bell Plate', 'armor', 3, 4, 10, 'The faithful', 'Halves blast damage. Rings with every step: you are 40% louder.', { protection: { torso: 2, armL: 1, armR: 1 }, move: -0.3, perk: { blast: 0.5, noise: 1.4 } }),
    worn('armor_mirror', 'Mirror Harness', 'armor', 3, 3, 4, 'Rift country', 'Overwatch shots at you scatter half as wide again. Enemies spot you from further away.', { protection: { torso: 1, armL: 0, armR: 0 }, move: 0.1, perk: { dodge: 1.5, seen: 1.3 } }),
    worn('helmet_miner', 'Miner’s Lamp', 'helmet', 2, 2, 1.4, 'The undercity', 'Darkness no longer spoils your aim, or theirs when they aim at you.', { protection: { head: 1 }, perk: { lamp: true } }),
    worn('helmet_hood', 'Pilgrim Hood', 'helmet', 2, 2, 0.3, 'The faithful', 'You take half the stress. Your head is bare.', { protection: { head: 0 }, perk: { calm: 0.5 } }),
    worn('rig_climber', 'Climbing Harness', 'rig', 2, 2, 1, 'The undercity', 'No damage from falling. Holds half as much as a patrol rig.', { storage: { width: 3, height: 2 }, perk: { fall: 0 } }),
    worn('rig_tinker', 'Tinker’s Rig', 'rig', 2, 2, 1.2, 'The works', 'Reloading costs 1 action point less. Holds half as much as a patrol rig.', { storage: { width: 3, height: 2 }, perk: { reload: -1 } }),
    worn('pack_icebox', 'Ice Box', 'backpack', 2, 3, 2.6, 'Deep and cold', 'Your medkits heal 5 more. Slower.', { storage: { width: 6, height: 5 }, move: -0.2, perk: { heal: 5 } }),
    ...MODERN_GEAR, ...UNIQUE_GEAR
]);

const NEWCOMERS = {
    climber: { id: 'climber', name: 'Climber', role: 'Ropes and heights; quiet bow', from: 'The undercity', art: 'climber', accuracy: 0.95, mobility: 3.4, will: 6, armor: 'light',
        weapons: ['rib_bow', 'boat_hook'], primaryOptions: ['rib_bow', 'smg', 'rivet_gun'], sideOptions: ['boat_hook', 'sword', 'handcannon'], items: { smoke_pot: 1, tar_jug: 1 }, abilities: ['seismic_sense', 'grapple', 'dash'], perk: { fall: 0 } },
    bellringer: { id: 'bellringer', name: 'Bellringer', role: 'Breaks overwatch and gives others time', from: 'The faithful', art: 'bellringer', accuracy: 0.92, mobility: 2.9, will: 8, armor: 'medium',
        weapons: ['repeater', 'bell_hammer'], primaryOptions: ['repeater', 'lamp_rifle', 'coach_gun'], sideOptions: ['bell_hammer', 'handcannon'], items: { medkit: 1, splint: 1 }, abilities: ['toll', 'lend_hand', 'rally'] },
    tidewright: { id: 'tidewright', name: 'Tidewright', role: 'Floods the floor, then freezes it', from: 'Winter and flood', art: 'tidewright', accuracy: 0.93, mobility: 3, will: 7, armor: 'medium',
        weapons: ['cold_lance', 'boat_hook'], primaryOptions: ['cold_lance', 'hose_cannon', 'thorn_rifle'], sideOptions: ['boat_hook', 'handcannon'], items: { water_flask: 1, spore_puff: 1 }, abilities: ['water_sense', 'flood', 'deep_freeze', 'water_mend'] },
    waykeeper: { id: 'waykeeper', name: 'Waykeeper', role: 'Moves people: swaps, shoves', from: 'Rooms without end', art: 'waykeeper', accuracy: 0.95, mobility: 3.1, will: 8, armor: 'light',
        weapons: ['crossbow', 'flare_pistol'], primaryOptions: ['crossbow', 'crystal_splitter', 'smg'], sideOptions: ['flare_pistol', 'sword', 'handcannon'], items: { vortex_jar: 1, powder_bomb: 1 }, abilities: ['swap_places', 'shove', 'quick_aim'] }
};
export const RECRUITS = Object.freeze(Object.fromEntries(Object.entries(NEWCOMERS).map(([id, c]) => [id, { ...c, primaryOptions: [...c.primaryOptions, ...MODERN_PRIMARY[id], ...UNIQUE_PRIMARY[id]], sideOptions: [...c.sideOptions, ...MODERN_SIDE[id], ...UNIQUE_SIDE[id]] }])));

export const RECRUIT_SKILLS = Object.freeze({
    grapple: { id: 'grapple', name: 'Grapple', world: true, targeting: 'tile', wp: 1, ap: 1, range: 7, text: 'Pull yourself to any square you can see within 7, at any height.' },
    toll: { id: 'toll', name: 'Toll', world: true, wp: 1, ap: 1, radius: 7, noise: 16, text: 'Every enemy within 7 drops overwatch and loses its aim for a turn, through walls too. Everyone hears it.' },
    lend_hand: { id: 'lend_hand', name: 'Lend a Hand', world: true, targeting: 'ally', wp: 1, ap: 1, range: 1.6, text: 'Give your action point to someone next to you.' },
    flood: { id: 'flood', name: 'Flood', world: true, targeting: 'tile', element: 'hydro', wp: 1, ap: 1, range: 8, radius: 2.2, text: 'Soak an area within 8: fires go out and everyone in it is wet.' },
    deep_freeze: { id: 'deep_freeze', name: 'Deep Freeze', world: true, targeting: 'tile', element: 'cryo', wp: 2, ap: 1, range: 8, radius: 2.2, text: 'Chill an area within 8. Anyone wet freezes solid for a turn.' },
    swap_places: { id: 'swap_places', name: 'Swap Places', world: true, targeting: 'ally', wp: 2, ap: 1, range: 12, text: 'Trade squares with a friend you can see within 12.' },
    shove: { id: 'shove', name: 'Shove', world: true, targeting: 'enemy', wp: 1, ap: 1, range: 5, push: 3, text: 'Push an enemy within 5 back three squares. Walls and drops do the rest.' }
});

const more = (list, ...extra) => Object.freeze(Object.fromEntries(Object.entries(list).map(([id, own]) => [id, [...own, ...extra.flatMap(e => e[id] || [])]])));
export const PRIMARY_EXTRAS = more({
    vanguard: ['coach_gun', 'rivet_gun'], grenadier: ['crank_gun', 'meteor_sling'], marksman: ['lamp_rifle', 'crystal_splitter', 'rib_bow'], warden: ['thorn_rifle', 'hose_cannon']
}, MODERN_PRIMARY, UNIQUE_PRIMARY);
export const SIDE_OPTIONS = more({
    vanguard: ['sword', 'fire_axe', 'shock_baton'], grenadier: ['flare_pistol', 'maul'], marksman: ['handcannon', 'flare_pistol'], warden: ['sword', 'shock_baton', 'bell_hammer']
}, MODERN_SIDE, UNIQUE_SIDE);
