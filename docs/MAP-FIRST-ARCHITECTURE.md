# Map-First Architecture

The game models the map as a continuous 3D sculpted environment first and adapts the tactical grid, units, overlays, road markings, destruction geometry, and placed props to follow that continuous map surface.

## Continuous Surface Field (`shared/world/MapSurface.js`)

`buildMapSurface(store)` / `ensureMapSurface(store)` derives a `(W + 1) × (D + 1)` heightfield from `store` without altering `store.mat` or `store.hash()`:

- **Ground Layer Discovery (`groundZ`)**: Scans upward from `z = 1` per `(x, y)` column until leaving contiguous solid terrain (`TERRAIN_KEYS`). Upper building slabs, bridges, elevated overpasses (`deckZ = G + 6`), and elevated metro viaducts (`trackZ = G + 5`) sit above open-air underpasses and remain distinct from ground topography.
- **Boundary & Feature Pinning (`pinned`)**: Vertices are pinned at map perimeters, steep drops (`maxZ - minZ >= 2`), water/ice/canal walls, building walls/interiors (`roomAt >= 0`), doors/windows, stairs, ladders, railings, `curveCells`, and `scars` craters so structural foundations, retaining walls, canals, and breached rims stay crisp and flush. All road surfaces (`ROAD_KEYS`: `asphalt`, `road_mark`, `road`, `road_slope`, `cobble_slope`) are force-pinned (`terrainFlags = 2`, `forcePin = true`) at `z + 1` so roads stay strictly flat across every elevation band.
- **Terrace & Pad Grading**: Multi-tile non-road terraces (`hillside_avenue`, `tunnel_pass`), and elevated pads smooth across 4 iterative neighbor passes so 1-voxel steps become continuous flowing grades without pulling flat road decks into reversed slopes.
- **Organic Natural Relief**: Unpinned vertices bordered exclusively by natural materials (`NATURAL_KEYS`: `lawn`, `grass`, `forest_floor`, `soil`, `sand`, `snow`, `gravel`) receive subtle deterministic value-noise relief (`±0.11`) away from roads and structures.
- **Flat-Grade Roads, Scaffolds, Cutouts & Tunnels (`shared/mapgen/TerrainFeatures.js`)**: Generated maps keep roads flat at a constant `roadDz` height. Lower surrounding terrain carries `road_scaffold` decks supported by concrete piers, crossbeams, and highway railings; higher terrain cuts `road_cutout` retaining banks along the shoulder; deep terrain (`bankDz - roadDz >= 3`, as in `tunnel_pass`) forms roofed `road_tunnel` segments with portal headers, interior `MAT.lantern` lighting, multi-surface lane paint (`RoadMarkings`), and automatic `BuildingView` roof cutaway when inspecting or entering the tunnel.
- **Queries**:
  - `isTerrainCell(x, y, z)`: True for open-sky outdoor ground tiles using the continuous surface.
  - `cornerHeight(vx, vy, z, drop)`: Returns corner height including `RenderTable` recess `drop`; force-pinned road/boundary vertices return `Math.abs(raw - (z + 1)) <= 0.01 ? raw - drop : z + 1 - drop` to prevent adjacent lower/higher cells from inverting road/cliff corners.
  - `heightAt(wx, wy, z, dropFn)`: Bilinearly interpolates exact continuous height at any `(wx, wy)` world coordinate.
  - `cornerNormal(vx, vy, z)`: Central-difference normal for smooth hill shading.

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

## Rounded Maps, Curves & Sculpted Assets

- **Circular Cul-de-Sacs & Multi-Elevation Road Rounding**: `roadLotCells` in `shared/mapgen/ExteriorSolver.js` shapes dead-end turnarounds as circular loops (`(cx - 3.5)² + (cy - 3.5)² <= 3.15²`). `roundRoadCorners(..., { allLevels: true })` in `shared/voxel/DoubleTileCurves.js` applies two-tile road junction curves across every terrace height in generated maps (`ExteriorCompiler.js`).
- **Curved Modern Buildings**: Eligible modern non-wing buildings (`w >= 7 && d >= 7`) opt into `rounded: true` (`curveBuildingCorners`), with door, stair, roof ladder, and fire-escape cells protected in `DoubleTileCurves.js`.
- **Sculpted Geometry**: Non-blocky pieces in `client/src/render/kit/ModernPieces.js` and `KitPieces.js` (`column`, `crate`, `jersey`, `dumpster`, `hvac`, `escape_rail`, `stair_rail`, `ladder*`, `climb_pipe*`, `RailingPieces.js`) are explicitly preloaded in `KitLibrary.js`.
