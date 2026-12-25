# PLAN 38: rival factions, knockdowns, drifting fog, and the test panel

Built on top of PLAN 33 (enemy roster) and PLAN 37 (jewels and wrecking). All numbers are starting points to tune by hand.

## 1. Factions

Every enemy belongs to one faction (`band` on the unit). Enemies of different factions are enemies of each other. They still share one enemy turn, so co-op, replays and the relay did not change.

| Faction | Who | Colour in the panel |
|---|---|---|
| The Syndicate | the existing crews, drones and walkers | red |
| The Cordon | five human soldiers | amber |
| Interlopers | five strange hunters | violet |
| The Risen | four kinds of dead | green |

What one faction knows, the others do not. A group that has not found the squad will still fight a rival it can see, and learns nothing about the squad by doing so. Gunfire between rivals draws others toward the noise but does not give the squad away.

### New enemies

| Enemy | What it does | How to answer it |
|---|---|---|
| Cordon Rifleman | battle rifle at long range, one grenade | break its line of sight |
| Cordon Marksman | two shots a turn at sniper range | get close |
| Cordon Shield | carbine behind a shield | flank it, or explosives |
| Hose Operator | shoves people three squares, soaks the floor | stay away from edges |
| Cordon Sapper | blows cover away, slug gun | shoot it first |
| Hush Hound | blind; stands still in silence, runs at noise | quiet weapons, or a noise elsewhere |
| Lampjaw | whoever sees its light at round end is drawn 2 squares closer (within 9) | break line of sight before ending the round |
| Corner Thief | appears next to anyone with nobody within 3 squares | keep pairs together |
| Howler | draws breath for a turn, then knocks down everyone within 5 | leave the marked squares, or deal 8 damage at once |
| Gatebreaker | lowers its head for a turn, then runs 10 squares through walls | step out of the marked line |
| Shambler | gets up again two rounds later, once | head shot or fire |
| Runner | fast, 14 hit points, stays down | shoot it at range |
| Bloater | bursts on death: shove and poison within 2.4 | kill it next to someone else |
| Gravecaller | raises one body within 9 every other round | kill it first |

A human enemy killed by the Risen gets up as a Shambler one round later. A soldier of the squad never does.

### Where they meet

`shared/content/factions.js`, `FACTION_MAPS`. Three factions: Quiet Spring, Neon Monsoon, The Flesh Market, Midwinter Carnival, Red Colony, The Last Carriage, Black Harbour, The Departed Store. Two factions: Four Winds Motor Lodge, Dust Road, Night School, Station Nine, Chrome Suburb, Tendril Sound, Spore Chapel, Old Machine, The Landing, Departure Hall. Each faction starts in its own part of the map. The briefing lists who is there.

The old garrison "The pale ones" is now The Risen, so other worlds that drew it get the dead as well.

## 2. Shockwaves, knockback and knockdown

- **Knocked down**: 1 action point less on the next turn, overwatch lost. Causes: a strong blast within about two thirds of its radius with nothing in between, heavy melee (hammers, fists), shotguns within 4 squares, the anti-materiel rifle, being thrown 3 squares or more, hitting a wall, falling, a Howl.
- **Never two rounds running** for the same person. The second time only shakes them.
- **Shaken**: aim 12% worse for a turn; overwatch is kept. Causes: standing within twice the radius of a strong blast in the open, a single hit of 14 or more.
- **Keeps you standing**: Shield Wall, ram plates, magnet boots. Drones and walkers are not affected.
- It works on both sides, the thrower included.
- People killed by a blast are thrown one square further than survivors.
- In the picture: everyone near a blast, a collapse, a charge or a heavy hit sways and settles. People who are knocked down fall and get up again.

## 3. Drifting fog and dust

`client/src/render/Atmosphere.js`. One draw call: 110 puffs and 60 motes on the normal setting, 190 and 110 on high. The graphics card does all the movement; the processor only passes on up to 12 pushes at a time.

- Blasts clear the air and leave dust that thins out over about six seconds. Collapses do the same for longer.
- Every bullet pulls a lane through the fog. People walking stir it. A Howl pushes it out, a Lampjaw draws it in.
- While aiming, the puffs gather in front of the camera and fine dust floats close to it.
- Colour and thickness follow the weather of the place.
- Settings: "Drifting fog and dust".
- Measured with software drawing, frame time was the same with and without it (2442, 2442 and 2470 ms, on, off, on). It has not been measured on a real graphics card.

It is only a picture. It never blocks sight or changes hit chances.

## 4. Test panel (start menu, Test Ground)

- **Squad**: the full loadout editor with everything unlocked for testing only. Save, load and delete named loadouts for single soldiers.
- **Enemies**: every enemy by faction with a count, and ready mixes such as Three-way war.
- **Place and rules**: all worlds, mission maps, seed, time, weather, starting rubble, a squad that cannot be hurt, enemies already alerted, and the rest.
- **Saved tests**: a whole test with squad, loadouts, enemies and rules under one name; battle reports.
- Play starts it, from the bar at the bottom or the button at the top.

"Every soldier carries every weapon and grenade" used to be always on in tests. It is now a tick box and off, so a test uses the loadout you picked.

## 5. Looks

The new enemies are the existing soldier model with other clothes, proportions and simple shapes added in code; the hound is built from simple shapes. No new Blender assets. Their portraits are flat 2D silhouettes in `client/src/ui/Portraits.js`. All of this is meant to be replaced by real art later.

## 6. Screen clean-up

- **Enemies in sight**: one row of 28 px portraits with a health line, bottom right (top centre while aiming). Eight show, the rest sit behind "+5". The line is amber when that enemy is flanked. The number is in the tooltip.
- **Log**: starts as the last three lines, without a box, and fades after 7 seconds. "Log" opens a small panel; "Mission" and "Sites" stay next to it.
- **Squad portraits and action buttons** are smaller. The red marks are now dots.
- **Type**: Barlow Semi Condensed (open licence, files and licence in `client/public/assets/fonts`). No spaced-out capitals, nothing under 12 px, sentence case everywhere. `client/src/ui/Words.js` turns shouted labels into plain ones.

## 7. Open

- How early strange enemies should appear in the campaign.
- Whether a grab may ever take a soldier for good. Nothing here does.
- Balance: numbers have been checked for errors, not for fairness.
- The rest of the 120 enemies in PLAN 33.
