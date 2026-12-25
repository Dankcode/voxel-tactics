# PLAN-34: worlds, weather, collapse

Night of 25 December 2026. Asked for: more than fifty themed worlds inspired by a found-film archive channel, generated and varied,
real places as reference, little new storage; then weather that fits the theme, buildings that start destroyed, environmental hazards,
roofs that fall when their support goes, and damage from falling.

## Done

- **56 worlds, 7 shelves, 16 layouts.** The channel gave the mood (a calm foreground, one huge impossible thing, faded film colours); the places,
  names, texts and landmarks are our own, each after a real place. See "Worlds" in `BUILDING-SYSTEM.md`.
- **35 landmarks** built in code (`Wonders.js`), coloured with the existing textures. No new picture files: the storage added is code only.
- **18 changes** a seed can make, **18 weathers, 8 liquids, 9 strikes, 7 enemy groups.** In 30 seeds every world gives at least 15 different visits (test).
- **Collapse** by real support distance, people fall and get buried, rubble stays, the grenade preview shows what will fall.
- **Buildings that start damaged.**
- **Worlds tab** in the menu with the real place, this visit's conditions, and a random world button; **Next world** after a fight.
- **Big halls** (library, aquarium, departures, department store, cushion hall, water park) rebuilt with a raised stage, booths and low walls.

## Found and fixed on the way

- Smoke grenades did not block sight on built maps, and fire never caught on raised floors.
- Two people could stand on one square where two ground surfaces overlapped by a few centimetres.
- Explosions sometimes damaged the wall piece next to the one they reached.
- Nineteen of 224 visits lost their landmark because a crate was in the way.
- Outside stairs could end beyond the edge of the map.
- The campaign's "Next" button after a mission was never connected.
- The agents' `catalogue` of rooms had been failing since PLAN-32.
- Conifers looked like stacked leaves; gravel ground was too busy for the plain-floor rule.
- Two battles on one map in the same process shared a ray counter, so one of them could see and shoot through walls. This could make
  co-op copies differ. It was in every plan since the new building system.
- Someone knocked off a ledge in the middle of a walk, a lean or a throw was put back up in the air.
- An airstrike or a floor charge could leave people hanging over the hole. Airstrikes now also break the walls beside the bombs.
- The wall above a door rested on the door itself and came down when the door was shot out. It now hangs between the walls beside it.
- Pushes went through built walls. Walking machines died from a fall of zero metres or stuck in mid-air.
- Marked dangers never came in indoor halls, and the train hit the platform edge.
- Squads could start in acid; objective items could hang over a hole.
- Only a quarter of the things that can burn did burn, and water did not put out fire that had spread.
- The grenade preview left out falling walls and people who both fall and get buried. It is now right in 52 of 55 test cases.
- Stairs could not be clicked: 90 % of the clicks on a stair indoors and all of them outdoors went to a neighbouring square, and 13 % of the
  clicks on indoor floors were off. Of 448,000 tested clicks in all worlds and sites 162 are off now, at the edges of torn floors.
- With the ground floor open, soldiers and squares of the floor above hung in the air. They are hidden now, and a sign shows the way up.
- 24 of 1,597 doors in 288 maps opened onto thin air or off the map. They are windows now; all 1,572 doors, 813 stairs and 489 ladders
  of those maps can be used from both ends.
- After an airstrike people were pushed away from a bomb that had not fallen there.
- The skirmish preview and the match it starts share one map again, weather included.

## Camera and walls

- Before round 1 the camera shows the landmark with the world's name, the real place and the conditions, then flies to the squad.
- A match opens on the floor the squad stands on, with the camera turned so that the goal lies ahead.
- On an opened floor the outer walls that face the camera are cut at one metre, with a dark cut edge, and rise again as the camera turns.
  It happens in the shader (`nearCut` in `Looks.js`), so walls still block shots, sight and light as before.

## Works together with

- The enemy roster (PLAN-33) needs lightning, a marked train, rising or coloured water, fog, collapse and warnings one round ahead. These rules
  exist now: `shared/battle/Hazards.js` and `shared/content/hazards.js`.
- The new effects and field soldiers (`EFFECTS-AND-FIELD-SOLDIERS.md`): strikes use the same smoke and dust sheets.

## Open

- Frame rate has only been checked with a software renderer. Rain, liquids and falling pieces need a look on a real graphics card.
- Fights on the largest maps can run past 30 rounds when two AI sides play each other in fog. They do end.
- Campaign missions on the old block maps have the old collapse rules.
