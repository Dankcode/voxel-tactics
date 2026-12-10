# PLAN-19: Maps built along the line of play, 2-floor rule, richer interiors, sewer and lab maps, UI fixes, match log

Status: implemented 2026-12-11 with the plan's default decisions (D1–D7). The rules are written down in
`docs/MAP-DESIGN-FORMULA.md`.

## Decisions used

| # | Decision | Applied |
|---|---|---|
| D1 | Camera | 4 fixed views (Q/E 90° snaps), pan and zoom. Middle-mouse does nothing, Shift+right-drag pans, the HUD tilt is gone, pitch is fixed at 45°. |
| D2 | Overwatch | A glowing contour on every floor the sector reaches, tagged F1/F2…, with no tile fill. The cone rays stay faint. |
| D3 | Map size | Lots more than one lot from the main line or the flank become the world ring. 50–72 % of the lots stay playable. |
| D4 | Storeys | Objective 3–4 floors, everything else 1–2. |
| D5 | Match log | Kept in memory only. Debug panel → **log** tab → *Copy as JSON*. |
| D6 | Alpine | `winter_outpost`, its lots, its menu entry, its theme profile and its campaign region are removed. The Tunnel Pass keeps the mountain backdrop. |
| D7 | Sewer | 6 chambers, culverts with 3 walkable cells. |

## What changed

| Request | Change | Where |
|---|---|---|
| Build the map around the expected path, shrink it | `planPlayBand`: main line + flank on the lot grid. Ring lots are voided. Every playable block keeps a road. | `shared/mapgen/PlotCatalogue.js` |
| World continues past the arena, closed off by roadblocks/rubble | `planClosures` puts a jersey barricade with posts and tape across every road leaving the band. `WorldRing.js` draws the ring and a 3-lot margin as low-detail city (carried-on roads, pavements, blocks 1–2 floors near the fight and taller further out, lit windows) plus a wrecked bus or a rubble slide past each closure. One merged mesh, about 11k triangles. | `Generator.planClosures`, `client/src/render/WorldRing.js`, `MissionBackdrop.js` |
| Only HQ/objective buildings 3+ floors | `formula-storeys` clamp | `Generator.solveLayoutV3` |
| Lobbies, upper floors overlooking lower ones, catwalks | **Atriums**: in public buildings the largest clear upper room opens over the ground floor, with a glass-railed lip and a gallery round it. An atrium is undone if it would cut the upper floor off its stairs or swallow a whole room. About half the sample maps get one. | `shared/mapgen/Atriums.js` |
| Balconies | 3 × 2 street balconies on 2-floor homes and flats, over pavement only. The window behind becomes the door out. | `Atriums.addBalconies` |
| Railings stopping in the middle | `guardDrops` fills unguarded drops (stairwell sides, skybridge decks) where the walkway stays connected. Grates (fire escapes, catwalks) keep their own kit railings. About 85 % fewer gaps; the rest sit beside stairs or doors. | `DesignFormula.guardDrops` |
| Destroyed road blocks turn into a concrete block decal | Rubble decals are rounded, ragged piles (alpha disc). Props drawn as kit meshes (barriers, planters, walls) get no square decals on their sides. | `DamageDecals.roundPileMask`, `collect` |
| Fountains too small and ugly | Modern basin: low granite rim on the 2 × 2 cover cells, flush apron over the 4 × 4 clear ring, bubbler jets, sheet-water block. | `ModernPieces.fountain` |
| Fences should enclose whole areas | Corner pieces join runs. Yard boundaries have one gate per side. Depot, loading, motor-pool, vacant and construction yards are fully fenced. Lone single pieces are pruned. Stray fence runs on 6 sample maps went from 8 to 3. | `LotCatalogue`, `ParcelTemplates`, `ExteriorSolver.bayCompatible` |
| Cars in places the road can't reach | Audit: 2 of 47 vehicles were boxed in on 16 maps. A boxed-in vehicle now becomes a burnt-out wreck in place, so cover is unchanged. | `DesignFormula.enforceVehicleAccess` in `MapKit.finish` |
| Sewer: windows, roof, size, dead ends, narrow links | 48 × 40, 3 new topologies with 6 chambers each, all on the route or the flank loop. Brick culverts, 3 cells wide. Stepped barrel vault in a new `vault` material drawn as a faint shell that is never cut. | `SewerComplex.js`, `Materials.vault`, `RenderTable`, `MaterialLibrary`, `ChunkMesher.emitGhost` |
| Interior-only maps: see the roof without it blocking the view | `meta.interiorOnly`. Zooming out stops at the top floor cut instead of the roof. | `FloorCutaway.zoomCutLevel` |
| New rooftop → one-way → spiral lab map | **Lab Descent** (`lab_descent`, theme Facility): roof → stair → ground hall → collapsed freight hatch (3-voxel drop, no way back) → three lab levels round a central shaft (glass-railed lip, 4 lab rooms per level, stairs on opposite sides of the ring), with the objective at the bottom. Floor names: Roof / Ground hall / Lab L1 / L2 / L3 · Core. | `shared/mapgen/LabDescent.js` |
| Movement highlight borders glow inwards | An inward glow band (opaque at the edge, clear about 0.4 cell in) on every outside edge, drawn additively. The fills are fainter. | `Overlays.zoneGlowMesh` |
| Explosives show the blast sphere | A transparent fresnel sphere at the detonation point with the real radius. | `Overlays.blastSphere` |
| Overwatch as a line across floors | One contour per floor, with floor tags. | `Overlays.watchMeshes` |
| Inventory: remove the weapons part | The equipment panel shows the primary weapon once (ammo, attachments). No weapon switching. | `EquipmentPanel.js` |
| Debug map preview rework | Debug panel → **map** tab: a layered SVG (ground, buildings by floors, world ring, play lines, closures, atriums and balconies, cover, spawns) with a floor picker and the formula audits drawn where they fail. | `client/src/debug/MapPreview.js`, `DebugTools.js` |
| Movement/shot log for replays | `MatchLog`: per-unit moves, tiles, floors changed, shots, hits/projectiles, headshots, flank hits, damage dealt/taken, kills, plus a per-round record. It carries the contract, map hash and seed for a later replay. `persist` is false. | `shared/session/MatchLog.js`, fed from `EventPlayer.enqueue` |
| Remove alpine | Done (D6). Old `Alpine` sites fall back to Hillside. | various |
| Save the designs as a formula | `docs/MAP-DESIGN-FORMULA.md` + `shared/mapgen/DesignFormula.js` | |

## Bugs found on the way

- `SewerComplex.connectorGeometry` (pre-existing): one branch of the y-axis culvert used the chamber's **x** coordinate
  for its doorway row, so it cut an opening into the map-edge wall at y = 2. That also caused the loose wall stubs the
  support check dropped. Fixed (`[a.y0, a.y0 + 1]`).
- Only the 180°-rotated sewer layouts pass the lane gate: squad spawns fill the start chamber from its top-left corner.
  Sewers now always use that orientation and vary between two 6-chamber ring layouts instead.

## Not done or partial (your call)

1. **Building archetype library** (glass-front HQ with a full-glass ground floor, pillared gothic civic hall, strip mall,
   podium shop with a walkable extension roof and an upper-floor door onto it, parking deck). Only atriums and balconies
   are in. The podium roof needs the wing/roof-door work in `BuildingMeld`/`AccessModules`.
2. **Sideways windows and windows in door frames.** The voxel data is clean on every sample map (0 door/glass overlaps
   in 9 maps; a stricter window-axis rule changed 0 of 1,509 windows), so the bug is in how a kit piece is drawn on a
   particular seed. Send a seed or screenshot and I'll fix that case.
3. **Skybridge/hallway wall overlaps**: not reproduced or changed (only their missing side railings are fixed).
4. **Bigger building footprints**: the band leaves fewer buildings (3–6) but their footprints are unchanged.
5. **Floor strip** for the lab (a list of all floors with units on each). Floors are named and W/S and the cutaway work.
6. **Real-world proportions** for props other than the fountain.

## Test changes made on purpose

- `new-biomes.test.js`: barricades are allowed when they close a road into the ring (`e.closure`). The sewer is 48 × 40.
  The Lab is in the no-surface-buildings list. Sector connectors are required in ≥ 3 biomes (was 4), because the bands
  leave fewer buildings.
- `plan14.test.js`: ≥ 1 merged wing (was 3), for the same reason.
- `floor-cutaway.test.js`: right-drag never rotates or tilts the camera.
- `theater.test.js`: `winter_outpost` must be absent.
- `AGENTS.md`: the "never block road exits" rule now notes the PLAN-19 closure exception.

New tests: `shared/mapgen/plan19.test.js` (13) and `client/src/render/kit/plan19-ui.test.js` (9).
