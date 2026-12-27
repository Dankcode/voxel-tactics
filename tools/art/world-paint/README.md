# Painted world: from paintings to a breakable map

`sheet.js` goes into `client/src` and `sheet.html` into `client`, only while rendering. The Python files still hold paths of the machine they ran on.

1. `render_guides.py` draws the grey sheets with cameras and depth. `export_parts.py` writes the surfaces of every breakable part.
2. Paint the views, one of two ways:
   - **Nano Banana:** the grey sheets and the prompts in `art/warm-house/Prompts.md`, by hand.
   - **Z-Image on the desktop:** `render_grain.py`, then `tint_guides.py` gives every part its colour from a list, then `zimage_views.py` paints one view per picture at strength 0.45. `join_views.py` puts them back on sheets.
3. `bake.py <renders> <painted sheets> client/public/assets/worlds/<map>` makes the splat and from it `paint.webp` and `paint.json`, about 18 seconds. Add `--even` for Z-Image, which skips the corrections made for the Nano Banana sheets.
4. A map with `paint: '<map>'` loads them (`client/src/build/Paint.js`). In the address, `&paint=zimage` or `&paint=off` compares looks.
5. `demolish.py` sets off 126 blasts and checks that every surviving part keeps its paint.

Rules learned with Z-Image: never use the plain grey sheet (it stays grey, or the street is redrawn), no black outlines in the guide (they turn into a cartoon), one view per picture, strength 0.45. From 0.6 the walls move.

Still written for The Warm House only: the colour list, which sheet counts where, and the building outlines.
