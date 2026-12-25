export const BANDS = Object.freeze({
    syndicate: { id: 'syndicate', name: 'The Syndicate', color: '#ff6a5c', text: 'Organised crime crews holding homes, shops and warehouses.' },
    cordon: { id: 'cordon', name: 'The Cordon', color: '#e0b85a', text: 'Soldiers holding the edge of the zone. They shoot whatever comes out of it, and that includes you.' },
    interloper: { id: 'interloper', name: 'Interlopers', color: '#b48cff', text: 'Lone hunters from the first rifts. Each has one strange rule.' },
    risen: { id: 'risen', name: 'The Risen', color: '#8fc46a', text: 'The dead of the first evacuation. Whoever they kill gets up again on their side.' }
});

const melee = (name, stats) => ({ name, kind: 'melee', ap: 1, pierce: 1, shred: 0, reach: 1.5, voxel: 1, noise: 4, cutIn: 'melee', natural: true, ...stats });
export const NATURAL_ARMS = Object.freeze({
    hound_teeth: melee('Teeth', { damage: 6, inflicts: 'bleeding', noise: 2 }),
    long_maw: melee('Long jaw', { ap: 2, damage: 14, pierce: 3 }),
    thin_fingers: melee('Thin fingers', { damage: 8, pierce: 4, noise: 0 }),
    raking_claws: melee('Claws', { damage: 8, knockback: 1 }),
    gate_fists: melee('Fists', { ap: 2, damage: 14, pierce: 2, shred: 1, knockback: 3, voxel: 14, noise: 12 }),
    dead_hands: melee('Dead hands', { damage: 6, inflicts: 'bleeding' })
});

const kind = (id, name, band, art, hp, mobility, armor, weapons, role, more = {}) => [id, Object.freeze({ id, name, faction: band, band, art, hp, accuracy: 0.66, mobility, will: 6, armor, weapons, items: {}, abilities: [], role, ...more })];
export const FACTION_ENEMIES = Object.freeze(Object.fromEntries([
    kind('cordon_rifle', 'Cordon Rifleman', 'cordon', 'cultist', 30, 3, 'medium', ['battle_rifle', 'sword'], 'Hits hard from far away and throws one grenade.', { accuracy: 0.68, items: { powder_bomb: 1 } }),
    kind('cordon_marksman', 'Cordon Marksman', 'cordon', 'archer', 30, 3, 'light', ['semi_sniper', 'heavy_revolver'], 'Two shots a turn at sniper range. Weak up close.', { accuracy: 0.76, items: { smoke_pot: 1 } }),
    kind('cordon_shield', 'Cordon Shield', 'cordon', 'guard', 30, 2.7, 'plate', ['pdw', 'shock_baton'], 'Walks in front of the others and ignores body armour.', { abilities: ['brace'] }),
    kind('cordon_hose', 'Hose Operator', 'cordon', 'pyromancer', 30, 2.6, 'heavy', ['hose_cannon'], 'Shoves people three squares, off roofs if they let him, and soaks the floor.'),
    kind('cordon_sapper', 'Cordon Sapper', 'cordon', 'brute', 30, 3.1, 'medium', ['slug_gun'], 'Blows your cover away, then walks through the gap.', { items: { powder_bomb: 2, flashbang: 1 }, abilities: ['demolish'] }),

    kind('hush_hound', 'Hush Hound', 'interloper', 'hound', 16, 5, 'hide', ['hound_teeth'], 'Has no eyes. It stands still in silence and runs at noise.', { mind: 'hound', body: 'beast' }),
    kind('lampjaw', 'Lampjaw', 'interloper', 'lampjaw', 38, 2.2, 'light', ['long_maw'], 'Whoever can see its light at the end of the round is drawn two squares closer.', { mind: 'lamp', body: 'lamp', lure: { range: 9, pull: 2 } }),
    kind('corner_thief', 'Corner Thief', 'interloper', 'thief', 24, 3.4, 'hide', ['thin_fingers'], 'Steps out of the dark next to anyone standing alone.', { mind: 'thief', body: 'thin', abilities: ['shadow_step'] }),
    kind('howler', 'Howler', 'interloper', 'howler', 32, 2.8, 'light', ['raking_claws'], 'Draws breath for a turn, then knocks down everyone within 5. Hurt it hard enough and it loses its breath.', { mind: 'howler', body: 'thin', abilities: ['howl'] }),
    kind('gatebreaker', 'Gatebreaker', 'interloper', 'gatebreaker', 48, 2.6, 'heavy', ['gate_fists'], 'Lowers its head for a turn, then runs through walls in a straight line.', { mind: 'rammer', body: 'huge', abilities: ['batter'] }),

    kind('shambler', 'Shambler', 'risen', 'risen', 22, 2, 'hide', ['dead_hands'], 'Slow. Gets up again two rounds later unless it burned or was shot in the head.', { mind: 'dead', body: 'dead', rises: true }),
    kind('runner', 'Runner', 'risen', 'risen', 14, 4.4, 'hide', ['dead_hands'], 'Fast and fragile. Stays down when it falls.', { mind: 'dead', body: 'dead' }),
    kind('bloater', 'Bloater', 'risen', 'risen', 30, 1.8, 'hide', ['dead_hands'], 'Bursts when it dies: a shove, and poison for everyone near it.', { mind: 'dead', body: 'bloat', bursts: true }),
    kind('gravecaller', 'Gravecaller', 'risen', 'risen', 26, 2.8, 'light', ['dead_hands'], 'Stands back and raises one body within 9 every other round, whoever it was.', { mind: 'caller', body: 'thin', abilities: ['raise_dead'] })
]));

const act = (id, name, stats, text) => [id, Object.freeze({ id, name, monster: true, strange: true, wp: 0, ap: 2, ...stats, text })];
export const STRANGE_SKILLS = Object.freeze(Object.fromEntries([
    act('howl', 'Howl', { radius: 5, cooldown: 2, slow: true }, 'Knocks down and shoves everyone within 5 who can hear it, after a turn drawing breath.'),
    act('batter', 'Batter', { targeting: 'tile', range: 10, cooldown: 2, slow: true }, 'A straight run through walls and people, after a turn with its head down.'),
    act('shadow_step', 'Shadow Step', { targeting: 'enemy', range: 14, cooldown: 2 }, 'Appears next to someone with nobody within 3 squares of them.'),
    act('raise_dead', 'Raise', { targeting: 'tile', range: 9, cooldown: 2 }, 'One body within 9 gets up as a Shambler.')
]));

export const FACTION_GARRISONS = Object.freeze({
    cordon: { name: 'The Cordon', text: 'Soldiers holding the edge of the zone. They keep their distance and shoot well.', band: 'cordon', squads: [['cordon_rifle', 'cordon_shield'], ['cordon_marksman', 'cordon_rifle'], ['cordon_hose', 'cordon_rifle'], ['cordon_sapper', 'cordon_shield'], ['cordon_rifle', 'cordon_sapper']] },
    interlopers: { name: 'Interlopers', text: 'Few of them, each with one strange rule. Watch what they do before you act.', band: 'interloper', squads: [['hush_hound', 'hush_hound', 'hush_hound'], ['howler'], ['gatebreaker'], ['corner_thief', 'hush_hound'], ['lampjaw']] },
    pale: { name: 'The Risen', text: 'The dead of the first evacuation. Slow, many, and whoever they kill joins them. Fire and head shots keep them down.', band: 'risen', squads: [['shambler', 'shambler', 'runner'], ['gravecaller', 'shambler'], ['bloater', 'shambler', 'shambler'], ['runner', 'runner', 'shambler'], ['shambler', 'bloater', 'runner']] }
});

export const FACTION_MAPS = Object.freeze({
    'quiet-spring': ['pale', 'cordon', 'interlopers'], 'neon-monsoon': ['patrol', 'cordon', 'interlopers'], 'flesh-market': ['pale', 'raiders', 'interlopers'], 'plague-carnival': ['pale', 'garrison', 'cordon'], 'red-colony': ['pale', 'cordon', 'interlopers'],
    'last-carriage': ['pale', 'interlopers', 'marksmen'], 'black-harbour': ['garrison', 'pale', 'interlopers'], 'departed-store': ['raiders', 'cordon', 'pale'],
    'motor-lodge': ['raiders', 'interlopers'], 'dust-road': ['raiders', 'cordon'], 'night-school': ['pale', 'interlopers'], 'station-nine': ['cordon', 'interlopers'], 'chrome-suburb': ['cordon', 'pale'], 'tendril-sound': ['patrol', 'pale'], 'spore-chapel': ['pale', 'garrison'], 'old-machine': ['machines', 'cordon'], 'the-landing': ['cordon', 'interlopers'], 'departure-hall': ['patrol', 'interlopers']
});
export const bandOf = type => FACTION_ENEMIES[type]?.band || 'syndicate';
