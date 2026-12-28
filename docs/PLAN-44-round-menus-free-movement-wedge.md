# Plan 44: round menus, free movement, overwatch wedge

28 December 2026. Starting point: plans 41 to 43, commit "maps".

## Round menu around the soldier

The bar at the bottom is gone. A thin circle surrounds the selected soldier. Lines run from it to dots on his backpack, his gun and his waist. The menu items are segments cut out of rings around that circle (`ui/RoundMenu.js`, `styles/round.css`).

| Segment on the inner ring | Dot | Click | Folds out on the outer ring |
|---|---|---|---|
| Bag, left | Backpack | Opens the inventory | Grenades and medical items, with number left and price |
| Shoot, right | Gun | Aim | Overwatch, reload, sidearm, knife, fire mode |
| Skills, below | Waist | Keeps the menu open | Skills, scan, strike, formation, skip action |

- Doors, breaching, picking up and extracting take the top of the inner ring, only when they can be used.
- Pointing at a segment folds out its items. Keys 1 to 9 work as before. The circle follows the zoom, fades when the pointer is far away and disappears while a soldier walks or aims.
- The ground inside the circle and between the segments stays clickable.
- While you choose a target, only the menu you came from stays.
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

## Overwatch and blasts

- Overwatch is one wide wedge on the ground. It stops at walls and leaves out what the soldier cannot see. Violet for the squad, red for enemies (`render/Fan.js`). Range and width follow the gun as before.
- The estimated hit chance per square is no longer drawn.
- A blast is a plain red disc with one edge. Sphere, rings, spokes and the pillar are removed. The throwing arc stays, the strike area lost its posts and arrow.

## Aim view

- The camera is closer: 1.7 m behind the soldier instead of 2.45, 0.6 m to the side (`SHOULDER_3D`).
- Turn about 11 degrees to the left and gun and camera go to the left shoulder, 11 degrees back and they return to the right (`SWAP_TURN`). If a wall is in the way, the free side is used. Soldiers with a shield keep the gun on the right.

## Numbers to try out

`SWAP_TURN` 11 degrees, `SHOULDER_3D`, `SNAP` 0.8 m and `REACH` 0.42 in `battle/Stand.js`, `ZONE_EDGE` 0.11.
