"""Paints the surface library. Run: python3 tools/surfaces/paint.py [name ...]
Every surface is one tileable JPG: red = light and dark detail (200 is neutral), green = second colour, blue = third colour.
Where green and blue are black the first colour shows. Colours live in shared/build/Surfaces.js, never in the picture.
decals.webp is an 8 x 8 atlas: red = detail, green = second colour, alpha = shape."""
import sys, os, zlib
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont
OUT = os.path.join(os.path.dirname(__file__), '../../client/public/assets/surfaces')
N = 512
rng = None
Y, X = np.mgrid[0:N, 0:N].astype(np.float32)

def noise(cells, aniso=(1, 1)):
    gy, gx = max(1, cells * aniso[1]), max(1, cells * aniso[0]); g = rng.random((gy, gx)).astype(np.float32)
    p = np.pad(g, 3, mode='wrap'); sx, sy = N / gx, N / gy
    mx = (X + 0.5) / sx - 0.5 + 3; my = (Y + 0.5) / sy - 0.5 + 3
    return np.clip(cv2.remap(p, mx, my, cv2.INTER_CUBIC), 0, 1)
def fbm(cells=4, octaves=5, gain=0.55, aniso=(1, 1)):
    out, a, t = 0, 1, 0
    for i in range(octaves):
        c = cells * 2 ** i
        if c * max(aniso) > N: break
        out = out + a * noise(c, aniso); t += a; a *= gain
    out = out / t; lo, hi = np.percentile(out, [1, 99]); return np.clip((out - lo) / (hi - lo), 0, 1)
def grain(s=1): 
    g = cv2.GaussianBlur(np.pad(rng.random((N, N)).astype(np.float32), 16, mode='wrap'), (0, 0), s)[16:-16, 16:-16]; return np.clip(0.5 + (g - 0.5) * (1 + 2.2 * s), 0, 1)
def sm(a, b, v): t = np.clip((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def cells(n, jitter=1.0):
    k = int(np.sqrt(n)); s = N / k; pts = [((i + 0.5 + (rng.random() - 0.5) * jitter) * s, (j + 0.5 + (rng.random() - 0.5) * jitter) * s) for i in range(k) for j in range(k)]
    d1 = np.full((N, N), 1e9, np.float32); d2 = d1.copy(); lab = np.zeros((N, N), np.int32)
    for i, (px, py) in enumerate(pts):
        dx = np.abs(X - px % N); dx = np.minimum(dx, N - dx); dy = np.abs(Y - py % N); dy = np.minimum(dy, N - dy); d = np.sqrt(dx * dx + dy * dy)
        near = d < d1; d2 = np.where(near, d1, np.minimum(d2, d)); lab = np.where(near, i, lab); d1 = np.minimum(d1, d)
    return d1, d2, lab, rng.random(len(pts)).astype(np.float32)
def courses(rows, cols, shift=0.5, gap=5, wobble=0.0):
    w, h = N / cols, N / rows; yy = (Y + wobble * 6 * (noise(8) - 0.5)) % N; xx0 = X + wobble * 6 * (noise(8) - 0.5); r = np.floor(yy / h); xx = (xx0 + (r % 2) * shift * w) % N; c = np.floor(xx / w)
    u, v = xx - c * w, yy - r * h; edge = np.minimum(np.minimum(u, w - u), np.minimum(v, h - v)); ident = (r * 131 + c).astype(np.int32); tone = rng.random(ident.max() + 1).astype(np.float32)[ident]
    return edge, tone, u / w, v / h, sm(gap * 0.35, gap * 0.75, edge)
def bevel(edge, w=5, k=0.12): return 1 - k * (1 - sm(0, w, edge))
def cracks(n=9, width=1.0, d=None):
    d1, d2, _, _ = cells(n); e = d2 - d1; warp = fbm(6, 4); mx = (X + (warp - 0.5) * 60) % N; my = (Y + (fbm(6, 4) - 0.5) * 60) % N
    e = cv2.remap(np.pad(e.astype(np.float32), 2, mode='wrap'), (mx + 2).astype(np.float32), (my + 2).astype(np.float32), cv2.INTER_LINEAR); return (1 - sm(0.4 * width, 2.4 * width, e)) * sm(0.45, 0.6, fbm(3, 3))
Z = lambda: np.zeros((N, N), np.float32)

def brick(old=False):
    e, t, u, v, m = courses(16, 6, gap=7, wobble=0.25); f = fbm(24, 4); d = (0.66 + 0.24 * t + 0.16 * (f - 0.5)) * bevel(e, 9, 0.25); d = np.where(m > 0.5, d, 0.62 + 0.2 * f)
    odd = np.where(t > 0.86, 0.85, 0) * m; stain = sm(0.62, 0.9, fbm(3, 5)) * 0.6
    if old:
        patch = sm(0.52, 0.56, fbm(3, 5)); d = d * (1 - patch) + patch * (0.8 + 0.12 * (fbm(16, 4) - 0.5)); d *= 1 - 0.35 * sm(0.0, 0.05, patch * (1 - patch)); return d, np.maximum(1 - m, 0) * (1 - patch), patch
    return d, 1 - m, np.clip(odd + stain * 0.5, 0, 1)
def clapboard():
    h = N / 8; v = (Y % h) / h; d = 0.72 + 0.14 * v - 0.34 * (1 - sm(0, 0.09, v)) + 0.07 * (fbm(4, 5, aniso=(1, 16)) - 0.5); joint = np.zeros_like(X)
    r = np.floor(Y / h).astype(int); jx = (rng.random(9) * N)[r]; d = d - 0.25 * (np.abs(X - jx) < 1.4); peel = sm(0.66, 0.74, fbm(6, 5, aniso=(1, 3))); return d, peel, sm(0.6, 1, fbm(3, 4)) * 0.5
def stucco():
    f = fbm(40, 3); return 0.74 + 0.16 * (f - 0.5) + 0.08 * (fbm(3, 4) - 0.5), cracks(9, 0.8), sm(0.6, 0.95, fbm(3, 5, aniso=(3, 1))) * 0.7
def concrete_panel():
    px, py = X % (N / 2), Y % (N / 2); e = np.minimum(np.minimum(px, N / 2 - px), np.minimum(py, N / 2 - py)); f = fbm(4, 6); d = 0.72 + 0.14 * (f - 0.5) + 0.06 * (grain(0.8) - 0.5) - 0.3 * (1 - sm(1.5, 4, e))
    for cx in (48, 208):
        for cy in (48, 208): d -= 0.22 * (1 - sm(4, 6.5, np.hypot(px - cx, py - cy)))
    streak = sm(0.6, 0.95, fbm(12, 3, aniso=(4, 1))) * sm(0, 1, 1 - py / (N / 2)); return d, streak * 0.8, sm(0.68, 0.9, fbm(3, 5)) * 0.7
def corrugated():
    w = 2 * np.pi * X / (N / 16); d = 0.72 + 0.16 * np.sin(w) + 0.05 * (fbm(4, 5) - 0.5); seam = (Y % (N / 2)) < 3; d = d - 0.25 * seam; rust = sm(0.8, 0.9, fbm(5, 6, aniso=(3, 1))) * 0.85; return d, rust, sm(0.55, 1, fbm(3, 4)) * 0.4
def metal_panel():
    px, py = X % (N / 2), Y % N; e = np.minimum(np.minimum(px, N / 2 - px), np.minimum(py, N - py)); d = 0.76 + 0.05 * (fbm(3, 3, aniso=(1, 8)) - 0.5) - 0.35 * (1 - sm(1.5, 4, e)); riv = np.hypot((px % 64) - 32, np.minimum(py, N - py) - 14); d += 0.12 * (1 - sm(2, 4, riv)); return d, (1 - sm(3, 12, e)) * sm(0.3, 0.7, fbm(8, 4)), sm(0.62, 0.95, fbm(4, 5, aniso=(4, 1))) * 0.7
def ashlar():
    e, t, u, v, m = courses(6, 3, gap=5, wobble=0.12); f = fbm(12, 5); return (0.68 + 0.16 * t + 0.16 * (f - 0.5)) * bevel(e, 9, 0.2), 1 - m, sm(0.6, 0.9, fbm(3, 5)) * 0.7
def glazed_tile():
    e, t, u, v, m = courses(16, 8, gap=4); return (0.7 + 0.1 * t + 0.1 * (1 - v)) * bevel(e, 5, 0.12), 1 - m, np.where((Y < N / 4) & (Y > N / 8), 1.0, 0) * m
def block():
    e, t, u, v, m = courses(8, 4, gap=5); f = grain(1.2); return (0.7 + 0.08 * t + 0.3 * (f - 0.5)) * bevel(e, 6, 0.2), 1 - m, sm(0.6, 0.9, fbm(3, 5)) * 0.6
def shingles():
    e, t, u, v, m = courses(12, 8, gap=3, wobble=0.1); d = (0.55 + 0.26 * t + 0.14 * (grain(0.9) - 0.5)) * (0.72 + 0.34 * v) * bevel(e, 4, 0.2); return d, sm(0.78, 0.84, t) * m, sm(0.62, 0.8, fbm(4, 5)) * 0.8
def roof_gravel():
    d1, d2, l, r = cells(4096); d = 0.5 + 0.3 * r[l] + 0.16 * sm(0, 4, d2 - d1); return d, sm(0.8, 0.85, r[l]), sm(0.62, 0.8, fbm(3, 5)) * 0.8
def seam_roof():
    p = X % (N / 6); d = 0.72 + 0.05 * (fbm(3, 4, aniso=(1, 4)) - 0.5) + 0.2 * np.exp(-((p - 6) / 3) ** 2) - 0.24 * np.exp(-((p - 13) / 4) ** 2); return d, sm(0.76, 0.88, fbm(4, 6, aniso=(2, 1))) * 0.8, sm(0.6, 1, fbm(3, 4)) * 0.5
def tar():
    p = Y % (N / 3); f = fbm(4, 6); return 0.62 + 0.14 * (f - 0.5) + 0.08 * (grain(0.8) - 0.5) - 0.18 * np.exp(-((p - 6) / 3) ** 2), sm(0.62, 0.7, fbm(3, 5)), np.exp(-((p - 12) / 7) ** 2) * 0.6
def asphalt():
    return 0.74 + 0.1 * (grain(0.8) - 0.5) + 0.06 * (fbm(2, 4) - 0.5), sm(0.8, 0.9, grain(1.1)) * 0.16, sm(0.6, 1, fbm(2, 4)) * 0.4
def concrete():
    return 0.77 + 0.07 * (fbm(2, 5) - 0.5) + 0.035 * (grain(0.7) - 0.5), cracks(4, 0.6) * 0.45, sm(0.66, 1, fbm(2, 4)) * 0.3
def lawn():
    b = cv2.GaussianBlur(np.pad(rng.random((N, N)).astype(np.float32), 16, mode='wrap'), (0, 0), sigmaX=0.7, sigmaY=2.2)[16:-16, 16:-16]; b = (b - b.min()) / (b.max() - b.min()); return 0.7 + 0.24 * (b - 0.5) + 0.08 * (fbm(3, 4) - 0.5), sm(0.5, 1, fbm(2, 4)) * 0.55, sm(0.86, 0.98, fbm(4, 5)) * 0.35
def dirt():
    d1, d2, l, r = cells(900); st = (r[l] > 0.88) * (1 - sm(3, 6, d1)); return 0.62 + 0.24 * (fbm(6, 6) - 0.5) + 0.12 * (grain(1) - 0.5) + 0.12 * st, st, sm(0.6, 0.8, fbm(3, 5)) * 0.8
def gravel():
    d1, d2, l, r = cells(1600, 1); e = d2 - d1; return 0.44 + 0.32 * r[l] + 0.18 * sm(0, 7, e), sm(0.75, 0.8, r[l]), 1 - sm(0.5, 3, e)
def boards(n=8, dark=0.3, joints=True):
    h = N / n; r = np.floor(Y / h).astype(int); v = Y % h; tone = rng.random(n + 1)[r]; off = (rng.random(n + 1) * N)[r]; xx = (X + off) % N
    g = fbm(2, 6, 0.65, aniso=(1, 24)); d = 0.64 + 0.18 * tone + 0.22 * (g - 0.5); e = np.minimum(v, h - v); d = d * (1 - dark * (1 - sm(0.8, 2.6, e))); j = np.minimum(xx % (N / 2), N / 2 - xx % (N / 2)) if joints else np.full_like(X, 99)
    d = d * (1 - dark * (1 - sm(0.8, 2.4, j))); return d, sm(0.62, 0.9, g) * 0.6, sm(0.68, 0.9, fbm(3, 5)) * 0.6
def planks():
    d, a, b = boards(10, 0.18); return 0.74 + (d - 0.66) * 0.42, a * 0.5, b * 0.35
def deck():
    d, a, b = boards(6, 0.6, False); s = (np.minimum(X % (N / 2), N / 2 - X % (N / 2)) < 14) & (np.hypot((X % (N / 2) + N / 4) % (N / 2) - N / 4, (Y % (N / 6)) - 22) < 3); return d - 0.3 * s, a, b
def vinyl():
    return 0.79 + 0.04 * (fbm(3, 5) - 0.5) + 0.02 * (grain(1) - 0.5), sm(0.7, 0.85, grain(1.4)) * 0.12, sm(0.72, 1, fbm(3, 5)) * 0.3
def carpet():
    g = grain(0.6); g = (g - g.min()) / (g.max() - g.min()); return 0.74 + 0.16 * (g - 0.5) + 0.05 * (fbm(3, 4) - 0.5), sm(0.62, 0.7, g) * 0.25, sm(0.8, 1, fbm(3, 5)) * 0.35
def carpet_motif():
    k = N / 4; u, v = (X % k) / k - 0.5, (Y % k) / k - 0.5; q = np.abs(u) + np.abs(v); q2 = np.maximum(np.abs(u), np.abs(v)); a = ((q > 0.4) & (q < 0.47)) | (q < 0.16); b = ((q > 0.24) & (q < 0.3)) | ((q > 0.62) & (q2 < 0.49)); g = grain(0.6); g = (g - g.min()) / (g.max() - g.min()); return 0.7 + 0.32 * (g - 0.5), a * 1.0, b * 1.0
def wallpaper_stripe():
    p = X % (N / 8); return 0.78 + 0.05 * (fbm(6, 4) - 0.5), ((p > 20) & (p < 44)) * 1.0, sm(0.72, 1, fbm(3, 5, aniso=(3, 1))) * 0.5
def wallpaper_damask():
    k = N / 4; r = np.floor(Y / k); u, v = ((X + (r % 2) * k / 2) % k) / k - 0.5, (Y % k) / k - 0.5; a = np.arctan2(v, u); q = np.hypot(u * 1.3, v); f = 0.2 + 0.1 * np.cos(4 * a) + 0.05 * np.cos(8 * a); m = (q < f) & ~((q > f * 0.55) & (q < f * 0.7)); stem = (np.abs(u - 0.03 * np.sin(v * 18)) < 0.012); return 0.78 + 0.05 * (fbm(6, 4) - 0.5), (m | stem) * 1.0, sm(0.72, 1, fbm(3, 5, aniso=(3, 1))) * 0.5
def plaster():
    return 0.78 + 0.08 * (fbm(4, 6) - 0.5) + 0.03 * (grain(1) - 0.5), cracks(9, 0.6) * 0.8, sm(0.7, 1, fbm(3, 5, aniso=(3, 1))) * 0.4
def wainscot():
    k = N / 4; p = X % k; e = np.minimum(p, k - p); g = fbm(2, 5, aniso=(12, 1)); return 0.68 + 0.16 * (g - 0.5) - 0.24 * (1 - sm(1, 4, e)) + 0.1 * np.exp(-((e - 12) / 3) ** 2) - 0.14 * np.exp(-((e - 18) / 3) ** 2), sm(0.6, 0.9, g) * 0.6, sm(0.68, 0.9, fbm(3, 5)) * 0.6
def wood():
    g = fbm(2, 6, 0.65, aniso=(1, 20)); r = np.sin(Y / N * 2 * np.pi * 5 + 5 * fbm(2, 3, aniso=(1, 2))); return 0.7 + 0.2 * (g - 0.5) + 0.05 * r, sm(0.6, 0.85, g) * 0.6, sm(0.7, 1, fbm(5, 5)) * 0.35
def laminate(): return 0.8 + 0.03 * (fbm(8, 4) - 0.5), sm(0.72, 0.8, fbm(16, 3)) * 0.35, sm(0.75, 1, fbm(4, 5)) * 0.35
def fabric():
    k = 4; a = ((X // k + Y // k) % 2); return 0.68 + 0.14 * a + 0.16 * (grain(0.7) - 0.5) + 0.1 * (fbm(4, 4) - 0.5), (((X // 32) % 4 == 0) | ((Y // 32) % 4 == 0)) * 0.8, sm(0.74, 1, fbm(4, 5)) * 0.5
def leather():
    d1, d2, l, r = cells(1600); return 0.6 + 0.16 * sm(0, 6, d2 - d1) + 0.14 * (fbm(4, 4) - 0.5), sm(0.62, 0.8, fbm(6, 5)) * 0.7, cracks(16, 0.7)
def linen():
    f = fbm(3, 4, aniso=(1, 2)); return 0.78 + 0.16 * np.sin(f * 14) * 0.5 + 0.06 * (grain(0.8) - 0.5), ((Y % (N / 4)) < 22) * 1.0, sm(0.78, 1, fbm(4, 5)) * 0.6
def brushed():
    s = cv2.GaussianBlur(rng.random((N, N)).astype(np.float32), (0, 0), sigmaX=18, sigmaY=0.6); s = (s - s.min()) / (s.max() - s.min()); return 0.72 + 0.2 * (s - 0.5), sm(0.72, 0.8, fbm(6, 5)) * 0.4, sm(0.8, 0.9, fbm(8, 6)) * 0.7
def painted_metal():
    f = fbm(8, 6); chip = sm(0.9, 0.94, fbm(10, 5)) * 0.45; return 0.78 + 0.06 * (fbm(4, 4) - 0.5) - 0.1 * chip, chip, sm(0.7, 1, fbm(3, 5, aniso=(3, 1))) * 0.35
def goods():
    d, a, b = np.full((N, N), 0.72, np.float32), Z(), Z(); y = 0
    for row in range(4):
        x = 0; h = N // 4
        while x < N:
            w = min(int(rng.integers(26, 64)), N - x); t = int(rng.integers(4, 40)); c = rng.integers(0, 3); d[y:y + t, x:x + w] = 0.12; d[y + t:y + h - 6, x + 1:x + w - 1] = 0.62 + 0.3 * rng.random(); d[y + h - 6:y + h, x:x + w] = 0.4
            if c == 1: a[y + t:y + h - 6, x:x + w] = 1
            if c == 2: b[y + t:y + h - 6, x:x + w] = 1
            m = y + (t + h) // 2; d[m - 8:m + 8, x + 5:x + w - 5] += 0.16; d[m - 2:m, x + 9:x + w - 9] -= 0.35; x += w
        y += h
    return d, a, b
def books():
    d, a, b = np.full((N, N), 0.3, np.float32), Z(), Z(); h = N // 4
    for row in range(4):
        x = 0
        while x < N:
            w = min(int(rng.integers(9, 22)), N - x); t = int(rng.integers(6, 34)); y = row * h; d[y:y + t, x:x + w] = 0.1; d[y + t:y + h - 5, x:x + w] = 0.55 + 0.35 * rng.random() - 0.3 * np.abs(np.linspace(-1, 1, w)) ** 4; c = rng.integers(0, 3)
            if c == 1: a[y + t:y + h, x:x + w] = 1
            if c == 2: b[y + t:y + h, x:x + w] = 1
            d[y + t + 12:y + t + 16, x + 2:x + w - 2] += 0.2; x += w
    return d, a, b
def cardboard():
    p = N / 2; e = np.minimum(X % p, p - X % p); return 0.74 + 0.08 * (fbm(3, 5, aniso=(1, 8)) - 0.5) - 0.2 * (1 - sm(1, 3, e)), (np.abs(Y % p - p / 2) < 16) * 0.9, sm(0.68, 0.85, fbm(4, 5)) * 0.6
def leaves(n=1600, second=0.7):
    img = np.full((N, N), 0.16, np.float32); lab = Z(); lab2 = Z()
    for i in range(n):
        x, y, a, s = rng.random() * N, rng.random() * N, rng.random() * 6.28, 10 + 9 * rng.random(); v = float(0.42 + 0.5 * i / n * (0.7 + 0.5 * rng.random())); t = rng.random(); pts = [(-1, 0), (-0.45, 0.38), (0.2, 0.42), (1, 0), (0.2, -0.42), (-0.45, -0.38)]
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                if not (-30 < x + ox < N + 30 and -30 < y + oy < N + 30): continue
                P = np.array([(x + ox + s * (u * np.cos(a) - w * np.sin(a)), y + oy + s * (u * np.sin(a) + w * np.cos(a))) for u, w in pts], np.float32); q = np.round(P * 16).astype(np.int32)
                cv2.fillPoly(img, [q], v, cv2.LINE_AA, 4); cv2.fillPoly(lab, [q], 1.0 if t > second else 0.0, cv2.LINE_AA, 4); cv2.fillPoly(lab2, [q], 1.0 if t < 0.1 else 0.0, cv2.LINE_AA, 4); cv2.line(img, tuple(int(k) for k in q[0]), tuple(int(k) for k in q[3]), v * 0.75, 1, cv2.LINE_AA, 4)
    return img, lab, lab2
def hedge():
    return leaves(3000, 0.75)
def bark():
    g = fbm(4, 6, 0.6, aniso=(6, 1)); return 0.42 + 0.5 * g, sm(0.66, 0.75, fbm(4, 5)), sm(0.55, 0.3, g) * 0.7
def flesh():
    f = fbm(3, 6); r = 1 - np.abs(2 * fbm(5, 5) - 1); r2 = 1 - np.abs(2 * fbm(3, 4) - 1); vein = sm(0.93, 0.985, r) + sm(0.95, 0.99, r2); d1, d2, l, rr = cells(100); pore = (1 - sm(3, 9, d1)) * (rr[l] > 0.72); return 0.6 + 0.26 * (f - 0.5) + 0.2 * sm(0.8, 1, r) - 0.4 * pore, np.clip(vein, 0, 1), np.clip(pore + sm(0.72, 0.8, fbm(4, 5)) * 0.6, 0, 1)
def roots():
    d, a = np.full((N, N), 0.34, np.float32), Z()
    for i in range(70):
        x, y, t = rng.random() * N, rng.random() * N, rng.random() * 6.28; w = 3 + 13 * rng.random(); lv = 0.4 + 0.006 * i
        for s in range(150):
            t += (rng.random() - 0.5) * 0.5; x += 3.5 * np.cos(t); y += 3.5 * np.sin(t); ww = w * (1 - s / 165)
            for ox in (-N, 0, N):
                for oy in (-N, 0, N):
                    px, py = x % N + ox, y % N + oy
                    if -20 < px < N + 20 and -20 < py < N + 20: cv2.circle(d, (int(px * 16), int(py * 16)), int(ww * 16), lv * 0.62, -1, cv2.LINE_AA, 4); cv2.circle(d, (int((px - ww * 0.25) * 16), int((py - ww * 0.25) * 16)), int(ww * 0.55 * 16), lv, -1, cv2.LINE_AA, 4); cv2.circle(a, (int(px * 16), int(py * 16)), int(ww * 16), 1.0, -1, cv2.LINE_AA, 4)
    return d + 0.12 * (fbm(24, 3) - 0.5), a, sm(0.6, 0.75, fbm(5, 5)) * (1 - a)
def eyes():
    d, a, b = roots(); a = a * 0.0
    for i in range(26):
        x, y, s = rng.random() * N, rng.random() * N, 9 + 20 * rng.random() ** 2; ang = rng.random() * 3.14
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                c = (int(x + ox), int(y + oy)); 
                if not (-50 < c[0] < N + 50 and -50 < c[1] < N + 50): continue
                g = np.degrees(ang); cv2.ellipse(d, c, (int(s * 1.3), int(s * 0.9)), g, 0, 360, 0.2, -1, cv2.LINE_AA); cv2.ellipse(d, c, (int(s), int(s * 0.62)), g, 0, 360, 0.95, -1, cv2.LINE_AA); cv2.ellipse(a, c, (int(s), int(s * 0.62)), g, 0, 360, 1.0, -1, cv2.LINE_AA); cv2.circle(a, c, int(s * 0.46), 0.0, -1, cv2.LINE_AA); cv2.circle(b, c, int(s * 0.46), 1.0, -1, cv2.LINE_AA); cv2.circle(d, c, int(s * 0.2), 0.02, -1, cv2.LINE_AA)
    return d, a, b

SURFACES = dict(brick=brick, brick_worn=lambda: brick(True), clapboard=clapboard, stucco=stucco, concrete_panel=concrete_panel, corrugated=corrugated, metal_panel=metal_panel, ashlar=ashlar, glazed_tile=glazed_tile, block=block,
    shingles=shingles, roof_gravel=roof_gravel, seam_roof=seam_roof, tar=tar, asphalt=asphalt, concrete=concrete, lawn=lawn, dirt=dirt, gravel=gravel, deck=deck,
    planks=planks, vinyl=vinyl, carpet=carpet, carpet_motif=carpet_motif, wallpaper_stripe=wallpaper_stripe, wallpaper_damask=wallpaper_damask, plaster=plaster, wainscot=wainscot,
    wood=wood, laminate=laminate, fabric=fabric, leather=leather, linen=linen, brushed=brushed, painted_metal=painted_metal, goods=goods, books=books, cardboard=cardboard, leaves=leaves, hedge=hedge, bark=bark, flesh=flesh, roots=roots, eyes=eyes)
FINE = {'wood', 'laminate', 'fabric', 'leather', 'linen', 'brushed', 'painted_metal', 'goods', 'books', 'cardboard', 'leaves', 'hedge', 'bark', 'carpet', 'plaster'}

def foliage():
    out = np.zeros((2 * 256, 2 * 256, 4), np.float32)
    for c, (n, ln, wd, spread) in enumerate([(170, 25, 0.62, 0.8), (260, 15, 0.7, 0.86), (0, 0, 0, 0), (34, 22, 0.55, 0.8)]):
        S = 256; img = np.zeros((S, S), np.float32); g = np.zeros((S, S), np.float32); al = np.zeros((S, S), np.float32); P = lambda q: [np.round(np.array(q, np.float32) * 16).astype(np.int32)]
        def twig(a, b, w):
            for m, v in ((img, 0.3), (al, 1.0)): cv2.line(m, tuple(int(k * 16) for k in a), tuple(int(k * 16) for k in b), v, w, cv2.LINE_AA, 4)
        if c == 2:
            for k in range(46):
                y = 246 - k * 5.1; L = 10 + 84 * (1 - k / 46) ** 0.85 * min(1, (k + 4) / 9)
                for sd in (-1, 1):
                    x1, y1 = 128 + sd * L, y - L * 0.38 + rng.random() * 6; twig((128, y), (x1, y1), 2)
                    for t in np.linspace(0.12, 1, max(4, int(L / 5))):
                        px, py = 128 + (x1 - 128) * t, y + (y1 - y) * t
                        for u in (-1, 1): q = (px + sd * 5, py + u * 9 - 2); v = 0.45 + 0.5 * rng.random(); cv2.line(img, (int(px * 16), int(py * 16)), (int(q[0] * 16), int(q[1] * 16)), v, 2, cv2.LINE_AA, 4); cv2.line(al, (int(px * 16), int(py * 16)), (int(q[0] * 16), int(q[1] * 16)), 1.0, 2, cv2.LINE_AA, 4); cv2.line(g, (int(px * 16), int(py * 16)), (int(q[0] * 16), int(q[1] * 16)), 1.0 if rng.random() < 0.3 else 0.0, 2, cv2.LINE_AA, 4)
        else:
            for k in range(7): a = rng.random() * 6.28; twig((128, 128), (128 + 92 * np.cos(a), 128 + 92 * np.sin(a)), 2)
            for k in range(n):
                a, r = rng.random() * 6.28, np.sqrt(rng.random()) * 122 * spread; x, y, t, s = 128 + r * np.cos(a), 128 + r * np.sin(a), a + (rng.random() - 0.5) * 1.8, ln * (0.75 + 0.5 * rng.random()); v = 0.42 + 0.5 * k / n * (0.6 + 0.6 * rng.random())
                q = [(x + s * (u * np.cos(t) - w * wd * np.sin(t)), y + s * (u * np.sin(t) + w * wd * np.cos(t))) for u, w in [(-0.5, 0), (-0.2, 0.42), (0.2, 0.4), (0.62, 0), (0.2, -0.4), (-0.2, -0.42)]]; cv2.fillPoly(img, P(q), v, cv2.LINE_AA, 4); cv2.fillPoly(al, P(q), 1.0, cv2.LINE_AA, 4); cv2.fillPoly(g, P(q), 1.0 if rng.random() < 0.35 else 0.0, cv2.LINE_AA, 4); cv2.line(img, tuple(int(k2 * 16) for k2 in q[0]), tuple(int(k2 * 16) for k2 in q[3]), v * 0.72, 1, cv2.LINE_AA, 4)
        oy, ox = divmod(c, 2); fill = cv2.GaussianBlur(img, (0, 0), 6) / np.maximum(cv2.GaussianBlur(al, (0, 0), 6), 1e-3); out[oy * S:(oy + 1) * S, ox * S:(ox + 1) * S] = np.dstack([np.where(al > 0.3, img, fill), g, np.zeros_like(img), al])
    Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/foliage.webp', quality=82, method=5, exact=True)

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); only = sys.argv[1:]
    for name, f in SURFACES.items():
        if only and name not in only: continue
        rng = np.random.default_rng(zlib.crc32(name.encode())); d, a, b = f(); b = np.clip(b, 0, 1); a = np.clip(a, 0, 1)
        img = (np.dstack([np.clip(d, 0, 1), a, b]) * 255).astype(np.uint8)
        if name in FINE: img = cv2.resize(img, (256, 256), interpolation=cv2.INTER_AREA)
        Image.fromarray(img).save(f'{OUT}/{name}.jpg', quality=80, subsampling=0)
    if not only or 'foliage' in only: rng = np.random.default_rng(7); foliage()
