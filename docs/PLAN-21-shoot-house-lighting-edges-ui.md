# PLAN-21 — shoot house tutorial, real lights, dark map edges, modern UI

This round answers playtest feedback on PLAN-20.

## Tutorial: Shoot House

No story is told in the tutorial anymore: the briefing pages, Riftborn/Veteran tags and cohort data are gone. The tutorial is now a quick first-impression test: within the first ~12 seconds the player has moved into cover, aimed and fired.

- **Map** (`shared/mission/TutorialGrounds.js`, 38×34, dusk). All key positions live in `TUTORIAL_LAYOUT`.
  - **Start pad:** sandbag line with a deliberate gap for Earth Cover.
  - **Range target:** an exposed hostile behind a jersey barrier, about 5 tiles out (first shot is about 64% with the Assault shotgun).
  - **Shoot house:** single storey with four rooms and a real breachable front door (custom `programDef`).
  - **Overwatch tower:** 7×7, two storeys, rifleman upstairs.
  - **Fuel pit:** a sandbag U with red drums and a guard, hidden from the start line.
  - **Edges:** chain-link fence on the map edge; dressing uses the existing floodlight, work light, bollard light, drain and hydrant assets.
  - **Removed:** the crystal and rock pillars, the pond and the trees.
- **Enemy placement:** `MapKit.finish({ secure: false })` lets a hand-built map keep its intentionally visible first target.
- **17 steps:**
  1. Move into cover
  2. Shoot
  3. Fire
  4. Earth Cover
  5. Look inside (floors/rotate)
  6. Recon Scan
  7. Sightings log
  8. ! marker
  9. Stack on the door
  10. Breach
  11. Grenadier into range
  12. Blow the fuel pit
  13. Overwatch
  14. Airstrike
  15. Formations
  16. Inventory
  17. End turn

  Summaries are capped at 110 characters and actions at 70.
- **Facing fix:** maps without a line-of-play route defaulted every soldier to face south. Deployment now faces the other side's spawn centroid (`deploymentFacing`).

## Lighting and materials

- **Lamp blocks:** `lantern` and `emergency_light` voxels no longer render as glowing cubes in walls. They draw as matte housings with a small lens on the open face; the real point light sits just outside that face.
- **Matte everywhere:** voxel and kit materials are matte (metalness 0, opaque roughness ≥ 0.78), and the metal texture is no longer used.
- **Daylight dimming:** emissive kit parts (lamps, signs, screens) follow `LAMP_LEVEL` by time of day, so nothing glows in daylight without a light.

## Map edges and zoom

- **Edge treatment by family** (`edgeFor` in `ExteriorCompiler.js`):

  | Edge | Families | Treatment |
  |---|---|---|
  | containment | military_outpost, border_crossing | Low concrete barrier with a tall see-through steel fence and razor line; the existing kit `floodlight` piece is placed outside the fence with real lights |
  | drop | cartel_compound, mountain_village | Cliff with a guard rail |
  | shadow | every other banded map | No barrier |

- **Fade:** past the playable lots the ground fades to near-black over 12 tiles. There are no backdrop buildings, so nothing grey sits beside the playable area.
- **Dark background:** banded maps use a dark scene background instead of the skyline image, and fog fades to the same dark.
- **Camera:** zoom-out is capped at `MAX_DIST` 32, and the camera target keeps `edgePad` (up to 6 tiles) away from the map edge.

## UI

- **Modern skin:** a skin layer at the end of `game.css`:
  - glass gradient panels and pill buttons;
  - rounded action tiles with circular icon badges;
  - circular camera buttons and a gradient End Turn pill;
  - smooth hover and active states;
  - responsive breakpoints at 1100/820/600 px plus a coarse-pointer mode.
- **Movement area:**
  - one flat low-opacity tint with no per-tile squares or gradients;
  - one connected outline: strips meet exactly at corners, never overlap, and fill concave corners;
  - single-tile holes such as a soldier's own tile are treated as inside, so soldiers don't get boxed;
  - the hover marker is a soft circle.

## Tests

- **Rewritten:** `client/src/ui/tutorial.test.js`. It walks the real map: first shot chance, Earth Cover tile, breach validity and fuel-pit throw.
- **New:** `client/src/render/kit/plan20-ui.test.js`. It checks the outline is gap-free and overlap-free on an L-shaped zone.
- **Extended:** `shared/mapgen/plan20.test.js` covers edge kinds, zoom cap and triangle budget.
