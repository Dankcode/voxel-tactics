# XCOM 2 map reference, and how our generator maps onto it

Sources studied:
- **MoreMapsPack** (tdDaz): its `XComParcels.ini`, `XComMaps.ini` and `XcomPCPs.ini`, plus the asset name tables pulled from its 21 `.umap` files.
- **Vigaroe's "XCOM 2 Analysis: Map Overview"** (blog copy).
- **80.lv's interview with Justin Rodriguez**, Firaxis senior environment artist, on environment storytelling.
- **A PAX South panel write-up** quoting Brian Hess, Firaxis lead level designer.

Not readable from here: the tumblr map catalogue and the ratzlaff GitHub folder both block automated access.

## 1. The three-layer grammar

| Layer | What it is | Sizes | Our equivalent |
|---|---|---|---|
| Plot | Container map. Fixes roads, rivers and overpasses, the start point, the destination, and parcel sockets with size and zone rules. | Whole map | `PLOT_FAMILIES` + `planPlayBand` + line of play |
| Parcel | A themed "little level", usually a building. Size class, facing, entrance flags, zone types and objective tags. | Small 16×16, medium 16×32, large 32×32 tiles | Lots solved by `solveLayoutV3`; objective lots in `LOT_KINDS` |
| PCP (plot cover parcel) | Road and edge filler: street pieces 8–16 tiles long that carry street cover on both sides. Built in sets of 12–24. | Street width × 8–16 | Bay pieces on road lots + `SectorConnectors` road cover |

**What the parcel config fields mean for us:**
- `eSize` → lot footprint class.
- `eFacing` → the side the front door faces.
- `bHasEntranceE1/N2/...` → which edge sockets connect to paths.
- `arrZoneTypes` → district (Neighborhood, Commercial, Shanty, TroopTransport, Developed, Blacksite_Security, Retail).
- `ObjectiveTags` → which mission objectives the parcel can host (Hack, Recover, SupplyLineRaid, AvengerDefense).
- `bAllowNonObjectiveOverride` → the parcel can also appear as plain filler.

## 2. The asset grammar, as seen in the parcel name tables

- **Walls** come in 3- and 6-tile segments with door and window variants: `CityCWall_3x_FRAC`, `_6x_Door1x`, `_6x_Door2x`, `_3x_Wndw1x`, `_3x_Wndw2x`, `_6x_Wndw4x`. Floors come in fixed slabs (`CityCFloor_3x1`, `_3x2`, `_6x3`, `_9x12`). So building faces are rhythmic: a wall run is a sequence of 3-tile bays, each solid, door or window.
- **Cover** is tagged by height and footprint: `LoCov_1x1`, `LoCov_1x2`, `LoCov_2x1`, `HiCov_1x1`, `HiCov_2x1`, `HiCov_x2`. Cover is always a deliberate, sized object.
- **Vertical pieces** are fixed: stairs `2x3` / `3x2` / `2x1`, plus ladders, roof bridges and catwalks. Every upper level has at least one stair and usually a ladder flank.
- **Story deco** is themed per parcel:
  - Pawn shop: counter, shelves, TVs, toys, posters, beer cases, clock, couch.
  - Homestead: med bed, radio, generator, antennas, lanterns, wire deco.
  - ADVENT security: computers, projectors, torture table, food containers, jail.
  - Graveyard: cabin furniture, chimney, propane tanks, tyre stacks.
- **Grime layer:** char and decals, street debris, grates, manholes, crack decals, weeds, grass edges. Nothing is clean.
- **Roofs** carry vents, AC units, antennas and solar panels: sparse cover on otherwise open high ground.

## 3. What makes the plot types read differently

| XCOM 2 plot | Character | Our replica |
|---|---|---|
| City Center | Dense but few large buildings, max 3 storeys (taller only in the distance), easy roof access, cover on both sides of narrow streets, frozen traffic, security towers | downtown, medical_district, old_quarter |
| Slums | Like City Center but dimmer and grimier; raised highways tower over buildings and their pillars are indestructible climb points | highway_viaduct (interstate viaduct), highway_overpass, hillside_avenue |
| Small Town | Houses with low-value roofs, one or two tall sniper buildings, sparse roof cover, an ADVENT facility as objective | suburb, mountain_village |
| Wilderness | Indestructible cliffs and high ground, rocks and big trees as high cover, rivers | tunnel_pass (mountain tunnel pass), cartel_compound |
| Shanty | Camper vans and container homes with catwalks, consistent roof-edge cover | (future) |
| Sewer / Subway | Segmented by breakable walls; channels impassable except at bridges; steel columns as cover | sewer_works, metro_line |
| Facility / Blacksite | ADVENT walls with door entrances, landing pads, security towers, floodlights | military_outpost, border_crossing, lab_descent |

**Removed as same-y:** retail_strip, embassy (quarter), construction_zone, rail_yard and campus. They all played as "generic downtown with a different objective building".

## 4. Rules we adopt

1. **Plot before parcels.** Topography and the movement route are generated first, then parcels are placed along the route.
2. **Few, large, open buildings.** Merge adjacent building lots into one big building with fewer, larger rooms and open halls, so close-quarter clusters are rare.
3. **3 storeys maximum** for gameplay buildings. A building whose roof is sealed drops to 2 storeys, so no unreachable third floor and roof get built; taller silhouettes belong to the out-of-bounds ring.
4. **Cover is a sized object** (low or high, 1×1 or 2×1), placed on purpose. Street cover runs along both kerbs.
5. **Deco is story, not cover.** It hugs walls on grid lines, never blocks a path, door or crossing, and every parcel gets a type and an occupant story told with props.
6. **Grime everywhere.** Debris, grates, decals and weeds, so no map looks freshly paved.
7. **Grade each map on 10 points; 8 passes** (see `MapGrade.js`).

## 5. How the rules are implemented (PLAN-22)

| Rule | Where | Mechanism |
|---|---|---|
| Plot before parcels | `ExteriorSolver.solveLots` | Lots are weighted by the line-of-play distance field, then `thinBuildings` keeps only the budgeted number of building parcels, preferring large ones 5–16 tiles off the route, and turns the rest into open yards. |
| Few, large buildings | `BUILDING_BUDGET`, lot weights | Multi-lot building parcels weigh 1.25–1.8×, single-lot buildings 0.8×. Attached-wing chance dropped from 55% to 25%. The budget is 3 for viaduct, overpass, tunnel pass and the other open plots, 4 for suburb, harbor, canal and the facility plots, and 5 for downtown, old quarter and industrial (tighter budgets there left the route without enough cover and forced reseeds). |
| Tighter maps | `planPlayBand` | Playable share drops from 50–72% to 42–62% of the lots, trimmed by distance from the main and flank routes. |
| No sealed third floors | `Generator` access stage | A non-objective building given a closed roof at 3+ storeys is capped at 2 (`drop-sealed-storeys` repair). |
| Story deco and grime | `StoryDressing.dressStory` | Wall-hugging deco along building faces is chosen by occupant (residential, commercial, industrial, civic, rural, military). Ground grime is chosen by surface material (cracks, puddles, litter, weeds). Density follows the plot's grime level. Door approaches, spawns and junction clearance are kept free. Everything is visual only. |
| Props out of bad areas | `sweepJunctionProps` | After terrain and connectors are compiled, the junction clearance is recomputed on the final store. Any solid prop still inside it is removed, and so is any free-standing prop pressed against a drop railing. |
| Floors flush with walls | `DoubleTileCurves` | Curved corner floors and aprons share the wall's 1.7 radius, so no floor lip sticks out past a rounded building corner. |
| 10-point grade | `MapGrade.gradeMap` | See the table below. |

### Grade criteria (1 point each, 8 to pass)

| id | Passes when |
|---|---|
| cover | Every outdoor tile is within 6 steps of cover, and at least 22% of outdoor tiles have cover |
| advance | The longest exposed advance is 7 tiles or less |
| sightlines | The median sightline is 4.5–14 tiles |
| flanks | There are at least 2 lanes |
| contact | Spawn is safe and first contact is 12 or more tiles away |
| density | Main buildings ≤ plot budget + 1 |
| scale | Mean footprint ≥ 140 tiles (open-air maps are exempt) |
| clutter | Story deco and grime come to at least 2.5 per 100 reachable tiles |
| depth | At least 3 fighting levels, each with 12+ reachable tiles |
| props | No more than 3% of solid props sit in junction clearance or a door approach |

## 6. Lab rebuild (Facility), from the Embassy Complex concept sheet

| Concept panel | Level | Build |
|---|---|---|
| Walled courtyard and embassy front | Street z10 | Stone compound wall, planter and low-wall cover lattice, gate signs, double front door. The squad starts outside. |
| Embassy lobby | Ground z10 | Circular steel-grate floor window over the bio-reactor, railed. It lets players see and shoot down, and it can be shot out to drop through. A lift lobby sits behind a door, with an open shaft and a ladder. |
| Secure comms suite & diplomatic offices (LVL 2) | Upper z13 | Glass-fronted offices off a central corridor, plaster dividers, desks with monitors and chairs, server racks, maps, scattered papers and debris. |
| Sub-basement maintenance & secret access transit | Sub-level 1 z7, maintenance quadrant | Bare concrete, downpipes, sandbags. A breached hole in the dividing wall opens a hidden flank route. |
| Shaft access control & mechanics hub | Sub-level 1, hub quadrant | The lift shaft lands here behind yellow industrial railing. Consoles with monitors, a tool chest, a work light and crates. |
| Biolab access: decontamination & airlock | Sub-level 1, airlock quadrant | Tiled airlock with a door at each end, hazard cordon, aid station and debris. |
| Cryo-storage & centrifuge lab | Sub-level 2 z4 | Rounded glass rooms built from double-tile curve corners, holding cryo tubes (glass columns under pendant lamps) and centrifuges. A balcony ring (r 6) overlooks the hub, with two railing gaps to jump down. |
| Lower atrium: bio-reactor & sub-level 3 hub | Sub-level 3 z1 | A circular crystal reactor column made from four curve tiles. It rises through every lab level and glows from lantern cores. Grate floor, curved one-sided cover arcs, emergency lights. |

Circulation:
- the embassy stair, plus a flank stair from the lobby to sub-level 1;
- the lift shaft from the lobby to sub-level 1;
- lab stairs from sub-level 1 to 2 and from 2 to 3;
- lab lift ladders from sub-level 3 to 2 and from 2 to 1;
- jump gaps from the balcony to the hub.

Floor-scroll cuts use `floor + 3`, so every level shows its floor. The lab glass ring is 4-connected with rounded corners.
