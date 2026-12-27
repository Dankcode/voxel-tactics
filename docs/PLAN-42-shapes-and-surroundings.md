# Plan 42 — Sizes, outlines, heights and what lies outside

State: 27 December 2026. Holds on all 102 maps (34 real places, 68 worlds).

Asked for: change the sizes of the playable and unplayable areas so maps feel unique and make sense, new designs from the
assets that exist, and more speed.

## Before

Nearly every outdoor map was grown to the same 88 x 70 m rectangle (21 of them exactly 90 x 66), and every one of them ended
in the same grey ring with dark boxes. Seven indoor halls were all 48 x 56 m.

## Now

| Part | Where | What it does |
|---|---|---|
| Size per map | `shared/build/Forms.js` (`FORMS`) | One line per map: `[width, depth]` to grow to, or `cut` to take off a large facility site, the four sides, how much of the rectangle stays playable, what fills the rest. |
| Cutting | `shared/build/Frames.js` | `trim` takes strips off without splitting a building or stairs and never loses the start, the goal or the landmark. `silhouette` takes the largest empty corners and edges out ("bites") and only keeps a cut if everything else stays joined. |
| Kinds | `shared/build/FrameKinds.js` (`FRAMES`) | 17 kinds for a side, 9 only for a bite. Pure data. |
| Ground, water, cliffs | `client/src/build/Surround.js` | One height field over everything outside. Roads, tracks and streams go on into it, terraces run out, water finds one level, corners blend. |
| What stands there | `client/src/build/Beyond.js` | Streets with parked cars and shops, houses with gardens, halls and tanks, forest, orchard, crop rows, container yards, a jammed highway, goods trains, ruins, swamp, boats. Existing props and surfaces only. |
| Sight | `Compile.js` (`MASS`) | Thickets, stacks of containers, rubble heaps and rock block shots. Ponds, sinkholes and crop beds do not. |

Rules kept:

- Nothing on a side stands higher than its distance from the map, so no edge hides soldiers at the 45° camera.
- A road that leaves the map goes on, with a roadblock just behind the edge.
- Facades outside use the walls and roofs of the buildings inside, so a strange world has strange neighbours.
- `frame.level` sets a sea level, `frame.hung` marks parts of the ground that are bridges or piers and stand on posts.

## Twelve new maps

All in `shared/build/Shapes.js`. The outline comes first, then the houses. They sit on the shelves Lost Earths, Deep and cold
and Old worlds, so their artifacts and enemies come from there.

| Map | Size | Outline |
|---|---|---|
| The Toll Viaduct | 120 x 32 | Three rocks joined by two bridge spans, gangways beside the road |
| The Last Ferry | 96 x 26 | A ship: long deck, raised bow that narrows, open sea |
| Four Ways | 92 x 88 | A cross. A raised road over a lower one, four different corners |
| The Gate Tower | 80 x 78 | A ring around a reservoir, a tower in the middle, two causeways |
| The Winding Gorge | 92 x 66 | One path folded three times over three heights, two rope bridges as shortcuts |
| The Courtyard | 50 x 48 | Small and dense, everything looks into the yard |
| The Sidings | 112 x 56 | A wedge. Trains you can walk through, platforms, engine shed |
| Finger Piers | 94 x 74 | A comb: quay, three piers on posts, two barges between them |
| High Dam | 100 x 66 | A T: road on the crest, turbine yard 6.5 m below, a ledge between |
| The Night Express | 110 x 30 | A stopped train on a bank; fight through the carriages or past them |
| The Narrows | 100 x 58 | An H: two towns, a border bridge, a footbridge |
| The Stairs | 88 x 78 | Four terraces going up diagonally from the harbour |

The indoor halls now come in four footprints (`wings: none, side, back, both`): 48 x 38, 64 x 38, 48 x 56, 64 x 56.

## Heights

Asked for at 02:39: more maps with different elevations and more ways between them, without adding maps.

`shared/build/Relief.js` runs on every outdoor map after its houses stand (`relief(s, { share, most, deep })`):

1. It finds rectangles that no road, lane, void, stairs or bridge crosses and whose edge cuts through no house.
2. It lifts one by a full floor (3.2 m) or half a floor (1.6 m), or sinks it by a floor, with its houses, props, soldiers and goal.
3. It puts two to four flights of stairs on different sides, plus up to two ladders. No room for that means no terrace.
4. It repeats, sometimes on top of the last terrace, until about 40% of the map is off the street level.
5. Where a terrace is level with a flat roof nearby, a plank leads across.

If a map is still flat, yards without a lane may rise as well. Roads stay flat, cars keep their way out. Highest ground is two
floors up. `relief: false` on a world or recipe switches it off; the large facilities also pick their raised parts more often.

Maps with less than 30% of their ground off the main level: before 58 of 91 outdoor maps, now 32 of 91.
Still mostly flat by design: Highway Overpass, Metro Central, Freight hall and the Dead Mall (their heights are inside or overhead)
and The Vine Republic.

## Speed

- Walking links over open ground take a short way (`openAround` in `BuildWorld.js`), same result as before.
- Finding driveways no longer makes an object per step (`routes` in `Roads.js`).
- Less empty ground: the average outdoor map lost about a tenth of its cells and gained character for it.

All 102 maps measured, no errors: 106 draw calls and 0.55 M triangles on average; most calls 227 (Whalefall; the worst map had 259 before),
most triangles 1.27 M (The Vine Republic). Budget: 260 calls, 2.2 M triangles. Making a map takes about as long as before: the
terraces cost what the shorter walking links saved. Frame time was only measured without a graphics card; see `/?speed=all` on a real one.

## Also fixed

- The centrepiece of a story map (the crystal of the Freight yard) moves aside when it would block a door; it used to disappear.
- Black gaps beside steps cut into a terrace.
- A terrace wall was missing where the ground beside it changes half way.
- A ruined house could drop a piece of wall in the first second.

## Checks

`shared/build/frames.test.js` and `relief.test.js` (all maps with `ALL_MAPS=1`), `ways.test.js`, `roads.test.js`, `build.test.js`, `worlds.test.js`,
`/?speed=all`.

## For agents

`edit_map` with `{ do: "map", changes: { frame: { sides: { n, e, s, w }, bites: [...] } } }`. The kinds: `catalogue of:"surroundings"`.
Maps may now be up to 128 m on a side.
