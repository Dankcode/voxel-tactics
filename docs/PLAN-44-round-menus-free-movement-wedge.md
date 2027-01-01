# Plan 44: round menus, free movement, overwatch wedge

28 December 2026. Starting point: plans 41 to 43, commit "maps".

## Round menu around the soldier

The bar at the bottom is gone. A thin circle surrounds the selected soldier. Lines run from it to dots on his backpack, his gun and his waist. The menu items are segments cut out of rings around that circle (`ui/RoundMenu.js`, `styles/round.css`).

| Segment on the inner ring | Dot | Click | Folds out on the outer ring |
|---|---|---|---|
| Bag, left | Backpack | Opens the inventory | Sidearm, knife, grenades and medical items, with number left and price |
| Shoot, right | Gun | Aim | Nothing. Overwatch lies directly above it, Reload directly below it |
| Skills, below | Waist | Keeps the menu open | Skills, scan, strike, formation, skip action |

- Doors, breaching, picking up and extracting take the top of the inner ring, only when they can be used.
- Pointing at Bag or Skills folds out its items. The circle has a radius of 156 to 248 pixels, depending on zoom (`rings`). Fire mode is changed in the aim view. Keys 1 to 9 work as before. The circle follows the zoom.
- The ring stays in its corner, so the ground around the soldier is free to click. A click on the selected soldier opens the big ring on him; a second click, Esc, choosing an action, moving the pointer out of the ring or moving the camera away closes it. It never opens by itself.
- Only real buttons catch the mouse. The empty parts of the top bar, the squad column, the camera keys and the feed let clicks through to the ground (`styles/round.css`).
- While you place overwatch, a throw or a skill, and while a soldier walks, the ring is in its corner too. The crosshair in its middle brings the camera back to the soldier.
- Settings > "Soldier menu, when away from the soldier" sets the corner: bottom left (standard), bottom centre, bottom right, top left, top right. It is remembered.
- The ground inside the circle and between the segments stays clickable.
- `Finish Turn` is a circle at the bottom right. Settings, speed, manual and menu are small circles at the top right.
- No boxes any more behind the soldier line, the aim panel, tips, messages and the formation and breach lists.

## Colours

Green, teal, amber and orange are gone from the battle interface and the ground marks. Pale blue is "can still act", violet is everything selected or reachable with a dash, red is danger. Settings > Highlight colour offers Violet, Ice and Rose. All values are in `ui/Palette.js`.

## Movement

- The ground area is one smooth shape. It follows slopes and stairs, the border runs through every change of height, and it goes round teammates and objects (`build/FlowZone.js`).
- Click anywhere inside it and the soldier stands there, not in the middle of the square. Sight, shots and hits use the real spot (`u.at`, `standX`, `standY`).
- Within 0.8 m of a wall or object the spot snaps against the cover, and the shield shows which side is covered. Hold Alt to turn that off.
- He walks in straight lines instead of from square to square (`anim/Stride.js`).
- Still squares underneath: action points, reach and cover are counted per square, two soldiers cannot share one, and enemies stand in the middle of theirs. A move costs the same wherever you click inside the square.

### Sight beams (29 December)

- While you point at a spot, a soft beam runs from there to every enemy the squad can see now. It looks like the movement line, with the same pulses, but thinner and with faded edges (`SightBeams` in `render/Holo.js`).
- Pale blue and all the way to the enemy: the soldier can see him from that spot. Faint red and cut short: no line of sight. It ends at the object in the way, or where his sight range ends.
- It starts at eye height on the exact spot, not the middle of the square. If he would have to lean out of cover, the beam bends around the edge.
- Same rule as in the fight (`sightBeam` next to `sees` in `Battle.js`), checked by a test.

## Overwatch and blasts

- Overwatch is one wide wedge, always drawn to its full range. The watched part has a solid colour on everything inside it: ground, cars, crates, wall feet and people. What the soldier cannot see stays faint and hatched instead of disappearing. The wedge also shows through buildings in front of it. A place counts as watched when the soldier sees the chest or the head of someone standing there, as in the fight itself. Violet for the squad, red for enemies (`render/Fan.js`, `watchSheet` for the ground and `watchBlock` for the volume, coloured with the stencil buffer). Range and width follow the gun as before.
- The wedge has height (1 January 2027), because in the fight overwatch has no height limit: anyone inside the angle and range whom the soldier can see triggers it. Walls of light rise from both sides and the far edge, start low at the soldier and grow with distance, and fade upward. While aiming, thin lines mark each storey (3 m); posts mark the far corners. Placed overwatch is weaker and has no storey lines. They are built from real sight lines, so they stop where a wall blocks the view and continue above it (`watchCurtain`).
- Every other level he can cover is marked too: roofs, balconies, upper floors, terraces, the street below (`watchLevels`). A level he cannot see stays dark, a level hidden by the floor view is not drawn.
- To try out, all in `render/Fan.js`: `RISE` 5 m (lowest height of the walls of light), `STOREY` 3 m, and the 0.2 in `curtainSkin` and 0.15 in `watchWedge` (strength).
- The full glow is only drawn while aiming overwatch, for the selected soldier, and for a watcher the mouse points at (friend or enemy). Everyone else on overwatch has a small eye above his head and a very faint outline on the ground, without height or stripes (`watchHint`, `watchEye`; `focus` in `Overlays.showOverwatch`). The full glow is also about a third weaker than at first.
- The estimated hit chance per square is no longer drawn.
- A blast is a plain red disc with one edge. Sphere, rings, spokes and the pillar are removed. The throwing arc stays, the strike area lost its posts and arrow.

## Aim view

- The camera is closer: 1.7 m behind the soldier instead of 2.45, 0.6 m to the side (`SHOULDER_3D`).
- Turn about 11 degrees to the left and gun and camera go to the left shoulder, 11 degrees back and they return to the right (`SWAP_TURN`). If a wall is in the way, the free side is used. Soldiers with a shield keep the gun on the right.

## Numbers to try out

`SWAP_TURN` 11 degrees, `SHOULDER_3D`, `SNAP` 0.8 m and `REACH` 0.42 in `battle/Stand.js`, `ZONE_EDGE` 0.11.

## Sensing enemies: two kinds (29 December)

| Kind | What you see | Used by |
|---|---|---|
| Exact (`sense: 'trace'`) | A 3D copy of the enemy, in the pose he had, where he stood at that moment. It lies over everything between him and the camera, so it shows through walls. Grain, scan rows and slipping bands move over it. | Seismic Sense, Water Sense, scout drone, Visitor's Ear, coming into view (2.4 seconds), dropping out of view |
| Rough (`sense: 'guess'`) | A soft red area on the ground with a "?". He is somewhere inside. No body. | Recon Scan (3 m), Motion Sensor (2.2 m), older sightings |

- Only the enemies of the latest scan or sighting have a copy. A newer one turns the older copies into areas.
- A copy does not move with the enemy. After 2 rounds it turns into an area as well, which grows by 1.4 m per round up to 5 m. After 3 rounds it is gone.
- Both are hidden in the aim view, as before.
- The Motion Sensor used to give the exact square, against its own description. Now it really is rough.
- Files: `render/Trace.js` (copy and area), `render/SightingMarks.js` (which enemy gets what).
