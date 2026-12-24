# Shared development and visual testing

Claude and Codex use the same checkout, map packages, renderer, assets, and launch flow.

- Start `npm run dev` from the repository root. It serves the live client and co-op backend together at `http://localhost:2567/`.
- Use `http://localhost:2567/?play=operation&plot=downtown&seed=1` as the shared visual testing baseline (PLAN-10: every map is generated from a theme — downtown, industrial, suburb). Fixed maps load only with `&fixture=1` for task-specific tests.
- Reuse the running shared server. Do not start a separate Vite preview or another agent-specific build. Port 5173 is a compatibility redirect.
- `npm run play` builds and serves the same application at port 2567 for production checks. Stop development before starting it.
- Rebuilt maps (no voxels) are made with the map builder or its MCP server, not by hand-placing blocks: see `docs/BUILDING-SYSTEM.md`.
- Preserve the character/UI work when changing mechanics. The authored packages (Burger District and the other picture maps) remain mapgen fixtures, not player maps. See `docs/BURGER-DISTRICT-PARCELS.md` and the development instructions in `README.md`.

## Highway, Overhead Road & Roadblock Design Rules

- **Monolithic One-Piece Concrete Bents**: Elevated highways and `road_scaffold` bridges sit on single-piece poured concrete portal/arched bents (`highway_portal_bent`, `road_scaffold_bent` with `MAT.concrete` columns/caps), never detached struts or wall-jointed blocks.
- **Keep Roads Under Overpasses Unblocked**: Overpass portal piers stand exclusively on the north/south ground sidewalks (`legNorth`, `legSouth`) outside the 6-tile carriageway; never place piers or climb pipes inside ground traffic lanes.
- **No Walkways on Overhead Highways**: Elevated overpass decks (`deckZ`) and `road_scaffold` decks are pure asphalt carriageways (`MAT.asphalt`) edge-to-edge with no concrete sidewalks or walkway strips on top.
- **Jersey Road-Block Edge Barriers**: Elevated highways, `road_scaffold` edges, and `road_cutout` retaining banks use `MAT.jersey` concrete road-block barriers rather than pedestrian metal `MAT.railing` (opened only at vertical climb exits and cross streets). Pedestrian/canal guardrails remain `MAT.railing`.
- **Never Block Active Roads**: Do not span transverse road blocks (`MAT.jersey` barricades or mid-lane cordon walls) across active overpass lanes or ground road map exits.
- **PLAN-19 closures are the exception**: a road that runs on into the world ring (or off a closed map edge) is no longer active and *is* closed by a story barricade at the band edge (`planClosures`). The insertion road and roads inside the playable band stay open. See `docs/MAP-DESIGN-FORMULA.md`.
