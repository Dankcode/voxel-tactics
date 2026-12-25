# Sheets for Nano Banana

17 sheets, most useful first. For each one: attach the picture, paste the text file beside it, ask for 16:9 at the largest size.

| Sheet | Objects | Where it shows |
|---|---|---|
| 1. Street cover | supply crates, fuel drum, sandbags, concrete barrier | Crates on 130 of 144 generated maps, barrels on 124, sandbags on 117 |
| 2. Roofs and pavement | roof air unit, planter, bench, cable spool | Roof units on 107 maps, planters on 108, benches on 94 |
| 3. Vehicles | car, pickup, truck, bus | Cars, pickups and lorries on 70 of 72 sites and worlds |
| 4. Living room | sofa, armchair, coffee table, bookcase | Sofas, armchairs and tables on 105 to 110 maps |
| 5. Offices and control rooms | desk, counter, packing table, server racks | Desks and counters on 98 maps, server racks on 58 |
| 6. Bedrooms and motel | bed, double bed, wardrobe, bedside table | Beds on 82 maps, wardrobes on 74 |
| 7. Kitchen and diner | kitchen run, fridge, bar with stools, diner booth | Kitchens, fridges and diner furniture on 50 to 60 maps |
| 8. Stores and workshop | warehouse rack, pallet stack, store shelving, tool wall | Racks on 63 maps, pallets on 81, workbenches on 26 |
| 9. Clinic and laboratory | laboratory bench, sample fridge, supply shelves, first-aid station | The medical district, Lab Descent and every world with a laboratory |
| 10. Giant bones | skull, giant rib, coral, meteor | Giant’s Rest, Whalefall, Cinder Keep, Black Harbour, Reef Street |
| 11. Faces, hands and old stone | face, hand, statue, column | The Sleeping Faces, The Reaching, Sunken Temple, Kneeling City, Salt Cathedral and all ruins |
| 12. Flesh and eyes | eyestalk, tentacle, mushroom, stump | Flesh Market, Watching Hills, Under the Ice, Tendril Sound, Grand Aquarium, Red Tide |
| 13. Dead machines | walker, turbine, tank, dish | The Old Machine, Sky Anchors, The Long Garden, Station Nine, Drowned Observatory, Bell Field |
| 14. Rockets and visitors | rocket, saucer, pod, great orb | Red Colony, The Last Harvest, Chrome Suburb, Motor Lodge, The Landing, Parade Day, Pale Moon |
| 15. Fairground | carousel, tent, clock, slide | Quiet Spring, Parade Day, Midwinter Carnival, Departed Store, Splash Kingdom, Night School |
| 16. Gates and monoliths | gate, monolith, obelisk, broken column | White Silence, Broken Sky, Glass Desert, Neon Monsoon, Pillar Pasture, Unfinished Gardens |
| 17. Lanterns, bells and boats | candle, bell, rowing boat, books | Lantern Canal, Tidewater Avenue, Bell Field, Black Harbour, Long Stacks, Soft Warrens |

## Before you keep a result

- Each object must still have the same outline and stand in the same place. Extra parts sticking out will not show in the game.
- All four views in a row must look like the same object.
- One bad row is fine: the other three can be used, and that row can be asked for again.

## Putting them in the game

Send the results to Claude, or run:

`python3 tools/art/paint-over/lay.py art/nano-banana/meshes/<sheet>.json.gz <painted picture>`

The script checks every outline, leaves out rows that no longer fit, and names them. `--scope world-giants-rest` keeps the result to one world. `meshes/` holds the exact shapes and cameras of these pictures, so a sheet stays usable if an object changes later. New sheets: `/paint-over.html` on the dev server.
