# Effects and field soldiers

Added 2026-12-25. Replaces the cone fires, ring-and-sphere blasts and box figures.

## Effects

| File | Job |
|---|---|
| `client/src/render/FxSprites.js` | Instanced flipbook sprites. One draw call per sheet, animated on the GPU. |
| `client/src/render/Fx.js` | What each event emits: `explosion`, `flash`, `tracer`, `impact`, `debris`, `syncField` (standing fire and smoke), `bomb`. |
| `client/public/assets/fx/*.webp` | Six sheets, about 0.5 MB in total. |
| `tools/art/generate_vfx.py` | Renders the footage on the desktop's ComfyUI (Wan 2.2 for motion, Z-Image Turbo for stills). Prompts and seeds are in the file. |
| `tools/art/pack_vfx.py` | Crops, loops and packs it into the sheets, and makes the fabric swatches. |

- Footage is shot on black. Fire sheets keep their colour; smoke and dust sheets are grey thickness that the scene lights.
- A blast runs in order: flash, pressure front, fireball, ground dust, standing cloud. Frag is mostly dust, fuel burns, water, frost and stun make no fire. Radius 3.4 and up uses the tall column.
- To change a look, edit the `emit` calls: `size`, `life`, `opacity`, `color`, `intensity`.

## Field soldiers

- `tools/art/blender/soldier_kit.py` models everything and exports `client/public/assets/characters/soldier-kit.glb`. Run it through the Blender MCP or `OUT=<abs path> blender -b -P tools/art/blender/soldier_kit.py`.
- Meshes are named `bone__variant__slot`. `client/src/units/SoldierKit.js` holds the outfits (`OUTFITS`, `ROLE_OUTFITS`): colours, headgear and vest per role, taken from the painted portraits.
- `CharacterModel.js` keeps the old public methods. Knees and both arms are solved each frame, so hands stay on the weapon. If the kit cannot load, the old simple figure is used.
- Rifle, sniper and shotgun are the existing `gun-kit.glb` meshes.

## Battle screen

- `client/src/styles/hud.css` loads after `game.css` and holds the flat panels, action bar, shooting panel, inventory grid and feed. Colours are the variables at the top.
- `client/src/build/SquareZone.js` draws one outline round the whole movement area. `EDGE` is the outline width, `GRID` the hairline between squares.
- Units behind walls show their own silhouette instead of a capsule.
