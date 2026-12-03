# Mobile prop production

Open `output/prop-jobs/art/index.html` for the concept gallery. Each transparent PNG contains three 64 × 64 pixel elevations in front, back, side order. The live kit supplies the silhouettes, materials and pivots. The inventory covers furniture, equipment, street fixtures, sandbags, and modular pipe and ladder props. Map structures, terrain, vegetation and individual cover blocks use the native kit. Vehicles and wrecks have their own workflow.

From the repository root, prepare the sheets, reference geometry, single-view model inputs and ordered inventory with `node tools/kit/props/sheets.mjs`. The desktop's Hunyuan3D v2 checkpoint takes one image per shape. The preparation step enlarges a three-quarter pixel view with nearest-neighbor sampling for that input.

Run the serial worker with Python 3.11+, the MCP 1.x Python SDK, httpx and Blender installed.

```sh
python tools/kit/props/run_props.py --desktop "$COMFYUI_URL" --blender "$BLENDER_BINARY"
```

The worker uses a local stdio MCP adapter and the desktop ComfyUI workflow. Each job has a receipt, raw mesh and fit result under `output/prop-jobs/jobs/<piece>/`. Rerunning the same command resumes from the recorded desktop job IDs. A lock prevents two queue workers from submitting the same inventory. Use `--limit 1` for a first-piece run.

The fitter aligns the generated geometry to the kit bounds, simplifies it and reuses the kit material slots. For thin pieces it can fit the original low-poly topology to the generated surface. It checks projected silhouettes in three axes and enforces the smaller of the original triangle count and 600. A passing mesh is merged into `client/public/assets/kit/tileset-art.glb`. Reload the game to load the current bundle. Failed fits remain in the work directory for inspection. Raw meshes and generation inputs are outside the client asset tree.

### Desktop vehicle workflow

From the repository root run `node tools/kit/props/vehicle-guides.mjs` to prepare the four-view layout guides for the fleet and wreck pieces. Run `python tools/kit/props/zimage_vehicles.py --desktop "$COMFYUI_URL" --blender "$BLENDER_BINARY"` with httpx and Pillow installed. It uses the desktop Z-Image Turbo image-to-image model and sends the enlarged 64-pixel three-quarter crop directly into the Hunyuan3D v2 checkpoint in the same ComfyUI prompt. The concept colours supply separate paint, trim, tyre and glass swatches in one embedded 64px atlas. Each vehicle retains its kit bounds and triangle budget. The batch resumes from per-vehicle receipts in ignored `output/zimage-vehicles/`. After an accepted fit, the publisher writes a textured GLB under `client/src/render/kit/vehicle-art/` and retires its local working images.
