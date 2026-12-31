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
| A rail or fence that runs through a house below or above its ground | Ends at the house |
| Slim porch posts in the line of a rail, fallen rubble | Stay |

Before and after on 102 maps: rails 741 to 211, of which 196 are slim porch posts; furniture 114 to 9, 6 of them touching fallen rubble.

The edge stones of pools, terraces and kerbs now meet in a mitre at the corners (`edges` in `PartMesh.js`). Before, each side ended
square and left a hole of 0.3 m in the corner.

## Objects and rails

`shared/build/RailRoom.js`, right after the step above. It covers every object, with or without cover, against every rail: terraces,
balconies, roofs, fences, stair handrails and stone stair sides.

- `Footprints.js` holds the true outline of all 222 model pieces in steps of 0.5 m height, taken from the models in all random sizes. So a
  tree whose crown reaches a balcony counts, a trunk beside a wall does not. A new object without an entry uses its size in the catalogue.
- An object in a rail steps aside to the nearest free spot: up to 1.6 m, trees 2.8 m. It must stand on the same floor, not block a door and
  not touch anything else. Things on top of it and its light come along. Trees and rugs may also shrink to 70 %.
- No free spot: it is left out. Sandbags, barriers, barricades and rubble stay, they are blockades that tell a story. Large story pieces
  (roots, buttresses, tracks, portals) stay and open the rail.

Measured with the real models on 102 maps: 74 contacts before, 1 after (the portal in the metro, on purpose). 2 of about 24,000 objects had
no room and were left out.

## Underground walls showing at the surface

Three causes, all in how walls and ground edges are drawn (`PartMesh.js`), so the fix holds for every map:

- The top of an outer wall lay exactly level with the floor above it, both flickered. It now ends 3 cm lower, and below the ground outside
  if that is lower (`UNDER`, `sunk`).
- The trim and base band of an underground wall stuck out through the pavement. Walls whose top is in the ground have none.
- Every pit in the ground got edge stones, even when a floor closes it. They are only drawn at a real drop or beside a house wall
  (`lidded` in `BuildView.js`).

## Shadows at the ground

`client/src/build/Contact.js`. Nothing is computed per frame: the shadows are built into the meshes when a map loads.

- Walls, posts, doors, furniture, cars and trees get darker toward their foot. The height above the floor uses bytes that were unused
  in the vertex data, so no extra memory and no extra texture.
- On the floor lies a soft dark edge along walls and terraces and under every object. All of it is one mesh per view mode: 2 draw calls.
- It belongs to the floor and part it lies under: hidden with the floor, gone when the wall or object is destroyed.
- Maps with a painted splat skin keep the shading in their paint.
- Strength for everything: `contactUniform.value` (1 = now, 0 = off).

Measured on three maps with software rendering: 2 to 4 % per frame, 1 to 2 % more triangles.

Tests: `fences.test.js`, `overlaps.test.js`, `railroom.test.js`, `contact-shade.test.js`.
