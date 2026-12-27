"""Paint tinted guide views on the desktop ComfyUI. Usage: COMFYUI_URL=... python zimage_views.py <guides> <out> prompts.json
Guides are k1SE.jpg, k1SW.jpg ... The digit picks the prompt. One job per digit, so the model loads once per four views."""
import glob, json, os, sys, time, urllib.parse
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'assets3d'))
import comfy
from comfy import node

W, H, STRENGTH, SEED = 2048, 1152, 0.45, 7
guides, out, prompts = sys.argv[1], sys.argv[2], json.load(open(sys.argv[3]))
os.makedirs(out, exist_ok=True)
for sheet, text in prompts.items():
    views = sorted(glob.glob(f'{guides}/k{sheet}*.jpg'))
    g = {'m': node('UNETLoader', unet_name='z_image_turbo_bf16.safetensors', weight_dtype='fp8_e4m3fn'), 's': node('ModelSamplingAuraFlow', model=['m', 0], shift=3.0),
         'c': node('CLIPLoader', clip_name='qwen_3_4b.safetensors', type='lumina2', device='default'), 'v': node('VAELoader', vae_name='ae.safetensors'),
         'p': node('CLIPTextEncode', text=text, clip=['c', 0]), 'n': node('ConditioningZeroOut', conditioning=['p', 0])}
    for i, path in enumerate(views):
        g[f'a{i}'] = node('LoadImage', image=comfy.upload(path))
        g[f'b{i}'] = node('ImageScale', image=[f'a{i}', 0], upscale_method='lanczos', width=W, height=H, crop='disabled')
        g[f'e{i}'] = node('VAEEncode', pixels=[f'b{i}', 0], vae=['v', 0])
        g[f'k{i}'] = node('KSampler', model=['s', 0], seed=SEED, steps=9, cfg=1.0, sampler_name='res_multistep', scheduler='simple', positive=['p', 0], negative=['n', 0], latent_image=[f'e{i}', 0], denoise=STRENGTH)
        g[f'd{i}'] = node('VAEDecode', samples=[f'k{i}', 0], vae=['v', 0])
        g[f'o{i}'] = node('SaveImage', images=[f'd{i}', 0], filename_prefix='voxel-tactics/world/view')
    job = json.loads(comfy.call('/prompt', {'prompt': g, 'client_id': 'vt-world'}))['prompt_id']
    while not (h := json.loads(comfy.call('/history/' + job)).get(job)):
        time.sleep(3)
    if h['status']['status_str'] != 'success':
        raise SystemExit(json.dumps(h['status'])[-800:])
    for i, path in enumerate(views):
        image = h['outputs'][f'o{i}']['images'][0]
        open(f"{out}/f{os.path.basename(path)[1:-4]}.png", 'wb').write(comfy.call('/view?' + urllib.parse.urlencode(image), timeout=170))
    print('sheet', sheet, 'done')
