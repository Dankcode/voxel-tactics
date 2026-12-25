const kick = (climb, drift, bloom, heat) => ({ climb, drift, bloom, heat });
export const MODERN_ARMS = Object.freeze({
    battle_rifle: { name: 'Battle Rifle', family: 'rifle', kind: 'ballistic', caliber: '7.62', ammoType: 'high', ammo: 20, fireModes: ['single', 'burst'], defaultMode: 'single',
        ap: 2, shred: 0, spread: 1.3, range: 25, maxRange: 40, reloadAp: 1, noise: 17, weight: 4.6, move: -0.1, minRangeMult: 0.75, recoil: kick(1.05, 0.5, 0.6, 0.8), cutIn: 'burst', text: 'Hits hard a long way off. Firing bursts throws the muzzle about.' },
    bullpup: { name: 'Bullpup Rifle', family: 'rifle', kind: 'ballistic', caliber: '5.56', ammoType: 'ar', ammo: 30, fireModes: ['single', 'burst', 'auto'], defaultMode: 'burst',
        ap: 2, shred: 0, spread: 1.55, range: 19, maxRange: 33, reloadAp: 2, noise: 14, weight: 3.3, watchWide: 12, minRangeMult: 0.65, recoil: kick(0.34, 0.22, 0.28, 0.4), cutIn: 'burst', text: 'Short enough to swing: watches a much wider lane than other rifles. Slow to reload.' },
    short_carbine: { name: 'Short Carbine', family: 'rifle', kind: 'ballistic', caliber: '5.56', ammoType: 'ar', ammo: 30, fireModes: ['single', 'burst', 'auto'], defaultMode: 'burst',
        ap: 2, shred: 0, spread: 1.7, range: 14, maxRange: 26, reloadAp: 1, noise: 16, weight: 2.4, move: 0.25, minRangeMult: 0.55, recoil: kick(0.42, 0.3, 0.34, 0.44), cutIn: 'burst', text: 'You move faster carrying it. Loses its aim past a street’s width.' },
    pdw: { name: 'Personal Defence Weapon', family: 'smg', kind: 'ballistic', ammoType: 'ar', ammo: 40, fireModes: ['single', 'burst', 'auto'], defaultMode: 'burst',
        ap: 2, damage: 7, pierce: 5, voxel: 1, energy: 5, velocity: 715, shred: 0, spread: 1.8, range: 13, maxRange: 24, reloadAp: 1, noise: 11, weight: 2.1, move: 0.15, minRangeMult: 0.6, recoil: kick(0.22, 0.2, 0.24, 0.3), cutIn: 'burst', text: 'Small fast rounds that ignore body armour. Weak against anyone not wearing any.' },
    subsonic_rifle: { name: 'Subsonic Rifle', family: 'precision', kind: 'ballistic', ammoType: 'high', ammo: 20,
        ap: 2, damage: 14, pierce: 4, voxel: 2, energy: 7, velocity: 290, shred: 0, spread: 0.95, range: 17, maxRange: 28, reloadAp: 1, noise: 2, weight: 3.2, minRangeMult: 0.7, recoil: kick(0.5, 0.2, 0.3, 0.5), cutIn: 'shot', text: 'Heavy, slow and nearly silent. The round drops early, so get close.' },
    semi_sniper: { name: 'Semi-auto Sniper', family: 'precision', kind: 'ballistic', ammoType: 'high', ammo: 5, scoped: true,
        ap: 2, damage: 20, pierce: 4, voxel: 4, energy: 16, velocity: 850, shred: 1, spread: 0.6, range: 28, maxRange: 46, reloadAp: 2, noise: 18, weight: 6.4, move: -0.2, minRangeMult: 0.8, recoil: kick(1.1, 0.25, 0.5, 0.9), cutIn: 'heavy', text: 'Two shots a turn at sniper range. Each one hits less hard than a bolt-action.' },
    coil_rifle: { name: 'Coil Rifle', family: 'precision', kind: 'ballistic', ammoType: 'high', ammo: 3,
        ap: 3, damage: 24, pierce: 10, voxel: 8, energy: 40, velocity: 1800, shred: 2, spread: 0.45, range: 32, maxRange: 60, reloadAp: 3, noise: 8, weight: 8.2, move: -0.4, minRangeMult: 1, recoil: kick(0.2, 0.1, 0.2, 0.3), cutIn: 'heavy', text: 'Goes through cars, crates and armour, and loses nothing over distance. Three shots, then a long reload.' },
    slug_gun: { name: 'Slug Gun', family: 'shotgun', kind: 'ballistic', ammoType: 'shotgun', ammo: 6, softRange: true,
        ap: 2, damage: 26, pierce: 2, voxel: 5, energy: 6, velocity: 480, shred: 1, knockback: 2, spread: 1.4, range: 12, maxRange: 22, reloadAp: 1, noise: 16, weight: 3.9, minRangeMult: 0.55, recoil: kick(1.4, 0.4, 0.6, 0.7), cutIn: 'shot', text: 'One heavy slug instead of a cloud of pellets. Reaches twice as far, but a miss is a miss.' },
    squad_mg: { name: 'Belt-fed Machine Gun', family: 'heavy', kind: 'ballistic', ammoType: 'high', ammo: 100, fireModes: ['burst', 'auto'], defaultMode: 'auto', spareRounds: 60,
        ap: 3, damage: 13, pierce: 3, voxel: 3, energy: 9, velocity: 820, shred: 1, spread: 1.9, range: 24, maxRange: 38, reloadAp: 4, noise: 20, weight: 10.5, move: -0.3, watchReach: 4, minRangeMult: 0.75, recoil: kick(0.5, 0.35, 0.36, 0.5), cutIn: 'burst', text: 'Holds a street from further away than any other gun. Heavy, slow, and a whole turn to reload.' },
    riot_launcher: { name: 'Riot Launcher', family: 'heavy', kind: 'ballistic', ammoType: 'shotgun', ammo: 1, parts: ['sight', 'grip', 'stock'],
        ap: 2, damage: 3, pierce: 0, voxel: 1, energy: 1, velocity: 90, shred: 0, knockback: 3, inflicts: 'stunned', spread: 1.3, range: 12, maxRange: 20, reloadAp: 1, noise: 10, weight: 3.4, minRangeMult: 1, recoil: kick(0.6, 0.2, 0.3, 0.4), cutIn: 'shot', text: 'A rubber round that stuns and knocks people over. It will not kill anyone.' },
    smoke_launcher: { name: 'Smoke Launcher', family: 'heavy', kind: 'ballistic', ammoType: 'high', ammo: 3, smoke: 2.6, parts: ['sight', 'grip', 'stock'],
        ap: 1, damage: 2, pierce: 0, voxel: 0, energy: 0, velocity: 95, shred: 0, spread: 1.2, range: 20, maxRange: 32, reloadAp: 2, noise: 7, weight: 4, minRangeMult: 1, recoil: kick(0.4, 0.2, 0.2, 0.3), cutIn: 'shot', text: 'Puts a cloud of smoke wherever it lands, for 1 action point.' },
    machine_pistol: { name: 'Machine Pistol', family: 'pistol', kind: 'ballistic', caliber: '9mm', ammoType: 'ar', ammo: 18, fireModes: ['burst', 'auto'], defaultMode: 'burst',
        ap: 1, shred: 0, spread: 3, range: 6, maxRange: 14, reloadAp: 1, noise: 13, weight: 1.2, minRangeMult: 0.45, recoil: kick(0.75, 0.5, 0.5, 0.6), cutIn: 'burst', text: 'Empties itself in a few turns. Only any good across a room.' },
    heavy_revolver: { name: 'Heavy Revolver', family: 'pistol', kind: 'ballistic', ammoType: 'high', ammo: 6,
        ap: 2, damage: 20, pierce: 3, voxel: 4, energy: 8, velocity: 440, shred: 1, spread: 1.4, range: 11, maxRange: 20, reloadAp: 2, noise: 17, weight: 1.6, minRangeMult: 0.6, recoil: kick(1.5, 0.4, 0.6, 0.9), cutIn: 'shot', text: 'A rifle’s punch in one hand. Slow to fire and slow to load.' },
    stun_gun: { name: 'Stun Gun', family: 'pistol', kind: 'ballistic', ammoType: 'shotgun', ammo: 1, inflicts: 'stunned', parts: ['sight', 'grip'],
        ap: 1, damage: 1, pierce: 9, voxel: 0, energy: 0, velocity: 60, shred: 0, spread: 1.4, range: 5, maxRange: 6, reloadAp: 1, noise: 2, weight: 0.6, minRangeMult: 1, recoil: kick(0.1, 0.1, 0.1, 0.1), cutIn: 'shot', text: 'Stuns through any armour, quietly, from five squares or less.' },
    machete: { name: 'Machete', family: 'blade', kind: 'melee', ap: 1, damage: 15, pierce: 0, shred: 0, reach: 1.5, voxel: 2, noise: 4, weight: 0.9, cutIn: 'melee', text: 'Cuts deep where there is no armour, and barely scratches where there is.' }
});

export const MODERN_PRIMARY = Object.freeze({
    vanguard: ['pdw', 'short_carbine', 'slug_gun'], grenadier: ['battle_rifle', 'squad_mg', 'riot_launcher', 'smoke_launcher'], marksman: ['semi_sniper', 'battle_rifle', 'coil_rifle'], warden: ['bullpup', 'short_carbine', 'pdw'],
    climber: ['subsonic_rifle', 'short_carbine'], bellringer: ['battle_rifle', 'squad_mg'], tidewright: ['bullpup', 'smoke_launcher'], waykeeper: ['subsonic_rifle', 'bullpup']
});
export const MODERN_SIDE = Object.freeze({
    vanguard: ['machete', 'machine_pistol', 'stun_gun'], grenadier: ['heavy_revolver', 'machine_pistol'], marksman: ['heavy_revolver', 'machine_pistol'], warden: ['stun_gun', 'machete', 'heavy_revolver'],
    climber: ['machete', 'machine_pistol'], bellringer: ['heavy_revolver', 'stun_gun'], tidewright: ['stun_gun', 'machete'], waykeeper: ['machine_pistol', 'stun_gun']
});

const g = (id, name, slot, w, h, weight, text, extra) => [id, name, slot, w, h, weight, { from: 'Modern', text, ...extra }];
const plate = (torso, arms) => ({ torso, armL: arms, armR: arms }), legs = n => ({ legs: n });
export const MODERN_GEAR = Object.freeze([
    g('armor_soft', 'Soft Vest', 'armor', 3, 3, 2.6, 'Worn under a jacket, so enemies notice you a little later.', { protection: plate(1, 0), move: 0.2, perk: { seen: 0.88 } }),
    g('armor_ceramic', 'Ceramic Plates', 'armor', 3, 3, 8.4, 'The best chest armour there is, until it cracks: every hit on the chest breaks off a point.', { protection: plate(4, 0), move: -0.2, perk: { brittle: true } }),
    g('armor_steel', 'Steel Plates', 'armor', 3, 4, 12, 'Nothing tears points off it. Blasts throw splinters: 20% more blast damage.', { protection: plate(3, 1), move: -0.1, perk: { hard: true, blast: 1.2, takes: { backpack: 1 } } }),
    g('armor_eod', 'Bomb Suit', 'armor', 3, 4, 16, 'Takes a quarter of the damage from blasts. You can hardly walk in it, or carry anything.', { protection: plate(4, 3), move: -0.3, perk: { blast: 0.25, watch: -10, takes: { backpack: 2, rig: 2 } } }),
    g('armor_exo', 'Lifting Frame', 'armor', 3, 4, 6.5, 'Motors take the load: carries 14 kg more before you slow down. The motors can be heard.', { protection: plate(1, 1), perk: { carry: 14, noise: 1.3 } }),
    g('armor_ghillie', 'Ghillie Cape', 'armor', 3, 3, 2.8, 'Enemies have to come much closer to notice you. It snags, and it burns.', { protection: plate(0, 0), move: -0.2, perk: { seen: 0.6, weak: { pyro: 3 } } }),
    g('armor_rift', 'Rift Jacket', 'armor', 3, 3, 1.8, 'Made for the rift-born: 2 more Will and 1 more back each turn. Bullets go straight through.', { protection: plate(0, 0), move: 0.3, perk: { will: 2, willRegen: 1 } }),
    g('legs_light', 'Field Trousers', 'legs', 2, 2, 0.6, '', { protection: legs(0) }),
    g('legs_cargo', 'Cargo Trousers', 'legs', 2, 2, 0.9, 'Two more pocket squares.', { protection: legs(0), perk: { takes: { pockets: -1 } } }),
    g('legs_runner', 'Runner’s Braces', 'legs', 2, 2, 0.7, 'Much faster. Falls hurt a third more.', { protection: legs(0), move: 0.5, perk: { fall: 1.33 } }),
    g('legs_pads', 'Knee Pads', 'legs', 2, 2, 1.8, '', { protection: legs(1) }),
    g('legs_powered', 'Powered Braces', 'legs', 2, 3, 3.6, 'Carries 6 kg more, and a disabled leg barely slows you. Can be heard.', { protection: legs(1), perk: { carry: 6, splinted: true, noise: 1.15 } }),
    g('legs_blast', 'Blast Greaves', 'legs', 2, 3, 3.4, 'You cannot bleed, and blasts do 20% less.', { protection: legs(2), move: -0.3, perk: { resist: ['bleeding'], blast: 0.8, takes: { pockets: 1 } } }),
    g('legs_plate', 'Leg Plates', 'legs', 2, 3, 3, '', { protection: legs(2), perk: { takes: { pockets: 1 } } }),
    g('legs_full', 'Full Greaves', 'legs', 2, 3, 5.4, 'The heaviest leg armour. No room for pockets.', { protection: legs(4), move: -0.3, perk: { takes: { pockets: 2 } } }),
    g('legs_magnet', 'Magnet Boots', 'legs', 2, 2, 4.2, 'Cannot be pushed, pulled or thrown.', { protection: legs(1), move: -0.3, perk: { rooted: true } }),
    g('helmet_highcut', 'High-cut Helmet', 'helmet', 2, 2, 1, 'Leaves the ears clear: watches a wider lane. Stress hits a little harder.', { protection: { head: 1 }, perk: { watch: 6, calm: 1.2 } }),
    g('helmet_visor', 'Visored Helmet', 'helmet', 2, 2, 3.4, 'Covers the face. Watches a narrower lane.', { protection: { head: 4 }, move: -0.1, perk: { watch: -8 } }),
    g('helmet_nods', 'Night Goggles', 'helmet', 2, 2, 1.7, 'Darkness does not spoil your aim, and nobody sees a light. Watches a narrower lane.', { protection: { head: 1 }, perk: { night: true, watch: -8 } }),
    g('rig_grenadier', 'Grenadier Rig', 'rig', 3, 2, 1.6, 'Throws 4 squares further.', { storage: { width: 4, height: 2 }, perk: { throwRange: 4 } }),
    g('rig_bearer', 'Ammo Bearer', 'rig', 3, 2, 2, 'Starts with twice the spare rounds. Their weight is real.', { storage: { width: 6, height: 2 }, perk: { spare: true } }),
    g('pack_hip', 'Hip Pouch', 'backpack', 2, 2, 0.4, 'Faster, with room for almost nothing.', { storage: { width: 6, height: 2 }, move: 0.5 }),
    g('pack_frame', 'Carry Frame', 'backpack', 3, 3, 2.2, 'The most room you can carry, and 5 kg of it does not slow you.', { storage: { width: 7, height: 7 }, move: -0.5, perk: { carry: 5 } }),
    g('pack_medic', 'Medic Pack', 'backpack', 2, 3, 1.6, 'Medkits and splints reach a friend 4 squares away.', { storage: { width: 6, height: 4 }, perk: { medRange: 3 } }),
    g('pack_radio', 'Radio Pack', 'backpack', 2, 3, 3.8, 'Recon Scan comes back a round sooner when you use it.', { storage: { width: 6, height: 3 }, perk: { scan: -1 } })
]);

const lob = (id, name, size, short, text, stats) => [id, { id, name, damage: 0, power: 0, element: null, cutIn: 'throw', from: 'Modern', size, short, text, ...stats }];
const aid = (id, name, size, short, text, stats) => [id, { id, name, kind: 'gadget', range: 1.5, heal: 0, from: 'Modern', size, short, text, ...stats }];
export const MODERN_ITEMS = Object.freeze(Object.fromEntries([
    lob('flashbang', 'Flashbang', [1, 1], 'FLASH', 'Everyone in the flash drops overwatch and can hardly aim for a turn. Your own people too.', { ap: 1, range: 12, radius: 3, inflicts: ['staggered', 'suppressed'], noise: 16 }),
    lob('tear_gas', 'Tear Gas', [1, 2], 'GAS', 'A small cloud nobody can see through. Whoever is in it when it opens drops overwatch and aims worse.', { ap: 1, range: 12, radius: 2.2, smoke: 2, inflicts: ['staggered'], noise: 5 }),
    lob('noise_maker', 'Noise Maker', [1, 1], 'NOISE', 'Enemies who hear it go and look where it landed. It does not give you away.', { ap: 1, range: 14, radius: 1, noise: 14, lure: true }),
    lob('motion_sensor', 'Motion Sensor', [1, 1], 'SENSOR', 'Shows roughly where every enemy within 8 squares of it is, through walls, until your next turn.', { ap: 1, range: 12, radius: 1, noise: 0, detects: 8 }),
    aid('tourniquet', 'Tourniquet', [1, 1], 'TQ', 'Stops bleeding and heals 2. Takes one square; a medkit takes six.', { ap: 1, heal: 2, stops: ['bleeding'] }),
    aid('stim', 'Stim Shot', [1, 1], 'STIM', 'One more action point this turn, for 5 hit points. Once a turn each.', { ap: 0, rush: 1, hurts: 5 }),
    aid('salts', 'Smelling Salts', [1, 1], 'SALTS', 'Clears stun, stagger, suppression and panic. Takes 15 stress off.', { ap: 1, stops: ['stunned', 'staggered', 'suppressed', 'panicked'], soothes: 15 }),
    aid('plate_patch', 'Spare Plate', [2, 2], 'PLATE', 'Puts back up to 2 points of torn chest armour.', { ap: 2, patches: 2 })
]));
