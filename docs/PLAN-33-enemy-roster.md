# Enemy roster: 120 enemies and how they play

Design only, 25 December 2026. Nothing here is coded.

The roster is 120 new enemies in 12 families of ten, on top of the 17 already in the game. Each one is built around a single trick that changes how you play the turn, and most of the tricks change the map. Twelve of them (listed under Build order) would prove the idea with the least engine work.

All numbers are starting points for you to tune by hand.

## What makes an enemy fun here

**One enemy, one question.** The game already has plenty of people who shoot from cover. A new enemy earns its place by asking something new: *where can I stand, what can I trust, what must I not do?* If two enemies ask the same question, one of them is cut.

**The map is the weapon.** Walls, floors, furniture, water, fire, light and sound already work as real things in this game. The best tricks move those things around instead of adding damage.

**You always get a turn to answer.** Every trick follows the same three beats:

1. The enemy shows what it will do: a mark on the floor, a sound, a light, a change of pose.
2. The squad gets one full turn.
3. It happens exactly as shown.

**Every trick can be turned round.** A conveyor moves enemies too. A rift can be shot through from both sides. A pit eats whoever is nearest. Players remember the turn they beat an enemy with its own trick.

**Bodies matter.** Heads, arms and legs already take damage separately. Most entries have a part worth aiming at, so free aim stays useful against monsters.

### Fairness rules

- No soldier is lost without a warning the player could see. A grab or a swallow always leaves the squad one turn to undo it.
- Taking control of a soldier lasts one turn at most, and an ally next to them can end it.
- False information is always checkable. A fake contact has one clear difference from a real one.
- No more than two families, and no more than two map-changing enemies, in one fight.
- A changed map must still have a route to the objective and to the exit. If a trick would close the last route, it fails.
- In co-op, both players see the same tricks at the same time.

### What your squad's own skills are for

Each family should make an underused skill the right answer somewhere.

| Squad skill or item | Where it shines |
|---|---|
| Seismic sense | Anything under the floor: Rootmine, Dune Eel, Sinkmaw, Pit Crawler |
| Earth cover | Replacing cover that has been eaten, burned or moved |
| Water sense | Drowned Diver, Sump, Tide Clerk |
| Scout drone | Checking a Mirage, a Wrong Voice or a House That Wasn't before walking in |
| Quiet cut | Rooms with Hush Hounds, Echo Bats or the Kneeling Giant |
| Brace | Holding still against conveyors, hoses, wind and magnets |
| Rally | Breaking sleep, pleading, idols and Red Weather |
| Suppress | Stopping an enemy from finishing a two-turn trick |
| Water grenade | Candles, embers, ash, grudge mould, and as bait for Husks |
| Freeze grenade | Sump, Kiln Knight, standing water, the Tide Clerk's flood |
| Fire grenade | Vines, brambles, snow copies, rat swarms |
| Stun grenade | Its blast of wind moves gas, fog, smoke and pollen, and blows out candles |
| Smoke grenade | Anything that needs to be looked at: Lampjaw, Idol Bearer, Sun Priest |
| Breach charge | A new door when yours has been locked, swapped or welded |

## Eight ways enemies change the map

These eight mechanics cover all 120. Each one, once built, unlocks a whole group of enemies.

| Mechanic | What it means | What the engine needs |
|---|---|---|
| Existing rules | Uses only what the game does today | A new unit and AI behaviour |
| Map edit | Adds, removes or repairs walls, floors, cover and plants | A shown "this will change" stage, then the same edit path destruction uses, plus a route check |
| Links | Two places become joined, swapped or turned | Doorways that carry movement, sight and bullets to another place; whole-room swaps between rooms of equal size |
| Zones | An area with its own rule, such as heavy gravity or silence | A list of areas, each changing a few numbers, shown on the floor |
| Objects | Furniture, screens, trees or doors act as enemies or as travel points | A tag on props, and a unit that can enter and leave them |
| False information | Contacts, sounds or markers that are not real | The shared battle state holds the truth and the lie; the screen shows the lie with its tell |
| Replay | Something repeats or goes back | A short record of each unit's last two turns |
| Big body | An enemy that is terrain | More than one square per unit (the Wall Strider and Siege Weaver already do this), rooms on or inside it |

Co-op runs the same battle on every machine, so every trick must be decided by the battle itself and its shared random numbers. Only the picture and the sound may differ.

## How to read the tables

- **HP / move / threat**: hit points, squares moved per action point, and difficulty from 1 to 5. A soldier has 30 HP and moves about 3.
- **Needs** names the mechanic from the table above.
- Unless the entry says otherwise, a trick costs the enemy 2 of its 4 action points.

## 1. The Syndicate's specialists

Ordinary people with tools. They teach the player that the building can be used against them before anything strange appears. **Where:** every present-day site.

| Enemy | What it does | Warning, and your answer | HP / move / threat | Needs |
|---|---|---|---|---|
| **Locksmith**: welding mask, bag of wedges | Seals a door or stairway each turn and herds you towards the guns | Sparks at the door for one turn. Shoot through it, or breach a wall it is not watching | 30 / 3 / 1 | Map edit |
| **Floorcutter**: saw rig on a pole | Works from the storey below and drops a 3×3 piece of your floor | Dust traces the square a turn early. Step off it, or fire down through it | 30 / 2.6 / 3 | Existing rules |
| **Stagehand**: gloves and a back brace | Shoves desks, shelves and cars into new cover, or topples them onto people | It leans on the object first. Shoot the legs, or stand on the far side and push back | 38 / 2.8 / 2 | Map edit |
| **Flare Warden**: flare gun, dark goggles | Lights an area for three turns; every pod can see anyone in it | The flare arcs up a turn before it lands. Water puts it out; smoke hides you | 28 / 3 / 2 | Zones |
| **Fumigator**: tank and a long hose | Pumps gas through the vents into connected rooms. It chokes, and it burns | Vents rattle in the rooms it will reach. Break a window, use wind, or light it while they are inside | 30 / 2.8 / 3 | Zones |
| **Hose Crew**: two people, one fire hose | Sprays a line that pushes people three squares and leaves the floor wet | The hose stiffens before it fires. Brace, or freeze the wet floor they are standing on | 30 each / 2.6 / 2 | Existing rules |
| **Lineman**: insulated suit, cable reel | Cuts the lights, then lays a live cable. Wet squares touching it are electrified | A hum, and a visible cable. Shoot the reel, or lure them into the same puddle | 30 / 3 / 3 | Zones |
| **Kennel Runner**: handler with one hound | The hound follows blood and noise instead of sight, and holds on to a leg | It stops and sniffs a turn before running. Treat bleeding, or leave a noisy decoy | 28, hound 14 / 3, hound 5 / 2 | Existing rules |
| **Puppeteer**: speakers and shop dummies | Places dummies and recorded gunfire that look like contacts | Dummies never change pose. Check with the drone, or follow the speaker wire | 26 / 3.2 / 2 | False information |
| **Repo Man**: courier bag, running shoes | Grabs loot and dropped weapons and runs for the exit | It drops its gun to carry. A leg shot stops it, and everything comes back | 24 / 4.2 / 1 | Existing rules |

## 2. Rift-born turncoats

Soldiers with the same kind of powers as yours, working for the other side. They show the player what elements and space can do in human hands. **Where:** black-site prison, laboratories, airfield, compound.

| Enemy | What it does | Warning, and your answer | HP / move / threat | Needs |
|---|---|---|---|---|
| **Faultwalker**: stone-dusted fists | Raises a waist-high ridge of rock up to five squares long | A crack runs along the line first. Cross before it rises; afterwards it is your cover too | 32 / 3 / 2 | Map edit |
| **Undertow**: soaked coat, always dripping | Pulls everyone standing on wet floor four squares towards it | The water starts flowing its way. Stay dry, brace, or freeze the floor so nothing flows | 28 / 3 / 2 | Existing rules |
| **Glazier**: frosted gauntlets | Turns puddles into clear ice walls. You can see through them, and the first hit shatters them | Frost creeps up the line. Break the wall when *you* want the shot | 28 / 3 / 2 | Map edit |
| **Bellows**: brass lungs strapped to the chest | Moves smoke, gas and fire where it likes | It breathes in for a turn. Hit the brass and the cloud bursts around it | 30 / 2.8 / 3 | Existing rules |
| **Ashmaker**: burnt uniform, no shadow | Walks into any fire and out of any other fire it can see | The fire it will use turns white. Put out fires, or keep one lit and watch it | 26 / 3.2 / 3 | Links |
| **Anchor**: chains and lead plates | Makes an area heavy: no vaulting, short throws, double fall damage | Dust drops flat to the floor. Fight from outside, or drop the floor it is standing on | 45 / 2 / 3 | Zones |
| **Featherhand**: loose clothes, bare feet | Makes an area light: knockback doubles, throws go twice as far, furniture drifts | Papers lift off desks. Throw your own grenade from much further away | 26 / 3.6 / 2 | Zones |
| **Twin-Step**: one person, two bodies | Both bodies share one pool of health, but only one can act. It chooses which at the start of its turn | The active one has a sharp shadow. Cover both; a single blast that hits both counts twice | 36 shared / 3 / 3 | Replay |
| **Borrower**: mirrored face mask | Copies the last ability your squad used, and uses it next turn | The mask shows the ability's symbol. End your turn on something harmless | 30 / 3 / 3 | Existing rules |
| **Riftcaller**: scar down one arm | Opens a pair of door-sized rifts that carry people, sight and bullets | Both ends glow for a turn first. Shoot back through it, or throw a grenade in | 28 / 2.8 / 4 | Links |

## 3. Interlopers

Lone hunters from the first rifts. Each has one strange rule. Learn it and they are easy; miss it and they are lethal. The mission briefing gives a hint in the form of an emergency broadcast. **Where:** suburb, old quarter, downtown at night.

| Enemy | What it does | Warning, and your answer | HP / move / threat | Needs |
|---|---|---|---|---|
| **Porch Caller**: tall, hat in hand | Steps through any closed door and comes out of any other closed door nearby | Three knocks at the door it will use. Leave doors open or destroy them, and it has nowhere to go | 34 / 3 / 3 | Links |
| **Supplicant**: crawling, hands together | Pleads. Soldiers within four squares walk to it if they fail a will check, and it feeds | The voice carries far beyond its reach. Stay back; one shot between the eyes ends it | 12 / 2 / 2 | Zones |
| **Lampjaw**: a warm light on a long stalk | Anyone ending a turn in sight of the light is drawn two squares towards the mouth | The light brightens before the pull. Block the view with smoke, or shoot the light | 38 / 2.4 / 3 | Zones |
| **Corner Thief**: thin, always at the edge | Moves only through darkness and drags away anyone standing alone in it | Bulbs dim along its path. Keep in pairs, light the room, shoot when it crosses a doorway | 24 / 4.5 / 3 | Zones |
| **Glasseater**: a shape inside a reflection | Lives in windows and screens and attacks from any pane it can jump to | Its reflection shows in the next pane. Break the glass and it runs out of places | 22 / jumps 8 / 3 | Objects |
| **Hungerling**: round, polite, enormous mouth | Eats items. It goes for food and medkits first, then for whatever is in your pack | It smells the air and turns to its next meal. Throw it something you can spare | 40 / 3 / 1 | Existing rules |
| **Rulemaker**: ringmaster's coat, chalk | Names one action each round, such as "nobody reloads". Whoever does it gets hurt | The rule is written on the floor. Obey for two rounds and it bows and leaves | 60 / 2 / 3 | Zones |
| **Crownfish**: floating, trailing threads | Settles on a head and steers that soldier for one turn. Helmets block the first try | It hangs above its target for a turn. Shoot it off, or have a friend pull it free for 1 action point | 6 each, in threes / 4 / 3 | Existing rules |
| **Hush Hounds**: a pack of three, no eyes | They move only when someone makes a noise, and run to where it came from | They freeze mid-step in silence. Use quiet weapons, or throw a noise behind them | 16 each / 6 / 2 | Existing rules |
| **Keepsake**: a small toy among the loot | Once picked up, it grows by one pack square each turn and crushes what is next to it | It is the only loot with no weight. Drop it, or leave it in an enemy's pocket | 1 / 0 / 1 | Objects |

## 4. The Hollow

Empty malls, offices and hotels that go on too long. The place itself is confused, and the staff take their jobs seriously. **Where:** The Hollow, Exchange Undercity, clinic after hours.

| Enemy | What it does | Warning, and your answer | HP / move / threat | Needs |
|---|---|---|---|---|
| **Floor Manager**: name badge, blank face | Swaps two rooms of the same size, with everyone in them | An announcement names both rooms a turn ahead. Be in the one you want to travel in | 34 / 3 / 4 | Links |
| **Stock Boy**: apron, too many elbows | Hides among shelves as a shelf. Moves only while nobody is looking at it | One shelf has the wrong goods. Keep a soldier watching, and it cannot move | 28 / 4 / 2 | Objects |
| **Night Housekeeper**: trolley and folded sheets | Resets the room it enters: rubble, bodies and loot are gone, and broken walls are whole | It knocks one turn before. Leave, or let it rebuild cover you want back | 44 / 2.6 / 3 | Map edit |
| **Concierge**: perfect suit, brass bell | "Checks in" one soldier, who cannot leave that room | A key appears on the door. Another soldier can walk in and check them out, or shoot the bell | 30 / 3 / 2 | Zones |
| **Soft Seat**: an inviting beanbag | Looks like low cover. Swallows anyone who ends a turn on it | It is the only seat with no dust. Cut them out with a knife next turn, or burn it empty | 26 / 0 / 2 | Objects |
| **Pit Crawler**: a crab under loose things | Travels hidden under ball pits, laundry, rubble and paper | The surface bulges as it moves. Seismic sense finds it; fire clears the hiding place | 32 / 3.4 / 2 | Existing rules |
| **Wrong Exit**: a glowing sign over a door | A false way out. Step through and you are back in a room you left earlier | The letters are mirrored. Shoot the sign, or use it on purpose to go back quickly | 10 / 0 / 2 | False information |
| **Long Corridor**: a hallway that breathes | While it lives, every square of the corridor counts double for walking and for aim | The far end slides away. Go through a wall instead, or cut the carpet that is its spine | 40 / 0 / 3 | Zones |
| **Muzak**: a drifting ceiling speaker | Soldiers who hear it lose 1 action point. Two turns in a row and they sleep | The tune can be heard before it works. A loud shot nearby wakes everyone | 14 / 3 / 2 | Zones |
| **Window Family**: four shop mannequins | Only one is alive each turn, and the life passes between them | The live one's head is turned towards you. A wrong hit shatters loudly and wakes the next pod | 20 each / 3.2 / 3 | Objects |

## 5. The Overgrowth

Plants that learned from people. They are slow and patient, and they win if ignored. Fire helps, until it reaches you. **Where:** suburb, waterfront, canal, mountain village.

| Enemy | What it does | Warning, and your answer | HP / move / threat | Needs |
|---|---|---|---|---|
| **Vine Host**: a person's outline in leaves | Spreads vines two squares a turn. Vines heal plants and feel footsteps | New shoots mark the next squares. Burn a gap early, or walk where there are none | 30 / 2.4 / 2 | Map edit |
| **Barkback**: a face in the grain | Steps into any tree or large wooden furniture and out of another within ten squares | Bark creaks where it will appear. Stay three squares from wood, or chop up the exits | 34 / 3 / 3 | Objects |
| **Seedcaster**: a pod-backed gardener | Fires seeds that become a tree next turn, breaking the floor and lifting whoever is there | A sprout shows for a turn. Move, or ride it up to a rooftop | 28 / 2.8 / 3 | Map edit |
| **Rootmine**: buried, barely a bump | Holds the legs of whoever steps next to it and drags in others | Cracked soil or tiles. Seismic sense shows it; a knife frees a friend | 18 / 0 / 2 | Existing rules |
| **Thornweaver**: hooked fingers, green thread | Closes doorways and gaps with bramble that cuts anyone who pushes through | It threads the gap for a turn. Burn it, or leave it to guard your back | 26 / 3 / 2 | Map edit |
| **Pollen Drifter**: a cloud with a heart | Marks everyone who passes through. Marked soldiers leave a glowing trail for two turns | The cloud drifts in a shown direction. Water washes it off, and one spark burns the lot | 12 / 2.6 / 1 | Zones |
| **Trimmer**: shears for hands | Ignores you until a plant is damaged. Then it takes two turns in a row against whoever did it | It tends a new hedge every turn. Trick a Syndicate grenadier into hitting its garden | 48 / 4 / 3 | Existing rules |
| **Sinkmaw**: a throat under the ground | Opens a 3×3 pit and pulls in things from two squares around | Litter slides towards the middle. Give it a grenade, or an enemy | 55 / 0 / 4 | Map edit |
| **Graft Surgeon**: patient, many-armed | Takes the weapon arms of the fallen. Every arm added is one more shot each turn | It kneels by a body for a turn. Move or burn the bodies; aim at the newest arm | 36 / 2.6 / 4 | Existing rules |
| **Mossback**: a walking hill, half asleep | Not hostile. Walks a slow route and is solid cover. Hurt it, and it charges through walls | It hums while calm. Walk beside it across open ground | 120 / 1.4 / 2 | Big body |

## 6. The Works

A factory that has forgotten what it makes. Its workers are parts, and they fight as a production line: break one step and the rest stall. **Where:** freight yard, construction site, laboratories.

| Enemy | What it does | Warning, and your answer | HP / move / threat | Needs |
|---|---|---|---|---|
| **Taskmaster**: a brain in a brass clock | Gives one nearby worker an extra turn | A line of light runs to that worker. Kill either one before the clock strikes | 20 / 2.4 / 3 | Existing rules |
| **Riveter**: gun arm, plate on its back | Pins soldiers to walls by the clothes, and bolts plates over holes | Red dots mark where the rivets land. Pulling free costs 1 action point; leg shots stop its aim | 34 / 2.6 / 2 | Map edit |
| **Conveyor Priest**: rollers for feet | Turns a line of floor into a belt that moves everything three squares each turn | Arrows appear on the floor. Ride it, or push them onto it | 30 / 3 / 3 | Zones |
| **Press Operator**: levers on a chest rig | Drops ceiling presses on two marked 2×2 areas | Shadows show the areas a turn early. Leave, and leave something heavy for it to jam on | 28 / 2.6 / 3 | Map edit |
| **Scraplings**: shin-high, always chewing | Eat metal cover and dropped guns. Five full ones join into a Scrap Hulk with 60 HP | They glow when full. Kill the full ones first, or feed them something explosive | 5 each / 4 / 2 | Map edit |
| **Vein Splicer**: red cables, wet noises | Joins up to three allies by cable. Damage to one is shared equally | The cables can be seen and shot. Or pull one of them away until its cable snaps | 26 / 3 / 3 | Existing rules |
| **Boiler Saint**: a furnace in a robe | Every hit raises its pressure. At five it blows up a radius of four | The dial on its chest counts up. Shoot the valve to vent it, or push it back to its friends first | 50 / 2 / 3 | Existing rules |
| **Night Mason**: trowel, wheelbarrow | Rebuilds a broken wall each turn, with anyone standing in the gap trapped inside | Wet mortar appears first. Kill it before breaching, or let it seal a pod in | 30 / 2.6 / 2 | Map edit |
| **Magnet Hauler**: a crane with legs | Pulls metal: grenades in flight, dropped guns, soldiers in heavy armour | Loose screws lift off the floor. Send the lightest soldier, or throw a grenade it will catch | 55 / 2 / 3 | Zones |
| **Inspector**: monocle, rubber stamp | Stamps the most wounded soldier. Every worker then attacks only that person | The stamp shows on the soldier. Put them behind the best cover and shoot everyone else | 22 / 3 / 2 | Existing rules |

## 7. Dry places and burnt sky

Heat, thirst and shifting ground. These punish standing still and reward carrying water. **Where:** Burnt Sky, border post, highway, compound.

| Enemy | What it does | Warning, and your answer | HP / move / threat | Needs |
|---|---|---|---|---|
| **Husk**: paper skin, open mouth | Runs to the nearest water, wet floor or open wound and drinks it. A drink heals it 10 | It turns its head to the water first. Throw a water grenade somewhere useful | 18 / 4.4 / 1 | Existing rules |
| **Dust Walker**: a figure in the storm's middle | Moves a sandstorm three squares a turn. Nobody inside sees further than four | The storm's next place is outlined. Use it to cross, or fight at its edge | 32 / 3 / 3 | Zones |
| **Sandglass**: a cracked hourglass torso | Fills the room with sand, one step higher each turn, until low cover is gone and windows are doors | Sand pours from the vents. Break an outer wall to drain it | 36 / 1.6 / 3 | Map edit |
| **Salt Widow**: white veil, slow hands | Soldiers who have not moved for two turns begin to turn to salt and cannot act | Crystals show on their boots after one turn. Take one step; water cures it | 28 / 2.6 / 3 | Zones |
| **Mirage**: heat with a face | Makes two copies of itself and one copy of a nearby enemy | Copies leave no footprints and cast no shadow. Shots pass through them | 22 / 3.6 / 2 | False information |
| **Cinder Jackals**: a pack of three | Leave burning trails, and run in circles to close a ring of fire | You can see the ring forming. Break it with water, or leave early | 14 each / 5.5 / 2 | Existing rules |
| **Kiln Knight**: glowing plate armour | Hits heat its armour. When red-hot it sets fire to what it touches, and bullets do half damage | The glow climbs from dull to white. Cold cracks it, and the next hit does double | 60 / 2.2 / 3 | Existing rules |
| **Ash Choir**: four grey singers | The fallen reform from their ash next turn while one is still singing | The ash pile swirls. Wet the ash, scatter it with wind, or drop all four in one turn | 14 each / 3 / 3 | Replay |
| **Sun Priest**: a lens on a tall staff | Sweeps a burning beam through skylights, windows and holes in the roof | A pale line shows the next sweep. Stand under solid roof, use smoke, or shoot the lens | 26 / 2.6 / 4 | Zones |
| **Dune Eel**: a ripple with teeth | Tunnels under the ground floor and leaves it hollow. Hollow squares collapse under a blast | Tiles sag along its path. Lead heavy enemies over it, then use a grenade | 42 / 3.6 / 3 | Map edit |

## 8. Winter, storm and flood

Weather with intentions. They work on the whole site at once, so the fight has a clock. **Where:** waterfront, canal, airfield, mountain village, rooftops.

| Enemy | What it does | Warning, and your answer | HP / move / threat | Needs |
|---|---|---|---|---|
| **Rain Herald**: tall, seen on the horizon | Brings rain over the site: fires die, everything is wet, sight is shorter | Clouds gather for two turns. Bring cold and electricity yourself, or fight indoors | 40 / 2 / 3 | Zones |
| **Long Night Caroller**: frost on the lips | Every verse spreads ice one square further in from doors and windows | The song tells you when. Light a fire and hold the middle of the room | 28 / 2.6 / 2 | Map edit |
| **Icicle Widow**: hangs from the ceiling | Drops icicles on the squares below it and pins the feet of those it hits | Drips mark the squares. Shoot the ceiling, and she falls too | 26 / 3.4 / 2 | Existing rules |
| **Stormhook**: copper spines | Lightning strikes the highest person on the site each round, friend or foe | A crackle marks them a turn early. Come down, or push an enemy up a floor | 34 / 2.8 / 3 | Zones |
| **Fog Shepherd**: crook and a small bell | Moves three banks of fog. Contacts inside turn into last-known positions | The bell rings from its true place. Wind clears it; sound still gives them away | 28 / 3 / 3 | Zones |
| **Drowned Diver**: old brass suit | Swims through any connected water and pulls people in from the edge | Bubbles follow it. Stay two squares from water, or freeze it in | 40 / 4 in water / 3 | Existing rules |
| **Tide Clerk**: ledger and rubber boots | Raises the water half a metre every second turn. Lower floors flood | A line on the wall shows the next level. Shut the valve, or fight on the stairs | 24 / 2.6 / 3 | Map edit |
| **Snow Doubles**: made by a buried child | Copies anyone who has walked in snow. A copy has a tenth of their health and all of their aim | Your own footprints fill in first. Fire melts them; stay on paths | 3 each / 3 / 2 | Replay |
| **Kite**: a storm ray, wide as a van | Lifts a soldier and drops them up to eight squares away, usually on a roof | Its shadow covers the target for a turn. Shoot it to be dropped early, or enjoy the ride | 34 / 6 / 3 | Existing rules |
| **Red Weather**: a low angry cloud | Grows one square for every shot fired under it, and raises stress | It pulses with each shot. Hold fire for a round and it shrinks to nothing | 1 per square / 2 / 3 | Zones |

## 9. The undercity

Everything under the street has a route you do not know about. These attack from below and behind. **Where:** metro, sewers, Exchange Undercity, prison basement.

| Enemy | What it does | Warning, and your answer | HP / move / threat | Needs |
|---|---|---|---|---|
| **Manhole Men**: lamps and hooks | Two hunters who drop into one manhole and climb out of another | The lid turns before it opens. Stand on it, park something on it, or drop a grenade in | 26 each / 3.4 / 2 | Links |
| **Signalman**: red lantern, no eyes | Calls a train through the tunnel. Everything on the track is hit for 40 | Wind, light and rumble for a turn. Clear the track and hold them on it | 24 / 2.8 / 4 | Zones |
| **Ticket Inspector**: long coat, hole punch | Draws a line. Crossing it costs 1 extra action point, or a heavy hit if you have none left | The line is painted and numbered. Cross early in the turn; enemies pay as well | 30 / 3 / 2 | Zones |
| **Rat King**: many bodies, one crown | A swarm that takes little from bullets, and splits in two when blasted | The crown shows which half leads. Fire works; killing the crown scatters the rest | 48 / 3.6 / 3 | Existing rules |
| **Pipe Organist**: plays the building | Bursts pipes by note: low is water, middle is steam, high is gas | The pipe shakes and you hear the note. Two of the three can be used by you | 26 / 2.4 / 3 | Existing rules |
| **Ossuary**: a tidy wall of bones | Taking loot from the room wakes one skeleton per item, and the doors lock | Each item has a small lamp beside it. Put one back and one lies down | 12 each / 3 / 2 | Objects |
| **Wrong-Stop Driver**: cap and white gloves | Swaps two people of its choice, one from each side | Both hear a door chime. Turn it round: make sure your swapped soldier is the shotgun | 28 / 3 / 3 | Links |
| **Lantern Eel**: slow blue pulses | Electrifies all connected water every second turn | The pulse quickens. Drain, freeze or step out; let the Tide Clerk's workers stay in | 34 / 4 in water / 3 | Zones |
| **Echo Bat**: blind, huge ears | Every gunshot tells it exactly where everyone near the shooter is | Its ears turn to the sound. Fire from a place you will not be next turn | 16 / 5 / 2 | Existing rules |
| **Sump**: black, slow, thick | Swallows bullets without harm, and grows with water | It is shiny when full. Freeze it, then hit it once and it shatters | 80 / 1.8 / 3 | Existing rules |

## 10. The signal

Things that arrived as a broadcast. They attack what you know and not what you are. **Where:** laboratories, rooftop, airfield, prison control room.

| Enemy | What it does | Warning, and your answer | HP / move / threat | Needs |
|---|---|---|---|---|
| **Wrong Voice**: a radio with a heartbeat | Adds false contacts and calls out in a squad member's voice | False contacts make no footstep rings. Ignore them, and the radio moves closer | 14 / 3 / 2 | False information |
| **Channel Hopper**: a television for a head | Sees through every screen and camera on the floor | The screens show your squad. Cut the power or break the screens one by one | 28 / 3 / 3 | Objects |
| **Delay**: a smear of yesterday | An echo of one soldier repeats their last turn, moves and shots included, one turn later | A pale outline shows the path. Plan this turn so the echo shoots an enemy next turn | 24 / 2.8 / 4 | Replay |
| **Lost Frame**: flickers, skips, repeats | When hurt, jumps back to where it stood two turns ago with the health it had | A ghost stands at that spot. Leave a charge there first | 30 / 3.4 / 4 | Replay |
| **Custodian**: a calm voice in the walls | Takes over doors, lights, turrets and your drone, one per turn | The device blinks before it changes sides. Find its cabinet, or unplug the drone | 40 / 0 / 3 | Objects |
| **Billboard**: a bright floating panel | A wall to you and a window to them. Their shots go through | From behind it is clear. Flank it, or knock it down and use the gap | 20 / 2.6 / 2 | Zones |
| **Three Orbs**: silent, perfectly round | When all three can see one soldier, that place is struck next turn | Thin lines join them to the target. Break one line, or lead the strike onto a pod | 12 each / 4 / 3 | Existing rules |
| **Census Taker**: clipboard, soft shoes | Writes down each soldier it sees. When all four are listed, a fresh pod arrives | A tick appears over the soldier. Keep one hidden, or shoot the clipboard | 24 / 3.6 / 2 | Existing rules |
| **Quiet Hour**: a hole in the sound | Nothing inside can be heard. Rallies and overwatch calls fail, and gunfire wakes nobody | The sound cuts out at its edge. Fight a loud fight in there on purpose | 30 / 2 / 2 | Zones |
| **Static Moths**: a swarm around light | Settle on the brightest thing and blind scopes and drones nearby | They lean towards their next light. Throw a flare, or let a muzzle flash draw them off | 10 / 4.6 / 1 | Zones |

## 11. Crystal and the faithful

People and things that made a bargain with what came through. Their strength is in objects and promises. **Where:** the consumed region, old quarter, compound chapel.

| Enemy | What it does | Warning, and your answer | HP / move / threat | Needs |
|---|---|---|---|---|
| **Pilgrims**: unarmed, humming | Walk to the rift. If three arrive, something large comes out | Their number is shown at the rift. Block, delay or stun them; you do not have to shoot | 15 each / 2 / 3 | Existing rules |
| **Shardbearer**: crystal through the shoulders | Leaves a two-metre crystal where it dies. The crystal is solid cover | It glows as its health drops. Choose where you kill it | 30 / 3 / 1 | Map edit |
| **Prism Sister**: a clear blade for a face | A shot that passes through a crystal leaves it as three weaker ones | Pale lines show the three paths. Shoot from your side and hit three of them | 26 / 3 / 3 | Existing rules |
| **Wreath Captain**: a ring of thorns on the back | Allies who fall near it stand up once with half their health | Thorns grow on the body for a turn. Hit the ring from behind first | 40 / 3 / 4 | Existing rules |
| **Vow Keeper**: a red cord and a knife | Ties two soldiers. If they end more than five squares apart, both take 10 | The cord shows its length. Move as a pair, or cut it for 1 action point | 26 / 3 / 2 | Zones |
| **Contract Clerk**: straw hands, good pen | Offers a real deal: +2 action points now, –1 for each of the next three turns | The full terms are on the page. Accept, refuse, or shoot it and owe nothing | 20 / 2.6 / 2 | Existing rules |
| **Grudge Bloom**: red mould | Grows from squares where someone was wounded, faster with every wound | The stain spreads before it rises. Wash the blood away, or fight on clean floor | 8 per square / 0 / 2 | Map edit |
| **Idol Bearer**: a covered shape on poles | Anyone facing the idol can aim at nothing else | The cloth lifts a turn early. Turn away and use overwatch, or cover it in smoke | 38 / 2 / 3 | Zones |
| **Choirmaster**: baton and four singers | The note grows each turn: glass breaks, then walls crack, then the floor goes | The next stage is shown by dust. Remove singers; each one lost sets it back a stage | 28, singers 12 / 2.6 / 4 | Map edit |
| **Candle Saint**: wax robes, closed eyes | Cannot be hurt while any of its four candles burn | Four small lights in the room. Water or wind takes all four in one throw | 50 / 2.4 / 3 | Objects |

## 12. Titans and living places

One per mission. The fight is with the place. Each is really a mission with a health bar. **Where:** each has its own site or takes over part of one.

| Enemy | What it does | Warning, and your answer | HP / move / threat | Needs |
|---|---|---|---|---|
| **The House That Wasn't**: a perfect family home | A false building. It is larger inside, its exits close, and each room does harm in its own way | Its windows do not match its floors. Find the kitchen, which is its heart, or cut out through a wall | 150 heart / 0 / 5 | Big body |
| **Walking Keep**: a fort on iron legs | Strides across the site, crushing buildings. It has crew, rooms and guns | It stops to aim. Climb a leg, fight through the rooms, and shut down the engine | 4 legs of 60 / 1.5 / 5 | Big body |
| **Perimeter Warden**: an ancient gatekeeper | Destroys anything that crosses its boundary, and never harms anyone inside | The boundary glows. Get in once, then make your enemies cross it | 200 / 1.2 / 4 | Zones |
| **Line Nine**: a train that breathes | Circles the tunnels. Its carriages are rooms, and its doors bite | The timetable shows where it will be. Board it, and work forward to the driver's cab | 6 carriages of 40 / 8 / 5 | Big body |
| **The Old Lawn**: grass, and many mouths | Opens mouths under parks and gardens and moves them each turn | The grass lies down where one will open. Lead enemies across, then find the tongue | 160 / 0 / 4 | Map edit |
| **Sky Grazer**: a jelly as wide as a street | Drops feelers on anyone outdoors, and pulls off roofs to reach those inside | Its shadow shows the next squares. Stay under cover, and shoot feelers to bring it lower | 180 / 1.4 / 4 | Big body |
| **Assembly Zero**: the factory's first machine | Builds one enemy each turn from the wreckage around it | It shows what it is making. Starve it: burn or move the wreckage | 140 / 0 / 5 | Map edit |
| **The Redrafter**: a compass as tall as a crane | Turns one quarter of the map by 90 degrees every second turn | Blueprint lines show which quarter. Use the turn to bring your exit to you | 110 / 0 / 5 | Links |
| **The Kneeling Giant**: asleep across the site | A quiet mission. Noise fills its waking bar, and if it stands the site comes down | Its breathing changes at each quarter. Silent weapons, and get everyone out | Not killable / 0 / 4 | Big body |
| **The Winter Judge**: red coat, two sacks | Watches how each soldier behaves. The least noisy one gets a gift, the noisiest gets coal, which burns | The two names are read out each round. Decide who will be the naughty one | 170 / 2.6 / 5 | Existing rules |

## Mixing them into missions

The most memorable fights come from two tricks that affect each other. Start with these.

| Mix | What happens | The clever answer |
|---|---|---|
| Hose Crew + Lineman | Wet corridors, live cable | Freeze the floor; it no longer conducts |
| Locksmith + Fumigator | Sealed rooms filling with gas | Breach outwards, then light it behind you |
| Hush Hounds + Muzak | Noise wakes the hounds, silence sends you to sleep | Make the noise somewhere else |
| Salt Widow + Hush Hounds | One punishes standing still, one punishes moving loudly | Walk slowly, one step a turn |
| Delay + Prism Sister | Your echo's shot splits three ways | Aim this turn for next turn's targets |
| Floor Manager + Press Operator | The marked room is swapped just before the press falls | Listen to the announcement, and send them the press |
| Tide Clerk + Lantern Eel | Rising water that shocks | Climb, and leave the pod below |
| Trimmer + Demolisher | A garden, and a man with a grenade launcher | Stand near the roses |
| Pilgrims + Conveyor Priest | A belt running to the rift | Turn the priest's belt into the way back |
| Perimeter Warden + any Syndicate pod | Guns outside, safety inside | Hold the inside and let them come |

**Across a campaign.** Start with the Syndicate's specialists on normal sites. Bring in one interloper at a time from the third mission, with its broadcast in the briefing. The Hollow, Overgrowth, Works, Dry places and Undercity each take a run of missions on their own sites. The Signal and Crystal families arrive late, because they work by breaking habits the player has already formed. A titan closes each run.

**In one mission.** One lead trick, one supporting trick, and ordinary gunmen for the rest. The lead enemy should be seen before it matters.

**In player-versus-player.** Leave out anything that takes control of soldiers or gives false information, unless a player is the one commanding it.

## Build order

Three steps, each playable on its own.

1. **Existing rules first.** Floorcutter, Hush Hounds, Husk and Hose Crew. They need new units and AI but no new mechanics, and they show whether "one enemy, one question" holds up in play.
2. **Zones, then map edits.** Lampjaw, Conveyor Priest, Night Mason and Seedcaster. Zones carry the most enemies in the roster, so they repay the work fastest.
3. **Links, objects and replay.** Riftcaller, Porch Caller, Delay and Glasseater. These are the ones people will show their friends, and also the riskiest for sight lines, AI and co-op.

False information and big bodies come after that. The first titan I would build is the Perimeter Warden: it has a simple rule, needs only a zone, and makes a whole mission.

**Before each one goes in**, play it and check four things: could a new player explain the trick after one fight, did the warning show clearly from every camera angle, did the squad have at least two answers, and did anyone turn the trick round?

## Decisions for you

- **How strange, how early?** I assumed interlopers from the third mission. They could be there from the first.
- **Can a soldier be permanently lost to a grab?** I assumed never without one turn to save them.
- **Non-hostile creatures.** Mossback, Trimmer, Contract Clerk and Pilgrims can be left alone. Do you want missions that reward it?

## Where the ideas come from

The main inspiration is the YouTube channel [The Archive In Between](https://www.youtube.com/@thearchiveinbetween). I went through the titles of all 386 videos and Shorts listed on the channel, and one briefing's transcript. YouTube blocks playback without signing in, so I did not watch the videos. The story detail comes from the [unofficial fan wiki](https://theunofficialarchiveinbetweenwiki.miraheze.org/wiki/Main_Page), where I read about 125 of its pages on creatures, places and events.

Names, looks and rules here are original. I took themes and situations from the channel, not its characters, so the game can be released without borrowing someone else's creations.

| Family | Themes that inspired it |
|---|---|
| Interlopers | The emergency alerts, where each creature has its own survival rule ([example](https://theunofficialarchiveinbetweenwiki.miraheze.org/wiki/Snatcher_Class_Interloper)) |
| The Hollow | The endless mall, hotel, playground and pillow fort ([example](https://theunofficialarchiveinbetweenwiki.miraheze.org/wiki/The_Plushways)) |
| The Overgrowth | The kudzu town, the hedge maze and what lives in old trees ([example](https://theunofficialarchiveinbetweenwiki.miraheze.org/wiki/The_Topiary_Grounds)) |
| The Works | The factory, its clockwork workers and the machine with veins ([example](https://theunofficialarchiveinbetweenwiki.miraheze.org/wiki/Gearminds)) |
| Dry places and burnt sky | The thirsty wasteland ([example](https://theunofficialarchiveinbetweenwiki.miraheze.org/wiki/Dry_Places)) |
| Winter, storm and flood | The endless winter, the fog, the walkers in the rain and the angry storms ([example](https://theunofficialarchiveinbetweenwiki.miraheze.org/wiki/The_Fog)) |
| The undercity | The catacombs between worlds ([example](https://theunofficialarchiveinbetweenwiki.miraheze.org/wiki/Underways)) |
| The signal | The signal from space, and creatures that live in screens ([example](https://theunofficialarchiveinbetweenwiki.miraheze.org/wiki/The_Signal)) |
| Crystal and the faithful | Bargains, wreath-wearing followers and mould that feeds on bad memories ([example](https://theunofficialarchiveinbetweenwiki.miraheze.org/wiki/Wreathed_Ones)) |
| Titans and living places | False houses, walking fortresses, guardians that never stopped guarding ([example](https://theunofficialarchiveinbetweenwiki.miraheze.org/wiki/False_Houses)) |
| Syndicate and turncoats | The game's own factions and elements |
