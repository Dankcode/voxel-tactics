# Building system: maps without voxels

The rebuilt maps are plain files of buildings, roads and ground. Nothing in them is a block of a grid. Units still stand
on one-metre squares, as in XCOM 2 and Phoenix Point; the floor under a square can be at any height, and a wall can run
anywhere between squares, straight or curved.

(Runtime code in this repo carries no comments, so the reasons are written down here.)

## Make or change a map

- **Builder:** `npm run dev`, then `http://localhost:2567/builder.html?map=exchange-corner`. Drag buildings, windows, doors,
  stairs, raised ground and props in. **Generate** fills a map from a theme. **Play this map** starts a battle on it.
- **Agents:** `.mcp.json` registers `map-builder` (`npm run maps:mcp`). Tools: `list_maps`, `read_map`, `floor_plan`,
  `catalogue`, `edit_map`, `undo`, `new_map`, `generate_map`, `generate_world`, `review_map`, `where_to_change`. An open
  builder page updates when an agent changes the file. `catalogue` also lists worlds, alterations, weather, strikes, liquids,
  enemy groups, textures with their colour layers, and foliage.
- **Files:** `maps/<id>.map.js`. The builder and the MCP server run the same commands (`shared/build/Edit.js`).
- **In the menu:** one list holds every map: the real places and the 68 worlds. Direct links:
  `/?play=world-neon-monsoon&fixture=1&seed=2`, `/?play=operation&plot=downtown&seed=1`.
- The builder page is parked for now: it works, but Skirmish is where maps are tested.

## What is where

| To change | File |
|---|---|
| Kinds of window, door, prop, surface, wall; skins and textures | `shared/build/Catalogue.js` |
| How blocks become walls, floors, roofs, stairs, terraces | `shared/build/Compile.js` |
| Cover, movement, line of fire, collapse on real shapes | `shared/build/BuildWorld.js` |
| What holds floors and roofs up, and when they fall | `shared/build/Structure.js` |
| Buildings that start damaged | `shared/build/Ruin.js` (what goes), `shared/build/Wreckage.js` (where) |
| Weather, liquids, strikes: numbers and texts | `shared/content/hazards.js` |
| What weather, strikes and liquids do to the place (tint, stains, damage) | `shared/content/toll.js` |
| Weather, liquids, strikes: rules | `shared/battle/Hazards.js` |
| Worlds | `shared/build/Worlds.js`, `WorldLayouts.js`, `Climate.js`, `Alterations.js` |
| Enemy groups | `shared/content/garrisons.js` |
| Generated maps: themes, lots, terraces, cover | `shared/build/MapMaker.js` |
| Checks: rooms, stairs, ladders that cannot be used | `shared/build/Mission.js` (`reviewMap`) |
| Drawing one kind of part | `client/src/build/PartMesh.js` (one `draw_` function each) |
| Move squares and their height colours | `client/src/build/SquareZone.js` |
| What height does to sight and aim | `shared/battle/Elevation.js`, values in `shared/content/balance.js` |

## The sixteen Skirmish sites

Each site is a recipe in `shared/build/SiteRecipes.js`: roads, plots, buildings from the kit, ordered props, one or two
story scenes, a start and an objective. `shared/build/Sites.js` holds the tools the recipes use, `shared/build/BuildingKit.js`
the buildings. Every seed changes the order of the plots, the building variants, the scenes, the colours and the light.
`makeSite(plot, seed)` returns a plain map file. `legacy: true` in a descriptor gives the old block map.

| To change | Where |
|---|---|
| One site | its entry in `RECIPES` (`SiteRecipes.js`) |
| One building everywhere | its function in `BuildingKit.js` (`home`, `residence`, `facility`, `crescent`, `podlab`, `tower`, `cellblock` ...) |
| Road and pavement width | `ROAD` and `WALK` in `Sites.js` |
| Story scenes in a street | `story()` in `Sites.js` |
| Which sites are in the menu | `SKIRMISH_IDS` in `shared/mapgen/PlotCatalogue.js` |

Design rules the recipes follow:

- **Size:** about 48 x 36 m (the old ones were 56 x 48). Two to five buildings a map; only the main one has three floors.
- **Rooms:** few and open. A floor is one hall, or a hall and a second space behind a wall with wide open archways or glass, so
  a squad can look through instead of opening every door. A test allows two walled rooms on a floor, three in a school or ward. No corridors with rooms along them.
- **Spacing:** buildings stand at least 6 m apart (test). `yards()` puts one small scene in each gap: a camp, a crash, road works,
  a market corner, a lorry being unloaded. Upper floors look down through an opening.
- **Roads:** 5.6 m, two lanes, pavement 2 m.
- **Shapes:** square by default: homes, motels, shops, offices, garages, depots. Rounds belong to themes: laboratories, the
  Syndicate rooftop, metro, sewers, tanks, lookout towers, and in the Old Quarter one crescent and one turret. A test holds this.
  Second floors open on roof terraces; neighbouring roofs of equal height get a bridge (`bridges()`).
- **Props:** in pairs, rows or a scene that explains itself: planters beside an entrance, cars along the kerb, containers in
  lanes, a roadblock, a crash, a collapse. `pair()` drops the whole pair if one of them does not fit. `tidy()` removes any prop
  that blocks a door, stair or ladder, overlaps another, or stands in a wall.
- **Below ground:** a building with a negative `h` digs its own pit. `roof: { flush: n }` makes the roofs of the lowest n levels
  part of the street above (no parapet); `under` is what lies under a cut-out floor (`water`, `gravel`); a `hatch` with
  `rail: false` is a torn hole. `gaps` leave openings in parapets and railings for bridges and outside stairs.
- **Kept room:** the pharmacy from `KeptBuildings.js` stands on every seed of Suburb (`b2`): it is the room with finished
  Gaussian splat art. The kept office and clinic are no longer on a map; room sets replaced them.

- Streets are flat. Raised ground is a flat, railed platform on whole squares, reached by steps. Rounded hills only outside
  the playable area (`outside: 'hills'`).
- `dimension: 'rift'` or `'ember'` redraws any site; walls and strength stay the same.
- Every square in the move area shows its cover: a solid bar on a side is full cover, a broken bar is half. Hovering names
  the square (K14) and lists its cover, height, sight range, high ground and who sees it (`shared/battle/SquareInfo.js`).

## Worlds

68 worlds on 7 shelves, each after a real place, each a line `W(...)` in `shared/build/Worlds.js`: layout, sky, ground, walls,
furniture colours, trees, one landmark and a few smaller ones. `makeWorld(id, seed, changes?)` returns a plain map file.

What the seed draws for one visit:

| Part | From | Notes |
|---|---|---|
| Layout variant, buildings, rooms, yards | `WorldLayouts.js` (28 layouts) | up to six tries; keeps the first map without errors |
| Weather, strikes, liquid, ponds, enemies | `Climate.js` (`CLIMATES`, `FOES`) | `climateFor(world, seed)` |
| None to two changes | `Alterations.js` (18: shelled, flooded, snowed in, blackout, market day ...) | `changesFor(world, seed)` |
| Damaged buildings | `ruin: n` on the world, and some changes | `Wreckage.js` |

- **New world:** one `W(...)` line, one line in `CLIMATES` and one in `Forms.js` for its size and surroundings (see PLAN-42). The tests then check paths, distances, colours, landmark and variety.
- **New landmark:** a function in `client/src/build/Wonders.js` and its size in `Catalogue.js` (`w_name`). Colours come with the prop:
  `art: ['brushed:#6f8f80', 'wood:oak', '!laminate:#ffd0a0']`; a leading `!` makes that part glow.
- **Free colours:** anywhere a look is written, `texture:#main/#second/#third` recolours the texture layer by layer; second and third may be left out.
- **Landmarks come first:** if something is in the way the landmark moves up to 10 m or shrinks, and crates give way to it.
- **Next world:** after a fight, the report offers another world with the same squad.

## Collapse, falling, rubble

- Floors and roofs are pieces of about 1.6 m. A piece is held by a wall or post under its edge, or by its neighbours: it may be
  at most 1.5 m further from a standing wall than when the map began (plus a fifth of that first distance). In a building that
  started damaged the limit is 1.1 m. Partition walls hold too; glass, doors, railings and stairs do not.
- So a gap of two sections in a wall holds, from three or four a piece above comes down, and a whole wall takes the part of the
  floor near it. Walls and furniture on a fallen piece come down with it, then the floor above, and so on.
- **People:** whoever stood on the piece falls: 5 damage per metre after the first. Whoever stood under it takes 5, more if several
  pieces land, and is staggered. Two people never share a square: the second lands beside the first. Same rules for both sides.
- **Pushes** (blasts, vents, waves, the train) stop at walls with 2 damage, break a pane, and throw people over a railing if there is a
  drop behind it. Whoever is pushed or falls in the middle of a move, a lean or a throw stays where they land.
- **The wall above a door** hangs between the walls beside it, not on the door.
- **Airstrikes** also break the walls within the bomb's radius.
- **Rubble** stays as half cover, never in front of a door, stair or ladder.
- **Preview:** while aiming a grenade, the pieces that would fall are striped yellow and people on or under them get a number.
  `battle.forecast(blast)` returns them without changing anything.
- **Start damaged:** `scars: [{ id, x, y, level, r }]` on a building removes what lies within `r` metres, lets the rest settle and
  leaves rubble. `composeSite` drops a scar that would cut off a room or a stair.

## Weather, liquids, strikes

All values and texts are in `shared/content/hazards.js`; the texts are what players read, so change them together.
What they do to the place itself (`map.toll`, 0 to 3) is in `shared/content/toll.js`; see `PLAN-43-hazards-mark-the-place.md`.

- **Weather** (18 kinds, `map.weather`): shortens sight, dulls sound, puts fires out or feeds them, and reaches people who end the
  round without a roof over them: red rain costs nerve, acid rain armour, a blizzard speed. A hole in a roof counts as open sky.
- **Liquids** (8, as ground `surface` or a level's `flood`): same water, other colour, own rule: wet, poison, acid, oil that catches
  fire as one pool, molten rock, freezing water, a spring that heals. `map.sea` colours the water around a quay.
- **Strikes** (9, `map.strikes`): lightning, falling rock, stray shells, crystal, steam vents, something below, tremors that take a
  wall out, a train, a wave. The ground is marked one full round before it is hit. Trains and waves need `map.lane`.
- Enemies know the marks and the liquids and avoid them; they can be pushed or lured in.
- The sixteen Skirmish sites draw their weather too (`siteClimate` in `Climate.js`), and a dimension brings its own.
- The squad, the objective and the exit never lie in acid, poison or molten rock (test); such a pool turns into a mild one.
- Chance comes from the battle seed and the round, so every player in a co-op match sees the same storm.
- On screen: `client/src/build/Weather.js` (particles), `Liquids.js` (one shader, four styles), `Overlays.showHazards` (marks), the line
  under the turn header (conditions; hover for the rule).

## Interiors

The look is an ordinary 1990s American town with nobody in it: familiar rooms, repeated, a little empty, under strip lights.

- **Textures:** 44 tileable surfaces in `client/public/assets/surfaces/`, described in `shared/build/Surfaces.js`. A picture holds no
  colour: red = light and dark, green = second colour, blue = third colour (all black = first colour). Colours come from a scheme.
  A look is written `surface:scheme`, for example `brick:buff` or `leaves:red`. `tags` say where a surface belongs.
  - New colours: add a scheme (three hex colours) to the surface. One map only: `map.palette = { 'brick:red': ['#..', '#..', '#..'] }`.
    One building: `skin: { extends: 'brick', looks: { wall: { colors: [...] } } }`. Live: `view.recolor(slot, colors)`,
    `view.setFoliage('autumn')`. Foliage per map: `map.foliage` (summer, dark, autumn, red, blossom, bare).
  - New picture: replace the JPG under the same name (512 or 256 px, tileable, channels as above). `tools/surfaces/paint.py` made
    the present ones: `python3 tools/surfaces/paint.py brick`.
- **Floors stay plain:** streets, yards and rooms use only plain concrete, floorboards, carpet or vinyl (test), so the movement
  squares read clearly. No stone tiles, cobbles or chequers underfoot; pattern belongs on walls and rugs.
- **Trees:** `client/src/build/Trees.js` grows them: trunk, branches, leaf clusters from `foliage.webp`. Three shapes per kind, small
  differences in size. Colour from `map.foliage`; `bare` and the Hollow use thin crowns.
- **Themes:** `ROOM_THEMES` gives each kind of room two or three looks: floor, wall, lower wall and the materials of its furniture.
  `room.theme` picks one. `EXTERIORS` pairs walls and roofs per building skin. `MODEL_SLOTS` says which surface each part of a
  model uses.
- **Clutter:** `client/src/build/Clutter.js` lays cracks, patches, oil, leaves, litter, manholes, drains, weeds, wall streaks, posters
  and graffiti from one 64-picture sheet (`decals.webp`, made by `tools/surfaces/decals.py`), by what the ground is and what stands
  near. One draw call. Drawing only: no effect on play.
- **The Hollow:** `dimension: 'hollow'` turns any site into a horror version: every surface has a `hollow` scheme, some change kind
  (damask to watching eyes, roofs to flesh), and growths, eyes and sigils join the clutter.
- **Room sets:** `ROOM_SETS` in `shared/build/RoomSets.js`, nineteen rooms with one to three `scenes` each (a stakeout, a field
  hospital, a last stand). A building is an open shell with one or two sets per floor:
  `rooms: [{ id, set, scene, theme, level, x, y, w, d }]`.
  - Change `w` and `d`: the scene is laid out again for that size. Above 85 m2 it borrows furniture from another scene.
  - `move: { table: [dx, dy, turn] }` shifts one item, `hide: ['table']` leaves it out. Item names are in the part reference,
    `buildings/<b>/rooms/<r>/items/<id>`.
  - Items sit on whole squares, keep clear of doors, windows and stairs, never cut a room in two, and no item appears more than
    three times (test).
- **Blank meshes:** Skirmish > Interiors > Blank meshes, or `?interiors=blank`: plain white furniture, floors and walls, the base for
  a Nano Banana image projected onto one room.
- **New objects are basic meshes with painted textures** (Leon, 25 Dec): simple shapes from the kit or `Wonders.js`, no Blender models.
  - `art/nano-banana/` has 17 blank sheets with a prompt each. `client/src/paintover/themes.js` lists what is on them; `/paint-over.html` on the dev
    server draws them and saves the picture and the meshes.
  - `python3 tools/art/paint-over/lay.py <meshes.json> <painted picture>` checks each outline, lays the paint on the mesh, writes
    `client/public/assets/painted/` and `client/src/build/Painted.js`. Rows that no longer fit are left out and named.
  - The game then uses the painted version of that prop. Room and world colours still recolour it, slot by slot (`repaintLook` in `Surfaces.js`).
    `--scope <map id or room style>` keeps a version to one place.
- **Ready-made objects:** `OBJECTS` in `client/src/build/Solids.js` swaps eight props for models (dumpster, console, vending machine, generator,
  crystal, forklift, hospital trolley, containment core). Remove a line to go back to the kit shape; the last three have no kit shape.
- **Showroom:** Skirmish > More generated maps > Room showroom has every set side by side; another seed gives other sizes, scenes and themes.
- **Lights:** `strip_light` and `ceiling_lamp` hang at the ceiling and disappear when that floor is cut open; their light stays.
- **Stairs outdoors:** both ends need 2.6 m of flat, free ground as wide as the stair and no other stair in it (`Landings.js`).
- **Pillars** are square and stand on the tile grid; `w` and `d` give their size in tiles.
- **Stairs:** `reviewMap` reports an error if the top or foot of an outside stair, or a stair to a roof or terrace, has no door,
  room or street within 6 steps. An indoor stair must land inside its own building.

## Height

- Heights in a map file are metres above the street. Raised ground: `ground` with `h` and `rail: true`. Ways up: `steps`,
  or a `ground` with `ramp: { dir, to }`. Buildings on it take the same `h`.
- **Sight** is traced against the shapes. A unit at the foot of a ledge cannot see one standing back from the edge; the
  one above sees over low cover.
- **Range:** 1.5 m more sight for each metre above the target, at most 9 m. Looking up costs nothing.
- **Aim:** 2 m or more above the target is high ground, spread x 0.85. This now also applies with intel mode on.
- **On screen:** retaining walls with a pale capping edge and railing; floors get lighter with height; squares 2 m or more
  above the soldier are bright with an up mark, those 2 m below are deeper in colour. Hovering a square shows the height
  difference and marks each known enemy visible from there, with an arrow for who is above.

## What the camera shows

- **Opening shot:** before round 1 the camera shows the landmark (or the goal on the Skirmish sites) with the name, the real place and the
  conditions, then flies to the squad (`client/src/render/OpeningShot.js`). A click shortens it, a key ends it, Settings can switch it off,
  and the same map does not show it twice in a row.
- **Opening view:** the match starts on the squad's floor, looking along the way to the goal (`Game.wayAhead`, `CameraRig.lookAlong`).
- **Line to the camera:** one line runs from the ground in the middle of the view to the camera. Only walls that stand across it and face the
  camera are lowered, to 1 m above their own floor, with a dark top edge. Away from the line the cut rises back to full height. Side walls,
  back walls, floors, roofs, bridges and the ground are never cut. Walls are cut only on the open floor of a building, or outdoors.
  (`Game.groundPoint`, `BuildView.lookFrom`, `offSight` in `Looks.js`)
- **What goes with the wall:** ladders, wall lamps, signs, pictures, tall furniture. **What stays:** doors, window frames, lamp posts, cars and
  furniture under 2.2 m. Garage doors are cut like the wall. Each vertex carries the direction and floor height of its wall
  (`cutOf` in `PartMesh.js`, attribute `aCut`).
- The shader has no loop and no direct texel read: with them Apple graphics cards reset and the screen went white (`sight-shader.test.js`).
- **Floors above the open one** are out of sight: no squares, no soldiers. Everything else in reach is lit and can be clicked at any height,
  no key needed. A soldier who climbs takes the view with him.
- **Clicks** go to the square the mouse really touches and pass through what is cut away: floors and stairs by height, a wall gives the square
  behind it, near its foot the one in front (`pickBuilt` in `TilePicking.js`).
- **Bridges:** the deck above the selected soldier, with all that stands on it, is left out while he is under it (`BuildWorld.deckOver`, `peel`).
- **Rain, snow and dust** stay outside: a small height map of the roofs hides particles below them, and lets them in through holes.
- Markings on the floor lie on top of liquids; feet are under them.
- All of this is drawing only. Sight, shots, light and shadow use the whole wall.

## Things that are easy to get wrong

- `z` of a unit is floor height minus 1 (feet at `z + 1`), and it is not a whole number on these maps. Compare with a
  tolerance or take it from `store.surfaces(x, y)`.
- Straight stairs need their centre line on the middle of a square, and the floor above needs an opening that starts
  2.75 m below it, or units hit their heads. `reviewMap` reports a stair without a landing.
- Buildings stand on whole metres. At 11.4 instead of 11 the stairs miss the movement squares and the upper floor is cut off.
- A square has one height per floor: where two surfaces overlap by less than 0.5 m, the upper one counts.
- Fire, smoke and wet ground on these maps go by the real floor height (`ElementField.applyBuilt`), not by whole-metre layers.
- Openings slide along their own side to stay off corners. One that overlaps another is left out with a warning.
- A door needs floor on both sides. One that would open onto thin air or off the map becomes a window (`blindDoors` in `Sites.js`), and a test
  walks every door, stair and ladder of all worlds and sites from both ends.
- A roof or floor is cut away only near the squad or when zoomed in, per building.
- Changing dimension (`skin: 'rift'`, `'ember'`) changes looks only, never a wall's position or strength.
- Nothing on the shared, compiled map may count or remember per battle: two battles on one server share it. (A ray counter did, and walls
  went missing for one of them.)
- After anything that can move people in mid-action (`checkReactions`, `updateVisibility`, a blast), ask `battle.strayed(unit, square)`
  before moving them on.

## Still on the old block system

Campaign maps on the viaduct, hillside, tunnel, outpost, border and village sites, the fixed maps and the imported places. They share the rules above for sight and aim.
