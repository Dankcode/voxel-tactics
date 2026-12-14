export const TUTORIAL_STEPS = Object.freeze([
    {
        id: 'move_cover',
        num: 1,
        title: 'Move Into Cover',
        summary: 'Blue tiles keep AP to shoot. Shields show the cover you will have.',
        action: 'Click the glowing tile behind the sandbags.',
        arrowLabel: 'MOVE',
        ensure: 'assault_move',
        spot: { x: 15, y: 26, z: 1, label: 'MOVE HERE', kind: 'move', maxAp: 2 },
        focusCell: { x: 16, y: 24, z: 1, phrase: 'Start Line', estimated: true, radius: 5 },
        highlight: () => [],
        allowActs: ['select', 'nextReady'],
        allowKeys: ['tab'],
        allowCanvas: ['move']
    },
    {
        id: 'enter_shoot',
        num: 2,
        title: 'Target in Sight',
        summary: 'A hostile is behind the barrier ahead. Half cover lowers your hit chance.',
        action: 'Click Shoot (or press 1).',
        arrowLabel: 'SHOOT',
        focusCell: { x: 18, y: 21, z: 1, phrase: 'Range Target', estimated: false, radius: 4 },
        ensure: 'shoot',
        highlight: () => ['.slots .slot[data-slot-key^="weapon:"]'],
        allowSlotKeys: ['weapon:'],
        allowActs: ['weapon'],
        allowKeys: ['1'],
        allowCanvas: []
    },
    {
        id: 'free_aim_fire',
        num: 3,
        title: 'Fire',
        summary: 'Pick a body part or fire mode if you like. Legs slow, arms spoil aim, the head hits hardest.',
        action: 'Click Fire.',
        arrowLabel: 'FIRE',
        focusCell: { x: 18, y: 21, z: 1, phrase: 'Range Target', estimated: false, radius: 4 },
        highlight: g => g?.mode?.kind === 'shoot'
            ? ['.target .firebtn']
            : ['.slots .slot[data-slot-key^="weapon:"]'],
        allowSlotKeys: ['weapon:'],
        allowActs: ['fire', 'captureAim', 'aimMode', 'fireMode', 'aimPart', 'aimTarget', 'peekHome', 'cancel', 'weapon'],
        allowKeys: ['a', 'd', 'w', 's', 'q', 'e', 'tab', ' ', '1'],
        allowCanvas: ['shoot']
    },
    {
        id: 'raise_cover',
        num: 4,
        title: 'Ability: Earth Cover',
        summary: 'Abilities spend Will (WP). Earth Cover raises destructible half cover on an empty tile.',
        action: 'Click Earth Cover, then the gap in the sandbag line.',
        arrowLabel: 'EARTH COVER',
        ensure: 'earth_cover',
        spot: { x: 17, y: 25, z: 1, label: 'FILL GAP', kind: 'ability' },
        focusCell: { x: 17, y: 25, z: 1, phrase: 'Sandbag Gap', estimated: false, radius: 3 },
        highlight: g => g?.mode?.abilityId === 'earth_cover' ? [] : ['.slots .slot[data-slot-key="ability:earth_cover"]'],
        allowSlotKeys: ['ability:earth_cover'],
        allowActs: [],
        allowKeys: ['escape'],
        allowCanvas: ['ability']
    },
    {
        id: 'camera_floor',
        num: 5,
        title: 'Look Inside',
        summary: 'Roofs hide whoever is inside. Slice floors or rotate to read the rooms.',
        action: 'Click Floor Down or a Rotate arrow.',
        arrowLabel: 'FLOOR / ROTATE',
        focusCell: { x: 11, y: 14, z: 1, phrase: 'Shoot House', estimated: true, radius: 6 },
        highlight: () => ['.camera-nav [data-act="lvlDown"]', '.camera-nav [data-act="rotL"]', '.camera-nav [data-act="rotR"]'],
        allowActs: ['lvlDown', 'lvlUp', 'rotL', 'rotR', 'chooseFloor'],
        allowKeys: ['z', 'x', 'q', 'e', 'pageup', 'pagedown'],
        allowCanvas: []
    },
    {
        id: 'recon_scan',
        num: 6,
        title: 'Recon Scan',
        summary: 'Hidden hostiles show up as fuzzy silhouettes inside a search circle.',
        action: 'Click Recon Scan.',
        arrowLabel: 'SCAN',
        focusCell: { x: 11, y: 14, z: 1, phrase: 'Shoot House', estimated: true, radius: 6 },
        ensure: 'recon',
        highlight: () => ['.slots .slot[data-slot-key="ability:recon_scan"]'],
        allowSlotKeys: ['ability:recon_scan'],
        allowActs: [],
        allowKeys: [],
        allowCanvas: []
    },
    {
        id: 'observations_menu',
        num: 7,
        title: 'Sightings Log',
        summary: 'Footsteps, gunfire and hits are logged by building. Click one to jump there.',
        action: 'Click Sites or an entry in the log.',
        arrowLabel: 'SITES',
        focusCell: { x: 11, y: 14, z: 1, phrase: 'Shoot House', estimated: true, radius: 6 },
        highlight: () => ['.chatlog [data-act="logBuildings"]', '.chatlog .log-item.clickable', '.chatlog .site-chip'],
        allowActs: ['logBuildings', 'focusLog', 'focusBuilding', 'logFilter', 'logCorner'],
        allowKeys: [],
        allowCanvas: []
    },
    {
        id: 'map_marker',
        num: 8,
        title: 'Mark a Suspect Tile',
        summary: 'Pin a ! marker where you think someone is hiding.',
        action: 'Click a ! Marker, then the glowing doorway.',
        arrowLabel: '! MARKER',
        spot: { x: 7, y: 18, z: 1, label: 'MARK', kind: 'mark' },
        focusCell: { x: 7, y: 18, z: 1, phrase: 'Front Door', estimated: false, radius: 4 },
        highlight: g => g?.mode?.kind === 'mark' ? [] : ['.map-marks [data-act="mark"]'],
        allowActs: ['mark'],
        allowKeys: [],
        allowCanvas: ['mark']
    },
    {
        id: 'stack_door',
        num: 9,
        title: 'Stack on the Door',
        summary: 'Breachers carry charges. Get within two tiles of a closed door.',
        action: 'Move the Breacher to the glowing tile at the front door.',
        arrowLabel: 'BREACHER',
        ensure: 'breacher_move',
        spot: { x: 7, y: 21, z: 1, label: 'STACK UP', kind: 'move', maxAp: 3 },
        focusCell: { x: 7, y: 20, z: 1, phrase: 'Front Door', estimated: false, radius: 4 },
        highlight: () => [],
        allowActs: ['select', 'nextReady'],
        allowKeys: ['tab'],
        allowCanvas: ['move']
    },
    {
        id: 'breach_door',
        num: 10,
        title: 'Breach',
        summary: 'A charge blows the door and stuns the room. Door entry is quieter.',
        action: 'Click Breach (B), then pick an entry.',
        arrowLabel: 'BREACH',
        ensure: 'breach',
        focusCell: { x: 7, y: 18, z: 1, phrase: 'Front Door', estimated: false, radius: 5 },
        highlight: (g, hud) => hud?.openPanelKind === 'breach' && hud?.el?.('.panel')?.classList?.contains?.('hidden') === false
            ? ['.panel [data-act="doBreach"]']
            : ['.slots .slot[data-slot-key="breach:"]'],
        allowSlotKeys: ['breach:'],
        allowActs: ['breach', 'doBreach', 'closePanel'],
        allowKeys: ['b', 'escape'],
        allowCanvas: []
    },
    {
        id: 'move_for_grenade',
        num: 11,
        title: 'Grenade Range',
        summary: 'Throws reach 11 tiles and cost 2 AP. Move up and keep 2 AP.',
        action: 'Move the Grenadier to the glowing tile.',
        arrowLabel: 'GRENADIER',
        ensure: 'grenadier_move',
        spot: { x: 22, y: 25, z: 1, label: 'MOVE', kind: 'move', maxAp: 2 },
        focusCell: { x: 26, y: 23, z: 1, phrase: 'Fuel Pit', estimated: false, radius: 6 },
        highlight: () => [],
        allowActs: ['select', 'nextReady'],
        allowKeys: ['tab'],
        allowCanvas: ['move']
    },
    {
        id: 'gear_destruction',
        num: 12,
        title: 'Blow the Fuel Pit',
        summary: 'Explosions break cover, strip armour and chain through red fuel drums.',
        action: 'Click Gear, pick a grenade, then throw at the drums.',
        arrowLabel: 'GEAR',
        ensure: 'throw',
        spot: { x: 30, y: 21, z: 1, label: 'THROW', kind: 'throw' },
        focusCell: { x: 30, y: 21, z: 1, phrase: 'Fuel Pit', estimated: false, radius: 4 },
        highlight: (g, hud) => {
            if (hud?.el?.('.panel')?.classList?.contains?.('hidden') === false) return ['.panel [data-act="item"]'];
            if (['throw', 'gadget', 'breach'].includes(g?.mode?.kind)) return [];
            return ['.slots .slot[data-slot-key="grenades:"]'];
        },
        allowSlotKeys: ['grenades:'],
        allowActs: ['grenades', 'item', 'closePanel'],
        allowKeys: ['1', '2', '3', '4', '5', '6', 't', 'escape'],
        allowCanvas: ['throw', 'gadget']
    },
    {
        id: 'overwatch_cone',
        num: 13,
        title: 'Overwatch',
        summary: 'Spend leftover AP to guard a lane. Anyone crossing it draws reaction fire.',
        action: 'Click Overwatch, then the glowing lane by the door.',
        arrowLabel: 'OVERWATCH',
        ensure: 'overwatch',
        spot: { x: 12, y: 22, z: 1, label: 'WATCH', kind: 'overwatch' },
        focusCell: { x: 10, y: 21, z: 1, phrase: 'Door Lane', estimated: false, radius: 4 },
        highlight: g => g?.mode?.kind === 'overwatch' ? [] : ['.slots .slot[data-slot-key="overwatch:"]'],
        allowSlotKeys: ['overwatch:'],
        allowActs: [],
        allowKeys: ['o', 'escape'],
        allowCanvas: ['overwatch']
    },
    {
        id: 'commander_strike',
        num: 14,
        title: 'Airstrike',
        summary: 'Call a 15×9 strike anywhere, no line of sight needed. R rotates it.',
        action: 'Click Strike, then the glowing yard by the tower.',
        arrowLabel: 'STRIKE',
        ensure: 'ap1',
        spot: { x: 30, y: 14, z: 1, label: 'STRIKE', kind: 'ability' },
        focusCell: { x: 29, y: 11, z: 1, phrase: 'Overwatch Tower', estimated: false, radius: 6 },
        highlight: g => g?.mode?.abilityId === 'killstreak_strike' ? [] : ['.slots .slot[data-slot-key="ability:killstreak_strike"]'],
        allowSlotKeys: ['ability:killstreak_strike'],
        allowActs: [],
        allowKeys: ['r', 'escape'],
        allowCanvas: ['ability']
    },
    {
        id: 'formation_menu',
        num: 15,
        title: 'Formations',
        summary: 'Formations let the squad move and react together.',
        action: 'Click Formation (F) and pick one.',
        arrowLabel: 'FORMATION',
        focusCell: { x: 16, y: 26, z: 1, phrase: 'Squad', estimated: false, radius: 4 },
        highlight: (g, hud) => hud?.el?.('.panel')?.classList?.contains?.('hidden') === false
            ? ['.panel [data-act="formTpl"]']
            : ['.slots .slot[data-slot-key="formation:"]'],
        allowSlotKeys: ['formation:'],
        allowActs: ['formation', 'formTpl', 'formBreak', 'closePanel'],
        allowKeys: ['f', 'escape'],
        allowCanvas: []
    },
    {
        id: 'inventory_menu',
        num: 16,
        title: 'Inventory',
        summary: 'Check limb health, armour, ammo and gear.',
        action: 'Click Inventory.',
        arrowLabel: 'INVENTORY',
        focusCell: { x: 16, y: 26, z: 1, phrase: 'Squad', estimated: false, radius: 3 },
        allowEquipment: true,
        highlight: () => ['.topbar .tools [data-act="inventory"]', '.squad [data-act="inventory"]'],
        allowActs: ['inventory'],
        allowKeys: ['i', 'escape'],
        allowCanvas: []
    },
    {
        id: 'end_turn_finish',
        num: 17,
        title: 'End Turn',
        summary: 'The enemy moves next. Hidden shooters leave sound and HIT FROM clues.',
        action: 'Close Inventory if open, then click END TURN.',
        arrowLabel: 'END TURN',
        focusCell: { x: 16, y: 18, z: 1, phrase: 'Shoot House Yard', estimated: false, radius: 7 },
        allowEquipment: true,
        highlight: (g, hud) => hud?.equipment?.open ? ['.equipment-overlay .close-loadout'] : ['.turnbox [data-act="endTurn"]'],
        allowActs: ['endTurn', 'inventory', 'cycleSpeed'],
        allowKeys: ['enter', 'i', 'escape', ' '],
        allowCanvas: []
    }
]);

export const TUTORIAL_LESSONS = TUTORIAL_STEPS;

export const MANUAL_SECTIONS = Object.freeze([
    {
        id: 'recon',
        label: 'Finding Enemies',
        headline: 'Deduce Hidden Hostiles by Every Available Clue',
        intro: 'Concealed enemies do not show cleanly on your screen. Pin down where they are hiding by combining six overlapping intelligence tools:',
        cards: [
            {
                title: 'Recon Scan (Any Soldier · 1 AP · 1 WP)',
                keys: ['Action Bar'],
                body: 'Sweeps 40 tiles around your squad. Each nearby hostile leaves an upright fuzzy silhouette inside a 3-tile uncertainty circle on its true floor for 2 rounds—the exact tile stays hidden, so look closely at nearby rooms and cover.'
            },
            {
                title: 'Corner Observations Log',
                keys: ['Sites', 'Intel', 'Click Prompt'],
                body: 'Every spotted movement, heard footstep behind walls, unseen gunshot, or door kick is logged with a deterministic building tag (e.g. Office A, 2nd floor). Clicking any entry zooms to a rough search area (~est) or the hostile’s last spotted tile (last seen) without cheating.'
            },
            {
                title: 'Incoming Hit Direction Compass',
                keys: ['HIT FROM <DIR>'],
                body: 'When an unseen sniper or ambusher hits your squad, an overhead alert displays their 8-way compass bearing (e.g. HIT FROM NORTH) and logs an estimated sector or building floor in Observations so you can turn, scan, or bombard back along that bearing.'
            },
            {
                title: 'Last-Seen Ghosts & Age Clues',
                keys: ['Fading Outline'],
                body: 'Once you break line of sight with a spotted hostile, a ghost silhouette marks where they were last seen (plus how many rounds ago). If they stay silent, guess which nearby cover or stairs they moved toward next.'
            },
            {
                title: 'Map Markers (!)',
                keys: ['Red', 'Blue', 'Green'],
                body: 'Select a ! marker color in the top-left bar and click any roof, window, or street intersection to pin suspected positions, breach points, or danger cones. Click the same spot again to clear it.'
            },
            {
                title: 'Sound Clues, Blind-Fire & Flushing',
                keys: ['A / D Aim', 'Frag / Airstrike'],
                body: 'Hearing "Movement heard" or "Door heard" within 12–14 tiles narrows a foe down to a specific floor or wing. Rotate your aim with A/D and blast suspicious windows, barrels, or interior rooms with grenades or Airstrikes.'
            }
        ]
    },
    {
        id: 'destruction',
        label: 'Destruction & Breaching',
        headline: 'Shape the Battlefield & Strip Enemy Cover',
        intro: 'Walls, windows, crates, cars, fuel drums, and entire storeys are physically destructible. Remove cover instead of taking bad shots:',
        cards: [
            {
                title: 'Glass Windows vs Solid Walls',
                keys: ['Transparent Pane'],
                body: 'Shooting or firing bursts across glazed windows shatters only the glass pane and passes through toward your target, while solid brick, concrete, siding, or sandbags absorb pellets according to wall thickness and projectile wall damage.'
            },
            {
                title: 'Directional 2D Wall Shatter & Fuel Chains',
                keys: ['Frag', 'Fuel Drums', 'Vehicles'],
                body: 'Side explosions break walls cleanly along the blast vector into fast, directional debris shards. Target explosive red fuel drums or parked cars near suspected hostiles to trigger multi-tile secondary explosions.'
            },
            {
                title: 'Demolition Grenades & Utility Flasks',
                keys: ['Gear Panel'],
                body: 'Carry all 6 tactical throwables: Frag Grenade (shreds armor & walls), Fire Grenade (burning zone + panic), Freeze Grenade (chills targets & freezes water into walkable ice), Water Grenade (douses fires), Stun Grenade (knockback & stun through cover), Smoke Grenade (blocks sightlines), plus Medkit.'
            },
            {
                title: 'Doors, Breach Stacks & Floor Breach Charges',
                keys: ['1 AP Door', 'Breach (B)', 'Upper Floors'],
                body: 'Kick adjacent doors open for 1 AP to reveal rooms. When adjacent to a closed door or a carpeted upper floor, choose Breach to either stack teammates at the door for free entry shots or plant a Breach Charge that blows open a 2x2 drop hole into the room below.'
            },
            {
                title: 'Demolition Skill & High-Caliber Penetration',
                keys: ['Grenadier · 1 WP'],
                body: 'Demolition doubles wall/cover damage on your next shot or blast—great for punching sightlines through stucco, timber, or brick walls directly into rooms where Recon Scan detected contacts.'
            },
            {
                title: 'Commander Airstrike & Structural Collapse',
                keys: ['Strike', 'R to Rotate'],
                body: 'Drop a 3-bomb 15x9 airstrike anywhere on the map (no line-of-sight needed) and press R to rotate its orientation over buildings or lanes. Stripping a building’s ground-floor supports causes upper storeys, loot, and units inside to collapse downward.'
            }
        ]
    },
    {
        id: 'combat',
        label: 'Movement & Ballistics',
        headline: 'Action Points, Cover Geometry & Precision Shooting',
        intro: 'Every shot traces real projectiles through the 3D environment and individual limb hitboxes:',
        cards: [
            {
                title: 'AP Budget: Blue vs Yellow Zones',
                keys: ['4 AP', 'Tab Next Soldier'],
                body: 'Moving into blue tiles keeps AP available for shooting, reloading, scanning, throwing grenades, or Overwatch. Yellow tiles spend full AP to dash. Climb stairs, ladders, or vault low barriers and window sills to flank.'
            },
            {
                title: 'Half Cover, Full Cover & Flanking',
                keys: ['Shield Icons', 'Red !'],
                body: 'Hover tiles to check cover shields against known threats (half shield = waist-high barriers; full shield = full-height walls/pillars). Shooting from outside a wall’s cover arc scores a Flank bonus.'
            },
            {
                title: 'Over-the-Shoulder Free-Aim & Side Steps',
                keys: ['1 Shoot', 'A / D Rotate', 'W / S Step Out'],
                body: 'A/D rotates the aiming camera smoothly with zero auto-lock—aim anywhere you want, even blindly into smoke or behind shattered glass. If pressed behind full cover, step out left or right to clear the wall corner before firing.'
            },
            {
                title: 'Fire Modes, Accuracy Cones & Recoil',
                keys: ['Single / Burst / Auto', 'Mouse Wheel Zoom'],
                body: 'Toggle fire modes above the bar: Single saves ammo and stays tight; Burst/Auto pours multiple rounds downrange for higher damage and suppression at the cost of recoil climb and ammo. Reload (1 AP) draws from carried loose rounds.'
            },
            {
                title: 'Targeted Body Parts & Limb Disabling',
                keys: ['Head / Torso / Arms / Legs'],
                body: 'Every soldier and humanoid enemy has 5 hitboxes sharing one HP pool (30 HP baseline): disabling Arms disrupts heavy two-handed guns; disabling Legs halves movement reach; Head hits amplify trauma.'
            },
            {
                title: 'Camera Navigation & Interior Floor Slicing',
                keys: ['WASD', 'Q / E', 'Z / X', 'V Iso'],
                body: 'Pan with WASD/arrows or mouse drag, rotate with Q/E, slice ceilings with Z/X or wheel zoom (zooming in auto-cuts roofs to reveal interiors cleanly), H centers on active soldier, and V toggles perspective vs isometric camera.'
            }
        ]
    },
    {
        id: 'squad',
        label: 'Skills & Formations',
        headline: 'Classes, Will Points, Overwatch & Team Tactics',
        intro: 'Combine individual soldier specialties with coordinated squad positioning:',
        cards: [
            {
                title: 'Four Soldier Specialties',
                keys: ['Standard Fireteam'],
                body: 'Assault (Combat Shotgun/Sidearm/Knife · Sprint), Grenadier (Assault Rifle/Frags · Demolition & Suppressive Fire), Sharpshooter (Sniper Rifle/Sidearm · Snap Shot & Deadeye), Breacher (Suppressed Carbine/Knife/Breach Charges · Shield Wall & Rally).'
            },
            {
                title: 'Will Points (WP) & Stress Morale',
                keys: ['WP Pips', 'Stress %'],
                body: 'Special abilities spend Will Points instead of just AP. Taking heavy fire, getting flanked, or seeing squadmates fall raises Stress (high stress risks Panic unless relieved by Rally). Eliminations and Rally restore composure.'
            },
            {
                title: 'Overwatch Ambush Cones',
                keys: ['Teal >=65%', 'Amber <65%'],
                body: 'Commit remaining AP to guard a chosen firing lane. The ground cone previews estimated reaction accuracy in teal (strong) or amber (long/obstructed). The first hostile moving or firing inside that cone triggers a live reaction shot.'
            },
            {
                title: 'All 6 Squad Formations',
                keys: ['F Formation'],
                body: 'Wedge & Skirmish Line counterattack together when a positioned teammate takes fire. Patrol File auto-steps members toward cover on ambush. Shield Line widens attacker spread from the front 90°. Breach Stack boosts breach shots & halves door noise. Crossfire pairs two Overwatchers >=4 apart for penalty-free double reactions.'
            },
            {
                title: 'Inventory & Body Status Workspace',
                keys: ['I or INV'],
                body: 'Open full loadout anytime during your turn to inspect armor ratings per limb, treat/review disabled parts, swap between primary/sidearm/melee weapons, and reorganize grenades, charges, and ammo.'
            },
            {
                title: 'Turn Controls & Speed Toggle',
                keys: ['Enter End Turn', 'Space Speed'],
                body: 'Finish individual soldiers or press Enter when ready. During Enemy Activity, press Space (or click 1x/2x/3x top-right) to speed up or slow down enemy animations.'
            }
        ]
    }
]);
