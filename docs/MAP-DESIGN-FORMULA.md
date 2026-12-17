# Map design formula (PLAN-19)

These are the rules every generated map follows. The machine copy is `shared/mapgen/DesignFormula.js`
(`FORMULA`, the audits, and the passes the generator applies itself). Keep the two in step. The debug panel's
**map** tab draws every audit where it fails.

| Rule | What it says | How it is applied |
|---|---|---|
| **F1 Flow first** | Plan the insertion → objective main line and 1–2 flanks before parcels. | `PlotCatalogue.planPlayBand` paths on the lot grid (roads cost 1, lots 1.6; the flank avoids the main line). |
| **F2 Playable band** | Lots more than one lot (≈9 cells) from a play line are the world ring. 50–72 % of the lots stay playable. | Ring lots are voided (no voxels, cover or pathing). Every playable block keeps a playable road. Families: downtown, industrial, suburb, old quarter, hillside, harbor. |
| **F3 Storeys** | Every building has at most 2 floors above ground, the objective included. | Three-storey blocks played badly: long stair climbs and roofs nobody fights on. Taller silhouettes live in the out-of-bounds ring. Special maps (lab, prison, rooftop) keep their own levels. |
| **F4 Big parcels & galleries** | Reserve perimeter space for stairs before dividing a floor into rooms; keep upper interiors open with overlooking atrium galleries and balconies. | `roomsFor` budgets 14 free bays per room on multi-storey buildings (1–2 open spaces per floor), places stair cores on perimeter bays (`openPlan`), opens 25% or fewer closed roofs, and carves double-height `Atriums` (`MIN_SIDE = 4`). |
| **F5 Multi-access play spaces** | Large buildings act as multi-level tactical play spaces with exterior balconies, extension-roof terraces, and exterior catwalks accessible from both inside and outside. | `Atriums.addBalconies` adds 2-deep railed exterior balconies with exterior steel stairs; `Atriums.addExtensionTerraces` opens 2F doors + exterior stairs onto 1F wing roofs; `Atriums.addExteriorCatwalks` links nearby multi-storey buildings with railed 2F grate catwalks. |
| **F6 Openings** | Each opening has one purpose. Windows follow the wall they occupy. | `finishFrontages` joins panes around unobstructed corners only when both walls have glass at the same height. Floor edges follow the same curve. Half windows retain the opening axis. |
| **F7 Edges** | Every drop of 2+ from a walkable deck has a continuous railing, wall or parapet, except at stairs, ladders, doors and designed drops. | `guardDrops` puts a railing on the deck edge only where the walkway stays connected around it. |
| **F8 Roads first** | Lay out roads and driveways before vehicles. Keep traffic lanes open and give parked vehicles an exit. | Round clear 2 × 2 sidewalk corners at each road elevation. Paired steps can bridge a two-cell grade beside a road. `enforceVehicleAccess` replaces boxed-in vehicles with wrecks. |
| **F9 Enclosures** | Fences, chain-link, hedges and low walls are whole runs that close a side or a lot, joined by corners, with one gate per side. | Corner pieces (`*_corner_nw` …) merge where two sides meet; templates draw complete perimeters; lone single pieces are pruned. |
| **F10 Real proportions** | Props use real sizes converted to cells. | Cars occupy 4 × 2 cells and benches occupy 2 × 1. Seeded lawns leave paths through public courts. |
| **F11 Closed world** | The playable edge is closed by story props, never a bare map edge. | `planClosures`: a jersey barricade with steel posts and cordon tape across every road that runs on into the ring or off a closed edge. The client's `WorldRing.js` draws the city beyond: carried-on roads, pavements, low-to-tall blocks with lit windows, a wrecked bus or a rubble slide past each closure. |
| **F12 Interior-only maps** | Ceilings never block the camera, and there are no windows to the outside. | The `vault` material is a faint shell that is never cut away (render kind `ghost`). `interiorOnly` maps never zoom out to the roof cut. |

## Map families added or changed

- **Sewer Network**: 48 × 40 with 6 chambers. Every chamber and culvert lies on the start → goal route or on the one flank loop. Culverts are brick (no chain-link windows), 5 wide with 3 walkable cells. Chambers have a stepped barrel vault.
- **Lab Descent** (`lab_descent`, theme *Facility*) uses a 32 × 32 footprint. Start in the embassy parking lot and cross directly into reception on the same level (z 10). The freight hatch behind reception drops into Analysis (z 7). Either side stairwell leads through Cold Storage (z 4) to the Atrium (z 1). The upper research floors have a glazed circular opening with no bridge or central floor. Each seed changes the orientation, glass partitions, islands and equipment banks. Keep the shaft landing, both runs of each switchback and the approaches clear. The floor selector lists the four playable levels and stops at the atrium.
- **Skirmish rotation** uses 11 layouts from `SKIRMISH_IDS`. Campaign operations and developer tools still read the full `PLOT_IDS`. The college and the larger specialist layouts are outside the rotation.
- **Street districts** use Wave Function Collapse to choose neighboring districts and parcel footprints. The generator reserves access, shapes planted courts, places flat-roofed buildings and resolves furniture against the remaining space. Dedicated complexes can omit the street network.
- **Metro Central** uses a second adjacency solve for the two concourses. The middle parcels face a ticket or information booth. Parallel stairs link the halls, platforms and mezzanine. The design draws on the ticket hall and circulation at [Tottenham Court Road](https://www.hawkinsbrown.com/projects/tottenham-court-road-elizabeth-line/).
- **Medical District** reserves a 3 × 3 parcel group for a 21 × 19 hospital. One ambulance drive runs beside the garden courts, informed by [Columbia Memorial Hospital’s site plan](https://www.zgf.com/work/7498-columbia-memorial-hospital).
- **Alpine outpost** removed. Old `Alpine` sites fall back to Hillside.

## Replaying a skirmish audit

Run `node tools/mapgen/skirmish-audit.mjs 901554 4` for four rounds over every skirmish family. Append `--all` to include the campaign layouts. Each round rotates the objective and vertical flow and samples the seed, force level and time of day. Omit both numbers to sample a fresh seed for one round. The log includes the starting seed and the full options for any failure.

The audit checks spawn separation, connected curved panes and the mission gates. Hold and extraction zones need enough reachable positions for the required squad members. Flat street maps must offer a route to the target room without ladders, vaults or jumps. When a terrace pad is the destination, the route test measures the approach to that pad.

## Adding a rule

1. Add it to `FORMULA` with a one-sentence `text`.
2. Write an `audit*` function returning the offending cells. Draw them in `client/src/debug/MapPreview.js`.
3. If the generator should fix it rather than reject the map, add an `enforce*` / `guard*` pass and call it where the
   data it needs is final (roads → vehicles, compile → railings).
4. Test it in `shared/mapgen/plan19.test.js` (or a new plan test).
