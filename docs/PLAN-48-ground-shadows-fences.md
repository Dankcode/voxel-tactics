# Plan 48 — Shadows at the ground, fences off the roads, no parts inside each other

State: 31 December 2026. Asked for: fences overlap roads and paths; a fake but realistic ambient shadow near the ground, without
costing performance. Later the same day: rails go through other objects; edges such as the pool's leave square gaps at the corners.

## Fences

`shared/build/Fences.js`, called once by every generated map after roads and driveways are laid (`composeSite`).

| Case | What happens |
|---|---|
| Fence along a road, pavement or yard edge | Moves sideways, up to 2.25 m, until it stands beside it |
| Fence across a road, driveway, pavement or path | Opened there, the rest stays with its gates |
| Fence blocking the mouth of a driveway | Opened |
| Fence right in front of a terrace wall, or moved in front of a house | That stretch is left out |
| Hedge on a road, pavement or path | Moves up to 1.5 m, else left out |
| Guard rail at a drop, fence dividing a yard, road blocks | Stay |

## Parts inside each other

`shared/build/Overlaps.js`, the last step whenever a map is compiled, so it also holds for maps edited by hand. 3 to 13 ms per map.

| Case | What happens |
|---|---|
| Rail or board fence runs into a wall, door, window, roof, stair or thick post | Ends there and goes on behind it; stretches under 0.3 m are left out |
| Two rails on the same line | One stays |
| Furniture more than 0.12 m inside a wall, post, stair or other furniture | Moves out by up to 0.5 m, with what stands on it; if that is not enough it is left out. The smaller piece gives way, large pieces and landmarks always stay |
| Furniture in a guard rail | Left out |
| Slim porch posts in the line of a rail, fallen rubble | Stay |

Before and after on 102 maps: rails 741 to 211, of which 196 are slim porch posts; furniture 114 to 9, 6 of them touching fallen rubble.

The edge stones of pools, terraces and kerbs now meet in a mitre at the corners (`edges` in `PartMesh.js`). Before, each side ended
square and left a hole of 0.3 m in the corner.

## Shadows at the ground

`client/src/build/Contact.js`. Nothing is computed per frame: the shadows are built into the meshes when a map loads.

- Walls, posts, doors, furniture, cars and trees get darker toward their foot. The height above the floor uses bytes that were unused
  in the vertex data, so no extra memory and no extra texture.
- On the floor lies a soft dark edge along walls and terraces and under every object. All of it is one mesh per view mode: 2 draw calls.
- It belongs to the floor and part it lies under: hidden with the floor, gone when the wall or object is destroyed.
- Maps with a painted splat skin keep the shading in their paint.
- Strength for everything: `contactUniform.value` (1 = now, 0 = off).

Measured on three maps with software rendering: 2 to 4 % per frame, 1 to 2 % more triangles.

Tests: `fences.test.js`, `overlaps.test.js`, `contact-shade.test.js`.
