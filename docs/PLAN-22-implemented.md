# PLAN-22 — XCOM 2 parcel grammar, fewer larger buildings, story grime, map grade, lab rework

## Done
1. **Same-y families removed.** retail_strip, embassy quarter, construction_zone, rail_yard and campus are gone:
   - from the plot catalogue and band families;
   - from the theme profiles, adaptive priors and backdrop assets;
   - from the lot catalogue (their objective lots too);
   - from the operations theater, which now has 15 operations (OP-01…OP-15).
2. **Fewer, larger, more open buildings.**
   - Building parcels are capped per plot (`BUILDING_BUDGET`).
   - Multi-lot parcels are favoured, and wings are rarer.
   - Surplus building lots become open yards, picked by district and noise.
   - Viaduct, overpass and tunnel pass now carry 3 buildings, down from 6–9. Dense city plots keep up to 5, because tighter budgets left the route without enough cover.
3. **Parcels follow topography and route.**
   - Lots are solved after the line of play and height fields.
   - The budget pass keeps the buildings that sit 5–16 tiles off the route.
   - The play band shrinks to 42–62% of lots around the main and flank paths.
4. **No unreachable third floors.** A closed-roof building of 3+ storeys is cut to 2.
5. **Floor tiles stay inside buildings.** Rounded-corner floors now end at the wall face (radius 1.7, not 2). The ground apron closes the remaining corner.
6. **Props out of bad areas.** A final sweep runs on the finished store and removes props left in junction clearance or pressed against drop railings. Door approaches, spawns and junctions stay clear of story deco.
7. **Story deco and grime** (`StoryDressing.js`):
   - occupant-themed wall deco: trash bags, pallets, downpipes, graffiti, vents;
   - ground grime by surface: cracks, puddles, litter, weeds;
   - all of it is visual only, with new kit pieces in `ModernPieces.js`.
8. **10-point map grade** (`MapGrade.js`), 8 to pass. At seeds 1–2, every plot grades 8 or better: most score 10/10, and the rest score 9/10.
9. **Lab:** the newer embassy-parking atrium lab already in the repo was kept. It grades 7/10, missing cover, flanks and contact, so it needs a design pass before it passes the grade.
10. **Light fixtures respect the floor cut.** Free-placed decor (lamps, sconces, pendants) used to skip the cut test. Now it is culled with everything else, and so is any light fixture whose top pokes through the layer. Point lights above the cut switch off.
11. **Lighter storage and textures.**
    - The tile-set bake welds duplicate vertices, shares identical meshes and stores normals as 8-bit (`KHR_mesh_quantization`), so `tileset.glb` drops from 6.6 MB to 4.1 MB with the same pieces.
    - Both quality presets use the 256 px texture set, with smaller shadow maps and lower anisotropy.
    - The 512 px `textures/pbr` set (8.8 MB) is no longer loaded.

## Tests
- `shared/mapgen/map-grade.test.js`: grade shape; favoured maps pass; building budget; removed families.
- `client/src/render/kit/story-pieces.test.js`: every story/grime kind has a building kit piece; wall deco presses against the facade.
- `shared/mapgen/plan19.test.js`: band share 42–62% (plus connecting road lots).
- Updated counts: 21 plots, 15 operations.

## Rebased on the Dec 16 code
- Removed families also leave the skirmish rotation and pedestrian street lighting.
- Balconies and catwalks are no longer built under overhead decks such as the highway overpass.
