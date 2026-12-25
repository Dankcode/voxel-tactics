export const LINES = Object.freeze({ gun: 'Weapon', throw: 'Throws', skill: 'Skills' });
export const SOCKETS = Object.freeze({ gun: 3, throw: 3, skill: 3 });
const ALL = ['gun', 'throw', 'skill'];
const jewel = (id, name, trial, on, gain, cost, mods, perk) => [id, Object.freeze({ id, name, trial, on, gain, cost, mods, ...(perk ? { perk } : {}) })];

export const JEWELS = Object.freeze(Object.fromEntries([
    jewel('powder_seed', 'Powder Seed', null, ['gun'], 'Every round explodes where it lands', 'Rounds do 30% less themselves, 50% louder', { cap: true, boom: true, bullet: 0.7, loud: 1.5 }),
    jewel('cluster_stone', 'Cluster Stone', null, ALL, 'Each blast throws out five smaller ones', 'Blasts do 30% less damage', { cluster: 5, boom: true, hurt: 0.7 }),
    jewel('echo_stone', 'Echo Stone', null, ALL, 'Each blast goes off three times, digging deeper each time', 'Blasts do 35% less damage', { again: 2, boom: true, hurt: 0.65 }),
    jewel('swollen_core', 'Swollen Core', null, ALL, 'Blasts are 60% wider', 'Blasts do 25% less damage', { size: 1.6, boom: true, hurt: 0.75 }),
    jewel('ember_heart', 'Ember Heart', null, ALL, 'Blasts set everything alight', 'Fire spreads, to your side as well', { element: 'pyro', boom: true }),
    jewel('skipping_stone', 'Skipping Stone', null, ['gun'], 'A hit jumps on to the next two enemies within 6', '15% less damage', { chain: 2, bullet: 0.85 }),
    jewel('rubble_eater', 'Rubble Eater', null, ALL, 'Every 12 pieces you break give an action point, up to 3 a turn', '4 fewer hit points', { feed: 12 }, { hp: -4 }),
    jewel('splinter_glass', 'Splinter Glass', null, ALL, 'Every third piece you break drives a splinter into an enemy within 10, for 3', 'Blasts do 25% less damage', { splinter: 3, hurt: 0.75 }),

    jewel('giants_stride', 'Giant’s Stride', 'collapse', ALL, 'The blast walks on: four more in a straight line, two squares apart', 'Each step is 20% weaker', { walk: 4, boom: true }),
    jewel('domino_bone', 'Domino Bone', 'collapse', ALL, 'Whatever you bring down blows up where it lands, up to six pieces at a time', 'Whoever is underneath, on either side', { domino: 6 }),
    jewel('root_drill', 'Root Drill', 'collapse', ALL, 'Each blast goes off on the floors above and below as well, and breaks through them', 'You can drop through too', { deep: true, boom: true }),
    jewel('bore_stone', 'Bore Stone', 'breach', ['gun'], 'Shots drill on for 8 squares and knock out every wall on the way', '15% less damage, 50% louder', { bore: 8, bullet: 0.85, loud: 1.5 }),
    jewel('dead_weight', 'Dead Weight', 'breach', ALL, 'Blasts hit twice as hard and break walls two and a half times as fast', '40% narrower', { size: 0.6, hurt: 2, wall: 2.5, boom: true }),
    jewel('follow_through', 'Follow Through', 'breach', ['throw'], 'You land where your throw lands, once the dust settles', 'You leave your cover behind', { follow: true }),
    jewel('undertow_pearl', 'Undertow Pearl', 'worlds', ALL, 'Drags everyone near into the middle first', 'Friends too', { pull: 4, boom: true }),
    jewel('second_voice', 'Second Voice', 'worlds', ['skill'], 'Every skill happens twice, if it can', '1 more Will', { voice: true, wp: 1 }),
    jewel('corpse_candle', 'Corpse Candle', 'quiet', ALL, 'Enemies you kill blow up', '1 less Will', { corpse: true }, { will: -1 }),
    jewel('second_hand', 'Second Hand', 'overwatch', ['gun'], 'Each kill throws a copy of a grenade you carry at the next enemy, up to 3 a turn', '15% less damage', { encore: 3, bullet: 0.85 }),
    jewel('frost_heart', 'Frost Heart', 'elements', ALL, 'Blasts chill everyone, and freeze anyone wet', 'Break walls 30% slower', { element: 'cryo', boom: true, wall: 0.7 }),
    jewel('raw_nerve', 'Raw Nerve', 'hold', ['throw'], 'The first time you are hurt each round, a copy of your grenade goes off around you. It cannot hurt you', 'It can hurt friends', { reflex: true }),
    jewel('slow_fuse', 'Slow Fuse', 'hold', ['throw'], 'Waits until the enemy has moved, then goes off 70% wider, twice as hard, and three times as hard on walls', 'They have a turn to leave', { fuse: true }),
    jewel('both_hands', 'Both Hands', 'extract', ['throw'], 'A second one goes to the next enemy in range', 'Blasts do 25% less damage', { twin: true, hurt: 0.75 }),
    jewel('dust_lung', 'Dust Lung', 'recover', ALL, 'Every 5 pieces you break heal 1', '1 less Will', { drink: 5 }, { will: -1 }),
    jewel('aftershock', 'Aftershock', 'crash', ['skill'], 'Every skill shakes the ground around you: walls within 3 come down. Your side is spared', '1 more Will', { quake: true, wp: 1 }),
    jewel('giants_temper', 'Giant’s Temper', 'titan', ALL, 'Blasts throw people five squares further, straight through walls. Each wall costs them 6', 'Friends too', { fling: 5, boom: true }),
    jewel('avalanche_seed', 'Avalanche Seed', 'crash', ALL, 'Every 4 pieces you break make your blasts 1% wider and stronger for the mission, up to double', '15% narrower to begin with', { snow: true, size: 0.85, boom: true })
]));

const keystone = (id, name, trial, gain, cost, effect) => [id, Object.freeze({ id, name, trial, gain, cost, ...effect })];
const bare = { head: -9, torso: -9, armL: -9, armR: -9, legs: -9 };
export const KEYSTONES = Object.freeze(Object.fromEntries([
    keystone('both_ends', 'Burning Both Ends', null, '6 action points a turn', 'You lose 4 hit points at the start of each turn', { perk: { ap: 2, burnout: 4 } }),
    keystone('live_fuse', 'Live Fuse', null, 'Throws cost no action points and are never used up', 'Each one costs 5 hit points', { perk: { liveFuse: true } }),
    keystone('paper_saint', 'Paper Saint', null, 'You do twice the damage with everything', 'Half the hit points, and no armour', { perk: { hp: -15, armor: bare }, mods: { hurt: 2 }, stats: { mul: { damage: 2 } } }),
    keystone('ruin_engine', 'Ruin Engine', 'level', 'Every 6 pieces you break give an action point, up to 12 a turn', 'You start each turn with 2', { perk: { startAp: 2 }, mods: { engine: 6 } }),
    keystone('house_of_cards', 'House of Cards', 'crash', 'Whatever you break takes everything touching it along', '8 fewer hit points', { perk: { hp: -8 }, mods: { cards: true } }),
    keystone('falling_sky', 'Falling Sky', 'collapse', 'Whatever you bring down does four times the damage', 'Your weapons do half', { mods: { crush: 4 }, stats: { mul: { damage: 0.5 } } }),
    keystone('nothing_stands', 'Nothing Stands', 'breach', 'Every round you fire takes out the wall it hits', '30% wilder aim', { stats: { mul: { spread: 1.3 }, set: { breaks: true } } }),
    keystone('eye_of_the_storm', 'Eye of the Storm', 'buried', 'Blasts cannot hurt you', 'Bullets do 40% more', { perk: { blast: 0, shot: 1.4 } }),
    keystone('blood_chamber', 'Blood Chamber', 'overwatch', 'Your guns never run dry', 'Each pull of the trigger costs 2 hit points', { perk: { bloodChamber: true } }),
    keystone('free_hands', 'Free Hands', 'worlds', 'Skills cost no action points', 'Will does not come back between turns', { perk: { freeHands: true, willRegen: -1 } }),
    keystone('dead_mans_switch', 'Dead Man’s Switch', 'hold', 'The first time you would die you stay on 1, and everything within 4 goes up instead', '2 less Will', { perk: { deadman: true, will: -2 } }),
    keystone('stone_skin', 'Stone Skin', 'level', 'Every 20 pieces you break add a point of armour everywhere, up to 4', 'You start with none', { perk: { armor: bare }, mods: { skin: 20 } }),
    keystone('landslide', 'Landslide', 'buried', 'Wrecking skills cost half the ruin', '2 less Will', { perk: { ruin: 0.5, will: -2 } })
]));

const TIMES = ['size', 'hurt', 'wall', 'bullet', 'loud'], PLUS = ['cluster', 'again', 'walk', 'chain', 'bore', 'wp'], KEEP = ['pull', 'domino', 'splinter', 'encore', 'feed', 'drink', 'engine', 'skin', 'crush', 'element', 'fling'];
export const PLAIN_MODS = Object.freeze({ size: 1, hurt: 1, wall: 1, bullet: 1, loud: 1, cluster: 0, again: 0, walk: 0, chain: 0, bore: 0, wp: 0 });
export function mergeMods(list) {
    const out = { ...PLAIN_MODS };
    for (const m of list) for (const [k, v] of Object.entries(m || {})) { if (TIMES.includes(k)) out[k] *= v; else if (PLUS.includes(k)) out[k] += v; else if (KEEP.includes(k)) out[k] = v; else out[k] ||= v; }
    return out;
}
export const jewelsFor = line => Object.values(JEWELS).filter(j => j.on.includes(line));
export const clash = (a, b) => a === b || !!(JEWELS[a]?.mods.element && JEWELS[b]?.mods.element);

const wreck = (id, name, stats, text) => [id, Object.freeze({ id, name, world: true, wreck: true, targeting: 'tile', wp: 1, ap: 1, ...stats, text })];
export const WRECKING = Object.freeze(Object.fromEntries([
    wreck('wrecking_ball', 'Wrecking Ball', { range: 9, ruin: 15 }, 'Run in a straight line, up to 9 squares, through walls, cars and people. Whoever is in the way is thrown aside.'),
    wreck('skyfall', 'Skyfall', { range: 11, radius: 2.6, ruin: 30 }, 'Jump to any square within 11, roofs included, and land hard enough to go through the floor.'),
    wreck('hurl', 'Hurl', { range: 14, ruin: 15 }, 'Rip out the biggest thing within 4 squares, a car or a piece of wall, and throw it. Bigger hits harder.'),
    wreck('bring_down', 'Bring It Down', { range: 10, radius: 7, ap: 2, ruin: 60 }, 'Cut every wall and post on one storey within 7 squares of the spot. What stood on them comes down.'),
    wreck('hollow', 'Hollow', { range: 12, radius: 6, ruin: 40 }, 'Everyone within 6 of the spot is dragged in, loose things go with them, and then it all comes back out.'),
    wreck('fault_line', 'Fault Line', { range: 14, ap: 2, ruin: 40 }, 'A crack runs 13 squares from you and splits every building it goes through. Your side is spared.')
]));
