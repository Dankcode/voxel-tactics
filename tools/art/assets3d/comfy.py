"""Small client for the desktop ComfyUI. Set COMFYUI_URL first; the address is never stored in the repo."""
import json, os, time, urllib.parse, urllib.request, uuid

URL = os.environ['COMFYUI_URL'].rstrip('/')
OUT = os.environ.get('ASSETS3D_OUT', 'output/assets3d')


def call(path, data=None, timeout=90):
    r = urllib.request.Request(URL + path, data=json.dumps(data).encode() if data else None, headers={'Content-Type': 'application/json'})
    return urllib.request.urlopen(r, timeout=timeout).read()


def upload(path):
    mark, name = uuid.uuid4().hex, 'vt3d_' + uuid.uuid4().hex[:8] + '_' + os.path.basename(path)
    head = f'--{mark}\r\nContent-Disposition: form-data; name="image"; filename="{name}"\r\nContent-Type: image/png\r\n\r\n'
    body = head.encode() + open(path, 'rb').read() + f'\r\n--{mark}--\r\n'.encode()
    r = urllib.request.Request(URL + '/upload/image', data=body, headers={'Content-Type': 'multipart/form-data; boundary=' + mark})
    return json.loads(urllib.request.urlopen(r, timeout=90).read())['name']


def node(kind, **inputs):
    return {'class_type': kind, 'inputs': inputs}


def paint(prompt, w, h, seed, name, init=None, denoise=1.0, steps=9):
    """Z-Image Turbo, from text or over a drawing."""
    g = {'3': node('UNETLoader', unet_name='z_image_turbo_bf16.safetensors', weight_dtype='default'),
         '4': node('ModelSamplingAuraFlow', model=['3', 0], shift=3.0),
         '5': node('CLIPLoader', clip_name='qwen_3_4b.safetensors', type='lumina2', device='default'),
         '6': node('CLIPTextEncode', text=prompt, clip=['5', 0]), '7': node('ConditioningZeroOut', conditioning=['6', 0]),
         '8': node('VAELoader', vae_name='ae.safetensors'), '9': node('EmptySD3LatentImage', width=w, height=h, batch_size=1),
         '10': node('KSampler', model=['4', 0], seed=seed, steps=steps, cfg=1.0, sampler_name='res_multistep', scheduler='simple',
                    positive=['6', 0], negative=['7', 0], latent_image=['9', 0], denoise=denoise),
         '11': node('VAEDecode', samples=['10', 0], vae=['8', 0]),
         '12': node('SaveImage', images=['11', 0], filename_prefix='voxel-tactics/assets3d/' + name)}
    if init:
        g['20'] = node('LoadImage', image=upload(init))
        g['9'] = node('VAEEncode', pixels=['20', 0], vae=['8', 0])
    return g


def sculpt(views, seed, name):
    """Hunyuan3D-2mv, with the settings of the video automation character. views: front, left, back, right -> file."""
    g = {'1': node('ImageOnlyCheckpointLoader', ckpt_name='hunyuan3d-dit-v2-mv_fp16.safetensors'),
         '9': node('ModelSamplingAuraFlow', model=['1', 0], shift=1.0)}
    c = {}
    for i, (view, path) in enumerate(views.items()):
        g[f'2{i}'] = node('LoadImage', image=upload(path))
        g[f'3{i}'] = node('CLIPVisionEncode', clip_vision=['1', 1], image=[f'2{i}', 0], crop='none')
        c[view] = [f'3{i}', 0]
    g['4'] = node('Hunyuan3Dv2ConditioningMultiView', **c)
    g['5'] = node('EmptyLatentHunyuan3Dv2', resolution=3072, batch_size=1)
    g['6'] = node('KSampler', model=['9', 0], seed=seed, steps=30, cfg=5.5, sampler_name='euler', scheduler='normal',
                  positive=['4', 0], negative=['4', 1], latent_image=['5', 0], denoise=1.0)
    g['7'] = node('VAEDecodeHunyuan3D', samples=['6', 0], vae=['1', 2], num_chunks=8000, octree_resolution=256)
    g['8'] = node('VoxelToMesh', voxel=['7', 0], algorithm='surface net', threshold=0.6)
    g['10'] = node('SaveGLB', mesh=['8', 0], filename_prefix='voxel-tactics/assets3d/' + name)
    return g


def run(jobs, limit=160):
    """jobs: output file (relative to OUT) -> function that returns a graph. Run again to keep waiting."""
    receipts = OUT + '/pending.json'
    os.makedirs(OUT, exist_ok=True)
    wait = json.load(open(receipts)) if os.path.exists(receipts) else {}
    for f, make in jobs.items():
        if f not in wait and not os.path.exists(f'{OUT}/{f}'):
            wait[f] = json.loads(call('/prompt', {'prompt': make(), 'client_id': 'voxel-assets3d'}))['prompt_id']
            json.dump(wait, open(receipts, 'w'))
    t = time.time()
    while wait and time.time() - t < limit:
        for f in list(wait):
            h = json.loads(call('/history/' + wait[f])).get(wait[f])
            if not h:
                continue
            if h['status']['status_str'] != 'success':
                print('FAILED', f, json.dumps(h['status'])[-600:])
            for o in h['outputs'].values():
                for group in o.values():
                    for i in group if isinstance(group, list) else []:
                        if isinstance(i, dict) and 'filename' in i:
                            q = urllib.parse.urlencode({k: i[k] for k in ('filename', 'subfolder', 'type')})
                            data = call('/view?' + q, timeout=170)
                            os.makedirs(os.path.dirname(f'{OUT}/{f}'), exist_ok=True)
                            open(f'{OUT}/{f}', 'wb').write(data)
                            print('done', f, len(data), round(time.time() - t))
            del wait[f]
            json.dump(wait, open(receipts, 'w'))
        time.sleep(2)
    print('waiting for', list(wait))
