"""Turns a picture of a material into a recolourable surface for the maps.
Run: python3 tools/surfaces/from_photo.py picture.png name --colors '#8d4a3a,#a89c8a,#4e3029' [--crop x0,y0,x1,y1] [--copies 2] [--quilt] [--avoid '#b8923a']
The three colours are read off the picture: the material, what lies between it, and its dirt or wear. They go into shared/build/Surfaces.js.
--crop    one whole repeat of the pattern (cut on the joints). The picture may be larger; what lies beside the crop is used to hide the seam.
--copies  how many repeats are stacked to make the result square. Every second one is shifted and mirrored so the repeat does not show.
--shift   how far (0 to 1 of the width) every second copy moves; pick a whole number of bricks or tiles.
--rows    for boards: every row of the repeat slides by its own amount, so the board ends do not line up.
--quilt   for materials without a pattern (grass, plaster, rust): patches are sewn together along their least visible seams.
--avoid   a colour that must not come along, such as road paint.
Every surface is a tileable JPG: red = light and dark detail (200 is neutral), green = second colour, blue = third colour."""
import argparse, os
import numpy as np, cv2

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../client/public/assets/surfaces')
LUM = np.array([0.2126, 0.7152, 0.0722], np.float32)

def to_lin(v): return np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4).astype(np.float32)
def to_srgb(v): return np.where(v <= 0.0031308, v * 12.92, 1.055 * np.maximum(v, 0) ** (1 / 2.4) - 0.055).astype(np.float32)
def parse(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
def hexed(c): return '#' + ''.join(f'{int(round(np.clip(v, 0, 1) * 255)):02x}' for v in c)
def lab(img): return cv2.cvtColor(img.astype(np.float32), cv2.COLOR_RGB2LAB)

def level(img, keep=0.35):
    """Evens out light that falls off across the picture, so repeats do not show as a grid."""
    g = img @ LUM; wide = cv2.GaussianBlur(g, (0, 0), max(img.shape) / 5, borderType=cv2.BORDER_REFLECT); return np.clip(img * (1 - (1 - keep) * (1 - g.mean() / np.maximum(wide, 1e-3)))[..., None], 0, 1)

def cut(img, box, w, h, fade):
    """One repeat of the pattern, faded into what follows it so left meets right and top meets bottom."""
    x0, y0, x1, y1 = box; sx, sy = (x1 - x0) / w, (y1 - y0) / h; H, W = img.shape[:2]
    def grab(dx, dy):
        mx, my = np.meshgrid(x0 + dx + (np.arange(w) + 0.5) * sx - 0.5, y0 + dy + (np.arange(h) + 0.5) * sy - 0.5); return cv2.remap(img, mx.astype(np.float32), my.astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)
    a = grab(0, 0); ramp = lambda n, k: np.clip((np.arange(n) + 0.5) / max(1, k), 0, 1).astype(np.float32); smooth = lambda t: t * t * (3 - 2 * t)
    right, below = x1 + fade * sx <= W + 1, y1 + fade * sy <= H + 1
    kx = smooth(ramp(w, fade))[None, :, None]; other = grab(x1 - x0, 0) if right else grab(0, 0)[:, ::-1]; a = a * kx + other * (1 - kx) if right else a
    if not right: far = grab(-(x1 - x0), 0); k = smooth(ramp(w, fade))[::-1][None, :, None]; a = a * k + far * (1 - k) if x0 - fade * sx >= -1 else blend_edge(a, 1, fade)
    if below: ky = smooth(ramp(h, fade))[:, None, None]; low = grab(0, y1 - y0); a = a * ky + low * (1 - ky)
    elif y0 - fade * sy >= -1: ky = smooth(ramp(h, fade))[::-1][:, None, None]; up = grab(0, -(y1 - y0)); a = a * ky + up * (1 - ky)
    else: a = blend_edge(a, 0, fade)
    return a

def blend_edge(a, axis, fade):
    """Without spare picture beside the crop, both edges are drawn towards their common mean."""
    a = a if axis == 0 else a.transpose(1, 0, 2); n = a.shape[0]; t = (np.clip((np.arange(n) + 0.5) / fade, 0, 1)); k = (t * t * (3 - 2 * t))[:, None, None]
    head, tail = a[:fade].copy(), a[-fade:].copy(); mean = (head + tail[::-1]) / 2; out = a.copy(); out[:fade] = head * k[:fade] + mean * (1 - k[:fade]); out[-fade:] = tail * k[:fade][::-1] + mean[::-1] * (1 - k[:fade][::-1])
    return out if axis == 0 else out.transpose(1, 0, 2)

def quilt(img, n, block, lap, rng, bad=None, tries=500):
    """Sews random patches into an n x n picture whose edges meet, cutting every overlap along its least visible line."""
    H, W = img.shape[:2]; step = block - lap; count = int(np.ceil(n / step)); size = count * step; out = np.zeros((size, size, 3), np.float32); done = np.zeros((size, size), bool)
    spots = [(int(rng.integers(0, H - block + 1)), int(rng.integers(0, W - block + 1))) for _ in range(tries * 4)]
    if bad is not None: total = cv2.integral(bad.astype(np.uint8)); spots = [(y, x) for y, x in spots if total[y + block, x + block] - total[y, x + block] - total[y + block, x] + total[y, x] == 0]
    spots = spots[:tries]; patches = np.stack([img[y:y + block, x:x + block] for y, x in spots]); used = np.zeros(len(patches))
    def seam(err):
        cost = err.copy(); m, k = cost.shape
        for i in range(1, m): prev = cost[i - 1]; cost[i] += np.minimum(np.minimum(np.r_[1e9, prev[:-1]], prev), np.r_[prev[1:], 1e9])
        path = np.zeros(m, int); path[-1] = int(cost[-1].argmin())
        for i in range(m - 2, -1, -1): lo = max(0, path[i + 1] - 1); path[i] = lo + int(cost[i, lo:path[i + 1] + 2].argmin())
        return path
    for j in range(count):
        for i in range(count):
            ys, xs = (np.arange(block) + j * step) % size, (np.arange(block) + i * step) % size; have = done[np.ix_(ys, xs)]; old = out[np.ix_(ys, xs)]
            err = (((patches - old) ** 2).sum(3) * have).sum((1, 2)) / max(1, have.sum()) if have.any() else rng.random(len(patches)) * 1e-3
            pick = int((err + used * err.std() * 0.8 + rng.random(len(patches)) * err.std() * 0.15).argmin()); used[pick] += 1; new = patches[pick]; d = ((new - old) ** 2).sum(2); mask = np.ones((block, block), np.float32)
            if have[:, :lap].all(): p = seam(d[:, :lap]); mask *= (np.arange(block)[None] >= p[:, None])
            if have[:lap].all(): p = seam(d[:lap].T); mask *= (np.arange(block)[:, None] >= p[None])
            if have[:, -lap:].all(): p = seam(d[:, -lap:]); mask *= (np.arange(block)[None] <= (block - lap + p)[:, None])
            if have[-lap:].all(): p = seam(d[-lap:].T); mask *= (np.arange(block)[:, None] <= (block - lap + p)[None])
            mask = np.where(have, cv2.GaussianBlur(mask, (0, 0), 1.2), 1)[..., None]; out[np.ix_(ys, xs)] = new * mask + old * (1 - mask); done[np.ix_(ys, xs)] = True
    return cv2.resize(np.pad(out, ((8, 8), (8, 8), (0, 0)), mode='wrap'), None, fx=n / size, fy=n / size, interpolation=cv2.INTER_AREA)[round(8 * n / size):round(8 * n / size) + n, round(8 * n / size):round(8 * n / size) + n]

def layers(img, colors, calm=0.12, soft=0.004):
    """Finds, for every pixel, the mix of the three colours and the brightness that together give the original back."""
    a, b, c = [to_lin(v) for v in colors]; lin = np.maximum(to_lin(img), 1e-4); steps = np.linspace(0, 1, 9); mixes = [(g, t) for t in steps for g in (steps if t < 0.99 else [0])]
    tone = lin / lin.sum(2, keepdims=True); light = np.log(lin @ LUM); total = np.zeros(img.shape[:2], np.float32); second, third = total.copy(), total.copy(); best = None; costs = []
    for g, t in mixes:
        m = (a * (1 - g) + b * g) * (1 - t) + c * t; costs.append(((tone - m / m.sum()) ** 2).sum(2) + calm * 0.02 * (light - np.log(m @ LUM)) ** 2 + 0.0004 * (g + t))
    best = np.min(costs, 0)
    for (g, t), e in zip(mixes, costs): w = np.exp(-(e - best) / (soft * 0.12)); total += w; second += w * g; third += w * t
    second, third = second / total, third / total; base = (a * (1 - second[..., None]) + b * second[..., None]) * (1 - third[..., None]) + c * third[..., None]; k = np.sqrt(np.clip((lin @ LUM) / np.maximum(base @ LUM, 1e-4), 0, 1.6))
    return np.stack([np.clip(k / 1.275, 0, 1), second, third], 2)

def show(sheet, colors):
    a, b, c = [to_lin(parse(h)) for h in colors]; k = sheet[..., 0:1] * 1.275; m = (a * (1 - sheet[..., 1:2]) + b * sheet[..., 1:2]) * (1 - sheet[..., 2:3]) + c * sheet[..., 2:3]; return np.clip(to_srgb(m * k * k), 0, 1)

def main():
    q = argparse.ArgumentParser(); q.add_argument('picture'); q.add_argument('name'); q.add_argument('--colors', required=True); q.add_argument('--crop'); q.add_argument('--copies', type=int, default=1); q.add_argument('--shift', type=float, default=0.4); q.add_argument('--rows', type=int, default=0); q.add_argument('--quilt', action='store_true'); q.add_argument('--avoid'); q.add_argument('--size', type=int, default=512); q.add_argument('--fade', type=int, default=18); q.add_argument('--calm', type=float, default=0.12); q.add_argument('--block', type=int, default=64); q.add_argument('--seed', type=int, default=1); q.add_argument('--flip', type=int, default=1); q.add_argument('--out', default=OUT); q.add_argument('--preview')
    o = q.parse_args(); img = cv2.cvtColor(cv2.imread(o.picture, cv2.IMREAD_COLOR), cv2.COLOR_BGR2RGB).astype(np.float32) / 255; n = o.size; rng = np.random.default_rng(o.seed); start = [parse(h) for h in o.colors.split(',')]
    if o.quilt:
        if o.crop: x0, y0, x1, y1 = [int(float(v)) for v in o.crop.split(',')]; img = img[y0:y1, x0:x1]
        bad = None
        if o.avoid: bad = cv2.dilate((np.linalg.norm(lab(img)[..., 1:] - lab(np.array([[parse(o.avoid)]], np.float32))[0, 0, 1:], axis=2) < 13).astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
        img = level(img); k = max(1.0, n / 420); big = cv2.resize(img, None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC); tile = quilt(np.clip(big, 0, 1), n, int(o.block * k) // 2 * 2, int(o.block * k) // 8 * 2, rng, None if bad is None else cv2.resize(bad.astype(np.uint8), (big.shape[1], big.shape[0]), interpolation=cv2.INTER_NEAREST) > 0)
    else:
        img = level(img, 0.55); box = [float(v) for v in o.crop.split(',')] if o.crop else [0, 0, img.shape[1], img.shape[0]]; h = [round(n * (i + 1) / o.copies) - round(n * i / o.copies) for i in range(o.copies)]; rows = []
        for i in range(o.copies):
            part = np.clip(cut(img, box, n, h[i], o.fade), 0, 1)
            if i % 2: part = np.roll(part[:, ::-1] if o.flip else part, round(o.shift * n), axis=1)
            elif i: part = np.roll(part, round(o.shift * i * n), axis=1)
            rows.append(part)
        tile = np.concatenate(rows, 0)
        for r in range(o.rows * o.copies): a, b = round(n * r / (o.rows * o.copies)), round(n * (r + 1) / (o.rows * o.copies)); tile[a:b] = np.roll(tile[a:b], int(rng.integers(0, n)), axis=1)
    colors = o.colors.split(','); sheet = layers(np.clip(tile, 0, 1), start, o.calm); path = os.path.join(o.out, f'{o.name}.jpg')
    from PIL import Image
    Image.fromarray((sheet * 255 + 0.5).astype(np.uint8)).save(path, quality=86, subsampling=0)
    back = show(np.asarray(Image.open(path)).astype(np.float32) / 255, colors); print(o.name, f'{os.path.getsize(path) // 1024} KB', f'off by {np.abs(back - tile).mean() * 255:.1f} of 255')
    if o.preview: Image.fromarray((np.concatenate([np.tile(tile, (2, 2, 1)), np.tile(back, (2, 2, 1))], 1) * 255).astype(np.uint8)).save(o.preview, quality=90)

if __name__ == '__main__': main()
