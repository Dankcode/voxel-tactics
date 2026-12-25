# PLAN-32: room scenes, layered textures, clutter, the Hollow

Status 2026-12-25: implemented, delivered uncommitted on top of PLAN-31. Details: `docs/BUILDING-SYSTEM.md`.

## Decisions (Leon, 25 Dec)
- Rooms are pre-designed sets that can change size, with movable items; a room's tag decides its form, a theme decides its look.
- No house rows with alleys, no corridor buildings, no repeated furniture. Storytelling instead. Only the mood of Project Zomboid.
- Textures inside and outside with separate colour layers that can be changed on demand (green tree, red tree), a normal set and an
  interdimensional horror set, gritty clutter on the ground, readable from a helicopter view.
- This replaced the blank-mesh default asked for an hour earlier. Blank meshes stay as a switch.

## What changed
- 19 room sets, 39 scenes, 34 themes. 25 more furniture types from models that were never used.
- 44 surfaces, a 64-picture decal sheet and leaf clusters (3.5 MB together), painted by scripts in `tools/surfaces/`: no image generator was
  connected. Any file can be swapped for a generated picture under the same name.
- Plain floors everywhere (concrete, boards, carpet, vinyl), marks on the ground cut to about a third. New trees with branches.
- `dimension: 'hollow'`, in Skirmish > Dimension > The Hollow.
- Buildings at least 6 m apart with a small scene in each gap; school, motel and cell block redesigned; ward and plant wings removed.
- About 70% of outdoor maps are now in daylight.
- Stair rule: an outside or roof stair must lead to a door, room or street within 6 steps.
- Bug fixed: open offices counted as six rooms where ceiling slabs met over the middle of a square.
- Removed: `Furnish.js`, the old model textures for interiors. The kept office and clinic are off the maps; the pharmacy stays.

## Open
- Frame rate not measured on a real graphics card (none in the workspace).
- Should rooms be cleaner or more abandoned?
