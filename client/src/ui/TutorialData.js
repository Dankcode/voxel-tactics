// Focused, single-popup choreographed tutorial steps & 4-tab Tactical Field Manual.
// Every step locks out unrelated controls, highlights the exact target button(s) with an on-screen arrow,
// places a 3D + 2D pointer over picked battlefield tiles, and plans prerequisites in order.

export const TUTORIAL_STEPS = Object.freeze([
    {
        id: 'camera_floor',
        num: 1,
        title: 'Rotate Camera & Slice Floors',
        summary: 'Roofs hide enemies inside buildings. Slice floors down or rotate around cover before advancing.',
        action: 'Click the highlighted Floor Down / Rotate arrow.',
        arrowLabel: 'CLICK HERE',
        focusCell: { x: 22, y: 12, z: 4, phrase: 'Field Office', estimated: true, radius: 5 },
        highlight: () => ['.camera-nav [data-act="lvlDown"]', '.camera-nav [data-act="rotL"]', '.camera-nav [data-act="rotR"]'],
        allowActs: ['lvlDown', 'lvlUp', 'rotL', 'rotR', 'chooseFloor'],
        allowKeys: ['z', 'x', 'q', 'e', 'pageup', 'pagedown'],
        allowCanvas: []
    },
    {
        id: 'move_cover',
        num: 2,
        title: 'Move Assault Into Cover (4 AP)',
        summary: 'Blue tiles keep AP left to shoot or scan; yellow tiles dash. Sandbags & walls show cover shields.',
        action: 'Click the pointed gold tile behind the sandbags to move Reyes.',
        arrowLabel: 'REYES AP',
        ensure: 'assault_move',
        spot: { x: 18, y: 26, z: 1, label: 'MOVE HERE', kind: 'move', maxAp: 2 },
        focusCell: { x: 18, y: 26, z: 1, phrase: 'South Sandbags', estimated: true, radius: 4 },
        highlight: () => ['.unitcard'],
        allowActs: ['select', 'nextReady'],
        allowKeys: ['tab'],
        allowCanvas: ['move']
    },
    {
        id: 'recon_scan',
        num: 3,
        title: 'Find Hidden Enemies: Recon Scan',
        summary: 'Unseen hostiles hide in fog. Recon Scan sweeps 40 tiles and marks fuzzy silhouettes inside a 3-tile search circle on their floor.',
        action: 'Click the highlighted Recon Scan button.',
        arrowLabel: 'CLICK SCAN',
        focusCell: { x: 22, y: 10, z: 4, phrase: 'Field Office 2F', estimated: true, radius: 5 },
        ensure: 'recon',
        highlight: () => ['.slots .slot[data-slot-key="ability:recon_scan"]'],
        allowSlotKeys: ['ability:recon_scan'],
        allowActs: [],
        allowKeys: [],
        allowCanvas: []
    },
    {
        id: 'observations_menu',
        num: 4,
        title: 'Observations Log & Rough Search Zones',
        summary: 'Footsteps, gunfire, and HIT FROM <DIR> alerts log here by building tag. Clicking jumps to a rough area (~est) or last-seen spot.',
        action: 'Click the highlighted Sites button or an Observation entry.',
        arrowLabel: 'CLICK SITES',
        focusCell: { x: 22, y: 10, z: 4, phrase: 'Field Office', estimated: true, radius: 5 },
        highlight: () => ['.chatlog [data-act="logBuildings"]', '.chatlog .log-item.clickable', '.chatlog .site-chip'],
        allowActs: ['logBuildings', 'focusLog', 'focusBuilding', 'logFilter', 'logCorner'],
        allowKeys: [],
        allowCanvas: []
    },
    {
        id: 'map_marker',
        num: 5,
        title: 'Guess & Pin Suspected Tiles (! Markers)',
        summary: 'Suspect an enemy behind a window or doorway? Pin a ! Marker so your squad keeps track of guessed locations.',
        action: 'Click a ! Marker button, then click the pointed spot on Field Office.',
        arrowLabel: 'CLICK ! MARKER',
        spot: { x: 21, y: 14, z: 4, label: 'MARK HERE', kind: 'mark' },
        focusCell: { x: 21, y: 14, z: 4, phrase: 'Field Office Front', estimated: true, radius: 4 },
        highlight: g => g?.mode?.kind === 'mark' ? [] : ['.map-marks [data-act="mark"]'],
        allowActs: ['mark'],
        allowKeys: [],
        allowCanvas: ['mark']
    },
    {
        id: 'enter_shoot',
        num: 6,
        title: 'How Damage, Armor & Body Parts Work',
        summary: 'Units share 30 HP across 5 limbs (Head, Torso, Arms, Legs). Damage = Bullet Damage − Limb Armor per hit; crippling Arms ruins aim, Legs halves speed.',
        action: 'Click the highlighted Shoot button (or press 1).',
        arrowLabel: 'CLICK SHOOT',
        focusCell: { x: 18, y: 24, z: 1, phrase: 'Firing Lane', estimated: true, radius: 4 },
        ensure: 'shoot',
        highlight: () => ['.slots .slot[data-slot-key^="weapon:"]'],
        allowSlotKeys: ['weapon:'],
        allowActs: ['weapon'],
        allowKeys: ['1'],
        allowCanvas: []
    },
    {
        id: 'free_aim_fire',
        num: 7,
        title: 'Free-Aim (A/D), Fire Modes & Glass Windows',
        summary: 'A / D rotates aim freely with zero auto-lock (shoot suspected walls or cover!). Bullets shatter glass windows cleanly while solid walls absorb rounds.',
        action: 'Rotate with A/D or pick a Fire Mode / Body Part, then click Fire!',
        arrowLabel: 'CLICK FIRE',
        focusCell: { x: 8, y: 15, z: 1, phrase: 'West Firing Range', estimated: true, radius: 4 },
        highlight: g => g?.mode?.kind === 'shoot'
            ? ['.target .firebtn', '.target .parts button', '.target .aim-modes button', '.bar-controls .mode-switch']
            : ['.slots .slot[data-slot-key^="weapon:"]'],
        allowSlotKeys: ['weapon:'],
        allowActs: ['fire', 'captureAim', 'aimMode', 'fireMode', 'aimPart', 'aimTarget', 'peekHome', 'cancel', 'weapon'],
        allowKeys: ['a', 'd', 'w', 's', 'q', 'e', 'tab', ' ', '1'],
        allowCanvas: ['shoot']
    },
    {
        id: 'move_for_grenade',
        num: 8,
        title: 'Move Grenadier Within Throw Range',
        summary: 'Grenades reach 11 tiles and cost 2 AP to throw. Always advance into range first while keeping 2 AP in reserve.',
        action: 'Move Grenadier Kowalski to the pointed sandbag tile near the street.',
        arrowLabel: 'KOWALSKI',
        ensure: 'grenadier_move',
        spot: { x: 16, y: 26, z: 1, label: 'MOVE GRENADIER', kind: 'move', maxAp: 2 },
        focusCell: { x: 15, y: 24, z: 1, phrase: 'Grenade Staging', estimated: true, radius: 4 },
        highlight: () => ['.unitcard'],
        allowActs: ['select', 'nextReady'],
        allowKeys: ['tab'],
        allowCanvas: ['move']
    },
    {
        id: 'gear_destruction',
        num: 9,
        title: 'Gear Menu, Grenades & Cover Destruction',
        summary: 'Explosions break walls into 2D shards, strip armor, and chain-blast red fuel drums. Frag is right inside the Gear menu!',
        action: 'Click Gear → Frag Grenade, then throw it at the pointed red fuel drum!',
        arrowLabel: 'PICK GRENADE',
        ensure: 'throw',
        spot: { x: 13, y: 22, z: 1, label: 'THROW HERE', kind: 'throw' },
        focusCell: { x: 13, y: 22, z: 1, phrase: 'Red Fuel Drums', estimated: true, radius: 4 },
        highlight: (g, hud) => {
            if (hud?.el?.('.panel')?.classList?.contains?.('hidden') === false) return ['.panel [data-act="item"]'];
            if (['throw', 'gadget', 'breach'].includes(g?.mode?.kind)) return [];
            return ['.slots .slot[data-slot-key="grenades:"]'];
        },
        allowSlotKeys: ['grenades:'],
        allowActs: ['grenades', 'item', 'closePanel', 'doBreach'],
        allowKeys: ['1', '2', '3', '4', '5', '6', 't', 'escape'],
        allowCanvas: ['throw', 'gadget', 'breach']
    },
    {
        id: 'commander_strike',
        num: 10,
        title: 'Commander Airstrike (R to Rotate)',
        summary: 'Drop a 3-bomb 15×9 Airstrike anywhere on the map without line of sight! Stripping ground floors collapses upper storeys.',
        action: 'Click Strike, press R to rotate if desired, then click the pointed yard.',
        arrowLabel: 'CLICK STRIKE',
        ensure: 'ap1',
        spot: { x: 30, y: 13, z: 1, label: 'STRIKE HERE', kind: 'ability' },
        focusCell: { x: 30, y: 13, z: 1, phrase: 'Fuel Depot Yard', estimated: true, radius: 5 },
        highlight: g => g?.mode?.abilityId === 'killstreak_strike' ? [] : ['.slots .slot[data-slot-key="ability:killstreak_strike"]'],
        allowSlotKeys: ['ability:killstreak_strike'],
        allowActs: [],
        allowKeys: ['r', 'escape'],
        allowCanvas: ['ability']
    },
    {
        id: 'overwatch_cone',
        num: 11,
        title: 'Overwatch Ambush Cones',
        summary: 'Commit remaining AP to guard an alley. Teal previews >=65% accuracy; Amber previews <65%. Crossing foes take live reaction fire.',
        action: 'Click Overwatch, then click the pointed street intersection.',
        arrowLabel: 'CLICK WATCH',
        ensure: 'overwatch',
        spot: { x: 19, y: 19, z: 1, label: 'WATCH HERE', kind: 'overwatch' },
        focusCell: { x: 19, y: 19, z: 1, phrase: 'Central Intersection', estimated: true, radius: 4 },
        highlight: g => g?.mode?.kind === 'overwatch' ? [] : ['.slots .slot[data-slot-key="overwatch:"]'],
        allowSlotKeys: ['overwatch:'],
        allowActs: [],
        allowKeys: ['o', 'escape'],
        allowCanvas: ['overwatch']
    },
    {
        id: 'formation_menu',
        num: 12,
        title: 'Squad Formations Menu',
        summary: 'Wedge & Skirmish Line counterattack together; Patrol File steps into cover on ambush; Crossfire links dual Overwatch.',
        action: 'Click Formation (or F), then pick a highlighted formation template.',
        arrowLabel: 'CLICK FORMATION',
        focusCell: { x: 18, y: 26, z: 1, phrase: 'Squad Formation', estimated: true, radius: 4 },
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
        num: 13,
        title: 'Inventory & Body Status Workspace',
        summary: 'Inspect 5 limb HP/armor gauges, swap primary/sidearm/knife weapons, and check loose ammo & cargo grids.',
        action: 'Click the highlighted Inventory button (top-right or squad bar).',
        arrowLabel: 'CLICK INVENTORY',
        focusCell: { x: 18, y: 26, z: 1, phrase: 'Squad Gear', estimated: true, radius: 3 },
        allowEquipment: true,
        highlight: () => ['.topbar .tools [data-act="inventory"]', '.squad [data-act="inventory"]'],
        allowActs: ['inventory'],
        allowKeys: ['i', 'escape'],
        allowCanvas: []
    },
    {
        id: 'end_turn_finish',
        num: 14,
        title: 'End Turn & Watch Enemy Fire',
        summary: 'Spotted foes frame top-down and fire out from buildings; hidden foes leave sound & HIT FROM <DIR> clues. End Turn to unlock Free Play!',
        action: 'Close Inventory if open, then click the highlighted END TURN button.',
        arrowLabel: 'END TURN',
        focusCell: { x: 20, y: 16, z: 1, phrase: 'Compound Center', estimated: true, radius: 6 },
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
        intro: 'Every shot traces real projectiles through 3D voxel geometry and individual limb hitboxes:',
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
