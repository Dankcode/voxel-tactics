# Prop placement rules (PLAN-18)

Every outdoor prop follows one rule table: `shared/mapgen/placement/PropRules.js`. After a map is generated,
`enforcePropRules` (run from `MapKit.finish`, after street lights are planned) checks each outdoor decor prop
against its rule. If a better spot is nearby, the prop moves there and turns to face what it serves. If not, the
prop is removed. Interior furnishing (`FurnishSolver`) has its own room rules and isn't touched here.

Voxel street furniture (benches, planters, bollards, trees) also counts as cover, so those pieces are only
**audited** (`auditPieceRules`). Moving cover changes balance, and balance is tuned by hand. Breaks show up in
`mission.visual.props.pieces.breaks` so they can be fixed in the parcel templates.

## 1. Every prop has an anchor

| Anchor | Where it may stand | Kinds |
|---|---|---|
| **kerb** | On the sidewalk cell next to the carriageway, along a straight kerb (road on exactly one side) | street lights, sodium masts, utility poles, stop / speed / no-entry signs |
| **corner** | On the kerb at a junction corner, with road on two sides within 2 cells | traffic signals, street-name blades (they fall back to the kerb if no corner is close) |
| **wall** | Flush on an opaque facade. Never on glass, a door or open air | sconces, wall signs, vents, awnings |
| **open** | On clear, walkable ground off the road and off the kerb row | park lamps, bollard lights, work lights, floodlights, checkpoint signs, cable spools |
| **attached** | Part of another object, so it moves with that object | flowers in a planter, cordon tape on a barrier, the bus-stop sign on its shelter, roof vents |
| **mounted** | Any prop whose generator sets `mounted: true` because it's fixed to a structure on purpose. It's left alone like an attached prop | speed signs and exit signs on the overpass gantry/parapet |

## 5. Highway, Overhead Road & Roadblock Constraints

- **Monolithic Scaffolding**: Elevated highways and `road_scaffold` decks rest on single-piece poured concrete portal/arched bents (`highway_portal_bent`, `road_scaffold_bent` with `MAT.concrete` piers), keeping pier legs on sidewalks (`legNorth`, `legSouth`) so the underlying ground road is never blocked.
- **No Overhead Walkways**: Elevated highway and `road_scaffold` decks use `MAT.asphalt` across all lanes with zero concrete walkway strips on top.
- **Road-Block Barriers (No Transverse Blocking)**: Elevated highway edges, `road_scaffold` decks, and `road_cutout` banks use `MAT.jersey` concrete barriers rather than `MAT.railing`, and neither highway ends nor ground road map exits spawn transverse `MAT.jersey` blockades across active lanes.

## 2. Every prop faces something

The yaw follows the kit convention: `yaw = atan2(dx, dy)` points the piece's +Z.

- **road**: toward the carriageway. Lamp arms and signal masts reach over the road. Poles keep their crossarm across it.
- **traffic**: along the road, facing approaching traffic. A stop sign's plate faces away from the junction it guards.
- **junction**: diagonally into the junction (signals, street-name blades).
- **out**: away from the wall the prop hangs on.
- **centre**: toward the area the prop lights, with its back to the nearest wall or fence (work lights, floodlights).
- **any**: keeps the yaw it was given (round lamps, spools, bollards).

## 3. Shared constraints for standing props

1. **Ground**: the prop stands on solid, dry, level ground. Road, water, ice, slopes and door cells don't count.
2. **Headroom**: the prop's full height is clear air. No pole grows through a balcony or an awning.
3. **Door apron**: nothing stands in the two cells in front of a door or one cell to either side.
4. **Reserved paths**: nothing stands on a cell the level designer reserved (`m.keep`: flanks, lanes, insertion).
5. **Spacing**: each kind keeps its own minimum spacing from the same kind (table below). Any two standing props
   stay at least 1.2 cells apart, so a lamp and a sign never share a cell.
6. **Junction mouths**: poles, lamps and speed signs stay back from a junction (`junctionClear`) so the corner stays
   readable. Stop signs must be *within* `junctionWithin` of one.
7. **Order of claim**: corners claim first, then the kerb (planned street lights before signs), then open ground,
   then walls. A later prop can't push an earlier one.

| Kind | Anchor | Faces | Same-kind spacing | Search radius | Extra |
|---|---|---|---|---|---|
| traffic_signal | corner | junction | 6 | 3 | |
| street_sign | corner → kerb | junction | 6 | 3 | |
| stop_sign | kerb | traffic | 6 | 3 | within 6 of a junction |
| speed_sign | kerb | traffic | 10 | 4 | at least 5 back from a junction |
| no_entry_sign | kerb | traffic | 8 | 3 | |
| utility_pole | kerb | road | 9 | 3 | 3 back from a junction |
| streetlight / streetlight_double / sodium_mast | kerb | road | 8 | 2 | 2 back from a junction |
| park_lamp | open | any | 6 | 2 | |
| bollard_light | open | any | 3 | 1 | |
| work_light / floodlight | open | centre | 8 | 2 | back to a wall or fence |
| checkpoint_sign | open | road | 3 | 2 | |
| cable_spool | open | any | 4 | 2 | back to a wall or fence |
| wall_sconce / wall_vent | wall | out | 2 | — | dropped if nothing solid is behind it |
| wall_sign | wall | out | 3 | — | |
| storefront_awning | wall | out | — | — | |

The search radius is how far (in cells) the pass looks for a valid spot before it removes the prop.

## 4. Voxel street furniture (audited)

| Piece | Rule |
|---|---|
| bench | Back against an edge (kerb, wall, hedge or fence). The seat faces the walkway, never a wall and never straight onto the road |
| planter, tall_planter | Against an edge (kerb, wall, hedge or fence), never floating in the middle of the pavement |
| bollard | On the kerb line (road next to it) |
| tree | Anywhere off the road, but not touching a facade |
| cafe_patio | Against the cafe's wall |
| every piece | Never in front of a door, never on the carriageway |

At the time of writing, seed 1 shows these breaks: downtown 6 of 31 pieces (planters and benches mid-pavement),
suburb 7 of 28 and industrial 2 of 18. Run `node tools/mapgen/prop-audit.mjs` to see the current numbers.

## 5. Adding a prop kind

1. Add a row to `PROP_RULES` with its anchor, facing, spacing, height and search radius.
2. Place it wherever it makes design sense. The pass corrects small misses and removes props that can't be placed.
3. Run `node --test shared/mapgen/plan18-props.test.js`. The last test regenerates downtown and checks that
   running the rules a second time changes nothing.
