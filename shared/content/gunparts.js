import { WEAPON_FAMILIES } from './arsenal.js';
import { tellPart } from './tell.js';
const part = (slot, id, name, trial, families, stats, more = {}) => [id, Object.freeze({ id, name, slot, trial, on: { family: families, part: slot }, stats, ...tellPart({ stats, ...more }), ...more })];
const LONG = ['rifle', 'precision'], GUNS = ['pistol', 'smg', 'rifle', 'shotgun', 'precision', 'heavy'], AIMED = ['smg', 'rifle', 'precision', 'heavy'];

export const PART_SLOTS = Object.freeze({ sight: 'Sight', muzzle: 'Muzzle', barrel: 'Barrel', grip: 'Under barrel', stock: 'Stock', magazine: 'Magazine', rounds: 'Rounds', edge: 'Edge' });
export const PART_STOCK = Object.freeze({ sight: 'Iron sights', muzzle: 'Bare muzzle', barrel: 'Standard barrel', grip: 'Bare handguard', stock: 'Standard stock', magazine: 'Standard magazine', rounds: 'Standard rounds', edge: 'Plain' });
export const FAMILY_PARTS = Object.freeze({
    pistol: ['sight', 'muzzle', 'grip', 'magazine', 'rounds'], smg: ['sight', 'muzzle', 'barrel', 'grip', 'stock', 'magazine', 'rounds'], rifle: ['sight', 'muzzle', 'barrel', 'grip', 'stock', 'magazine', 'rounds'],
    shotgun: ['sight', 'muzzle', 'barrel', 'grip', 'stock', 'magazine', 'rounds'], precision: ['sight', 'muzzle', 'barrel', 'grip', 'stock', 'magazine', 'rounds'], heavy: ['sight', 'muzzle', 'barrel', 'grip', 'stock', 'magazine', 'rounds'],
    element: ['sight', 'barrel', 'stock', 'magazine'], blade: ['edge']
});

export const GUN_PARTS = Object.freeze(Object.fromEntries([
    part('sight', 'red_dot', 'Red Dot', null, [...GUNS, 'element'], { near: { within: 12, k: 0.8 }, far: { beyond: 18, k: 1.15 }, add: { weight: 0.2 } }),
    part('sight', 'holo_sight', 'Holographic Sight', null, GUNS, { add: { watchWide: 12, weight: 0.3, watchReach: -2 } }),
    part('sight', 'scope_4x', '4× Scope', null, AIMED, { far: { beyond: 12, k: 0.7 }, near: { within: 6, k: 1.4 }, add: { watchReach: 4, watchWide: -8, weight: 0.5 } }),
    part('sight', 'long_glass', '8× Scope', 'overwatch', LONG, { far: { beyond: 16, k: 0.5 }, near: { within: 10, k: 1.7 }, add: { watchReach: 9, watchWide: -18, weight: 0.9 } }),
    part('sight', 'thermal_sight', 'Thermal Sight', 'worlds', AIMED, { add: { watchReach: 2, watchWide: -6, weight: 1.4 }, set: { thermal: true } }),

    part('muzzle', 'felt_wrap', 'Suppressor', 'quiet', ['pistol', 'smg', 'rifle', 'shotgun', 'precision'], { mul: { noise: 0.3, range: 0.88, maxRange: 0.88 }, add: { weight: 0.5, watchReach: -2 } }),
    part('muzzle', 'compensator', 'Compensator', null, GUNS, { mul: { 'recoil.climb': 0.5, 'recoil.drift': 0.6, noise: 1.25 }, add: { weight: 0.2 } }),
    part('muzzle', 'flash_hider', 'Flash Hider', null, ['smg', 'rifle', 'precision', 'heavy'], { mul: { 'recoil.climb': 1.15 }, set: { hidden: true } }),
    part('muzzle', 'long_choke', 'Tight Choke', 'breach', ['shotgun'], { mul: { spread: 0.6 }, add: { watchWide: -10 } }),
    part('muzzle', 'duckbill', 'Duckbill Choke', null, ['shotgun'], { mul: { spread: 1.35 }, add: { watchWide: 20 } }),

    part('barrel', 'long_barrel', 'Long Barrel', null, [...GUNS, 'element'], { mul: { range: 1.25, maxRange: 1.25 }, add: { watchReach: 3, weight: 0.9, move: -0.1 } }),
    part('barrel', 'carbine_barrel', 'Light Barrel', null, ['smg', 'rifle', 'precision', 'heavy'], { mul: { range: 0.8, maxRange: 0.85 }, add: { move: 0.2, weight: -0.7, watchReach: -3, watchWide: 4 } }),
    part('barrel', 'cut_short', 'Sawn Barrel', 'breach', ['shotgun', 'smg', 'rifle'], { add: { ap: -1, watchReach: -8, watchWide: 8, weight: -0.6 }, mul: { range: 0.6, maxRange: 0.6, spread: 1.35 } }),
    part('barrel', 'heavy_barrel', 'Heavy Barrel', 'hold', ['rifle', 'heavy', 'smg', 'element', 'precision'], { mul: { 'recoil.climb': 0.45, 'recoil.drift': 0.45, 'recoil.bloom': 0.45, 'recoil.heat': 0.6 }, add: { weight: 2.2, move: -0.15 } }),

    part('grip', 'foregrip', 'Foregrip', null, ['smg', 'rifle', 'shotgun', 'heavy'], { mul: { 'recoil.climb': 0.7, 'recoil.drift': 0.6, 'recoil.bloom': 0.75 }, add: { weight: 0.3, watchWide: -3 } }),
    part('grip', 'bipod', 'Bipod', null, ['rifle', 'precision', 'heavy'], { still: 0.6, add: { watchReach: 4, move: -0.25, weight: 0.9 } }),
    part('grip', 'laser', 'Laser', null, ['pistol', 'smg', 'rifle', 'shotgun'], { near: { within: 9, k: 0.7 }, add: { weight: 0.2 } }, { perk: { seen: 1.2 } }),
    part('grip', 'weapon_light', 'Weapon Light', null, GUNS, { add: { weight: 0.3 } }, { perk: { lamp: true, seen: 1.15 } }),
    part('grip', 'steady_rest', 'Rangefinder', 'overwatch', ['smg', 'rifle', 'precision', 'heavy'], { mul: { spread: 1.12 }, add: { watchReach: 3, weight: 0.4 }, set: { watchSpread: 0.6 } }),

    part('stock', 'padded_stock', 'Padded Stock', null, ['smg', 'rifle', 'shotgun', 'precision', 'heavy', 'element'], { mul: { 'recoil.climb': 0.75, 'recoil.bloom': 0.7 }, add: { weight: 0.6 } }),
    part('stock', 'marksman_stock', 'Marksman Stock', null, ['rifle', 'precision', 'heavy'], { still: 0.8, mul: { spread: 0.9 }, add: { weight: 1.1, move: -0.15 } }),
    part('stock', 'light_stock', 'Skeleton Stock', 'extract', ['smg', 'rifle', 'shotgun', 'precision', 'heavy', 'element'], { mul: { 'recoil.climb': 1.4, 'recoil.bloom': 1.3 }, add: { move: 0.25, weight: -0.8 } }),

    part('magazine', 'extended_mag', 'Extended Magazine', null, ['pistol', 'smg', 'rifle', 'shotgun', 'precision', 'heavy'], { mul: { ammo: 1.35 }, add: { weight: 0.6 } }),
    part('magazine', 'quick_mag', 'Quick Magazine', null, ['pistol', 'smg', 'rifle', 'shotgun', 'precision', 'heavy'], { mul: { ammo: 0.7 }, add: { reloadAp: -1 } }),
    part('magazine', 'deep_drum', 'Drum', 'hold', ['pistol', 'smg', 'rifle', 'shotgun', 'heavy'], { mul: { ammo: 2 }, add: { reloadAp: 1, weight: 1.6, move: -0.1 } }),
    part('magazine', 'double_tank', 'Double Tank', 'elements', ['element'], { mul: { ammo: 2 }, add: { reloadAp: 1, weight: 1.5 } }),

    part('rounds', 'hollow_rounds', 'Hollow-point', null, ['pistol', 'smg', 'rifle', 'precision'], { mul: { damage: 1.25 }, add: { pierce: -3 } }),
    part('rounds', 'ap_rounds', 'Armour-piercing', null, ['pistol', 'smg', 'rifle', 'precision', 'heavy'], { mul: { damage: 0.85 }, add: { pierce: 3 } }),
    part('rounds', 'tracer_rounds', 'Tracer', null, ['smg', 'rifle', 'heavy'], { mul: { noise: 1.3 }, set: { watchSpread: 0.75 } }, { perk: { seen: 1.1 } }),
    part('rounds', 'subsonic_rounds', 'Subsonic', null, ['pistol', 'smg', 'rifle'], { mul: { noise: 0.5, damage: 0.9, range: 0.85, velocity: 0.6 } }),
    part('rounds', 'flechettes', 'Flechettes', null, ['shotgun'], { mul: { damage: 0.8, spread: 0.85 }, add: { pierce: 2 } }),
    part('rounds', 'slug_rounds', 'Slugs', 'breach', ['shotgun'], { mul: { range: 1.7, maxRange: 1.5, spread: 0.45, damage: 0.9, 'recoil.climb': 1.25 }, add: { watchReach: 5 }, set: { slug: true } }),
    part('rounds', 'fire_salts', 'Incendiary', 'elements', ['pistol', 'smg', 'rifle', 'shotgun'], { set: { element: 'pyro', pierce: 0 } }),
    part('rounds', 'rime_rounds', 'Cryo', 'elements', ['rifle', 'precision', 'heavy', 'smg'], { mul: { damage: 0.85 }, set: { element: 'cryo' } }),
    part('rounds', 'wrecking_load', 'High-explosive', 'collapse', ['heavy', 'precision'], { mul: { voxel: 2, damage: 0.8, 'blast.power': 2, 'blast.damage': 0.8 } }),
    part('rounds', 'long_case', 'Overpressure', 'titan', ['precision', 'rifle'], { mul: { damage: 1.25, noise: 1.4, 'recoil.climb': 1.3 }, add: { shred: 1, reloadAp: 1 } }),

    part('edge', 'oiled_edge', 'Oiled', 'quiet', ['blade'], { set: { noise: 0 }, add: { damage: -2 } }),
    part('edge', 'wedge_head', 'Weighted', 'collapse', ['blade'], { add: { knockback: 2, weight: 1 }, mul: { noise: 2 } }),
    part('edge', 'bone_teeth', 'Serrated', 'titan', ['blade'], { add: { pierce: 4, ap: 1 }, mul: { damage: 1.4 } }),
    part('edge', 'honed_edge', 'Honed', null, ['blade'], { add: { damage: 3, pierce: -2 } })
]));

const MAGS = ['extended_mag', 'quick_mag', 'deep_drum', 'double_tank'];
export function partWorks(p, w) {
    if (!(w.parts || FAMILY_PARTS[WEAPON_FAMILIES[w.id]])?.includes(p.slot) || !p.on.family.includes(WEAPON_FAMILIES[w.id])) return false;
    const s = p.stats, pellets = (w.pellets || 1) > 1;
    if (MAGS.includes(p.id)) return !w.boltAction && w.ammo > (p.id === 'deep_drum' ? 1 : 2) && (p.id !== 'quick_mag' || w.reloadAp > 0);
    if (s.add?.ap < 0) return w.ap > 1;
    if (['long_choke', 'duckbill', 'flechettes', 'slug_rounds'].includes(p.id)) return pellets;
    if (s.set?.element) return !w.element && !w.blast;
    if (s.add?.pierce < 0) return w.pierce > 0;
    if (['felt_wrap', 'subsonic_rounds'].includes(p.id)) return w.noise > 3;
    if (p.id === 'wrecking_load') return w.voxel > 0;
    if (['flash_hider', 'compensator', 'felt_wrap'].includes(p.id)) return !w.blast;
    return true;
}
