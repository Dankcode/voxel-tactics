# Fast Gaussian Splat → Walkable Mesh Pipeline

Target workflow for rapid, dynamic map and background authoring (replacing slow multi-retry paint-overs and heavy full-suite test sweeps).

## 1. Fast Aligned Multi-Angle Images (Z-Image)

- Use **Z-Image** to generate aligned multi-angle background/map views directly from the blank clay guide renders (seconds instead of sequential multi-minute retries).
- **Lock each view to its own grey camera render only.** Do *not* attach a different camera pitch or framing (e.g., an exterior shot) as an image-to-image reference — it pulls in the wrong perspective and breaks pixel alignment.
  - Observed on Warm House Sheet 2: dual-ref with Sheet 1 scored `0.111–0.178` edge correlation (cars/ruins shifted); single-ref locked strictly to Sheet 2 scored `0.371–0.387` (`(0,0)`–`(0,2)px` shift).
- Specify cross-sheet palette/material consistency in text instead.

## 2. Simple Gaussian Splat From Image(s)

- Unproject the calibrated camera views + rendered depth/normal buffers directly into a lightweight 3D Gaussian Splat (`.ply`), **or** invoke the Blender MCP Gaussian Splat generator directly when connected.
- Keep it single-pass and fast (seconds, no multi-hour optimization loop).

## 3. Paste Onto Walkable / Destructible Mesh (Usable Background Prop)

- Project/bake the splat and source images directly onto the map's provided collision/destructible mesh so characters can walk, take cover, and destroy parts directly on it.
- Pack into a single WebP texture atlas rendered through `Batch` for stable frame rates on both Mac and mobile.
- **Broken edges & rubble:** derive color from the parent part's mean painted color.
- **Unseen surfaces (undersides, under stairs, under porch roof):** fill from the nearest matching visible surface.

## 4. Fast Verification Loop

- During map/splat iteration, run **only** the targeted test (~0.5 s):
  ```bash
  npm run content:check && node --test shared/build/paint-test.test.js
  ```
- Avoid running `shared/mission/maps.test.js` and `shared/build/build.test.js` during rapid iteration (the full generated-map sweep takes ~40 minutes).
