# Out-of-bounds continuation and street prop rules

## Out of bounds (XCOM 2 / Phoenix Point approach)

Both games keep the world going past the playable area and make it visibly non-playable through shading and a hard camera limit, not by ending the geometry. The ring does the same (`client/src/render/WorldRing.js`).

1. **Seamless ground.**
   - The first lot beyond each map edge copies the map's own edge row outward, using the same material key and texture (`renderFor(key).tex`), so pavements, grass and roads cross the boundary without a seam.
   - Asphalt keeps going for the whole ring, so every street visibly leads somewhere.
   - In-bounds void lots take the ground of the nearest playable tile.
2. **Continuation blocks.**
   - Every non-road ring lot gets a textured building block with the district's wall material, storey count, window panels and a roof cap.
   - Blocks are shrunk so every face stays at least 3 tiles from any playable lot (exact distance), so nothing out of bounds abuts or overlaps play.
   - Height is capped at one storey per 4 tiles of distance, so a nearby block never stands between the camera and the squad.
   - Void lots inside the map rectangle stay open ground.
   - Blocks that would sit entirely in darkness are skipped.
3. **Shroud.**
   - One darkness field covers the ring (2 texels per tile, smoothstep from the playable edge to `FADE_TILES` = 11, box-blurred twice, linear-filtered).
   - Every ring material samples it in the fragment shader (`shroudMaterial`) and blends towards `SHROUD` (#040506) before fog.
   - The darkness is about 0 at the edge, so there's no step, and it only grows outward.
   - The scene background and fog on banded maps use the same colour, so the world sinks into darkness rather than ending.
4. **Edge treatments still apply.** Containment maps keep their fence and floodlights and drop maps their cliff; both sit under the same shroud.
5. **Camera.** Zoom is capped at `MAX_DIST` 32 and the target is kept `edgePad` from the map edge.

Cost: about 2–9k triangles per map in 3–11 meshes.

## Street props

- **Junctions.** A junction is an open asphalt patch that carriageways enter from two or more sides (`junctionMask` in `shared/world/RoadMarkingFormula.js`). Car parks and forecourts that touch one road are not junctions.
- **Furniture clearance.** Pavement furniture from the layout solver (low walls, planters, benches and similar) keeps clear of junctions (`streetClearance`):
  - 2 tiles around every junction box;
  - 4 tiles around each junction's corners, so rounded kerbs and crossing landings stay empty.
- **What happens to a blocked piece.**
  - A low wall there becomes a run of steel bollards in the same cells. That's realistic at a kerb corner and keeps the half cover the map's cover gates need.
  - Other pieces slide by whole layout cells (2 or 4 tiles), never onto the main route, never next to another piece, and only where they still fit their neighbours.
  - Trees, bollards, hydrants, street signs and fence or hedge runs are allowed near junctions.
- **Known gap.** About 3% of pieces still end up within that distance, because kerb rounding runs after placement.
- **Vehicles.** Vehicles never stand inside a junction box.
- **Road cover.** Tactical road cover is now a 4-tile jersey barrier run along the lane, the way a real lane closure looks. It is also kept clear of junctions. It replaces the two-tall concrete walls stood across half the carriageway.
