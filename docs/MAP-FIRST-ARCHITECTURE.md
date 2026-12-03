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
  - Active ground road exits on map borders remain unblocked (`planEdges` skips generated road runs; `ExteriorCompiler` populates `backdrop.roadExits` from open road corridors; `Gates.checkV3Gates` exempts open road-exit asphalt border cells).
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
