# 3D assets from angle drawings

**Stopped on 25 December 2026.** New objects are basic meshes with painted textures: see "New objects" in `docs/BUILDING-SYSTEM.md`. The eight objects made here are in the maps; the four creatures are not used.

Made 25 December 2026. Twelve models are in `client/public/assets/objects/`, with sizes in `objects.json`. The scripts are in `tools/art/assets3d/`.

The method follows the video automation character (`video-automation/data/characters/chibi_cat_headphones`): several angles in one picture, Hunyuan3D-2mv for the shape, colour projected from the drawings, Blender to finish.

## Steps

| # | Step | Where | Script |
|---|---|---|---|
| 1 | Draw front, left, back, right, top and three-quarter views, all to one scale with no perspective | code, any computer | `draw_views.c` |
| 2 | Paint over them in one picture with Z-Image Turbo, strength 0.62 | desktop | `build.py sheets` |
| 3 | Cut out the views on white | Mac | `build.py views` |
| 4 | Front, left, back and right into Hunyuan3D-2mv (seed 5, 30 steps, CFG 5.5, detail 256, surface net 0.6) | desktop | `build.py shapes` |
| 5 | Size, trim to the top outline, simplify, unwrap, colour, export | Blender | `finish.py` |
| 6 | Pack the pictures, drop anything extra, write `objects.json` | Mac | `slim.py` |

Set `COMFYUI_URL` first. The desktop address is never stored in the repo. Working files go to `output/assets3d/`, which git ignores.

## What we learned

- **Text alone does not give matching angles.** Panels move and frames change shape between views. Draw the angles first, then paint.
- **Paint strength 0.60 to 0.62 keeps the angles in agreement.** At 0.72 the back view grew a face.
- **Look at the painted sheet before making the shape.** Three of twelve needed a repaint, at strength 0.50 to 0.60.
- **Hunyuan sees only the four sides**, so round bases come out square. Trimming to the top view fixes it.
- **Rebuild the surface before simplifying.** Otherwise open frames turn ragged.
- **Leave a small gap round edges when colouring**, or frame colour lands on the body behind.
- **Export with `use_active_scene`**, or every file carries the whole open Blender file.

## Another picture source

Steps 3 to 6 only need one picture per asset in `output/assets3d/sheet/<name>.png`: three columns and two rows, in the order front, left, back / right, top, three-quarter, on plain grey. Pictures from any other tool work if the angles agree.

## The set

Sizes are width, height and depth in metres. The front faces +Z and the model stands on 0.

| Asset | Size | Triangles | Use |
|---|---|---|---|
| rift_core | 2.1 × 2.4 × 2.1 | 9,000 | full cover, laboratories |
| generator | 2.0 × 1.5 × 1.0 | 4,500 | half cover |
| vending | 1.0 × 2.0 × 0.8 | 2,500 | full cover, malls and stations |
| console | 1.9 × 1.7 × 0.9 | 4,500 | half cover, command rooms |
| gurney | 2.1 × 1.9 × 0.8 | 9,000 | half cover, clinic |
| dumpster | 2.2 × 1.5 × 1.3 | 4,000 | half cover, alleys |
| forklift | 1.2 × 2.1 × 2.9 | 10,000 | half cover, freight yard (listed as full in `objects.json` by height; decide by hand) |
| crystal | 2.0 × 2.2 × 1.8 | 2,500 | full cover, consumed region |
| mossback | 2.6 × 3.5 × 4.3 | 8,000 | creature (PLAN-33) |
| lampjaw | 1.7 × 2.5 × 3.6 | 9,000 | creature (PLAN-33) |
| boiler_saint | 1.7 × 2.6 × 1.3 | 9,000 | creature (PLAN-33) |
| kiln_knight | 1.5 × 2.2 × 0.9 | 9,000 | creature (PLAN-33) |

The painted angle sheets are in `art/assets3d/`.

## Known flaws and next steps

- The creatures have no skeleton and cannot move yet.
- These are heavier than the kit props (limit 600 triangles), so repeated or phone use needs a lighter copy.
- The gurney has a small stray plate by its rail. The Kiln Knight lost one of its two back chimneys.
- Glowing parts are painted, not lit.
- **Licence, before a public release.** The Hunyuan3D-2mv licence leaves out the European Union, the United Kingdom and South Korea, and says outputs may not be used outside the area it covers. Past 1 million monthly users it needs a separate licence from Tencent. Read it in full first: https://huggingface.co/tencent/Hunyuan3D-2mv/blob/main/LICENSE
