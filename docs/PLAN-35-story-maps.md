# PLAN-35: story maps from the concept art

25 December 2026. Six maps rebuilt around Leon's concept art. Code: `shared/build/StorySites.js`, tests: `story-sites.test.js`.

| Map | Concept scene | What it is now |
|---|---|---|
| Suburb | Pharmacy corner, family house | Pharmacy with a car park beside it, the rift open in the middle of it, homes across the road |
| Downtown | Office with roadblock | Registry office: three full floors, queue gates, desks, board room, escape stair, bus and roadblock outside |
| Industrial | Freight yard | One open freight hall under a gallery, container rows, a yard where crystal is loaded |
| Lab Descent | Rift laboratory | Containment core at the bottom of the shaft, four benches round it |
| Metro | Undercity | Station used as a shelter: cots and crates on both platforms, crystal at the tunnel end |
| The Departed Store (Worlds) | Mall | New `mall` layout: one long hall, six shops, gallery with four more, carousel, shop dummies facing the way in |

- Sides are mirrored and rooms, homes and yards change with the seed; the story part is always there (test).
- `STORY_SITES` replaces a recipe of the same id in `SiteRecipes.js`. `make(s, { base })` gets the old recipe, to add to it instead.
- `bloom(s, x, y)` places a rift source: crystals, broken ground and its light.
- Ground cracks round crystals are cyan like the art. In the Hollow dimension they stay red.
- Floors stay plain (PLAN-32), so the mall has no checkered lino although the art shows it.

The lab uses the containment core model and the freight yard the forklift. The metro has no sewer level under it; the Undercity site still
covers street to sewer.

## Vehicle sizes

| Vehicle | Before (m) | Now (m) |
|---|---|---|
| Car | 3.9 x 1.8 x 1.3 | 4.7 x 2.15 x 1.56 |
| Pickup | 3.9 x 1.8 x 1.35 | 5.1 x 2.35 x 1.76 |
| Truck | 5.8 x 1.95 x 2 | 8.1 x 2.75 x 2.8 |
| Bus | 7.9 x 1.9 x 2.1 | 11 x 2.65 x 2.95 |
| Burnt-out car | 3.8 x 1.7 x 0.95 | 4.6 x 2.05 x 1.15 |

Set in `Catalogue.js` (size and the scale at the end of the piece). Cars and pickups still count as half cover: `solidH: 1.35` keeps
their solid part under the 1.4 m line. Parking bays, lanes, the bus crash and the overpass were moved to fit. Shipping containers were not changed.
