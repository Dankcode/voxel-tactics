# Plan 45 — Maps that make sense, and a view that stays clear

State: 28 December 2026. Asked for: stairs that meet without a landing, an overpass that ran into buildings, tiles that could not
be selected, soldiers walking over rails, vaulting, the black metro view, square pillars, a softer goal area, a view that cuts away
what stands between camera and ground, and choosing a spot at any height without Z and X.

## Maps

| What | Rule | Where |
|---|---|---|
| Stairs outdoors | Both ends have at least 2.6 m (never under 2 m) of flat, free ground as wide as the stair. No other stair in it, no walkway above it. A stair that breaks this slides along its wall, turns outward or becomes a ladder. | `shared/build/Landings.js` |
| Terraces | Not within 4 m of another height unless they share the edge. They never cut off a piece of ground. | `Relief.js` (`pinched`, `pockets`) |
| Edges | Cut-outs stay away from low ground. A channel ends in a wall where the sea begins. | `Frames.js` (`survey`, `dams`) |
| Footbridges | Both ends stand on something. The map edge no longer cuts one off. | `Frames.js` (`trim`) |
| Highway overpass | A road of its own from edge to edge, 11 m wide with crash walls and a divider, 3 m or more from every building, six stairs, two streets passing below. It runs on outside the map. | `SiteRecipes.js`, `Surround.js` (`overheads`) |
| Pillars and columns | Square, one tile, on the tile grid, with a cap. Piers under bridges are 1 x 2 tiles. | `Compile.js` (`blockAt`, `pier`) |

## Movement

- A stair with side walls is entered and left at its ends, never over the rail (`BuildWorld.onFlight`).
- Routes go around rails, windows and drops when another way exists. The preference orders the search, it costs no action points.
- Low items can be vaulted also when they lie across two tiles.
- Nobody can enter a place he cannot leave: water and pits without a way out are closed when the battle starts (`BuildWorld.seal`).
- `move` takes `via`, up to six points the way goes over. **Shift-click** sets one, **Esc** takes the last one off.

## View

The cutaway described here was replaced by one line through the middle of the view, see plan 46.

- Up to eight lines run from the ground to the camera: selected soldier, tile under the mouse, middle of the view, squad, enemies in
  sight. Walls, windows, roofs, floors and trees on such a line are cut to 1 m, on every height, and follow the camera as it turns.
  Solid ground is only cut where open ground lies behind it. (`Looks.js` `offSight`, `BuildView.js` `lookFrom`, `cutAway`)
- Clicks pass through what is cut away (`TilePicking.js`). Reachable tiles light up on every visible height. Z, X and their signs are
  gone. The wheel, Page Up/Down and the arrows on screen still change which floor is shown.
- The path marks each climb, drop and vault with its height, also where a wall covers it (`Overlays.js` `pathSteps`, `climbsOf`).
- A building next to a soldier opens on his floor.
- On the metro track the view shows the platform hall, no longer the drain below it. The hollow under the hall is filled.
- The street view could fall into the basement view when no station was near, which left the screen black (`sameStop`). Fixed. From below
  ground the player can now look at any other floor with the wheel or the arrows on screen.
- The goal area is one soft line around the outside.

## Checks

`shared/build/ways-up.test.js` holds the rules above. `ALL_MAPS=1` runs it over every map.
