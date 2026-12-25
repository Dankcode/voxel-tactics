const relic = (id, name, shelf, power, text, asks, toll, price) => [id, Object.freeze({ id, name, shelf, kind: 'power', relic: true, world: true, wp: 1, ap: 1, cooldown: 3, ...power, text, asks, toll, price })];

const skill = (id, name, shelf, skills, text, asks, toll, price, more = {}) => [id, Object.freeze({ id, name, shelf, kind: 'skill', skills, text, asks, toll, price, ...more })];
const stat = (id, name, shelf, boon, text, asks, toll, price) => [id, Object.freeze({ id, name, shelf, kind: 'stat', boon, text, asks, toll, price })];

export const RELICS = Object.freeze(Object.fromEntries([
    relic('last_kettle', 'The Last Kettle', 'Lost Earths', { radius: 4 },
        'Friends within 4 shake off freezing, chill, stun and suppression. Each one freed gets a free move.', 'Who has to move right now?', 'You move a little slower.', { move: -0.2 }),
    relic('seed_tin', 'Seed Tin', 'Lost Earths', { targeting: 'tile', range: 6, wp: 2 },
        'A hedge three squares wide grows across your line of sight, within 6. It is cover, and it burns.', 'Which line do you want closed?', 'Fire does 3 more damage to you.', { weak: { pyro: 3 } }),
    relic('giants_knuckle', 'Giant’s Knuckle', 'Colossal things', { targeting: 'tile', range: 3, wp: 2 },
        'Knocks through walls and cover within 3 and batters whoever is behind.', 'Which wall is in your way?', 'Every noise you make carries half as far again.', { noise: 1.5 }),
    relic('plumb_stone', 'Plumb Stone', 'Colossal things', { targeting: 'tile', range: 8, wp: 2, cooldown: 4 },
        'Four squares of upper floor within 8 give way, with whoever stands on them.', 'What is under them?', 'You move slower.', { move: -0.4 }),
    relic('spare_door', 'Spare Door', 'Rooms without end', { targeting: 'tile', range: 6 },
        'Quietly takes away a piece of wall within 6. Pick the square behind it.', 'Where should the way in be?', '1 less Will.', { will: -1 }),
    relic('answering_machine', 'Answering Machine', 'Rooms without end', { targeting: 'tile', range: 18, radius: 12 },
        'Plays a voice at any spot within 18. Everyone near it goes to look.', 'Where do you want them to be looking?', 'Stress hits you a third harder.', { calm: 1.35 }),
    relic('undertow_cord', 'Undertow Cord', 'Deep and cold', { radius: 9, pull: 3 },
        'Every enemy within 9 who is wet, or stands on wet floor, slides three squares towards you.', 'Is the floor wet?', 'Cold does 3 more damage to you.', { weak: { cryo: 3 } }),
    relic('barnacle_crown', 'Barnacle Crown', 'Deep and cold', { radius: 1.6 },
        'You and everyone next to you gain 2 armour until your next turn.', 'Who can afford to stand close together?', 'You move slower.', { move: -0.3 }),
    relic('lodestone_heart', 'Lodestone Heart', 'Rift country', { targeting: 'enemy', range: 10, pull: 3 },
        'Drags an enemy within 10 three squares towards you.', 'What lies between you and them?', '1 less armour on your chest.', { armor: { torso: -1 } }),
    relic('glass_hour', 'The Glass Hour', 'Rift country', { ap: 0, cooldown: 2 },
        'Puts you back where you started this turn.', 'Where will you wish you had stayed?', '1 less Will.', { will: -1 }),
    relic('judges_mask', 'Judge’s Mask', 'Old worlds', { radius: 14, wp: 2 },
        'Marks every enemy you can see within 14. The mask looks both ways: you are marked too.', 'Can you finish this before they answer?', 'Enemies notice you from further away.', { seen: 1.25 }),
    relic('martyrs_cup', 'Martyr’s Cup', 'Old worlds', { targeting: 'ally', range: 6, heal: 10, cooldown: 2 },
        'Take up to 10 of a friend’s wounds on yourself.', 'Who can afford to bleed?', 'Your medkits heal 3 less.', { heal: -3 }),
    relic('vacuum_jar', 'Vacuum Jar', 'Off-world', { targeting: 'tile', range: 9, radius: 3.5 },
        'Takes the air out of a spot within 9. Fire and smoke there are gone.', 'What is the smoke hiding, and from whom?', 'Stress hits you a third harder.', { calm: 1.35 }),
    relic('visitors_ear', 'Visitor’s Ear', 'Off-world', { range: 16 },
        'Shows exactly where every enemy within 16 is standing, through walls.', 'Do you need to know, or do you need to act?', 'Blasts hurt you a quarter more.', { blast: 1.25 }),

    skill('fathers_watch', 'Father’s Watch', 'Lost Earths', null, 'The first skill you use each turn also gives you a free move.', 'Which skill do you want to walk away from?', '2 fewer hit points.', { hp: -2 }, { boon: { stride: true } }),
    skill('giants_marrow', 'Giant’s Marrow', 'Colossal things', { mul: { range: 1.6, radius: 1.6, reach: 1.6 } }, 'All your skills reach much further: 60% more range and area.', 'Who could you help from here?', 'You move slower.', { move: -0.3 }),
    skill('name_tag', 'Someone Else’s Name Tag', 'Rooms without end', null, 'You learn Swap Places, whoever you are.', 'Who should be standing here instead of you?', '1 less Will.', { will: -1 }, { boon: { grants: ['swap_places'] } }),
    skill('echo_shell', 'Echo Shell', 'Deep and cold', null, 'The first skill you use each turn costs no Will.', 'What would you do if it were free?', 'You are 30% louder.', { noise: 1.3 }, { boon: { echo: true } }),
    skill('split_prism', 'Split Prism', 'Rift country', null, 'A skill aimed at one person also reaches the next nearest one it could reach.', 'Who is the second nearest?', 'Fire, cold and water do 2 more damage to you.', { weak: { pyro: 2, cryo: 2, hydro: 2 } }, { boon: { twin: true } }),
    skill('blood_ledger', 'Blood Ledger', 'Old worlds', null, 'Your skills cost no Will. They cost 2 hit points for each Will instead.', 'How much of yourself is this worth?', 'Medkits you use heal 3 less.', { heal: -3 }, { boon: { blood: true } }),
    skill('tether_reel', 'Tether Reel', 'Off-world', null, 'You learn Grapple, whoever you are.', 'What could you reach from up there?', 'You carry 4 kg less before you slow down.', { carry: -4 }, { boon: { grants: ['grapple'] } }),

    stat('dog_tags', 'Old Dog Tags', 'Lost Earths', { will: 2, calm: 0.7 }, '2 more Will, and 30% less stress.', 'Who has to keep their head?', '3 fewer hit points.', { hp: -3 }),
    stat('milk_tooth', 'Milk Tooth', 'Colossal things', { hp: 10 }, '10 more hit points.', 'Who goes in first?', 'You move slower.', { move: -0.4 }),
    stat('exit_sign', 'Exit Sign', 'Rooms without end', { move: 0.7 }, 'You move much faster.', 'Who has the furthest to go?', '4 fewer hit points.', { hp: -4 }),
    stat('cold_eye', 'Cold Eye', 'Deep and cold', { aim: 0.15 }, '15% better aim with every gun.', 'Which shot matters most?', '2 less Will.', { will: -2 }),
    stat('rift_shard', 'Rift Shard', 'Rift country', { will: 3, willRegen: 1 }, '3 more Will, and 1 more comes back each turn.', 'Who leans on their skills?', 'You carry 5 kg less before you slow down.', { carry: -5 }),
    stat('saints_finger', 'Saint’s Finger', 'Old worlds', { armor: { head: 1, torso: 1, armL: 1, armR: 1, legs: 1 } }, '1 more armour everywhere.', 'Who will they shoot at?', 'Enemies notice you from further away.', { seen: 1.3 }),
    stat('sun_stone', 'Sun Stone', 'Off-world', { reactions: 1, watch: 6 }, 'Overwatch fires twice, and watches a wider lane.', 'Where will they have to cross?', 'You move slower.', { move: -0.3 })
]));
export const RELIC_IDS = Object.freeze(Object.keys(RELICS));
