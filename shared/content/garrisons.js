import { FACTION_GARRISONS } from './factions.js';

export const GARRISONS = Object.freeze({
    patrol: { name: 'Patrol', text: 'A mixed patrol in pairs. Nothing unusual, apart from the place.', squads: [['warden_foe', 'cultist'], ['officer', 'cultist'], ['archer', 'cultist'], ['breacher', 'cultist'], ['heavy_gunner', 'cultist'], ['tech', 'cultist'], ['sniper']] },
    raiders: { name: 'Raiders', text: 'Fire and mauls. They close in fast and do not hold ground.', tint: 0xffd9bd, squads: [['brute', 'cultist'], ['pyromancer', 'cultist'], ['breacher', 'brute'], ['demolisher', 'cultist'], ['pyromancer', 'brute'], ['officer', 'breacher']] },
    marksmen: { name: 'Marksmen', text: 'Few of them, far away and well placed. Smoke and roofs are your friends.', tint: 0xd8ecff, squads: [['sniper'], ['archer', 'cultist'], ['officer', 'archer'], ['sniper', 'tech'], ['archer', 'medic'], ['warden_foe', 'archer']] },
    garrison: { name: 'Garrison', text: 'Shields, a medic and a machine gun. They dig in and stay together.', tint: 0xe2e6d2, squads: [['warden_foe', 'medic'], ['heavy_gunner', 'warden_foe'], ['officer', 'cultist'], ['warden_foe', 'cultist'], ['heavy_gunner', 'medic'], ['demolisher', 'warden_foe']] },
    swarm: { name: 'Drone crew', text: 'Technicians and drones. The drones find you, the rest follow.', tint: 0xd2f4ea, squads: [['tech', 'gun_drone'], ['cultist', 'gun_drone'], ['tech', 'breacher'], ['officer', 'gun_drone'], ['archer', 'gun_drone'], ['tech', 'cultist']] },
    machines: { name: 'Machines', text: 'Something large walks here. Walls do not stop it, and neither does running.', tint: 0xe8e0f0, squads: [['wall_strider'], ['tech', 'cultist'], ['officer', 'cultist'], ['wall_strider'], ['gun_drone', 'cultist'], ['breacher', 'cultist']] },
    ...FACTION_GARRISONS
});
