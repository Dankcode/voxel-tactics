# Building system: maps without voxels

The rebuilt maps are plain files of buildings, roads and ground. Nothing in them is a block of a grid. Units still stand
on one-metre squares, as in XCOM 2 and Phoenix Point; the floor under a square can be at any height, and a wall can run
anywhere between squares, straight or curved.

(Runtime code in this repo carries no comments, so the reasons are written down here.)

## Make or change a map

- **Builder:** `npm run dev`, then `http://localhost:2567/builder.html?map=exchange-corner`. Drag buildings, windows, doors,
  stairs, raised ground and props in. **Generate** fills a map from a theme. **Play this map** starts a battle on it.
- **Agents:** `.mcp.json` registers `map-builder` (`npm run maps:mcp`). Tools: `list_maps`, `read_map`, `floor_plan`,
  `catalogue`, `edit_map`, `undo`, `new_map`, `generate_map`, `review_map`, `where_to_change`. An open builder page
  updates when an agent changes the file.
- **Files:** `maps/<id>.map.js`. The builder and the MCP server run the same commands (`shared/build/Edit.js`).
- **In the menu:** Skirmish lists the nine sites, then more generated maps. Direct link: `/?play=operation&plot=downtown&seed=1`.
- The builder page is parked for now: it works, but Skirmish is where maps are tested.

## What is where

| To change | File |
|---|---|
| Kinds of window, door, prop, surface, wall; skins and textures | `shared/build/Catalogue.js` |
| How blocks become walls, floors, roofs, stairs, terraces | `shared/build/Compile.js` |
| Cover, movement, line of fire, collapse on real shapes | `shared/build/BuildWorld.js` |
| Generated maps: themes, lots, terraces, cover | `shared/build/MapMaker.js` |
| Checks: rooms, stairs, ladders that cannot be used | `shared/build/Mission.js` (`reviewMap`) |
| Drawing one kind of part | `client/src/build/PartMesh.js` (one `draw_` function each) |
| Move squares and their height colours | `client/src/build/SquareZone.js` |
| What height does to sight and aim | `shared/battle/Elevation.js`, values in `shared/content/balance.js` |

## The nine Skirmish sites

The old generator still plans each site: plots, streets, building programmes, rooms, doors, props, enemies, objective.
`shared/build/FromPlan.js` then reads that plan and writes a map of real shapes from it (`operationMap` in
`shared/session/Scenarios.js`). Every seed gives a new layout. `legacy: true` in a descriptor gives the old block map.

- Streets are flat. Raised ground is a flat, railed platform on whole squares, reached by steps. No slopes or round hills
  inside the playable area; the suburb and the hospital have rounded hills outside it (`outside: 'hills'`).
- `dimension: 'rift'` or `'ember'` redraws any site; walls and strength stay the same.
- Every square in the move area shows its cover: a solid bar on a side is full cover, a broken bar is half. Hovering names
  the square (K14) and lists its cover, height, sight range, high ground and who sees it (`shared/battle/SquareInfo.js`).

## Interiors

`shared/build/Furnish.js` places furniture. Bookcases, wardrobes, shelves, fridges, counters, sofas and beds go against the
nearest free wall, clear of doors and tall windows. Office desks stand free with seats on both sides.

Rooms are drawn with **blank blocks** by default: the same collision shapes, plain grey, no loose dressing. Skirmish >
Interiors switches to furniture (`?interiors=furnished`). The blank rooms are the base for a later Gaussian splat overlay;
the blocks keep doing cover, movement and damage, whatever is drawn over them.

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

## Things that are easy to get wrong

- `z` of a unit is floor height minus 1 (feet at `z + 1`), and it is not a whole number on these maps. Compare with a
  tolerance or take it from `store.surfaces(x, y)`.
- Straight stairs need their centre line on the middle of a square, and the floor above needs an opening that starts
  2.75 m below it, or units hit their heads. `reviewMap` reports a stair without a landing.
- Openings slide along their own side to stay off corners. One that overlaps another is left out with a warning.
- A roof or floor is cut away only near the squad or when zoomed in, per building.
- Changing dimension (`skin: 'rift'`, `'ember'`) changes looks only, never a wall's position or strength.

## Still on the old block system

Campaign maps on other sites (highway, canal, prison and so on), the fixed maps and the imported places. They share the rules above for sight and aim.
