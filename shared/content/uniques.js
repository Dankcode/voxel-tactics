const kick = (climb, drift, bloom, heat) => ({ climb, drift, bloom, heat });
export const UNIQUE_ARMS = Object.freeze({
    doorkicker: { name: 'Doorkicker', trial: 'breach', family: 'shotgun', kind: 'ballistic', ammoType: 'shotgun', ammo: 2, pellets: 8, projectiles: 8, breaks: true,
        ap: 2, damage: 2.4, pierce: 0, voxel: 6, energy: 2, velocity: 360, shred: 1, knockback: 4, spread: 7, range: 4, maxRange: 11, reloadAp: 1, noise: 22, weight: 4.2, minRangeMult: 0.35, recoil: kick(1.8, 0.6, 0.7, 0.9), cutIn: 'shot', text: 'Takes out the wall it is fired at, and throws whoever was behind it four squares.' },
    carpet_roll: { name: 'Carpet Roll', trial: 'crash', family: 'heavy', parts: ['sight', 'grip', 'stock'], kind: 'ballistic', ammoType: 'high', ammo: 2, innate: { walk: 4, boom: true },
        ap: 3, damage: 2, pierce: 0, voxel: 4, energy: 2, velocity: 90, shred: 0, spread: 1.6, range: 16, maxRange: 26, reloadAp: 2, noise: 22, weight: 7, minRangeMult: 1, blast: { radius: 1.7, power: 10, damage: 9, knockback: 1 }, recoil: kick(0.8, 0.3, 0.4, 0.6), cutIn: 'heavy', text: 'One shell, five blasts, each two squares further than the last.' },
    thunderhead: { name: 'Thunderhead', trial: 'level', family: 'heavy', kind: 'ballistic', ammoType: 'high', ammo: 30, fireModes: ['burst', 'auto'], defaultMode: 'burst', innate: { cap: true, boom: true },
        ap: 3, damage: 6, pierce: 1, voxel: 5, energy: 3, velocity: 500, shred: 0, spread: 2.6, range: 18, maxRange: 30, reloadAp: 3, noise: 26, weight: 9.5, minRangeMult: 0.7, recoil: kick(0.7, 0.5, 0.5, 0.7), cutIn: 'burst', text: 'A machine gun that fires grenades. Every round explodes.' },
    long_goodbye: { name: 'Long Goodbye', trial: 'buried', family: 'precision', kind: 'ballistic', ammoType: 'high', ammo: 3, scoped: true, innate: { bore: 16 },
        ap: 3, damage: 18, pierce: 6, voxel: 20, energy: 8, velocity: 1100, shred: 1, spread: 0.5, range: 30, maxRange: 48, reloadAp: 2, noise: 26, weight: 8, minRangeMult: 0.95, recoil: kick(1.6, 0.3, 0.6, 1), cutIn: 'heavy', text: 'Goes on through 16 squares of building and leaves a hole you can see the sky through.' },
    faultline_maul: { name: 'Faultline', trial: 'crash', family: 'blade', kind: 'melee', ap: 2, damage: 12, pierce: 2, shred: 1, reach: 1.5, voxel: 8, noise: 24, knockback: 2, weight: 6, innate: { walk: 4, boom: true }, cutIn: 'melee', text: 'Each swing runs on through the ground for eight squares behind whoever it hits.' }
});
export const UNIQUE_PRIMARY = Object.freeze({
    vanguard: ['doorkicker'], grenadier: ['carpet_roll', 'thunderhead'], marksman: ['long_goodbye'], warden: ['doorkicker'], climber: ['long_goodbye'], bellringer: ['thunderhead'], tidewright: ['carpet_roll'], waykeeper: ['long_goodbye']
});
export const UNIQUE_SIDE = Object.freeze({ vanguard: ['faultline_maul'], grenadier: [], marksman: [], warden: ['faultline_maul'], climber: [], bellringer: ['faultline_maul'], tidewright: ['faultline_maul'], waykeeper: [] });

const g = (id, name, slot, w, h, weight, trial, text, extra) => [id, name, slot, w, h, weight, { from: 'One of a kind', trial, text, ...extra }];
const plate = (torso, arms) => ({ torso, armL: arms, armR: arms });
export const UNIQUE_GEAR = Object.freeze([
    g('armor_wrecker', 'Wrecker’s Harness', 'armor', 3, 4, 8, null, 'Gives you Wrecking Ball: run through walls. Nothing can push you.', { protection: plate(2, 2), perk: { grants: ['wrecking_ball'], rooted: true, takes: { rig: 1 } } }),
    g('armor_tectonic', 'Tectonic Plate', 'armor', 3, 4, 14, 'level', 'Gives you Fault Line: split a building down the middle.', { protection: plate(3, 1), move: -0.2, perk: { grants: ['fault_line'], takes: { backpack: 1 } } }),
    g('armor_jeweller', 'Jeweller’s Coat', 'armor', 3, 3, 2, 'worlds', 'One more jewel on weapon, throws and skills. Stops nothing.', { protection: plate(0, 0), perk: { sockets: { gun: 1, throw: 1, skill: 1 } } }),
    g('legs_meteor', 'Meteor Boots', 'legs', 2, 3, 5, 'collapse', 'Give you Skyfall: jump onto a roof and go through it. Falls never hurt.', { protection: { legs: 2 }, move: -0.2, perk: { grants: ['skyfall'], fall: 0, takes: { pockets: 1 } } }),
    g('helmet_hollow', 'Hollow Crown', 'helmet', 2, 2, 1.8, 'worlds', 'Gives you Hollow: a hole that eats the room and spits it out.', { protection: { head: 0 }, perk: { grants: ['hollow'] } }),
    g('helmet_third_eye', 'Third Eye', 'helmet', 2, 2, 0.8, 'buried', 'Two more skill jewels, one less on your weapon.', { protection: { head: 0 }, perk: { sockets: { skill: 2, gun: -1 } } }),
    g('rig_quarry', 'Quarry Rig', 'rig', 3, 2, 3, 'crash', 'Gives you Hurl: throw cars at people. Holds half as much as a patrol rig.', { storage: { width: 3, height: 2 }, perk: { grants: ['hurl'] } }),
    g('rig_bandolier', 'Bandolier of Bad Ideas', 'rig', 3, 2, 1.6, null, 'Two more throw jewels, one less on your weapon.', { storage: { width: 4, height: 2 }, perk: { sockets: { throw: 2, gun: -1 } } }),
    g('pack_blueprints', 'The Blueprints', 'backpack', 2, 3, 2.4, 'crash', 'Give you Bring It Down: you know which walls matter.', { storage: { width: 5, height: 3 }, perk: { grants: ['bring_down'] } })
]);
