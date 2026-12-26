# Plan 41: speed, usable doors and windows, whole roofs and bridges

State: 26 December 2026. Holds on all 90 maps.

## Drawing
- `client/src/build/Batch.js` merges everything that does not move into a few layers. Every surface picture sits in one texture array (`SheetArray` in `Sheets.js`), so walls, floors, roofs and props share one material. Opening a floor or a roof only rewrites index lists.
- Soldiers and enemies are one skinned mesh each (`units/Fuse.js`).
- Point lights cost nothing outside their range (`render/LightCull.js`). The light loop is a real loop, not 35 copies, so shaders are smaller and compile faster.
- Objects outside the playable area use half the segments and cast no shadow (`far` in `BuildView.pieces`, `detail` in `Shapes.js`).
- `render/Pace.js`: 60 frames a second at most, 30 when nothing happens for four seconds. Shadows are redrawn at once when the world changes, 30 times a second while someone moves, 10 times otherwise. A slow graphics card gets fewer pixels in steps, and gets them back when it can. A slow processor does not lose pixels. `options.adaptive = false` turns that off.

## Making and loading a map
- `compileMap(doc, memo)` keeps compiled buildings between the repair passes of `composeSite`; only buildings that changed are compiled again.
- `Geometry.js` answers simple cases (boxes, whole tiles, areas apart) without the polygon library.
- `BuildWorld.clone` shares the walkable squares of an untouched map. `PathSearch.walkLinks` uses numbers in place of text keys.
- Worlds are made in the worker like the real places (`ensureMap`), so the menu does not freeze.
- The picture of the map is built once, after its models have loaded.

## Budget and check
`/?speed=all` opens every map in turn and shows draw calls, triangles, script and frame time against the budget in `client/src/debug/SpeedCheck.js`: 260 draw calls, 2.2 million triangles, 8 ms script, 16.6 ms a frame. `/?speed=suburb,world-vine-republic` checks single maps. Run it after adding maps or models.

## Doors and windows (`shared/build/Ways.js`)
- `zones(building, level)` is the ground that stays free: 1.65 m on both sides of a door, 1.3 m on both sides of a window. Furniture, room sets, fittings of large facilities and outdoor cover all respect it. `clearOutside` removes what still stands there outside.
- `openWays` runs with the repair passes of every generated map. It takes away what blocks a way; if stairs, a ladder or a chimney block a window, the window goes.
- `blockedWays(store)` is the check, one line per door or window nobody can get through. `ways.test.js` runs it on a sample, on all maps with `ALL_MAPS=1`. The map tools for agents and the map builder show the same lines.
- No window sill is higher than 1.1 m. High lights above a two-storey hall, where nobody can stand, are left alone.
- Porch roofs can be stood on. Nobody starts on one.
- Jumps from up to 4.3 m are free of damage. Down to 9 m the soldier is hurt: `(fall - 3) × fallDamagePerLevel × 0.8`, never fatal, shown before the move. Enemies take the stairs.

## Roofs, bridges and zoom
- Zoomed all the way out, everything is there: whole roofs, whole walls, bridges with their traffic. The last step out always goes to the roofs.
- A bridge or raised deck is one object (`overhead` in `BuildWorld.js`): slab, rails, paint, vehicles and lamps go together. It is hidden only when zoomed in with the selected soldier, another soldier or the middle of the view under it, and stays when the selected soldier is on it.
- There is no rectangular cut any more. The old one sliced through the roofs of buildings next to the bridge and lowered their front walls.
