# Road marking formula

All street paint comes from one pure function, `planMarkings(W, D, roadZ)` in `shared/world/RoadMarkingFormula.js`. The client painter (`client/src/render/RoadMarkings.js`) calls it with the map's top asphalt surface, minus parking lots and aprons. It then adds parking stalls and the overpass centre line on top. Maps and generators no longer place `road_mark` voxels on carriageways; that voxel is kept only for symbols such as helipads and sports courts.

## 1. Classify every road tile

For each road tile, measure the run of same-level road through it along x (`hLen`) and along y (`vLen`).

- **East–west carriageway (X):** `vLen` is between 2 and `carriageMax` (16), and the road runs on for longer (`hLen ≥ vLen + 2` or `hLen > carriageMax`).
- **North–south carriageway (Y):** the same test with the axes swapped.
- **Cross-section rule:** a tile only stays X if its whole vertical cross-section contains no Y-only tiles, and vice versa. That is what turns the overlap of two roads into a junction even when one road is short.
- **Junction or open area:** everything else. Junctions, plazas and wide forecourts are never painted inside.

## 2. Paint each cross-section by width `w`

| Width | Markings |
|---|---|
| ≤ 3 (alley) | none |
| 4–6 | white dashed centre line |
| 7–9 | double yellow centre line (±0.11) + solid white edge lines inset 0.28 |
| ≥ 10 | as 7–9 + white dashed lane dividers at centre ± w/4 |

- **Dashes:** each dash is 1.8 long with a 3.0 period, anchored to world coordinates. Lines therefore continue across any layout and line up between sections.
- **Line width:** 0.12.

## 3. Junction mouths

A cross-section whose neighbouring tiles (in the direction of travel) are mostly junction tiles is a mouth.

- **Zebra crossing:** painted on the mouth tile across the full width (bars 0.45 wide, 0.4 apart, 0.3 inset from the kerbs). No centre or lane lines are painted on it.
- **Stop line:** painted on the tile before the mouth, 0.3 deep, on the inbound right-hand half only. For a heading `(hx, hy)`, the right-hand side is `(-hy, hx)`.

## 4. Cost

Same-row pieces of a line on the same level are merged into strips up to 4 tiles long, so the paint stays at a few hundred quads per map.

## Tests

- `shared/mapgen/road-marking.test.js`: width rules, world-anchored dashes, a four-way crossing (four zebras, four stop lines, clean box), and every asphalt map family painted.
- `client/src/render/kit/road-paint.test.js`: a T-junction (side-road zebra, main-road zebras on both sides, inbound-only stop line) and parking-lot exclusion.
