import { WRECKING } from './jewels.js';
import { RECRUITS, RECRUIT_SKILLS, PRIMARY_EXTRAS, SIDE_OPTIONS } from './arsenal.js';
import { RELICS } from './relics.js';
import { BANDS, FACTION_ENEMIES, STRANGE_SKILLS } from './factions.js';
export const UNIT_HP = 30;
export const BODY = Object.freeze({

    head: { share: 0.4, label: 'Head' }, torso: { share: 1.0, label: 'Torso' },
    armL: { share: 0.4, label: 'Left arm' }, armR: { share: 0.4, label: 'Right arm' }, legs: { share: 0.55, label: 'Legs' }
});
export const PARTS = Object.freeze(['head', 'torso', 'armL', 'armR', 'legs']);

const FOUNDERS = {
    vanguard: { id: 'vanguard', name: 'Assault', role: 'Close quarters: shotgun, sidearm, knife', intelName: 'Faultfinder', intelRole: 'Seismic sensing through grounded terrain; terrain shaping', art: 'vanguard', hp: UNIT_HP, accuracy: 0.95, mobility: 3.4, will: 6, armor: 'medium',
        weapons: ['blunderbuss', 'handcannon', 'sword'], primaryOptions: ['blunderbuss', 'auto_shotgun', 'smg'], items: { fire_flask: 1, smoke_pot: 1 }, abilities: ['seismic_sense', 'earth_cover', 'dash'] },
    grenadier: { id: 'grenadier', name: 'Grenadier', role: 'Assault rifle, frag grenades, demolition', intelName: 'Tidekeeper', intelRole: 'Water-linked enemy sensing; healing and suppression', art: 'grenadier', hp: UNIT_HP, accuracy: 0.92, mobility: 2.9, will: 6, armor: 'heavy',
        weapons: ['repeater'], primaryOptions: ['repeater', 'musket', 'lmg', 'grenade_launcher'], items: { powder_bomb: 2, gale_flask: 1 }, abilities: ['water_sense', 'water_mend', 'demolish', 'suppress'] },
    marksman: { id: 'marksman', name: 'Sharpshooter', role: 'Sniper rifle and sidearm; overwatch from height', intelName: 'Skywatch', intelRole: 'Scout drone reconnaissance; precision engagement', art: 'marksman', hp: UNIT_HP, accuracy: 1.0, mobility: 3.1, will: 7, armor: 'light',
        weapons: ['longrifle', 'handcannon'], primaryOptions: ['longrifle', 'shortbow', 'anti_materiel'], items: { smoke_pot: 1, frost_flask: 1, medkit: 1 }, abilities: ['scout_drone', 'quick_aim', 'deadeye'] },
    warden: { id: 'warden', name: 'Breacher', role: 'Ballistic shield, suppressed carbine, breaching charges', intelName: 'Ghostwright', intelRole: 'Quiet wall cutting; protected infiltration', art: 'warden', hp: UNIT_HP, accuracy: 0.94, mobility: 2.9, will: 7, armor: 'plate',
        weapons: ['crossbow', 'sword'], primaryOptions: ['crossbow', 'smg', 'repeater'], items: { breach_charge: 2, water_flask: 1, medkit: 1 }, abilities: ['quiet_cut', 'brace', 'rally'] }
};
export const CLASSES = Object.freeze({
    ...Object.fromEntries(Object.entries(FOUNDERS).map(([id, c]) => [id, { ...c, primaryOptions: [...c.primaryOptions, ...PRIMARY_EXTRAS[id]], sideOptions: SIDE_OPTIONS[id] }])),
    ...Object.fromEntries(Object.entries(RECRUITS).map(([id, c]) => [id, { hp: UNIT_HP, ...c }]))
});

export const ENEMIES = Object.freeze({
    wall_strider: {id:'wall_strider',name:'Wall Strider',faction:'construct',art:'wall_strider',hp:60,accuracy:.7,mobility:2.6,will:6,armor:'medium',weapons:['strider_claws'],items:{},abilities:['smash'],role:'Four-legged melee monster; five occupied tiles. Climbs facades, smashes through walls and claws whatever it reaches.'},
    siege_weaver: {id:'siege_weaver',name:'Siege Weaver',faction:'construct',art:'siege_weaver',hp:90,accuracy:.65,mobility:1.8,will:8,armor:'heavy',weapons:['repeater'],items:{},abilities:[],role:'Six articulated legs; seven occupied tiles across a five-tile span. Armoured climbing gun platform.'},
    cultist: { id: 'cultist', name: 'Gunman', faction: 'syndicate', art: 'cultist', hp: UNIT_HP, accuracy: 0.62, mobility: 3, will: 4, armor: 'light',
        weapons: ['musket', 'sword'], items: { fire_flask: 1, water_flask: 1 }, abilities: [] },
    archer: { id: 'archer', name: 'Lookout', intelName: 'Drone Hunter', droneDetector: true, faction: 'syndicate', art: 'archer', hp: UNIT_HP, accuracy: 0.64, mobility: 3.2, will: 4, armor: 'hide',
        weapons: ['shortbow'], items: { frost_flask: 1, smoke_pot: 1 }, abilities: [] },
    pyromancer: { id: 'pyromancer', name: 'Arsonist', faction: 'syndicate', art: 'pyromancer', hp: UNIT_HP, accuracy: 0.68, mobility: 2.8, will: 6, armor: 'light',
        weapons: ['firelance'], items: { fire_flask: 2 }, abilities: [] },
    brute: { id: 'brute', name: 'Enforcer', faction: 'syndicate', art: 'brute', hp: UNIT_HP, accuracy: 0.6, mobility: 3.2, will: 6, armor: 'heavy',
        weapons: ['maul'], items: { smoke_pot: 1 }, abilities: [] },
    warden_foe: { id: 'warden_foe', name: 'Riot Guard', faction: 'syndicate', art: 'guard', hp: UNIT_HP, accuracy: 0.64, mobility: 2.8, will: 6, armor: 'plate',
        weapons: ['musket', 'sword'], items: {}, abilities: ['brace', 'earth_cover'] },

    tech: { id: 'tech', name: 'Drone Tech', faction: 'syndicate', art: 'tech', hp: UNIT_HP, accuracy: 0.64, mobility: 3, will: 5, armor: 'light',
        weapons: ['handcannon'], items: { smoke_pot: 1 }, abilities: ['launch_drone'], role: 'Launches and steers search drones (two in the air at most); keeps back and relays what they see.' },
    search_drone: { id: 'search_drone', name: 'Search Drone', faction: 'syndicate', art: 'drone', drone: true, hp: 1, accuracy: 0, mobility: 4.2, will: 9, armor: 'drone',
        weapons: [], items: {}, abilities: [], role: 'Unarmed quadcopter. Searches toward noise and last-known positions and spots for every enemy. One hit destroys it.' },
    officer: { id: 'officer', name: 'Squad Officer', faction: 'syndicate', art: 'guard', hp: UNIT_HP, accuracy: 0.72, mobility: 3.1, will: 7, armor: 'medium',
        weapons: ['smg', 'handcannon'], items: { smoke_pot: 1 }, abilities: ['mark_target', 'rally'],
        visual: { tint: 0xffd2a6, ringColor: 0xff9b3d },
        role: 'Command leader: marks targets for pod focus fire, rallies allies under fire, and maneuvers with an SMG.' },
    heavy_gunner: { id: 'heavy_gunner', name: 'Heavy Gunner', faction: 'syndicate', art: 'brute', hp: UNIT_HP, accuracy: 0.65, mobility: 2.7, will: 6, armor: 'heavy',
        weapons: ['lmg'], items: { powder_bomb: 1 }, abilities: ['suppress', 'demolish'],
        visual: { tint: 0xd0d8ff, ringColor: 0xff7043 },
        role: 'Armoured fire-support: pins defenders with LMG suppression and shreds structures.' },
    breacher: { id: 'breacher', name: 'Assault Breacher', faction: 'syndicate', art: 'guard', hp: UNIT_HP, accuracy: 0.68, mobility: 3.4, will: 6, armor: 'medium',
        weapons: ['auto_shotgun', 'shock_baton'], items: { smoke_pot: 1, gale_flask: 1 }, abilities: ['dash'],
        visual: { tint: 0xffb3b3, ringColor: 0xff3d5a },
        role: 'Aggressive flanker: sprints behind smoke and concussions to close with auto-shotgun and shock baton.' },
    sniper: { id: 'sniper', name: 'Deadeye Sniper', faction: 'syndicate', art: 'archer', hp: UNIT_HP, accuracy: 0.80, mobility: 2.9, will: 6, armor: 'light',
        weapons: ['anti_materiel', 'handcannon'], items: { smoke_pot: 1 }, abilities: ['deadeye'],
        visual: { tint: 0xc2f0ff, ringColor: 0xe040fb },
        role: 'Long-range overwatch specialist firing .50 BMG anti-materiel rounds from high roofs and upper floors.' },
    medic: { id: 'medic', name: 'Field Medic', faction: 'syndicate', art: 'tech', hp: UNIT_HP, accuracy: 0.64, mobility: 3.1, will: 7, armor: 'light',
        weapons: ['smg'], items: { medkit: 1, smoke_pot: 1 }, abilities: ['water_mend', 'field_shield'],
        visual: { tint: 0xb8ffd8, ringColor: 0x4de89b },
        role: 'Support specialist: repairs wounded podmates and projects protective kinetic shields.' },
    demolisher: { id: 'demolisher', name: 'Demolisher', faction: 'syndicate', art: 'pyromancer', hp: UNIT_HP, accuracy: 0.66, mobility: 2.9, will: 6, armor: 'medium',
        weapons: ['grenade_launcher', 'handcannon'], items: { powder_bomb: 1, fire_flask: 1 }, abilities: ['demolish'],
        visual: { tint: 0xffe09e, ringColor: 0xffab00 },
        role: 'Destructive ordnance trooper launching 40mm explosive rounds that strip cover and clear rooms.' },
    gun_drone: { id: 'gun_drone', name: 'Armed Drone', faction: 'syndicate', art: 'drone', drone: true, hp: 15, accuracy: 0.66, mobility: 4.0, will: 9, armor: 'light',
        weapons: ['smg'], items: {}, abilities: [],
        visual: { gunPod: true, ringColor: 0xff5252 },
        role: 'Lightly armoured combat quadcopter mounting a rapid-fire 45 ACP gun pod and tactical optics.' },
    ...FACTION_ENEMIES
});

export const ABILITIES = Object.freeze({
    killstreak_strike:{id:'killstreak_strike',name:'Airstrike',commander:true,targeting:'tile',wp:0,ap:1,text:'Unlocks Round 2 and recharges 10 rounds after each use. Three bombs fall inside the marked 15 × 9 rectangle anywhere on the map (press R to rotate direction). Damages allies too.'},
    seismic_sense: {id:'seismic_sense',reach:14,name:'Seismic Sense',intel:true,wp:1,ap:1,text:'Shows every enemy standing on the ground within 14 tiles and two levels, through walls: a copy of the body where it stands now. The copy does not move with it.'},
    water_sense: {id:'water_sense',reach:14,name:'Water Sense',intel:true,wp:1,ap:1,text:'Shows every enemy within 14 tiles that is near water, through walls: a copy of the body where it stands now. The copy does not move with it.'},
    scout_drone: {id:'scout_drone',name:'Scout Drone',intel:true,targeting:'tile',range:18,wp:1,ap:1,text:'Scout from a tile within 18. Drone sees 10 tiles through clear sight. Enemies detect within 2; Drone Hunters within 8. Recast to reposition.'},
    quiet_cut: {id:'quiet_cut',name:'Quiet Cut',intel:true,targeting:'tile',range:3,wp:1,ap:1,text:'Remove two wall voxels within 3 without noise. Enemy sight can still expose you.'},
    carpet_bomb: {id:'carpet_bomb',name:'Airstrike',intel:true,support:true,targeting:'tile',wp:0,ap:1,text:'Three heavy bombs fall together inside the marked 15 x 9 rectangle anywhere on the map (press R to rotate direction; each blast stays inside it). Craters stay one level deep on open ground; buildings lose up to two storeys. Damages allies too. Recharges after 10 of your turns.'},
    orbital_laser: {id:'orbital_laser',name:'Orbital Laser',intel:true,support:true,targeting:'tile',wp:0,ap:1,text:'Cut a 33-tile line, 5 wide, anywhere on the map (press R to rotate direction): everything standing in it is destroyed down to the ground floor. Damages allies too. Recharges after 10 of your turns.'},
    earth_cover: { id: 'earth_cover', name: 'Earth Cover', element: 'geo', targeting: 'tile', wp: 2, ap: 1, range: 6, text: 'Raise destructible half cover on an empty visible tile within 6. Persists until destroyed.' },
    smash: { id: 'smash', name: 'Wall Smash', monster: true, targeting: 'tile', wp: 0, ap: 1, range: 3, text: 'Walker monsters: tear through walls and cover within 3 tiles of the body, two storeys high, battering anyone behind.' },
    water_mend: { id: 'water_mend', name: 'Water Mend', element: 'hydro', targeting: 'ally', wp: 2, ap: 1, range: 6, heal: 8, text: 'Restore 8 HP to a visible living ally within 6 and extinguish burning. Disabled limbs stay disabled.' },
    dash: { id: 'dash', name: 'Sprint', wp: 2, ap: 0, text: '+1 AP that can only be spent moving.' },
    rally: { id: 'rally', name: 'Rally', wp: 2, ap: 1, radius: 6, text: 'Allies within 6 lose 25 stress and gain 1 WP.' },
    demolish: { id: 'demolish', name: 'Demolition', wp: 1, ap: 0, text: 'Next shot or blast deals double damage to walls and cover.' },
    suppress: { id: 'suppress', name: 'Suppressive Fire', wp: 2, ap: 2, text: 'Burst at a visible target; it is Suppressed (accuracy ×0.6) for two own turns.' },
    quick_aim: { id: 'quick_aim', name: 'Snap Shot', wp: 2, ap: 0, text: 'Next shot costs 1 AP less.' },
    deadeye: { id: 'deadeye', name: 'Deadeye', wp: 3, ap: 0, text: 'Next shot has half the spread.' },
    brace: { id: 'brace', name: 'Shield Wall', wp: 1, ap: 1, text: '+2 armour on every part until your next turn.' },

    recon_scan: { id: 'recon_scan', name: 'Recon Scan', squad: true, wp: 1, ap: 1, range: 40, radius: 3, cooldown: 3, text: 'Sweep for hostiles within 40 tiles. Each contact shows as a red search circle (3-tile radius) around its approximate position for two rounds, on its floor; the exact tile stays hidden. Any soldier can use it; the squad shares one cooldown of 3 rounds.' },
    launch_drone: { id: 'launch_drone', name: 'Launch Drone', wp: 0, ap: 1, cooldown: 3, max: 2, text: 'Enemy techs: put a search drone in the air beside them (two at most, one launch every 3 rounds).' },
    mark_target: { id: 'mark_target', name: 'Mark Target', targeting: 'enemy', wp: 1, ap: 1, range: 20, text: 'Paint a visible hostile (+22% hit chance and +2 incoming damage per hit for two rounds).' },
    field_shield: { id: 'field_shield', name: 'Aegis Shield', targeting: 'self', wp: 2, ap: 1, radius: 5, text: 'Project kinetic plating around yourself and allies within 5 tiles (+2 armour until next turn).' },
    ...RECRUIT_SKILLS, ...WRECKING, ...STRANGE_SKILLS,
    ...Object.fromEntries(Object.entries(RELICS).filter(([, r]) => r.kind === 'power'))
});

export const SQUADS = Object.freeze({
    standard: ['vanguard', 'grenadier', 'marksman', 'warden'],
    assault: ['vanguard', 'vanguard', 'grenadier', 'warden'],
    ranged: ['marksman', 'marksman', 'grenadier', 'warden'],
    expedition: ['climber', 'bellringer', 'tidewright', 'waykeeper'],
    mixed: ['vanguard', 'marksman', 'bellringer', 'waykeeper']
});
export const ENEMY_PODS = Object.freeze({
    patrol: ['cultist', 'cultist', 'archer'],
    fire: ['pyromancer', 'cultist'],
    guard: ['warden_foe', 'warden_foe', 'archer'],
    brute: ['brute', 'cultist'],
    tech: ['tech', 'search_drone', 'cultist'],
    command: ['officer', 'cultist', 'warden_foe'],
    heavy: ['heavy_gunner', 'medic', 'cultist'],
    breach: ['breacher', 'breacher', 'medic'],
    overwatch: ['sniper', 'archer', 'officer'],
    demolition: ['demolisher', 'heavy_gunner', 'pyromancer'],
    drone_hunter: ['tech', 'search_drone', 'gun_drone'],
    cordon: ['cordon_rifle', 'cordon_shield', 'cordon_marksman'],
    siege: ['cordon_sapper', 'cordon_hose', 'cordon_shield'],
    pack: ['hush_hound', 'hush_hound', 'hush_hound'],
    dead: ['shambler', 'shambler', 'runner'],
    grave: ['gravecaller', 'shambler', 'bloater']
});

export const FACTIONS = BANDS;

export const CALLSIGNS = Object.freeze(['Reyes', 'Kowalski', 'Okafor', 'Tanaka', 'Moreau', 'Lindqvist', 'Haddad', 'Novak']);

export function displayName(type, intelMode = false) {
    const def = CLASSES[type] || ENEMIES[type];
    return (intelMode && def?.intelName) || def?.name || type;
}
