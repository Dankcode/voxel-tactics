// Complete interactive curriculum & tactical field manual for new players.
// Teaches every core system—camera/floors, AP & cover, all enemy-finding & deduction tools,
// free-aim & glass/wall ballistics, destruction & breaching, skills/formations, and live combat—
// without assuming prior familiarity with genre conventions.

export const TUTORIAL_LESSONS = Object.freeze([
    {
        id: 'camera',
        num: 1,
        badge: 'BASICS · VIEW & FLOORS',
        title: 'Inspect the Compound & Slice Floors',
        summary: 'Enemies hide inside multi-storey buildings and behind street cover. Orbit your view and slice through roofs before moving your squad.',
        tip: 'Use Q / E (or camera buttons) to rotate, Z / X or mouse wheel to slice upper floors, and click Sites in the Observations panel to jump to tagged buildings.',
        focusCell: { x: 22, y: 12, z: 4, phrase: 'Field Office', estimated: true, radius: 5 },
        tasks: [
            { id: 'cam_rotate', label: 'Rotate the camera view (Q / E or HUD arrows)', hint: 'Spot angles behind walls and cars' },
            { id: 'cam_floor', label: 'Slice through building floors (Z / X or Floor buttons)', hint: 'Max zoom or lower floor reveals indoor rooms' },
            { id: 'cam_sites', label: 'Inspect tagged buildings (click Sites or a log prompt)', hint: 'Every structure has a generated tag like Office A' }
        ]
    },
    {
        id: 'move',
        num: 2,
        badge: 'MOVEMENT · COVER & AP',
        title: 'Action Points, Cover Shields & Squad Control',
        summary: 'Each soldier has 4 Action Points (AP). Blue tiles leave AP to shoot, scan, or throw afterward; yellow tiles dash using all remaining AP.',
        tip: 'Park behind barriers showing a shield icon: low cover (sandbags/crates) blocks part of incoming fire; full cover (solid walls/pillars) blocks far more. Avoid flanking angles!',
        focusCell: { x: 18, y: 26, z: 1, phrase: 'South Barriers', estimated: true, radius: 4 },
        tasks: [
            { id: 'move_tile', label: 'Move a soldier onto a blue tile behind cover', hint: 'Hover any tile to preview cover shields & flank alerts' },
            { id: 'move_switch', label: 'Switch soldiers (Tab, NEXT, or left-column portrait)', hint: 'Coordinate Assault, Grenadier, Sharpshooter, and Breacher' }
        ]
    },
    {
        id: 'recon',
        num: 3,
        badge: 'INTEL · FIND HIDDEN ENEMIES',
        title: 'Deduce & Track Unseen Hostiles',
        summary: 'Hidden foes stay concealed by fog-of-war until spotted, leaving audio clues, compass hit directions, and fuzzy ghosts where last seen.',
        tip: 'Run Recon Scan for fuzzy floor outlines (3-tile search radius), pin suspected tiles with ! Map Markers, and click rough (~est) or last-seen Observations to frame the zone.',
        focusCell: { x: 22, y: 10, z: 4, phrase: 'Field Office 2F', estimated: true, radius: 5 },
        tasks: [
            { id: 'recon_scan', label: 'Activate Recon Scan from the bottom ability bar', hint: 'Sweeps 40 tiles (3-round squad cooldown, 1 WP, 1 AP)' },
            { id: 'recon_mark', label: 'Place a tactical Map Marker (! Red / Blue / Green)', hint: 'Click ! top-left then click a suspected doorway or rooftop' },
            { id: 'recon_log', label: 'Click a location entry in the corner Observations log', hint: 'Zooms to tagged floor centers or rough sectors without spoiling exact stealth tiles' }
        ]
    },
    {
        id: 'aim',
        num: 4,
        badge: 'BALLISTICS · FREE AIM & WINDOWS',
        title: 'Free-Aim, Glass Windows & Blind-Fire',
        summary: 'Press 1 (Shoot) for manual over-the-shoulder aiming. Bullets shatter glass windows without blocking your shot, while solid walls catch stray rounds.',
        tip: 'Hold A / D while aiming to rotate freely without locking onto targets—perfect for guessing where an unseen enemy is hiding or blasting away their cover.',
        focusCell: { x: 8, y: 15, z: 1, phrase: 'West Firing Range', estimated: true, radius: 4 },
        tasks: [
            { id: 'aim_enter', label: 'Enter Shoot mode (1 or click Shoot)', hint: 'Shows real projectile spread cone and body-part hit chances' },
            { id: 'aim_rotate', label: 'Rotate aim freely with A / D (or switch Fire Mode / body part)', hint: 'No auto-lock: sweep across windows, crates, or suspected spots' },
            { id: 'aim_fire', label: 'Fire a shot (click / Space) at an enemy, window, or piece of cover', hint: 'Destroying legs slows foes; breaking arms disrupts rifles' }
        ]
    },
    {
        id: 'destroy',
        num: 5,
        badge: 'DESTRUCTION · BREACH & AIRSTRIKE',
        title: 'Blast Cover, Breach Rooms & Flush Sectors',
        summary: 'When you deduce where an enemy is hiding, flush them out! Explosions shatter walls into flying 2D debris, ignite fuel drums, and collapse whole storeys.',
        tip: 'Use Gear for Frag/Elemental grenades, Stand adjacent to doors/carpets for Kick/Breach Charges, and call Airstrike (press R to rotate) over any suspected building.',
        focusCell: { x: 30, y: 13, z: 1, phrase: 'Fuel Depot Yard', estimated: true, radius: 5 },
        tasks: [
            { id: 'dest_blast', label: 'Throw a grenade (Gear) OR Kick / Breach a door or floor', hint: 'Explosives strip armor/cover; Breach Charges drop a 2x2 hole in upper floors' },
            { id: 'dest_strike', label: 'Aim Strike (press R to rotate) and drop an Airstrike anywhere', hint: 'Airstrike is ready immediately in training; use it on guessed rooftops or yards' }
        ]
    },
    {
        id: 'tactics',
        num: 6,
        badge: 'SQUAD CRAFT · WATCH, SKILLS & GEAR',
        title: 'Overwatch, Formations, Skills & Loadout',
        summary: 'Prepare ambushes before ending your turn: cover alleys with Overwatch cones, link your squad in Formations, and manage limbs & spare ammo in Inventory.',
        tip: 'Overwatch cones show Teal (>=65% hit) and Amber (<65%) zones. Formations like Wedge return fire together; Crossfire removes reaction accuracy penalties.',
        focusCell: { x: 18, y: 21, z: 1, phrase: 'Central Intersection', estimated: true, radius: 4 },
        tasks: [
            { id: 'tac_overwatch', label: 'Place a soldier on Overwatch (choose cone direction)', hint: 'Ambushes the first hostile crossing the cone' },
            { id: 'tac_skill', label: 'Use a Class Skill or set a Squad Formation (F)', hint: 'Try Sprint, Demolition (2x wall dmg), Deadeye, Shield Wall, or Wedge' },
            { id: 'tac_inv', label: 'Open Inventory & Body Status (I or INV button)', hint: 'Inspect limb HP/armor, swap primary/sidearm/knife, and equip cargo' }
        ]
    },
    {
        id: 'livefire',
        num: 7,
        badge: 'LIVE EXERCISE · SWEEP & CLEAR',
        title: 'End Turn, Read Clues & Neutralize Hostiles',
        summary: 'Watch the Enemy Phase: spotted hostiles snap to a clean top-down view, while hidden hostiles leave sound warnings and compass hit directions.',
        tip: 'Combine every clue—Recon Scan outlines, Observations log direction bearings, window/wall destruction, and flanking fire—to clear the remaining targets.',
        focusCell: { x: 20, y: 16, z: 1, phrase: 'Compound Center', estimated: true, radius: 6 },
        tasks: [
            { id: 'live_endturn', label: 'End your turn (Enter or END TURN) to observe hostile reactions', hint: 'Use Space during enemy turn to toggle speed (1x / 2x / 3x)' },
            { id: 'live_kill', label: 'Neutralize a hostile in the Field Training Compound', hint: 'Use any mix of guns, grenades, fuel drums, breaches, and strikes' }
        ]
    }
]);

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
