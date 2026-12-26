# Plan 39: dense maps, large facilities and the Vine Republic

State: 26 December 2026. Maps are bigger because they hold more and larger buildings, not because the gaps grew.

## Rules that now hold on every outdoor map
- Streets are 4.8 m with 1.4 m pavements. Old Quarter's main street is 6 m.
- Buildings stand at least 4 m apart, and new ones are placed exactly that close (`GAP` in `Blocks.js`).
- Loose props keep their distance from each other: 5.2 m for cover, 6.4 m for vehicles, 9 m for papers and cracks (`declutter` in `Blocks.js`). Landmarks, lamps, crops and fences are exempt.
- Every vehicle, garage, parking place and yard is joined to a road that leaves the map (see The road method).
- A door that leads nowhere becomes a window, and no furniture stands in a doorway (`deadDoors`, `clearways` in `Sites.js`).

## How open ground becomes buildings
`infill(site, { uses, kits, share, most, gap })` marks everything that must stay free (roads, water, stairs, ladders, terrace edges, the start, the objective, landmarks), then puts a building into the largest free rectangle until `share` of the map is built or no rectangle of 7 m is left. It uses one of the map's own `kits` when one fills the space well, otherwise `block(c, { w, d, use })`: a building of any size with one or two rooms per floor, doors on all sides, stairs, a roof ladder and a fitting interior.

- Uses: offices, clinic, school, stores, works, canteen, research, barn, lodge.
- Town maps aim for 42% built ground, farms, woods and quarries for 34%. A recipe can set `infill: false` or its own values.

## The road method (`shared/build/Roads.js`)
Only visible road surface counts: roads, lanes, asphalt and driveways. Bare paving, concrete and grass do not.
- A way must be at least 2.4 m wide, without steps, walls, water or low decks on it, all the way from the vehicle or garage door to a road that crosses the edge of the map.
- `layDrives(site)` joins what is not joined. It searches the shortest way with few bends, lays a 3 m driveway in the map's own road surface, and lays an apron in front of every garage door. A garage more than roughly 25 m of driving away gets an ordinary double door, and its cars go. A loose car more than 16 m away is removed.
- `settle(map)` runs last and swaps anything that still cannot drive for cover.
- Cars left on streets stand along the kerb, not across the lane (`kerbside` in `Sites.js`, `straight` in `Roads.js`).
- `stranded(map)` is the check. It returns one line for every car, garage, yard and road without a way out. `shared/build/roads.test.js` runs it on every map, and the map tools for agents (`tools/build/mcp.mjs`) report it as a warning after each edit.
- Roads and lanes that reach the edge go on outside the map in their own surface (`exits`, `Surround.js`).

## One map list, no campaign
- The start page has a single list with all 90 maps (`client/src/ui/MapShelf.js`): 34 real places and 56 worlds, with filters and a search box. Maps you have played are marked, and "Next unplayed map" and the "Next map" button after a battle go through the rest.
- Squad, your own test set-up, further options and co-op are fold-out sections below the list. The test set-up follows the map you picked.
- Operations Theater, campaign headquarters and their saved progress are gone, with their files and tests. The scenario id `operation` stays: it is the internal name of the 34 real places.
- The older generated maps (Downtown blocks, Quiet close, Exchange Corner and so on) are no longer listed. `?play=<id>&fixture=1` still opens them.

## The Vine Republic (`shared/build/Republic.js`)
A town hall held up by stems, a laboratory grown shut and a pit between them, on a street corner with houses around it.
- `map.vines` is a list of `[x, y, height, radius]`. The vines gain two squares a round, four in the round after anyone uses fire. Whoever ends the round on them loses 2 hit points and is staggered. Burning squares disappear.
- Objective `recover` with `read: 2`: take the book of poems from the library and keep its carrier in the marked zone for two rounds without a hostile in it.
- The pressed leaf in the book: vines leave the carrier alone, and fire does double damage to them.
- Not built yet: Vine Hosts, Rootmines and the Sinkmaw as enemies of their own. The map uses the normal garrisons.

## Other fixes
- The Play button for the real places crashed (`chosenObjective is not defined` in `client/src/main.js`).
- Ticket booths and diner benches shared the name `booth`; ticket booths are now `ticket_booth`.
- Steam vents can open on terraces as well as at street level.

## The two sets of picture maps
Both versions of the maps built from the same pictures are kept. The other session's are Pharmacy Corner, Registry Office, Freight Yard, Rift Laboratory and Shelter Station (`StoryBase.js`).
