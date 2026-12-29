# Plan 46 — One line to the camera, and the white screen

State: 28 December 2026. Asked for: the white screen when a map starts; doors and windows that can still be told apart in a cut wall;
ladders and props that go with the wall; a cut only where the view is centred, only facing the camera, no square holes.

## White screen

The cutaway of plan 45 looked at eight lines in a loop and read a height texture inside it. On Apple graphics cards this reset the card a
few seconds after the opening shot, the canvas stayed white. Found and repeated on an M4. The shader now has no loop.
`client/src/render/kit/sight-shader.test.js` keeps it that way. A machine without a graphics card does not show this fault.

A lost graphics card no longer leaves a white page (`client/src/ui/GraphicsStop.js`): the game says what happened and offers a restart. For
one day, or until the next build, walls then stay uncut. After several faults a browser switches 3D off for every page until it is quit and
opened again; the game says that too.

## The cut

| What | Now |
|---|---|
| Where | One line, from the ground in the middle of the view to the camera. No more lines from soldiers, enemies or the mouse. |
| Which walls | Only those that face the camera and stand across the line. Side and back walls stay up. Turning the camera raises and lowers them. |
| How deep | 1 m above the wall's own floor, 4 to 8 m to each side, then rising to full height. |
| Floors, roofs, bridges, ground | Never cut, so no square holes. A building opens floor by floor as before. |
| Doors | Stay whole with their frame. Garage doors are cut. |
| Windows | The frame stays, the glass goes. |
| Ladders, wall lamps, signs, pictures, tall furniture | Cut with the wall. |
| Lamp posts, cars, crates, furniture under 2.2 m | Stay whole. |

The two older systems (every front wall of an open building, and eight lines with square tile edges) are gone.
