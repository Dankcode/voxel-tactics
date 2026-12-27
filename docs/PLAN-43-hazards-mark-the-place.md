# Plan 43 — Hazards change the place

State: 27 December 2026. Asked for: environmental hazards should also shape the environment, in destruction and decals.

Before, weather and strikes only touched soldiers. The place itself looked the same in acid rain and in a blizzard.

## What happens now

| When | What | Where |
|---|---|---|
| Before the battle | Weather breaks windows, eats holes in roofs and weakens materials; earlier strikes have torn open top floors and marked the ground | `shared/build/Toll.js` (`takeToll`, called by `createBattle`) |
| On screen | Snow, ash, sand, acid or oil lies on roofs, ground, cars, crates and trees, but not under a roof; drips below roof edges, stains, drifts, cracks; rims around pools | `client/src/build/Clutter.js` (`toll`), `BuildView.js` (`film`, `dust`), `Looks.js` (`uFilm`) |
| During the battle | A strike breaks what stands on the marked ground and leaves its mark; some weathers wear things down round by round; weak materials break sooner | `shared/battle/Hazards.js` (`batter`, `erode`), `voxel/Destruction.js` (`frailAt`) |

All numbers, colours and decals are in one table: `shared/content/toll.js`.

| Hazard | Damage before | During the battle |
|---|---|---|
| Acid rain | roof holes, metal at two thirds | metal 35% weaker, two metal parts eaten a round |
| Blizzard | some windows | glass, metal and stone brittle, one window a round |
| Sandstorm | many windows | gust: up to three windows or plants |
| Embers | burnt roof holes, wood charred | wood 25% weaker |
| Spores | wood rotten | wood 25% weaker, one piece a round |
| Black rain | oil stains | wood 20% weaker |
| Ash, storm | one roof hole, a storm also windows | – |
| Lightning, falling rock, shells, crystal, something below, tremor | 2 to 3 earlier hits, up to two thirds of them on a building | breaks things in its circle |
| Steam vent | 3 cracks in the ground | breaks things in its circle |
| Wave, train | – | clears loose things from its lane |

## Level

`toll` on a map, 0 none, 1 light, 2 normal (default), 3 heavy. With `edit_map { do: "map", changes: { toll: 3 } }`, in the test
panel ("Weather", "Hazard", "Damage it has done"), or in the address: `?play=operation&plot=suburb&seed=1&weather=acidrain&strikes=shell&toll=3`.

## Rules

- Damage never takes a stair, ladder, door or inner floor, never cuts a roof in two, keeps away from soldiers and the goal, and rubble
  stays off ways, doors and windows. Checked on all maps, each with its own hazard and with a heavy one.
- Seeded: every player in a co-op match gets the same damage.
- Only existing decals and materials are used. The film is one shader value, the marks share one draw call.
- Calm skies (stars, fireflies) leave no marks; petals and pages only lie around.

Tests: `shared/build/toll.test.js`.
