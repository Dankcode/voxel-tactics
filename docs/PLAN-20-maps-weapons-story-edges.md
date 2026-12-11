# PLAN-20 — more maps, weapon choice, rift story tutorial, hard map edges

> The story tutorial, cohort tags and themed barriers described here were replaced in PLAN-21 (shoot house tutorial, dark map edges). Maps and weapon choice still stand.

Implemented on top of PLAN-19 (uncommitted, for review).

## Maps

Eleven new band families. Each is registered in the plot catalogue, theme tables, backdrop assets, AI priors, operation text and campaign.

| Family | Menu tag | Objective (3+ floors) | Edge barrier |
|---|---|---|---|
| retail_strip | Retail · Big Box & Strip Mall | Megastore | palisade fence |
| construction_zone | Construction | Site tower | container wall |
| campus | Campus | Library | palisade fence |
| rail_yard | Railyard | Signal box | container wall |
| medical_district | Medical | Hospital | containment wall |
| military_outpost | Outpost · Checkpoints & Motor Pool | Command post | HESCO line |
| cartel_compound | Compound · Walled Hillside Villa | Villa | cliff drop |
| border_crossing | Border · Inspection Lanes & Truck Stop | Customs house | HESCO line |
| mountain_village | Village · Farmhouses & Town Hall | Town hall | cliff drop |
| airfield | Airfield · Hangars & Control Tower | Control tower | container wall |
| embassy | Embassy · Walled Compound & Plaza | Chancery | containment wall |

The campaign now has 20 operations, OP-09 to OP-20 being new; contracts can roll every new biome.

Building variety:
- Shops, offices, diners, pharmacies, corner stores and clinics can get a `glass_front` archetype (glazed ground floor).
- Libraries, police precincts and civic halls get a `colonnade`: stone pillars, a portico slab and a door from floor 1 onto the portico roof.

## Weapons

Each class can now choose its primary weapon in squad prep. The ammo follows the calibre, and the choice is saved with the squad loadout.

| Class | Primary options |
|---|---|
| Assault | blunderbuss, auto_shotgun, smg |
| Grenadier | repeater, musket, lmg, grenade_launcher |
| Sharpshooter | longrifle, shortbow, anti_materiel |
| Breacher | crossbow, smg, repeater |

## Camera and map edges

- Zoom-out is capped (`MAX_DIST` 110 → 42). The camera target stays inside the map, and fog closes in on band maps.
- There are no more greyed-out buildings on unused lots. A single inaccessible barrier now runs around the playable lots, with its style set by the theme:
  - city: concrete containment wall with hazard stripes and floodlights;
  - suburban: steel palisade fence with razor wire;
  - industrial: stacked shipping containers;
  - desert/military: HESCO bastions with a wire line;
  - rural: a cliff drop to rift-crystal ground below.
- Road exits through the barrier get a gate panel.
- The first lot beyond the barrier is bare ground. Dark, low silhouettes start three lots out. A fog-coloured skirt covers the rest, so the world never ends visibly.
- The ring is about 4–7k triangles, down from up to 22k.

## Story tutorial

The setting: Rifts opened 18 years ago, interlopers have consumed whole regions, and what is left is the Exclusion Zone.

- **Cohorts.** `COHORTS` adds two of them, and each class has a `cohort`:
  - Riftborn: Assault, Breacher. Agile, ability users.
  - Veterans: Grenadier, Sharpshooter. Gadgets, drones, explosives.
- **Briefing.** Three pages open the tutorial: the Rifts, the Riftborn, and your mixed squad. The last page shows the squad roster tagged by cohort. The battlefield stays locked until you press Begin Training or skip.
- **New step 3, Riftborn Ability: Earth Cover.** Reyes raises cover in front of himself.
- **Themed steps.** Recon is the veteran drone sweep; grenades and the airstrike are veteran gadgets. Each step shows a RIFTBORN or VETERAN tag.
- **Map.** The tutorial map is now Perimeter Range Kestrel, with a rift scar (ash, rock and crystal spires) in the north-east.

## Not done yet

- Class stats still match the old roles. The Breacher (Riftborn) wears plate armour, and the Grenadier (veteran) still has water abilities. Rebalancing would suit the theme: lighter, faster Riftborn, and veterans swapping water abilities for drone or explosive gadgets.
- Sideways windows and skybridge wall overlaps are still unreproduced.
