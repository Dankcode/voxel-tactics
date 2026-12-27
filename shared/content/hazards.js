export const LIQUIDS = Object.freeze({
    water: { name: 'Shallow water', text: 'Slow going. Puts out fire on you and carries electricity.', status: ['wet', 2], risk: 3 },
    red_water: { name: 'Red water', text: 'Slow going, and it wears on the nerves. Carries electricity.', status: ['wet', 2], stress: 5, risk: 6 },
    toxic_water: { name: 'Toxic water', text: 'Poisons anyone who steps in it: 2 damage a turn for 3 turns.', status: ['poisoned', 3], risk: 16 },
    acid: { name: 'Acid', text: '3 damage and a point of armour each time you enter it or start a turn in it.', damage: 3, shred: 1, risk: 28 },
    oil: { name: 'Oil', text: 'Slow going. Any blast, spark or flame sets the whole pool alight.', fuel: true, risk: 6 },
    molten: { name: 'Molten rock', text: '9 damage and burning.', damage: 9, status: ['burning', 2], risk: 80 },
    ice_water: { name: 'Freezing water', text: 'Chills you: shorter moves for 2 turns.', status: ['chilled', 2], risk: 9 },
    spring: { name: 'Clear spring', text: 'Start your turn standing in it to recover 3 health.', heal: 3, risk: -4 }
});

const w = (name, text, particles, o = {}) => ({ name, text, particles, ...o });
export const WEATHERS = Object.freeze({
    rain: w('Rain', 'Fires outdoors go out. Footsteps carry less far. Sight is 2 metres shorter.', [['rain', null, 1.4], ['splash', null, 1]], { sight: -2, noise: 0.7, douse: true, dark: 0.94 }),
    storm: w('Thunderstorm', 'Rain, and lightning. Marked ground is struck at the end of the next round.', [['rain', null, 2], ['splash', null, 1.5]], { sight: -3, noise: 0.6, douse: true, strikes: 'lightning', dark: 0.86, wind: 3 }),
    redrain: w('Red rain', 'Whoever ends the round in the open loses some nerve. Fires outdoors go out.', [['rain', '#d23a34', 1.5], ['splash', '#d8433c', 1.2]], { sight: -2, noise: 0.7, douse: true, stress: 7, dark: 0.92, pool: '#8a2320' }),
    acidrain: w('Acid rain', 'Whoever ends the round in the open loses a point of armour. Get under a roof. It eats metal outdoors: railings, sheds and cars give way sooner.', [['rain', '#a9c43c', 1.4], ['splash', '#b9d44a', 1.1]], { sight: -2, noise: 0.8, douse: true, shred: 1, dark: 0.95, pool: '#8d9c33' }),
    blackrain: w('Black rain', 'It is oil. Fires spread twice as fast and burn longer. Soaked wood breaks sooner.', [['rain', '#1d1a1c', 1.6], ['splash', '#17141a', 1.2]], { sight: -2, noise: 0.7, spread: 0.3, lingers: true, dark: 0.88, pool: '#1b181d' }),
    snow: w('Snowfall', 'Sight is 2 metres shorter. Footsteps are muffled.', [['snow', null, 1]], { sight: -2, noise: 0.7 }),
    blizzard: w('Blizzard', 'Sight is 8 metres shorter. Whoever ends the round in the open is chilled. Frozen glass, metal and stone break sooner.', [['snow', null, 2.4], ['sleet', null, 1.2], ['mist', '#e8eef4', 0.8]], { sight: -8, noise: 0.5, status: ['chilled', 2], wind: 6, haze: [16, 78, 0xdde6ee] }),
    ash: w('Ashfall', 'Sight is 4 metres shorter.', [['ash', null, 1.6]], { sight: -4, haze: [24, 120, 0x7d7672] }),
    embers: w('Ember wind', 'Every round something outdoors that can burn may catch fire. Charred wood breaks sooner.', [['embers', null, 1]], { ignite: 1 }),
    dust: w('Dust', 'Sight is 3 metres shorter.', [['dust', null, 1]], { sight: -3 }),
    sandstorm: w('Sandstorm', 'Gusts come every other round. In a gust, sight is 10 metres shorter and windows blow out.', [['sand', '#fff2d2', 1], ['sand', '#7d5628', 0.9], ['mist', '#c99755', 1.6]], { sight: -3, gust: -10, noise: 0.6, wind: 9, haze: [10, 74, 0xcfa56c] }),
    fog: w('Fog', 'Sight is 7 metres shorter.', [['mist', null, 1]], { sight: -7, noise: 0.9, haze: [18, 84, 0xc9d2d4] }),
    spores: w('Spores', 'Whoever ends two rounds running in the open is poisoned. Wood outdoors rots away.', [['spores', null, 1]], { sight: -1, status: ['poisoned', 2], slow: true }),
    petals: w('Falling petals', 'Calm.', [['petals', null, 1]]), bubbles: w('Rising bubbles', 'Calm. Sounds are dull.', [['bubbles', null, 1]], { noise: 0.8 }),
    paper: w('Falling pages', 'Calm.', [['paper', null, 1]]), stars: w('Still, clear air', 'Calm.', [['stars', null, 1]]), fireflies: w('Fireflies', 'Calm.', [['fireflies', null, 1]])
});

export const STRIKES = Object.freeze({
    lightning: { name: 'Lightning', warn: 'Lightning will strike the marked ground', radius: 1.7, damage: 9, status: ['stunned', 1], sky: true, conducts: true, color: '#9fd4ff', every: 2, count: 2 },
    meteor: { name: 'Falling rock', warn: 'Rock is coming down on the marked ground', radius: 2.4, damage: 11, power: 24, sky: true, roofs: true, color: '#ff8f4a', every: 3, count: 2 },
    shell: { name: 'Stray shell', warn: 'Shells are falling on the marked ground', radius: 2.4, damage: 10, power: 22, sky: true, roofs: true, color: '#ffb24a', every: 3, count: 2 },
    shard: { name: 'Falling crystal', warn: 'Crystal is breaking loose above the marked ground', radius: 1.4, damage: 8, sky: true, leaves: 'crystal', color: '#8fe6ff', every: 2, count: 2 },
    vent: { name: 'Steam vent', warn: 'The ground is about to blow at the marks', radius: 1.7, damage: 6, push: 2, color: '#f2f2e6', every: 2, count: 2 },
    tendril: { name: 'Something below', warn: 'Something is moving under the marked ground', radius: 1.6, damage: 7, status: ['staggered', 1], push: 1, color: '#ff5f5f', every: 2, count: 2 },
    tremor: { name: 'Tremor', warn: 'The marked wall will give way', wall: 5, color: '#ffcf6a', every: 3, count: 1 },
    train: { name: 'Train', warn: 'A train is coming through. Get off the track', lane: true, damage: 18, push: 2, color: '#ffd27a', every: 3, count: 1 },
    wave: { name: 'Wave', warn: 'A wave will break over the marked ground', lane: true, damage: 4, status: ['wet', 2], push: 2, color: '#7fd0e6', every: 3, count: 1 }
});
