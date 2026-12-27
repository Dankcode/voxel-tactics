# Plan 41: straight shots, movement border, feed and map marks

27 December 2026. Starting point: plan 40, merged with the maps work of plan 41 (speed) and 42.

## Shooting

- Bullets fly straight. Drop is gone from the simulation (`traceProjectile`), not just from the picture, so the laser and the shot always agree. `ballisticDropG` is removed from the balance table.
- No line is drawn over a shot any more. The two thin lines that ran from every watching soldier down to the floor are gone too. The marked squares of an overwatch area stay, and are hidden while aiming.
- The laser and the tracer both start at the same point: the barrel of the gun (`anim/Barrel.js`).
- The soldier stands so that the barrel is where the shot starts (`stanceSpot`). Before this the body stood in the middle of the square and the shot started next to it.
- Order of a shot: step out, look at the target, fire, step back. No running animation, no jump to the home square, no turning away. If the soldier can fire again he stays out until you leave the aim view.
- Heat no longer pushes the first round upwards. It widens the spread, and later rounds of a burst climb faster (`HOT` in `Ballistics.js`, 0.5).
- What still differs from the laser: the spread inside the reticle circle, and the climb of later rounds in a burst.

## Aiming keys

| Key | Does |
|---|---|
| Mouse | Moves the aim |
| A, D, left, right (Q and E in bigger steps) | Turn the view and the aim |
| W, S, up, down | Nothing while aiming |
| Tab | Next target |

Stepping by hand is removed. The soldier picks his spot when a target is chosen and then stands still: turning only turns him, the gun and the camera (`aimStance.from`). The shot carries that point (`intent.stance`), so the simulation fires from the same spot. He changes sides only when the aim rests on an enemy he sees and something blocks the shot (`reachTarget`).

The gun is turned onto the laser every frame, sideways and up (`pointGun` in `CharacterModel.js`). Measured in the game while turning: 0.1 degrees at most, before up to 9.

## Movement area

- Border 0.1 of a square wide, rounded corners, glow inwards, slow light running through it. All in `render/ZoneMaterial.js` (`ZONE_EDGE`, `ZONE_ROUND`).
- No extra square on the chosen spot. The floor of the area itself lights up under the mouse, and the path ends in a dot.
- Outside the area nothing is highlighted. Throws and skills get a soft round spot.

## Feed

- Plain text on the right, no menu. A new line comes in at full strength, after 7 seconds the feed goes faint, and it is always bright during the enemy turn. With the mouse on it the whole list opens.
- Repeated lines are counted (×2) instead of listed again.
- Click a line: the camera goes there and the place is marked. Click its square: mark on or off.
- The objective now stands under the turn title. The list of sites moved to Settings.

## Marks on the map

- Set automatically during the enemy turn for noises, shots and explosions (`render/AreaMarks.js`). Rough places get a large dashed square, exact places a small one.
- They go with the first action of the next turn. Marks you set yourself stay until you click them away or end the turn.
- They are only on your own screen. In co-op the coloured `!` markers are still the shared ones.
