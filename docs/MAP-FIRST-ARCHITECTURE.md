# Map-First Architecture

The game models maps around clean, flat voxel terrain blocks and straight architectural road corridors while keeping 3D rounded destruction craters, articulated tileset pieces, and voxel-accurate traversal.

## Flat Voxel Surface Field (`shared/world/MapSurface.js`)

`buildMapSurface(store)` / `ensureMapSurface(store)` exposes the `(W + 1) × (D + 1)` ground heightfield (`groundZ`) without warping or waving flat grounds:

- **Ground Layer Discovery (`groundZ`)**: Scans upward from `z = 1` per `(x, y)` column until leaving contiguous solid terrain (`TERRAIN_KEYS`), keeping upper building slabs, bridges, elevated overpasses (`deckZ = G + 6`), and elevated metro viaducts (`trackZ = G + 5`) distinct from ground topography.
- **Crisp Block Ground (`isTerrainCell() => false`)**: Ground tiles render flat on level voxel planes at exact `z + 1 - drop` without sinusoidal organic bumps or smoothed slope distortion across roads, lawns, or plazas.
- **Flat-Grade Roads, Scaffolds, Cutouts & Tunnels (`shared/mapgen/TerrainFeatures.js`, `HighwayOverpass.js`)**:
  - Generated maps keep every road strictly flat at a constant `roadDz` height. Lower surrounding terrain carries `road_scaffold` pure-asphalt decks supported by monolithic one-piece `road_scaffold_bent` concrete trestles; elevated highways (`HighwayOverpass`) span end-to-end on one-piece `highway_portal_bent` concrete straddle bents whose legs stand strictly on the north/south sidewalks (`legNorth`, `legSouth`) so the ground road underneath stays completely unblocked.
  - Overhead highway decks and `road_scaffold` decks use pure `MAT.asphalt` carriageway surfaces with no concrete walkways or pedestrian sidewalks on top, and are bounded continuously by concrete `MAT.jersey` road-block barriers (rather than metal `MAT.railing` or transverse road-exit lane barricades). Higher terrain cuts `road_cutout` retaining walls bordered by `MAT.jersey` edge blocks, and deep terrain (`bankDz - roadDz >= 3`, as in `tunnel_pass`) forms roofed `road_tunnel` segments with portals, interior `MAT.lantern` lighting, multi-surface lane paint (`RoadMarkings`), and `BuildingView` tunnel roof cutaway.
  - Road access uses vertical climbing columns (`climb_pipe` mounted to outer `road_scaffold`/overpass sidewalk piers and `ladder` on `road_cutout` retaining walls) with zero road staircases.
  - Active ground road exits on map borders remain unblocked (`planEdges` skips generated road runs; `ExteriorCompiler` populates `backdrop.roadExits` from open road corridors; `Gates.checkV3Gates` exempts open road-exit asphalt border cells). Every generated operation plot family (`PlotCatalogue.js`) sets `openEdges: true`, so map borders never spawn outer perimeter fences/facades/walls that merge into adjacent buildings.
  - Non-road terrace staircases reserve both stair treads (`stairSolid`) and walk-up/walk-off buffers (`stairApproach`) so adjacent stairs never block each other's approaches.
- **Queries**:
  - `cornerHeight(vx, vy, z, drop)` and `heightAt(wx, wy, z, dropFn)`: Return crisp flat height `z + 1 - drop`.
  - `cornerNormal(vx, vy, z)`: Returns upright `[0, 0, 1]`.

## Contoured Terrain & True 3D Rounded Destruction (`client/src/render/ChunkMesher.js`)

- **`emitContouredTerrain`**: Renders outdoor ground tiles with per-corner `MapSurface` heights and smooth vertex normals (subdivided around the cell centroid when non-coplanar, flat single quad when planar). Vertex colors depend solely on world corner `(vx, vy, h)` so shared vertices remain seamless across chunks and adjacent cells. Exposed kerb sides (`asphalt` `-0.13`, `lawn` `-0.05` below sidewalks/plazas) follow the exact corner heights along hills, and `road_slope`/`cobble_slope` blend directly into the continuous `asphalt`/`cobble` buffer.
- **`emitDestructionHole`**: For every scarred empty cell in `store.scars`:
  - **Concave Corner Spandrels**: Where two orthogonal floor/ground neighbors and their diagonal survive, builds an 8-segment organic curved corner fan (`radius = 0.50 - 0.08·sin(2θ) + 0.028·sin(5θ + φ)`) inscribed smoothly across the hole so a 1×1 breach reads as a 32-segment rounded hole and multi-cell craters round at all outer corners.
  - **3D Inner Fracture & Crater Funnel Walls**: Building floor/roof slabs (`isSlab`) extrude vertical inner fracture faces (`SLAB_THICK = 0.2`) plus rounded underside spandrels when visible from below. Ground craters extrude inward-sloping dished funnel walls down to `z + 0.02` in darkened broken earth/rubble shading.
  - **Undulating Multi-Cell Crater Lips**: Straight edges bordering multi-cell openings emit subdivided organic broken lips and rubble bevels rather than grid-straight cuts.
- **Flush Drop-Aligned Decals (`client/src/render/DamageDecals.js`)**: `collectBreaches` (`a === 2`) and `faceMatrix` (`dz > 0`) account for `renderFor(key).drop` so floor breach fillets and scorch marks sit flush on recessed asphalt/lawn surfaces.

## Map-Conforming Tile Mechanics

- **Surface Sampling (`client/src/render/Ground.js`)**: `surfaceHeightAt(wx, wy, z)` and `overlayHeightAt(wx, wy, z)` (water drop clamped to `0.18`) expose exact bilinear ground height (`MapSurface`) while falling back cleanly to `z + 1 - groundDrop(...)` on upper slabs, stairs, water, and headless tests.
- **Tactical Overlays (`client/src/render/Overlays.js`)**: `tileMesh`, `zoneBorderMesh`, `showPath`, `setHover`, and `showTutorialSpot` sample per-vertex heights via `overlayHeightAt` so move zones, contour rims, path ribbons, and hover tiles drape seamlessly across hills and road slopes.
- **Units, Paint & Placed Assets**:
  - `UnitView.setCell` positions characters and vehicles via `surfaceHeightAt(x + 0.5, y + 0.5, z)`.
  - `RoadMarkings` projects lane dashes and crosswalk vertices vertically onto `surfaceHeightAt(px, py, z) + 0.015`.
  - `KitView` grounds outdoor props, vehicles, trees, lamps, railings (`emitRailing`), and ladder/pipe footplates (`ladder_foot`/`climb_pipe_foot`) via `groundDzAt(...)` against `MapSurface`.

## Straight Roads, Crisply Blocked Buildings & Sculpted Assets

- **Straight Carriageways & Block Architecture**: `roadLotCells` in `shared/mapgen/ExteriorSolver.js` keeps streets and dead-end road lots as straight carriageways without circular asphalt blobs. Generated operations compile crisp rectangular buildings without random `roundRoadCorners` or corner warping in `ExteriorCompiler.js`. (`DoubleTileCurves.js` remains available for authored fixtures like `ArchitectureYard`.)
- **Architectural Prop Placement & Interiors**: Generated maps exclude random `boulder`/`rubble`/sidewalk scatter; `ExteriorCompiler.compilePiece` and `dressBiomeFeatures` enforce uniform flat ground, clear door aprons, non-road stair approach reservations (`stairSolid`/`stairApproach`), and `PropRules`-matching architectural edge anchors (`kerb`, `wall`, `edge`). `OperationDesigner` and `FurnishSolver` cap rooms to `<= 3` per floor and `<= 2` furniture types per room with zero indoor debris/papers clutter.
- **Sculpted Geometry**: Non-blocky pieces in `client/src/render/kit/ModernPieces.js` and `KitPieces.js` (`column`, `crate`, `jersey`, `dumpster`, `hvac`, `escape_rail`, `stair_rail`, `ladder*`, `climb_pipe*`, `RailingPieces.js`) are explicitly preloaded in `KitLibrary.js`.

## Roof/Slab Seepage Prevention, Interior Finishes & Clean Room Layouts

- **Clean Roof/Floor Slab Spandrels (`KitView.js`, `ChunkMesher.js`, `StoreyCompiler.js`)**:
  - `slabWallInfo` splits walls below a building slab (`belowKey`/`belowMask`) from walls continuing above (`aboveKey`/`aboveMask`). Under-slab terminated walls render at `sy = 0.795` (stopping strictly beneath slab underside `B = z + 0.80`) with zero `joined_cap`/`square_cap` pieces on slab cells, while continuing upper walls/parapets emit only `{ dz: 0.795, sy: 0.203 }` spandrels with a `0.315` slab inset so no partition or parapet edge Z-fights or pokes through roof floors.
  - Pitched-roof buildings (`b.roof === 'pitched'`) skip perimeter `top + 1` parapet walls in `StoreyCompiler.js` and clamp eave soffit walls (`case 'roof'`) to `sy = 0.32`.
- **Distinct Exterior vs. Interior Wall & Floor Finishes (`ConnectedPieces.js`, `KitLibrary.js`, `KitView.js`, `SurfaceFinish.js`, `StoreyCompiler.js`)**:
  - Room-facing (`store.roomAt >= 0`) sides of non-plaster perimeter/under-slab walls automatically emit `interior_liner_*` drywall panels + baseboards (`interior_wall` / `interior_trim` slots shaded with the clean matte `plaster` roller finish, separate from weathered exterior `stucco`/`brick`/`concrete_wall`/`siding`).
  - All interior partition walls compile to `MAT.plaster`, and room floors vary cleanly by room programme (`ceramic` wet rooms, `carpet` offices/bedrooms, `tile_dark` retail/lobbies/dining, `stone_floor` workshops/warehouses, `oak_floor` living/units/halls).
- **Simple Rectangular Rooms (`shared/mapgen/InteriorPlanSolver.js`)**:
  - Replaces irregular polyomino/L-hallway WFC regions with axis-aligned guillotine rectangular partitioning around the rectangular stair `core`, enforcing non-stair joint reachability (`hasPassableJoint`) so rooms contain zero 1-tile jagged corners or pockets while preserving multi-door connectivity and seed diversity.
- **Enemy-Turn Camera Restore (`client/src/Game.js`, `client/src/render/CameraRig.js`)**:
  - `Game.saveTurnCamera()` snapshots the player's camera angle (`yawTarget`, `pitchOffsetTarget`, `distanceTarget`, `mode`, preserving pre-observation angle when clicking an observation before ending turn) whenever `endTurn()` submits or `onTurn({ side: 'enemy' })` begins. When the enemy turn completes, `restoreTurnCamera()` calls `CameraRig.restoreView()` to glide both position onto the player unit and full orientation (`yaw`, `pitch`, `distance`, `mode`) back to the player's original tactical view.

## Tactical Combat, Lighting, Map Overhaul & HUD Clarity (2026-12)

- **Automated Cover Step-Out & Specific Intent Validation (`Ballistics.js`, `Battle.js`, `EnemyAi.js`, `Reasons.js`)**:
  - `chooseThrowOrigin` extends shot step-out (`stepOutTiles` 2-ring `via` corner wraps) to thrown grenades/gadgets, and `Battle.doThrow` emits `peek`/`peekBack` step-outs around obstructed cover while `EnemyAi.gadget()` filters out blocked throws via `throwArc(...).ok`.
  - `Battle.validate()` splits legacy `'bad_intent'` returns into descriptive codes (`magazine_full`, `no_reload_needed`, `invalid_peek`, `invalid_target`, `wrong_weapon`, `invalid_tile`, plus `Reasons.REASONS.bad_intent`).
- **Physical Continuous Lighting & Canal/Floor Visibility (`LightField.js`, `ChunkMesher.js`, `VoxelView.js`, `LanternLights.js`)**:
  - Removed `z < datum` blackness from `LightField` so sunken canals stay sunlit/sky-lit outdoors, and added `LightField.samplePoint(px, py, pz)` for per-vertex trilinear skylight/fill sampling + smooth Euclidean emitter falloff in `ChunkMesher`, eliminating tile-grid light banding. Expanded the pooled practical-light budget (`LanternLights` `count = 32`, `decay = 1.6`, static `scan()` assignment).
- **Floor Camera Sync, Zoom Lock & Floor-Scoped Movement (`Game.js`, `BuildingView.js`, `TilePicking.js`, `Overlays.js`)**:
  - `Game.select()` focuses the active soldier's floor (`focusFloor(..., { force: true })`) on Z as well as XY; `zoomMap()` preserves manual floor locks (`levelSource === 'manual'`) and upper-floor unit locks (`unitCutLevel > datum + 3`) while auto-zoom steps cleanly down to Floor 1.
  - Fixed `BuildingView` Floor 2+ ceiling cutaway visibility, allowed ray picking to reach lower canal/ladder tiles through thin railings (`TilePicking.js`), and scoped `refreshRange` + `Overlays.showZones` to the unit's floor + stairs up to 1 boundary preview tile on adjacent levels with portal scroll rings.
- **Wide Interiors, Clean Skybridges, Rounded Curbs & Plaza Props (`OperationDesigner.js`, `InteriorPlanSolver.js`, `FurnishSolver.js`, `CorridorBridges.js`, `DoubleTileCurves.js`, `ExteriorCompiler.js`, `StreetLighting.js`)**:
  - Enforced `minSide = 2` wide rooms with zero isolated mid-room pillars, richer prop-based cover (`0.24 + 0.1 * clutter`), uncluttered double-door skybridges (clearing stray glass/barriers), rounded street/desert road curves (`roundRoadCorners` across `asphalt`, `road`, `cobble`, `sand`), plaza-centered fountains, and curb-only straight-segment street lights.
- **Dedicated Metro Station, Wide Overpasses, Interior Sewer & Arena Reworks (`MetroTrack.js`, `HighwayOverpass.js`, `TerrainFeatures.js`, `PrisonBlock.js`, `SkyscraperRooftop.js`, `HighriseBridge.js`)**:
  - `highway_overpass` & `highway_viaduct` widen overpasses to 8 tiles (`legNorth..legSouth`, 0 mid-deck jersey walls) while keeping monolithic sidewalk piers and pure asphalt top decks.
  - `metro_line` now builds an interior dedicated **Metro Central Station** (`48×40`, `0` filler houses) featuring a North Ticket Hall + glazed security/ticket office, fare-gate cover islands, recessed twin track beds (`trackZ = datum - 1`) with 2 staggered `metro_car` trains + sleepers/catenary arches + flush end crossings, a wide 7-tile Central Island Platform, a South Baggage & Substation wing, and a 1-storey Mezzanine Loop (`mezzZ = datum + 3`) with dual cross-track overpasses reached via quick 3-step `steel_stair` flights.
  - `sewer_works` builds an interior vaulted subterranean brick/concrete complex with zero surface buildings (`interiorOnly: true`), plus lower-channel `wall_sconce` lights illuminating sunken quays and canals (`canal_district`, `highway_viaduct`, `sewer_works`).
- **Open-Playfield Horizon Backdrop & Street Sign Retention (`MissionBackdrop.js`, `PropRules.js`, `ExteriorCompiler.js`, `StreetPropPieces.js`, `KitLibrary.js`)**:
  - `missionBackdrop` renders 4 UV-mapped exterior `PlaneGeometry` horizon aprons strictly outside `[0..W, 0..D]` instead of spanning a dark horizon sheet across the playable grid, keeping sunken canal/sewer floors completely uncovered when lowering the cutaway below `streetDatum`.
  - `PropRules` adds `cobble` to `ROAD_KEYS`, widens intersection `corner()` scans (`k <= 3`), and allows rounded-curb kerb fallbacks while `ExteriorCompiler` runs `roundRoadCorners` before `dressBiomeFeatures` and excludes curved sidewalk cells so street/speed/stop signs and traffic signals retain cleanly with retroreflective sign materials (`KitLibrary.sign_green`/`sign_blue`).
  - `PrisonBlock` adds a full seed-varied 2nd floor (`z = 4`) + cellblock wall ladders; `SkyscraperRooftop` compacts the uncluttered 7×7 helipad & cleans perimeter railings; `HighriseBridge` removes mid-bridge crate clutter and installs double doors.
- **Streamlined HUD, Observation Tab & Loadout Persistence (`Hud.js`, `TacticalLog.js`, `Overlays.js`, `main.js`, `game.css`)**:
  - Top-right `Finish Turn`; simplified top-center round/phase counter (`Recoil discipline` and mission banner removed from top-center); enlarged `TacticalLog` Observation panel housing a `Mission` briefing tab; `Skip Action` (`Space` hotkey); no idle tip under the character card; throw preview `HP (-dmg)` without `'KILL'`; unclipped `object-fit: cover` portraits; fade-gradient inventory slots; single `▶ Play` launch button without seed numbers on loading badges; and persistent `localStorage` squad loadouts (`fireteam.savedSquad`).
