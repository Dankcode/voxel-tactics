# Map design formula (PLAN-19)

These are the rules every generated map follows. The machine copy is `shared/mapgen/DesignFormula.js`
(`FORMULA`, the audits, and the passes the generator applies itself). Keep the two in step. The debug panel's
**map** tab draws every audit where it fails.

| Rule | What it says | How it is applied |
|---|---|---|
| **F1 Flow first** | Plan the insertion → objective main line and 1–2 flanks before parcels. | `PlotCatalogue.planPlayBand` paths on the lot grid (roads cost 1, lots 1.6; the flank avoids the main line). |
| **F2 Playable band** | Lots more than one lot (≈9 cells) from a play line are the world ring. 50–72 % of the lots stay playable. | Ring lots are voided (no voxels, cover or pathing). Every playable block keeps a playable road. Families: downtown, industrial, suburb, old quarter, hillside, harbor. |
| **F3 Storeys** | The objective/HQ building has 3–4 floors; every other building has at most 2. Basements don't count. | `solveLayoutV3` clamps after the terrace clamp (`formula-storeys` repair). Special maps (sewer, rooftop, prison, tunnel, metro, lab) keep their own objective. |
| **F4 Big parcels / voids** | Fewer, larger buildings; public buildings open an upper floor over the ground floor. | The band leaves 3–6 buildings per map. `Atriums.carveAtriums`: in offices, shops, libraries, warehouses, clinics etc. the largest clear upper room becomes a void with a railed lip and a gallery around it. |
| **F5 Archetypes** | Large buildings follow a real-world archetype (mall gallery, glass HQ lobby, pillared civic hall, walk-up with balconies, podium shop, market hall, parking deck). | Partly in place: atrium galleries and street balconies (`Atriums.addBalconies`). The full archetype library is still to do. |
| **F6 Openings** | One opening cell holds one thing: a door, a window or nothing. Windows face out of their own wall. | Audited in voxels (no door/glass overlaps on the sample maps). The rendered sideways windows aren't reproduced yet. |
| **F7 Edges** | Every drop of 2+ from a walkable deck has a continuous railing, wall or parapet, except at stairs, ladders, doors and designed drops. | `guardDrops` puts a railing on the deck edge only where the walkway stays connected around it. |
| **F8 Roads first** | Roads and driveways are final before vehicles; every parked vehicle can drive out to a road. Wrecks are exempt. | `enforceVehicleAccess` in `MapKit.finish`: a boxed-in vehicle becomes a burnt-out wreck where it stands, so cover is unchanged. |
| **F9 Enclosures** | Fences, chain-link, hedges and low walls are whole runs that close a side or a lot, joined by corners, with one gate per side. | Corner pieces (`*_corner_nw` …) merge where two sides meet; templates draw complete perimeters; lone single pieces are pruned. |
| **F10 Real proportions** | Props use real sizes converted to cells. | Modern fountain: a low granite basin on 2 × 2 collision cells with a flush apron over the 4 × 4 clear ring, bubbler jets and a sheet-water block. |
| **F11 Closed world** | The playable edge is closed by story props, never a bare map edge. | `planClosures`: a jersey barricade with steel posts and cordon tape across every road that runs on into the ring or off a closed edge. The client's `WorldRing.js` draws the city beyond: carried-on roads, pavements, low-to-tall blocks with lit windows, a wrecked bus or a rubble slide past each closure. |
| **F12 Interior-only maps** | Ceilings never block the camera, and there are no windows to the outside. | The `vault` material is a faint shell that is never cut away (render kind `ghost`). `interiorOnly` maps never zoom out to the roof cut. |

## Map families added or changed

- **Sewer Network**: 48 × 40 with 6 chambers. Every chamber and culvert lies on the start → goal route or on the one flank loop. Culverts are brick (no chain-link windows), 5 wide with 3 walkable cells. Chambers have a stepped barrel vault.
- **Lab Descent** (`lab_descent`, theme *Facility*): you start on the roof of a commercial block (z 13) and take its stair to the ground hall (z 10). A collapsed freight hatch drops you 3 voxels to Lab L1 (one way). The lab spirals down a central shaft: ring walkways with a glass-railed lip, four lab rooms per level, and stairs on opposite sides of the ring (L1 7 → L2 4 → L3 1). The objective is at the bottom of the shaft. The street-layout gates (cover gaps across open ground, flank lanes, lot pockets) are exempt for this map; reachability, support and objective gates still apply.
- **Alpine outpost** removed. Old `Alpine` sites fall back to Hillside.

## Adding a rule

1. Add it to `FORMULA` with a one-sentence `text`.
2. Write an `audit*` function returning the offending cells. Draw them in `client/src/debug/MapPreview.js`.
3. If the generator should fix it rather than reject the map, add an `enforce*` / `guard*` pass and call it where the
   data it needs is final (roads → vehicles, compile → railings).
4. Test it in `shared/mapgen/plan19.test.js` (or a new plan test).
