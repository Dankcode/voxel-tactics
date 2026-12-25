"""Concept sheets, then shapes, on the desktop. Run from the repository root; run it again to keep waiting.
   COMFYUI_URL=... python3 tools/art/assets3d/build.py sheets|refine|views|shapes [asset ...]"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comfy import OUT, paint, run, sculpt
from prompts import ASSETS, SHEET

step, names = sys.argv[1], sys.argv[2:] or list(ASSETS)
CELL = {'front': (0, 0), 'left': (1, 0), 'back': (2, 0), 'right': (0, 1), 'top': (1, 1), 'hero': (2, 1)}

if step == 'sheets':    # paint over the drawn angles; above 0.65 the angles stop agreeing
    run({f'sheet/{n}.png': lambda n=n: paint(SHEET.format(d=ASSETS[n][0]), 1536, 1024, 11, n, init=f'{OUT}/guide/{n}.png', denoise=.62, steps=12) for n in names}, 165)
if step == 'refine':    # second pass at 1.5x for texture detail, same outlines
    from PIL import Image
    os.makedirs(f'{OUT}/up', exist_ok=True)
    def big(n):
        Image.open(f'{OUT}/sheet/{n}.png').convert('RGB').resize((2304, 1536), Image.LANCZOS).save(f'{OUT}/up/{n}.png')
        return paint(SHEET.format(d=ASSETS[n][0]), 2304, 1536, 5, n + '_hi', init=f'{OUT}/up/{n}.png', denoise=.36, steps=14)
    run({f'hi/{n}.png': lambda n=n: big(n) for n in names if os.path.exists(f'{OUT}/sheet/{n}.png')}, 165)
if step == 'views':     # cut the sheet, white background, one scale for all angles
    import numpy as np
    from PIL import Image, ImageFilter
    for n in names:
        src = next(p for p in (f'{OUT}/hi/{n}.png', f'{OUT}/sheet/{n}.png') if os.path.exists(p))
        im = Image.open(src).convert('RGB')
        s = im.width // 3
        guide = Image.open(f'{OUT}/guide/{n}.png').convert('RGB').resize(im.size, Image.LANCZOS)
        for v, (i, j) in CELL.items():
            box = (i * s, j * s, i * s + s, j * s + s)
            a, g = im.crop(box), guide.crop(box)
            x = np.asarray(a).astype(int)
            edge = np.concatenate([x[:6].reshape(-1, 3), x[-6:].reshape(-1, 3), x[:, :6].reshape(-1, 3), x[:, -6:].reshape(-1, 3)])
            m = np.abs(x - np.median(edge, 0)).max(2) > 16
            gx = np.asarray(g).astype(int)
            near = Image.fromarray(((np.abs(gx - gx[2, 2]).max(2) > 10) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(25))
            solid = Image.fromarray(((np.abs(gx - gx[2, 2]).max(2) > 10) * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(23))
            m = (m & (np.asarray(near) > 0)) | (np.asarray(solid) > 0)
            m = Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(5))
            os.makedirs(f'{OUT}/views/{n}', exist_ok=True)
            m.save(f'{OUT}/views/{n}/{v}_mask.png')
            a.save(f'{OUT}/views/{n}/{v}_raw.png')
            w = Image.new('RGB', a.size, 'white')
            w.paste(a, mask=m.filter(ImageFilter.GaussianBlur(1)))
            w.resize((1024, 1024), Image.LANCZOS).save(f'{OUT}/views/{n}/{v}.png')
        print('views', n, src)
if step == 'shapes':
    run({f'raw/{n}.glb': lambda n=n: sculpt({v: f'{OUT}/views/{n}/{v}.png' for v in ('front', 'left', 'back', 'right')}, 5, n) for n in names}, 165)
