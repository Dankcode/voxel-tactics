# PLAN-30: sixteen rebuilt sites, smaller and simpler (2026-12-24)

Reference for how to change them: `docs/BUILDING-SYSTEM.md` in the repo.

## What changed
- Skirmish has 16 sites on the shape-based building system. New: Exchange Undercity (roof, offices, street, sewer), Sewer Network, Black-Site Prison (3 floors), Highway Overpass, Drainage Canal, Cartel Compound, Airfield. Rebuilt again: the nine from PLAN-29.
- Sites are no longer converted from the old block plan. Each is a recipe (roads, plots, kit buildings, ordered props, story scene) in `shared/build/SiteRecipes.js`. Building kit: `BuildingKit.js`. `FromPlan.js` is gone. `legacy: true` still gives the old block map.
- Playable size about 48 x 38 m (was 56 x 48). Roads 5.6 m. Few rooms, wide archways or glass instead of door after door. Three floors only in the main building.
- Homes: square boxes keep square corners; a cylinder may be joined on. Wide rounded facilities and residences with second floors, roof terraces and roof bridges.
- Props: pairs, rows, or a scene (roadblock, crash, wreck with rubble, supply stop, rift crystals). A prop that would block a door, stair or ladder is dropped with its pair.
- Movement back to the original: `moveScale` 1.5 -> 1. The tutorial breacher starts nearer the door because of it.

## Kept for the splat test
Pharmacy (Suburb `b2`), office (Downtown `objective`) and clinic (Medical `objective`) are the same buildings as in the blank-rooms kit, now on every seed (`KeptBuildings.js`). Their positions on the map changed; their inside did not.

## Results
AI against AI, three seeds a site: most battles end in 4-19 rounds; a few reach the 20-round limit with one survivor hiding. No floating units; the co-op copy gives the same result.

## Still on blocks
Campaign sites viaduct, hillside, tunnel, outpost, border, village.

## Idea, not built
Room clearing: stacking on a door shows what is inside (Scan), or a one-action "clear room" for a small room with no enemies seen.
