# Codebase Context Reference

This document consolidates the architectural contracts, conventions, algorithms, and operational invariants across `shared/`, `client/src/`, `server/src/`, and `tools/` (see also [MAP-FIRST-ARCHITECTURE.md](./MAP-FIRST-ARCHITECTURE.md) and [CONNECTED-SURFACES.md](./CONNECTED-SURFACES.md)).

## 1. Coordinates & Voxel Store (`shared/voxel/`)

- **Voxel Grid Convention**: `x` (east), `y` (south), `z` (up). Voxel `(x, y, z)` occupies `[x, x+1) × [y, y+1) × [z, z+1)`. A standing unit occupies cell `(x, y, z)` representing its supporting floor voxel, with feet at height `z + 1 - surfaceDrop`.
- **Three.js Mapping**: World voxel `(x, y, z)` maps to Three.js `(x, z, y)` (Three.js `Y` is up). Horizontal yaw pointing local `+X` toward voxel `(dx, dy)` is `Math.atan2(-dy, dx)`; pointing piece back (`-Z`) toward `(dx, dy)` is `Math.atan2(-dx, -dy)`.
- **`VoxelStore.js`**:
  - Dense `Uint8Array` material IDs + `Uint16Array` HP (`HP_INF = 0xffff`), chunk size `CHUNK = 16`.
  - Tracks `squareCorners` (straight-edged legacy/square buildings), `curveCells` (2×2 diagonal curves in `DoubleTileCurves.js`), `windowOpenings`, `vehicleCollision`, `scars` (`"x,y,z"` destroyed cells), `scorch` (`1..3` intensity), `rooms` (`Int16Array`, `-1` outdoors), and `surfaceCache` / `profileSurfaceCache`.
  - Any `set()` bumps `version` and dirties neighboring chunks along chunk boundaries (`0` and `CHUNK - 1`).
- **`Materials.js`**:
  - Preserves numeric `MAT` IDs (fixture hashes in `vertical.test.js` depend on ID order).
  - Defines `RESISTANCE` (round penetration thresholds; `Infinity` for solid stone/concrete/earth slabs; `6` for hard half-cover steel railings), `SOLID_WALL_KEYS`, `coverWeight`, elemental vulnerability (`ELEMENT_VS_FAMILY`), and walkability (`walkable: false` for thin walls/low cover so units vault 1-high obstacles rather than standing on them; pitched `roof` is non-walkable while flat slabs are walkable).
- **`ConnectedShapes.js` & `Cover.js`**:
  - Walls (`0.4` thick) and grouped cover (`BANDS`) share identical 2D polygons across `ConnectedPieces.js`, `Cover.js`, and `Ballistics.js`.
  - `railingMask` connects inline to adjacent `RAILING_ANCHOR_KEYS` (walls, concrete abutments, jersey barriers, posts, fences) without side-branching into parallel walls; `railingEdgeOffset` shifts edge railings `±0.22` toward open drop-offs while mitering 90° corners.
  - `coverToward` / `coverAgainst` trace a 5-ray body-width band (`±0.38, ±0.19, 0`) at waist (`z + 1`) and head (`z + 2`); `hardCoverAgainst` / `softToward` compare material `resistance` against standard 5.56 rifle energy (`6`).
- **`Destruction.js`**:
  - `damageVoxel`, `explodeVoxels` (radial falloff + breadth-first chain explosions capped at `maxChain = 8`), `scorchBlast`, `groundFloorLevels`, and `settleUnsupported` (steel `supportGroups` check posts/columns/anchors independently; hanging foliage/ladders/doors/railings never support structural loads).

## 2. Traversal, Ladders & Combat (`shared/world/`, `shared/battle/`)

- **`PathSearch.js` & `TraversalRules.js`**: Supports flat walking, ±1 stairs/slopes, 1-cell vaulting over half-cover (`canVault`), one-storey jumps down (`canJumpDown` blocked by railings/walls), and vertical ladder columns.
- **`LadderAttachment.js`**: Every ladder column requires one consistent solid backing face (or a valid `supportGroups` grate landing mount on fire escapes).
- **`Battle.js`, `Ballistics.js`, `Peek.js`, `EnemyAi.js`, `FlushAi.js`, `WatchPreview.js`**:
  - Deterministic PRNG & lockstep co-op execution (`CONTENT_CONTRACT` in `shared/session/ContentContract.js`, synced via `npm run content:sync`).
  - Segmented body parts, Will/Stress, action points + movement-only reserve AP (`moveOnlyAp`), tactical step-out around cover (`Peek.js`), recoil & trajectory cone (`Ballistics.js`), enemy target/flank evaluation (`EnemyAi.js`), cover demolition (`FlushAi.js`), and multi-unit overwatch zones (`WatchPreview.js`).

## 3. Procedural Map Generation & Missions (`shared/mapgen/`, `shared/mission/`)

- **Pipeline Stages**: `PlotCatalogue` (16 plot families including enclosed `sewer_works` [`Sewer`] and open-horizon `tunnel_pass` [`Tunnel`]; plots marked `openEdges: true` omit outer perimeter edge walls) → `Generator` (keeping ground road exits open without transverse `barricade` roadblocks on generated maps) → `ExteriorSolver` (hierarchical district → lot → bay WFC with straight `roadLotCells` carriageways and anchored pockets) → `TerrainFeatures` (lot terraces, constant-`roadDz` flat roads with `road_scaffold` pure-asphalt decks on monolithic `road_scaffold_bent` piers, `road_cutout` retaining trenches, `road_tunnel` roofed tunnels, vertical-only `climb_pipe`/`ladder` road climbs, continuous `MAT.jersey` road-block edge barriers, non-blocking reserved terrace stairs [`stairSolid`/`stairApproach`], wide railed canals, and arched sewer culverts with `grate` bridges) → `HighwayOverpass` (high `deckZ = G + 6` pure-asphalt span, one-piece sidewalk-straddling `highway_portal_bent` bents leaving ground lanes clear, continuous `MAT.jersey` edge/median barriers, sidewalk climbing pipes, gantry lights/signs, open highway ends) → `MetroTrack` (elevated twin-track viaduct, dark-tile platforms, transit barriers, parked train car) → `CorridorBridges` (highrise walkways) → `ExteriorCompiler` (deterministic architectural prop placement with zero boulders/scatter) → `StoreyCompiler` → `InteriorPlanSolver` & `OperationDesigner` (`<= 3` rooms/floor, `<= 2` furniture sets/room) → `BuildingMeld` → `PropRules` → `Critic` & `Gates`.
- **Seamless Building Melding (`shared/mapgen/BuildingMeld.js`)**: `meldBuildings` / `meldAdjacentBuildings` runs across `ExteriorCompiler`, `MixSolver.mergeShells`, `District.fillDistrict`, and `MissionCommon.finalizeMission` whenever buildings share a flush seam of length ≥ 3. Merged/winged pairs (`mode: 'open'`) open their interior seam completely (**0** parallel walls, **0** double doors or connector-wall pockets), assigning continuous floor slabs and `store.rooms` / `room.cells` to eliminate empty unassigned voids. Non-merged touching buildings and tiles adjacent to closed rooms (`gameplay === false`) or stairs resolve cleanly to **1** shared solid party wall (`mode: 'single'`, kept on the taller building), pruning trapped windows, seam-side doors, wall decor, and redundant roof parapets. `BuildingView.update` synchronizes cutaway floors across melded siblings.
- **Street Furniture & Prop Rules (`shared/mapgen/placement/`)**: Streetlights follow curb arc-length spacing; `PropRules` and `ExteriorCompiler.compilePiece` enforce flat ground, door-apron clearance, stair-approach clearance, and architectural edge anchoring (`kerb`, `wall`, `edge`) with zero boulders or ad-hoc scatter; `StreetDressing` aligns facade signs, sconces, and awnings to opaque walls.
- **Authored Scenarios & Fixtures (`shared/mission/`, `shared/session/TestGround.js`, `Scenarios.js`)**: Includes `BurgerDistrict` fixture (`&fixture=1`), `ProvingGrounds`, `ArchitectureYard`, `PrisonBlock`, `SkyscraperRooftop`, `HighriseBridge`, `Harbor`, `LargeDistricts`, `TestGround`, and campaign theater (`CampaignState.js`).

## 4. Rendering, Kit & UI (`client/src/`)

- **`ChunkMesher.js`, `VoxelView.js`, `RoadMarkings.js`, & `BuildingView.js`**: `CHUNK = 16` buffered chunk meshes, world/face PBR textures + procedural `SurfaceFinish.js` (`continuous-surface-v5-` fragment shader with vertex normals and `hiFade` derivative antialiasing), `TERRAIN_CUES` (`uGrid`, `uRim` defaulted off), multi-surface `RoadMarkings` under `road_tunnel` roofs, `FloorCutaway` & `BuildingView` dynamic floor/tunnel roof slicing, and `ConnectedWater.js` unified water/ice surface meshing.
- **`KitLibrary.js`, `KitPieces.js`, `ModernPieces.js`, `RailingPieces.js`, `ConnectedPieces.js`, `ArchitecturePieces.js`, `TrafficPieces.js`, `StreetPropPieces.js`, `VehiclePieces.js`**: Procedural + baked `.glb` tileset with explicit preload overrides in `KitLibrary.load()` for updated modular railings (`highway`, `canal`, `transit`, `industrial`), grounded ladders/pipes (`ladder_foot`, `climb_pipe_foot`, `ladder_wall_brace`), sculpted props (`column`, `crate`, `jersey`, `dumpster`, `hvac`), road signs, and lights.
- **`LanternLights.js` & `MissionBackdrop.js`**: Static pooled point lights in night/noir scenes (zero camera-pan popping) paired with 2D horizon skyline backdrop cards.
- **`Game.js`, `CameraRig.js`, `CutInDirector.js`, `AimController.js`, `Overlays.js`, `TilePicking.js`, `Hud.js`, `DispatchScreen.js`, `TestGroundPanel.js`**: Main battle loop, Phoenix-Point-style 3rd-person aim & dual-ring reticle, smooth camera framing (`near = 0.85, far = 450`), ray picking (`pickVisibleTile` / `pickReachableAlongRay`), tactical zone contours, and HUD.

## 5. Server & Tooling (`server/`, `tools/`)

- **`server/src/`**: Colyseus co-op server (`index.js`, `Room`, `LobbyRoutes.js`, `MissionBuilder.js`, `MissionWorker.js`) running alongside the client at `http://localhost:2567/`.
- **`tools/`**:
  - `npm run content:sync` / `content:check` (`tools/net/content-contract.mjs`): computes SHA-256 contract hash over `shared/**/*.js`.
  - `tools/docs/gen_mechanics_tables.mjs`: regenerates Markdown tables in `docs/mechanics/` directly from `shared/content/` and `shared/voxel/`.
  - `tools/kit/bake_tileset.mjs`, `tools/art/*`, `tools/mapgen/*`, `tools/sim/*`.
