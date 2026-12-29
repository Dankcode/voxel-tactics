# Plan 47 — A whole floor in view, and furniture on solid floor

State: 29 December 2026. Asked for: zooming from the second to the first floor ended too close to see the floor; Z and X gave the same
awkward view; furniture floated over openings in upper floors.

## Zoom and floors

Before, every turn of the wheel changed distance and floor together, so the ground floor came up at 9 to 12 m.

| Step | Now |
|---|---|
| Wheel in | Closer until the building fits the view, then floor by floor at that distance, then closer on the lowest floor. |
| Wheel out | The same way back: out to the fitting distance, up floor by floor, roofs, then up to 38 m, near the edge of the map 32 m as before. |
| Z, X, Page Up/Down, arrows on screen | One floor down or up. The camera moves back if it is too close, and to the middle of the building. After that the wheel only zooms on this floor. |
| Selected soldier indoors | The wheel zooms on his floor. |
| Height | The camera stands on the shown floor of the building in view. While panning it follows the ground up and down. |
| Cellars | Only with Z, the arrows or a soldier down there, no longer with the wheel. |

Z and X only change what is shown. Moving still means clicking the spot. Code: `zoomFloors`, `frameFloor` and `floorHeight` in `Game.js`, `fitDistance` in `CameraRig.js`.

## Furniture over openings

About 100 pieces on 33 of 102 maps (seed 1). Rooms were furnished without looking at hatches and stairwells for everything without a body (chairs,
rugs, papers, plants), and destroyed floors kept what stood on them.

- `layoutRoom` gets the openings of its floor and moves such pieces aside or leaves them out.
- Single props at an edge step back up to 1.5 m, else they are left out with a warning (`Compile.js`).
- What stood on a destroyed piece of floor is gone, also when the floor breaks during a battle (`Ruin.js`, `BuildView.held`).
- Tests: `build.test.js` "nothing stands over a hatch", `floor-cutaway.test.js` "the wheel keeps a whole floor in view".
