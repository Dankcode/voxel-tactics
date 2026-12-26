# Plan 40: movement look, laser aiming, floor steps, windows and the helmet camera

State: 26 December 2026.

## Movement
- The path is one thin line (`flowLine` in `client/src/render/Holo.js`). It fades in from the soldier, and a brighter stretch runs along it toward the destination. No arrows, no circle: the destination is a dot.
- The movement area is brightest at its border and fades inward over 1.35 m (`squareZone` in `client/src/build/SquareZone.js`, numbers `FADE` and `GLOW`). Squares taken by the squad no longer cut holes into it.

## Aiming
- The trajectory line is gone. Every gun shows a laser from its barrel to the first thing it really hits (`LaserBeam`, `updateLaser`).
- What lies under the reticle is what the gun is pointed at (`underReticle` in `Game.js`): the aim point is read through the camera, and the gun then points there. The reticle sits on the end of the laser.
- The gun is zeroed on the point aimed at, so bullet drop no longer makes a correct aim miss (`zeroFor` in `Ballistics.js`). Spread and recoil still decide.
- If something is in the way, the soldier leans or steps aside until the line is free, also while the reticle moves (`settleStance`). The preview and the real shot use the same rule (`chooseMuzzle`).
- Check: on 700 random pairs of soldier and enemy that can see each other on Downtown, the laser reached the enemy in 698.
- If there is still no line, the reticle and the panel name the obstacle ("Wall in the way"). After a shot without a hit the target shows "Missed" or "Cover stopped it".
- The panel shows the chance that at least one round of a burst hits, or how many shotgun pellets hit. Spread, climb, drop and speed figures are gone.

## Shotguns
| | before | now |
|---|---|---|
| Combat Shotgun | best to 7 m, spread 3.7 | best to 9 m, spread 3.3 |
| Auto Shotgun | best to 8 m, spread 4.0 | best to 9 m, spread 3.6 |
| Coach Gun | best to 3 m, spread 5 | best to 5 m, spread 4.4 |
| Doorkicker | best to 4 m, spread 7 | best to 5 m, spread 6 |

Within 4 m a hit knocks the target down and throws it one square further than before; up to 7 m it pushes (`SHOVE` and `shotPush` in `FireControl.js`). The aim panel says which one it will be. Average damage of the Combat Shotgun against one enemy in the open: 24 to 33 at 8 m, 13 to 22 at 10 m.

## Floors
- `floorStops` in `client/src/render/FloorCutaway.js` gathers the floors of all buildings by height and size. Odd heights (a low roof, a raised entrance) join the nearest real floor.
- Z and X go to the next floor that changes something for the buildings in view, and stop at the lowest one.
- The wheel does the same: in goes down, out goes up. `WHEEL_FLOOR` in `Game.js` sets how much turning makes one floor.

## Windows and obstacles
- Soldiers and enemies can go through closed windows of any width, floor-length glass and shop fronts. They break the pane on the way. From an upper floor they can jump out through a window if the drop is at most 4.3 m.
- They can climb over obstacles up to 2.05 m, such as fences and screens, for 3.6 movement points (`SCALE` in `BuildWorld.js`).
- On Downtown 94 of 125 windows are usable, before it was 24. The rest are high strip windows and windows with nothing to stand on behind them.
- Thrown items fly through windows and break the pane. Pointing at a window aims at the floor just behind it (`throughWindow`).

## Blast circle
`blastRing` in `Holo.js`: a thin ring with tick marks, turning brackets, a wave running outward, a centre cross and a dashed ring for scatter.

## Helmet camera
- When a squad member fires, the view cuts to a camera on the side of the helmet: helmet edge, sleeve, hands, gun and target. It shakes with each round and has a wide lens, grain and dark corners (`HelmetCam.js`, `LensPass.js`).
- Click to skip. It can be switched off in Settings. It does not run for enemies or for overwatch shots.
- Position, angle and duration are in `HELMET`.

## Screen
- The log is open from the start and stays visible, also while aiming. It can still be closed, and the choice is remembered. Closed, it keeps the last three lines.
- All panels on the battlefield are see-through and turn darker under the cursor. Settings, equipment lists and the inventory keep a solid background.
