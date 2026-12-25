"""Generates the effect footage and fabric swatches on the desktop's ComfyUI (Wan 2.2 TI2V 5B, Z-Image Turbo).

    python3 tools/art/generate_vfx.py --desktop "$COMFYUI_URL" --out output/vfx-work/raw
    python3 tools/art/pack_vfx.py output/vfx-work/raw client/public/assets

Jobs queue behind whatever is running. Re-running resumes from output/vfx-work/raw/jobs.json; finished files are kept.
"""
import argparse, json, pathlib, time, urllib.parse, urllib.request

BLACK = ' Isolated on a pure solid black background, VFX stock footage element, photorealistic, locked-off static camera, high dynamic range, sharp detail, 4k'
STILL = ', isolated on a pure solid black background, photograph, high speed flash photography, extremely detailed'
SWATCH = ', evenly lit, straight-on macro photograph filling the whole frame, no shadows'
JOBS = {
    'blast_a': ('wan', 101, 'High explosive grenade detonation filmed with a high speed camera. A small blinding white flash in the exact centre erupts outward into a turbulent rolling orange fireball with dark sooty smoke cells and flying glowing embers, the fire then burns out into thick dark grey-brown smoke that expands, thins out and dissipates to nothing. The whole explosion stays centred and fully inside the frame.' + BLACK),
    'blast_b': ('wan', 303, 'Wide shot from far away of a large aircraft bomb detonation. A blinding white flash in the lower centre erupts upward into a huge rolling orange fireball mushrooming up, wrapped in thick black oily smoke, with streaking burning fragments trailing thin smoke arcing outward, then the fire burns out into a dark smoke column. The whole explosion stays inside the frame with black margin on every side.' + BLACK),
    'flame_b': ('wan', 302, 'Wide shot from far away of a single compact bonfire-sized blaze of burning gasoline, seen small in the centre of the frame with a large empty black margin on every side. A broad fire base that narrows upward into many small, layered, turbulent orange tongues of flame and sparks, bright yellow core at the base, wisps breaking away above. Fast natural flicker, continuous steady burning. No logs, no ground, no fireplace.' + BLACK),
    'smoke_a': ('wan', 103, 'A dense cauliflower puff of light grey smoke bursts from the centre of the frame, billowing and curling with soft side lighting, expands, becomes wispy and slowly dissipates to nothing. Fully inside the frame with empty black around it.' + BLACK),
    'dust_a': ('wan', 104, 'A bullet strikes concrete: a sharp burst of pale beige dust and fine grit chips erupts upward and outward in a cone from the bottom centre of the frame, hangs, drifts and thins out to nothing. Slow motion. Fully inside the frame.' + BLACK),
    'muzzle_side_0': ('z', 200, 'a side view of a rifle muzzle flash with no gun visible, fire jet starting at the left edge centre and shooting to the right, bright white-hot core, star-shaped orange side jets from a flash hider' + STILL),
    'muzzle_side_1': ('z', 201, 'a side view of a carbine muzzle flash with no gun visible, starting at the left edge centre and shooting right, ragged forked orange flame, white-hot core, faint smoke, tiny sparks' + STILL),
    'tex_cloth': ('z', 231, 'flat seamless fabric texture swatch, plain neutral light grey heavy cotton combat uniform twill, visible weave, subtle wear, faint dirt and creases' + SWATCH),
    'tex_cordura': ('z', 232, 'flat texture of neutral grey cordura nylon plate carrier panel covered edge to edge with evenly spaced horizontal MOLLE webbing rows with stitched bartacks, slight dust' + SWATCH),
    'tex_armor': ('z', 233, 'flat texture of matte light grey painted composite armour surface, fine orange-peel grain, small scratches, chipped edges, scuffs and dust' + SWATCH),
}
AVOID = 'text, watermark, logo, people, ground, horizon, sky, landscape, buildings, camera movement, zoom, cut, cartoon, anime, illustration, grey background, frame border, static image, low quality, jpeg artifacts'


def node(kind, **inputs): return {'class_type': kind, 'inputs': inputs}


def graph(name, kind, seed, prompt):
    tag = 'voxel-tactics/vfx/' + name
    if kind == 'wan':
        return {
            '1': node('UNETLoader', unet_name='wan2.2_ti2v_5B_fp16.safetensors', weight_dtype='default'),
            '2': node('CLIPLoader', clip_name='umt5_xxl_fp8_e4m3fn_scaled.safetensors', type='wan', device='default'),
            '3': node('VAELoader', vae_name='wan2.2_vae.safetensors'),
            '4': node('CLIPTextEncode', text=prompt, clip=['2', 0]), '5': node('CLIPTextEncode', text=AVOID, clip=['2', 0]),
            '6': node('Wan22ImageToVideoLatent', vae=['3', 0], width=640, height=640, length=49, batch_size=1),
            '7': node('ModelSamplingSD3', model=['1', 0], shift=8.0),
            '8': node('KSampler', model=['7', 0], seed=seed, steps=24, cfg=5.0, sampler_name='uni_pc', scheduler='simple', positive=['4', 0], negative=['5', 0], latent_image=['6', 0], denoise=1.0),
            '9': node('VAEDecodeTiled', samples=['8', 0], vae=['3', 0], tile_size=512, overlap=64, temporal_size=64, temporal_overlap=8),
            'sc': node('ImageScale', image=['9', 0], upscale_method='area', width=384, height=384, crop='disabled'),
            'out': node('SaveAnimatedWEBP', images=['sc', 0], filename_prefix=tag, fps=24.0, lossless=False, quality=97, method='fastest')}
    return {
        '1': node('UNETLoader', unet_name='z_image_turbo_bf16.safetensors', weight_dtype='default'),
        '2': node('CLIPLoader', clip_name='qwen_3_4b.safetensors', type='lumina2', device='default'),
        '3': node('VAELoader', vae_name='ae.safetensors'), '4': node('CLIPTextEncode', text=prompt, clip=['2', 0]),
        '5': node('ConditioningZeroOut', conditioning=['4', 0]), '6': node('EmptySD3LatentImage', width=1024, height=1024, batch_size=1),
        '7': node('ModelSamplingAuraFlow', model=['1', 0], shift=3.0),
        '8': node('KSampler', model=['7', 0], seed=seed, steps=9, cfg=1.0, sampler_name='res_multistep', scheduler='simple', positive=['4', 0], negative=['5', 0], latent_image=['6', 0], denoise=1.0),
        '9': node('VAEDecode', samples=['8', 0], vae=['3', 0]), 'out': node('SaveImage', images=['9', 0], filename_prefix=tag)}


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--desktop', required=True); ap.add_argument('--out', required=True); ap.add_argument('--only', nargs='*')
    a = ap.parse_args(); base = a.desktop.rstrip('/'); out = pathlib.Path(a.out); out.mkdir(parents=True, exist_ok=True); book = out / 'jobs.json'
    ids = json.loads(book.read_text()) if book.exists() else {}
    names = [n for n in (a.only or JOBS) if not list(out.glob(n + '.*'))]
    for n in names:
        if n in ids: continue
        body = json.dumps({'prompt': graph(n, *JOBS[n]), 'client_id': 'fireteam-vfx'}).encode()
        ids[n] = json.load(urllib.request.urlopen(urllib.request.Request(base + '/prompt', body, {'Content-Type': 'application/json'}), timeout=60))['prompt_id']
        book.write_text(json.dumps(ids, indent=1))
    while names:
        for n in list(names):
            h = json.load(urllib.request.urlopen(f'{base}/history/{ids[n]}', timeout=30)).get(ids[n])
            if not h: continue
            names.remove(n)
            if h['status']['status_str'] != 'success': print('failed', n, h['status']['messages'][-1]); continue
            for i in h['outputs']['out']['images']:
                q = urllib.parse.urlencode({k: i[k] for k in ('filename', 'type', 'subfolder')})
                (out / (n + pathlib.Path(i['filename']).suffix)).write_bytes(urllib.request.urlopen(f'{base}/view?{q}', timeout=600).read()); print('got', n)
        if names: time.sleep(5)


if __name__ == '__main__': main()
