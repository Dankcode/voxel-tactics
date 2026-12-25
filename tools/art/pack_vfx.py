"""Packs generated footage (tools/art/generate_vfx.py) into the game's effect flipbooks and soldier swatches.

    python3 tools/art/pack_vfx.py output/vfx-work/raw client/public/assets

The footage is shot on black, so a frame already is premultiplied colour. The shader derives coverage from
brightness; `matte` lifts dark soot inside a cloud just enough to stay opaque. No alpha channel is shipped.
"""
import sys, pathlib
import numpy as np
from PIL import Image, ImageFilter, ImageSequence

RAW, OUT = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
FX, TEX = OUT / 'fx', OUT / 'characters' / 'soldier'
for d in (FX, TEX): d.mkdir(parents=True, exist_ok=True)


def frames(name):
    im = Image.open(RAW / f'{name}.webp')
    return [f.convert('RGB') for f in ImageSequence.Iterator(im)]


def bounds(fr, thr=26, pad=1.06, square=True):
    m = np.max([np.asarray(f.convert('L')) for f in fr[::3]], axis=0) > thr
    ys, xs = np.where(m)
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    s = max(x1 - x0, y1 - y0) * pad
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    return cx - s / 2, cy - s / 2, cx + s / 2, cy + s / 2


def edge_fade(n, m=.07, bottom=True):
    r = np.clip(np.minimum(np.arange(n), n - 1 - np.arange(n)) / (n * m), 0, 1)
    v = r.copy()
    if not bottom: v[n // 2:] = 1
    return (v[:, None] * r[None, :])[..., None]


def matte(a, floor):
    """Soot darker than the shader's threshold gets a floor inside the cloud's closed silhouette."""
    lum = Image.fromarray(a.max(axis=2).astype('uint8')).filter(ImageFilter.GaussianBlur(1.2))
    k = lum.point(lambda v: 255 if v > 20 else 0).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.MinFilter(13)).filter(ImageFilter.GaussianBlur(2))
    k = np.asarray(k, float)[..., None] / 255
    need = np.clip(floor * k - a.max(axis=2, keepdims=True), 0, 255)
    return a + need


def sheet(name, fr, cols, cell, box=None, floor=0, black=8, radial=False, bottom=True, quality=88, grey=False, sooty=False, rooted=False):
    rows = -(-len(fr) // cols)
    out = Image.new('RGB', (cols * cell, rows * cell))
    f = edge_fade(cell, bottom=bottom)
    if radial:
        y, x = np.mgrid[0:cell, 0:cell] / (cell - 1) * 2 - 1
        f = f * np.clip((1.0 - np.hypot(x, y)) / .45, 0, 1)[..., None] ** .8
    if rooted:  # the base of a ground burst melts into dust instead of ending on a straight line
        y, x = np.mgrid[0:cell, 0:cell] / (cell - 1); edge = .97 - 1.5 * (x - .5) ** 2
        t = np.clip((edge - y) / .24, 0, 1); f = f * (t * t * (3 - 2 * t))[..., None]
    for i, im in enumerate(fr):
        im = im.transform((cell, cell), Image.EXTENT, box, Image.BICUBIC) if box else im.resize((cell, cell), Image.LANCZOS)
        a = np.clip((np.asarray(im, float) - black) * 255 / (255 - black), 0, 255)
        if grey: a = np.repeat(a.max(axis=2, keepdims=True), 3, axis=2)
        if sooty:  # smoke picks up a mauve cast from the video model; only the burning parts keep their colour
            m = a.max(axis=2, keepdims=True); k = np.clip((m - 70) / 90, 0, 1); g = a.mean(axis=2, keepdims=True) * np.array([1.04, 1.0, .95])
            a = a * k + g * (1 - k)
        if floor: a = matte(a, floor)
        out.paste(Image.fromarray(np.clip(a * f, 0, 255).astype('uint8')), (i % cols * cell, i // cols * cell))
    out.save(FX / f'{name}.webp', quality=quality, method=6)
    print(name, out.size, (FX / f'{name}.webp').stat().st_size)


def pick(fr, n, a=0, b=None, ease=1):
    b = len(fr) - 1 if b is None else b
    return [fr[round(a + (b - a) * (i / (n - 1)) ** ease)] for i in range(n)]


def loop(fr, n, fade):
    """Cross-fades the tail over the head so the last frame runs into the first."""
    k = len(fr) - fade
    out = [np.asarray(f, float) for f in fr[:k]]
    for i in range(fade):
        t = (i + 1) / (fade + 1)
        out[i] = np.maximum(np.asarray(fr[k + i], float) * (1 - t) ** .6, out[i] * t ** .6)
    return [Image.fromarray(out[round(i * k / n) % k].astype('uint8')) for i in range(n)]


def has(n): return any(RAW.glob(n + '.*'))


if has('blast_a'):
    fr = frames('blast_a'); sheet('blast', pick(fr, 36, ease=1.1), 6, 224, bounds(fr), floor=34, sooty=True)
if has('blast_b'):
    fr = frames('blast_b'); w = fr[0].size[0]; sheet('blast-big', pick(fr, 36, ease=1.1), 6, 224, (w * .07, w * .055, w * .93, w * .915), black=44, sooty=True, rooted=True)
if has('flame_b'):
    fr = frames('flame_b'); sheet('fire', loop(fr[4:], 36, 9), 6, 192, bounds(fr, 60), black=12)
if has('smoke_a'):
    fr = frames('smoke_a'); w = fr[0].size[0]
    sheet('smoke', pick(fr, 16, 6), 4, 256, (w * .10, w * .22, w * .92, w * 1.04), black=6, radial=True, grey=True)
if has('dust_a'):
    fr = frames('dust_a'); w = fr[0].size[0]; sheet('dust', pick(fr, 16, ease=1.3), 4, 224, (w * .03, w * .03, w * .97, w * .97), black=12, grey=True)

if has('muzzle_side_1'):
    out = Image.new('RGB', (1024, 1024))
    def crop(n, box, at, flip=False, size=(512, 512)):
        im = Image.open(RAW / f'{n}.png').convert('RGB').crop(box).resize(size, Image.LANCZOS)
        if flip: im = im.transpose(Image.FLIP_LEFT_RIGHT)
        a = np.clip((np.asarray(im, float) - 14) * 255 / 241, 0, 255)
        x = np.linspace(0, 1, size[0]); y = np.linspace(0, 1, size[1])
        k = np.minimum(1, np.minimum(y, 1 - y) / .10)[:, None] * np.minimum(1, (1 - x) / .16)[None, :] * np.minimum(1, x / .03)[None, :]
        out.paste(Image.fromarray((a * k[..., None]).astype('uint8')), at)
    crop('muzzle_side_1', (188, 190, 1024, 1024 - 190), (0, 0))
    crop('muzzle_side_0', (60, 170, 694, 170 + 634 + 100), (512, 0), True)
    # seen from the front a flash is a ragged ball of burning gas: the first frames of the detonation
    if has('blast_a'):
        fr = frames('blast_a'); w = fr[0].size[0]
        for i, n in enumerate((1, 6)):
            im = fr[n]; m = np.asarray(im.convert('L')) > 60; ys, xs = np.where(m); r = max(np.ptp(xs), np.ptp(ys)) * .62; cx, cy = xs.mean(), ys.mean()
            im = im.transform((512, 512), Image.EXTENT, (cx - r, cy - r, cx + r, cy + r), Image.BICUBIC)
            out.paste(Image.fromarray((np.clip((np.asarray(im, float) - 10) * 255 / 245, 0, 255) * edge_fade(512, .1)).astype('uint8')), (i * 512, 512))
    out.save(FX / 'muzzle.webp', quality=88, method=6)

def swatch(name, src, size=512, crop=.8, contrast=1.0, grey=True, strength=2.2, mean=128):
    """Flattens lighting, wraps the edges and derives a normal map from the weave."""
    im = Image.open(RAW / f'{src}.png').convert('RGB'); w, h = im.size; c = (1 - crop) / 2
    im = im.crop((int(w * c), int(h * c), int(w * (1 - c)), int(h * (1 - c)))).resize((size, size), Image.LANCZOS)
    a = np.asarray(im, float)
    low = np.asarray(im.filter(ImageFilter.GaussianBlur(size / 5)), float)
    a = a - low + low.mean(axis=(0, 1))
    if grey: a = np.repeat(a.mean(axis=2, keepdims=True), 3, axis=2)
    else: a = a.mean(axis=2, keepdims=True) * .35 + a * .65
    a = (a - a.mean()) * contrast + mean
    k = size // 6; r = np.ones(size); t = np.linspace(0, 1, k); r[:k] = t; r[-k:] = t[::-1]
    r = r * r * (3 - 2 * r); m = (r[:, None] * r[None, :])[..., None]
    a = a * m + np.roll(a, (size // 2, size // 2), (0, 1)) * (1 - m)
    out = Image.fromarray(np.clip(a, 0, 255).astype('uint8'))
    out.save(TEX / f'{name}.jpg', quality=84)
    g = np.asarray(out.convert('L').filter(ImageFilter.GaussianBlur(.7)), float) / 255 * strength * 3
    dx = np.roll(g, -1, 1) - np.roll(g, 1, 1); dy = np.roll(g, -1, 0) - np.roll(g, 1, 0)
    n = np.dstack([-dx, dy, np.ones_like(g)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    Image.fromarray(((n * .5 + .5) * 255).astype('uint8')).resize((size, size)).save(TEX / f'{name}_n.jpg', quality=88)
    print(name, (TEX / f'{name}.jpg').stat().st_size)


if has('tex_cloth'): swatch('cloth', 'tex_cloth', contrast=1.1)
if has('tex_cordura'): swatch('cordura', 'tex_cordura', contrast=1.0, strength=1.6)
if has('tex_armor'): swatch('armor', 'tex_armor', contrast=1.2, strength=1.2)


def camo(size=512, seed=5):
    """Four-tone woodland blotches over the same weave as the plain cloth, tileable, kept near mid grey so outfits can tint it."""
    rng = np.random.default_rng(seed); f = np.fft.fftfreq(size) * size; k = np.hypot(f[:, None] * 1.5, f[None, :])
    def noise(lo, hi):
        n = np.fft.ifft2(np.fft.fft2(rng.standard_normal((size, size))) * np.exp(-((k - (lo + hi) / 2) / ((hi - lo) / 2)) ** 2)).real
        return (n - n.mean()) / n.std()
    a, b, c = noise(2, 7) + noise(9, 22) * .28, noise(2, 7) + noise(9, 22) * .28, noise(3, 9) + noise(12, 26) * .3
    out = np.tile(np.array([150, 150, 128.]), (size, size, 1))
    out[a > .25] = (112, 122, 92); out[b > .75] = (120, 98, 72); out[c > 1.15] = (62, 62, 54)
    im = np.asarray(Image.fromarray(out.astype('uint8')).filter(ImageFilter.GaussianBlur(.8)), float)
    weave = np.asarray(Image.open(TEX / 'cloth.jpg').convert('L').resize((size, size)), float)[..., None] / 128
    Image.fromarray(np.clip(im * (.45 + .55 * weave), 0, 255).astype('uint8')).save(TEX / 'camo.jpg', quality=84)
    Image.open(TEX / 'cloth_n.jpg').save(TEX / 'camo_n.jpg', quality=88)


if (TEX / 'cloth.jpg').exists(): camo()
