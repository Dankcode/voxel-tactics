"""Paints the decal atlas (ground clutter, wall grime, horror growths). Run: python3 tools/surfaces/decals.py
8 x 8 cells of 256 px. Red = detail, green = second colour, alpha = shape. The cell order is DECALS in shared/build/Surfaces.js."""
import os, zlib
import numpy as np, cv2
from PIL import Image
import paint
from paint import sm
S = 256; paint.N = S; paint.Y, paint.X = np.mgrid[0:S, 0:S].astype(np.float32); X, Y = paint.X, paint.Y; C = S / 2; R = np.hypot(X - C, Y - C) / C
fbm, noise, grain, cells = paint.fbm, paint.noise, paint.grain, paint.cells
rnd = lambda a=0, b=1: a + (b - a) * paint.rng.random()
Z = lambda v=0.0: np.full((S, S), v, np.float32)
fade = lambda a=0.78, b=0.98: 1 - sm(a, b, R)
def poly(img, pts, v): cv2.fillPoly(img, [np.round(np.array(pts, np.float32) * 16).astype(np.int32)], v, cv2.LINE_AA, 4)
def line(img, a, b, w, v=1.0): cv2.line(img, (int(a[0] * 16), int(a[1] * 16)), (int(b[0] * 16), int(b[1] * 16)), v, max(1, int(round(w))), cv2.LINE_AA, 4)
def dot(img, x, y, r, v=1.0): cv2.circle(img, (int(x * 16), int(y * 16)), int(r * 16), v, -1, cv2.LINE_AA, 4)
def blob(edge=0.62, rough=0.5, soft=0.03): return 1 - sm(edge - soft, edge + soft, R + rough * (fbm(4, 5) - 0.5))

def crack(branches=5, w=3.2):
    a = Z()
    def go(x, y, t, w, n):
        for i in range(n):
            t += rnd(-0.55, 0.55); q = (x + 7 * np.cos(t), y + 7 * np.sin(t)); line(a, (x, y), q, w * (1 - i / n) + 0.6, 0.95); x, y = q
            if rnd() < 0.12 and w > 1.4: go(x, y, t + rnd(0.6, 1.2) * (1 if rnd() < 0.5 else -1), w * 0.55, n // 2)
    t0 = rnd(0, 6.28)
    for k in range(branches): go(C, C, t0 + k * 6.28 / branches + rnd(-0.4, 0.4), w, 17)
    halo = cv2.GaussianBlur(a, (0, 0), 3) * 0.55; return 0.12 + 0.5 * (halo > a) * 0.6, Z(), np.maximum(a, halo) * fade()
def longcrack():
    a = Z(); y = C
    for i in range(0, S, 5): q = y + rnd(-6, 6) + (C - y) * 0.08; line(a, (i, y), (i + 5, q), rnd(1.2, 4), 0.95); y = q
    halo = cv2.GaussianBlur(a, (0, 0), 3) * 0.5; return Z(0.14), Z(), np.maximum(a, halo) * sm(0, 24, np.minimum(X, S - X))
def patch(): 
    q = np.maximum(np.abs(X - C) / 104, np.abs(Y - C) / 80) + 0.05 * (fbm(6, 3) - 0.5); m = 1 - sm(0.97, 1.0, q); rim = sm(0.92, 0.97, q) * m; return 0.6 + 0.2 * (grain(0.8) - 0.5) - 0.25 * rim, rim, m * 0.92
def stain(o=0.8): return 0.35 + 0.3 * fbm(5, 4), Z(), blob(0.6, 0.7, 0.16) * o * fade()
def oil():
    m = blob(0.42, 0.5, 0.1); d = Z()
    for _ in range(18): dot(d, C + rnd(-90, 90), C + rnd(-90, 90), rnd(1, 7))
    m = np.maximum(m, d); return 0.2 + 0.12 * fbm(4, 4), sm(0.55, 0.8, fbm(3, 3)) * m * 0.5, m * 0.85 * fade()
def skid(n=2):
    a = Z()
    for k in range(n): w = 15; cx = C + (k - (n - 1) / 2) * 96 + 18 * np.sin(Y / S * 2.2 + k * 0.1); a = np.maximum(a, (1 - sm(w - 3, w, np.abs(X - cx))) * (0.45 + 0.5 * fbm(20, 3)) * (0.7 + 0.3 * (np.sin((X - cx) * 1.1) > 0)))
    return Z(0.16), Z(), a * sm(0, 60, np.minimum(Y, S - Y)) * 0.85
def manhole():
    m = 1 - sm(0.8, 0.82, R); k = 22; g = ((X // k + Y // k) % 2); u, v = X % k - k / 2, Y % k - k / 2; bar = np.where(g > 0, np.abs(u) < 3.5, np.abs(v) < 3.5); d = 0.5 + 0.28 * bar - 0.3 * ((R > 0.66) & (R < 0.7)); d = np.where(R > 0.74, 0.62, d); return d + 0.1 * (fbm(8, 4) - 0.5), sm(0.6, 0.8, fbm(5, 4)) * m, m
def drain():
    q = (np.abs(X - C) < 104) & (np.abs(Y - C) < 58); bar = (X - C + 104) % 17 < 9; d = np.where(bar, 0.6, 0.04); d = np.where((np.abs(X - C) > 96) | (np.abs(Y - C) > 50), 0.66, d); return d + 0.06 * (grain(1) - 0.5), sm(0.6, 0.8, fbm(5, 4)) * q, q * 1.0
def leafpile(n, spread):
    d, g, a = Z(0.2), Z(), Z()
    for i in range(n):
        r = abs(paint.rng.normal(0, spread)) * C; t = rnd(0, 6.28); x, y, s, an = C + r * np.cos(t), C + r * np.sin(t), rnd(6, 13), rnd(0, 6.28)
        if r > C * 0.86: continue
        pts = [(x + s * (u * np.cos(an) - w * np.sin(an)), y + s * (u * np.sin(an) + w * np.cos(an))) for u, w in [(-1, 0), (-0.4, 0.42), (0.25, 0.42), (1, 0), (0.25, -0.42), (-0.4, -0.42)]]; v = rnd(0.5, 0.95); sh = [(px + 2, py + 2.5) for px, py in pts]
        tmp = Z(); poly(tmp, sh, 0.35); a[:] = np.maximum(a, tmp); poly(d, sh, 0.12); poly(d, pts, v); poly(a, pts, 1.0); poly(g, pts, 1.0 if rnd() < 0.4 else 0.0); line(d, pts[0], pts[3], 1, v * 0.7)
    return d, g, a
def litter(n=9):
    d, g, a = Z(0.5), Z(), Z()
    for i in range(n):
        x, y, t = C + rnd(-88, 88), C + rnd(-88, 88), rnd(0, 6.28); w, h = (rnd(8, 20), rnd(6, 15)) if rnd() < 0.7 else (rnd(4, 7), rnd(10, 16)); q = [(x + u * w * np.cos(t) - v * h * np.sin(t), y + u * w * np.sin(t) + v * h * np.cos(t)) for u, v in [(-1, -1), (1, -0.9), (0.94, 1), (-0.9, 0.95)]]
        tmp = Z(); poly(tmp, [(px + 3, py + 3) for px, py in q], 0.4); a[:] = np.maximum(a, tmp); poly(d, [(px + 3, py + 3) for px, py in q], 0.05); poly(d, q, rnd(0.66, 1)); poly(a, q, 1.0); c = rnd() < 0.4; poly(g, q, 1.0 if c else 0.0)
        for k in range(3): v = -0.5 + 0.4 * k; line(d, (x - 0.6 * w * np.cos(t) - v * h * np.sin(t), y - 0.6 * w * np.sin(t) + v * h * np.cos(t)), (x + 0.6 * w * np.cos(t) - v * h * np.sin(t), y + 0.6 * w * np.sin(t) + v * h * np.cos(t)), 1, 0.5)
    return d, g, a
def pebbles(n=130, big=6):
    d, g, a = Z(0.1), Z(), Z()
    for i in range(n):
        r = abs(paint.rng.normal(0, 0.42)) * C; t = rnd(0, 6.28); x, y, s = C + r * np.cos(t), C + r * np.sin(t), rnd(1, 1 + big * rnd())
        if r > C * 0.9: continue
        k = [(x + s * rnd(0.7, 1.2) * np.cos(j * 1.047), y + s * rnd(0.7, 1.2) * np.sin(j * 1.047)) for j in range(6)]; tmp = Z(); poly(tmp, [(p + s * 0.35, q + s * 0.4) for p, q in k], 0.5); a[:] = np.maximum(a, tmp); poly(d, k, rnd(0.5, 0.95)); poly(a, k, 1.0); poly(g, k, float(rnd() < 0.25))
    return d, g, a
def puddle():
    m = blob(0.6, 0.6, 0.015); inner = blob(0.56, 0.6, 0.05); return 0.55 + 0.35 * sm(0.4, 0.9, fbm(2, 3)) - 0.2 * (m - np.minimum(m, inner)), Z(), m * fade() * 0.62
def weeds(n=60, row=False):
    d, g, a = Z(0.2), Z(), Z()
    for i in range(n):
        x, y = (rnd(8, S - 8), C + rnd(-9, 9)) if row else (C + paint.rng.normal(0, 40), C + paint.rng.normal(0, 40)); k = int(rnd(4, 9)); t0 = rnd(0, 6.28)
        for j in range(k):
            t = t0 + j * 6.28 / k + rnd(-0.3, 0.3); L = rnd(7, 19); tip = (x + L * np.cos(t), y + L * np.sin(t)); nrm = (-np.sin(t) * 1.9, np.cos(t) * 1.9); q = [(x + nrm[0], y + nrm[1]), tip, (x - nrm[0], y - nrm[1])]; poly(d, q, rnd(0.45, 0.95)); poly(a, q, 1.0); poly(g, q, float(rnd() < 0.25))
    return d, g, a * sm(0, 6, np.minimum(np.minimum(X, S - X), np.minimum(Y, S - Y)))
def moss(): f = fbm(5, 6); m = sm(0.52, 0.66, f) * fade(0.5, 0.95); return 0.5 + 0.5 * grain(0.8) * 0.8, sm(0.7, 0.85, f), m * 0.85
def splatter():
    a = blob(0.26, 0.5, 0.02)
    for i in range(60):
        t, r = rnd(0, 6.28), rnd(0.2, 0.9) ** 1.2 * C; s = rnd(1, 9) * (1 - r / C * 0.7); x, y = C + r * np.cos(t), C + r * np.sin(t); poly(a, [(x + s * np.cos(j) * (1.9 if abs(np.cos(j - t)) > 0.8 else 0.8), y + s * np.sin(j) * (1.9 if abs(np.cos(j - t)) > 0.8 else 0.8)) for j in np.linspace(0, 6.28, 10)[:-1]], 1.0)
    return 0.5 + 0.3 * fbm(4, 4), Z(), a * 0.9
def drag(): 
    w = 40 + 16 * (fbm(3, 3)[:, :1] - 0.5); m = (1 - sm(w - 14, w, np.abs(X - C - 16 * np.sin(Y / 50)))) * sm(0.3, 0.62, fbm(3, 5, aniso=(9, 1))); return 0.45 + 0.3 * fbm(4, 3), Z(), m * sm(0, 40, np.minimum(Y, S - Y)) * 0.85
def scorch(): f = fbm(6, 5); return 0.1 + 0.25 * f, sm(0.55, 0.7, R) * 0.3, (1 - sm(0.2, 0.95, R + 0.5 * (f - 0.5))) * 0.9
def drips(top=True):
    a = Z()
    for i in range(16):
        x, L, w = rnd(14, S - 14), rnd(50, 236), rnd(2, 10); yy = Y; a = np.maximum(a, (1 - sm(w * 0.4, w, np.abs(X - x - 2 * np.sin(Y / 23 + i)))) * (1 - sm(L * 0.4, L, yy)) * rnd(0.3, 0.9))
    a = np.maximum(a, (1 - sm(4, 26, Y + 18 * (fbm(6, 3) - 0.5))) * 0.8); return 0.3 + 0.2 * fbm(6, 3), sm(0.5, 0.8, fbm(4, 3)) * a * 0.6, a * sm(0, 8, np.minimum(X, S - X)) * 0.75
def grime(): f = fbm(4, 5); m = sm(0.1, 0.9, Y / S + 0.6 * (f - 0.5)) ; return 0.3 + 0.2 * f, sm(0.6, 0.8, fbm(5, 4)) * 0.6, m * 0.62 * sm(0, 14, np.minimum(X, S - X))
def poster(torn=False):
    q = (np.abs(X - C) < 78) & (np.abs(Y - C) < 108); d = np.where(q, 0.84, 0); g = Z(); cv2.rectangle(g, (int(C - 66), int(C - 92)), (int(C + 66), int(C + 14)), 1.0, -1); dot(d, C, C - 40, 34, 1.0); dot(g, C, C - 40, 34, 0.0)
    for k in range(5): line(d, (C - 58, C + 32 + k * 14), (C + (58 if k % 2 else 34), C + 32 + k * 14), 5 if k == 0 else 3, 0.3)
    a = q * 1.0
    if torn: a = a * (sm(0.4, 0.42, fbm(3, 4) + 0.25 * (1 - Y / S)))
    return d - 0.12 * (fbm(5, 4) - 0.5), g, a
def scrawl(kind):
    a, g = Z(), Z(); pts = {0: [[(40, 170), (70, 70), (100, 170)], [(120, 70), (120, 170), (170, 160)], [(190, 70), (225, 120), (190, 170)]], 1: [[(50, 60), (205, 196)], [(205, 60), (50, 196)]], 2: [[(C + 76 * np.cos(t), C + 76 * np.sin(t)) for t in np.linspace(0, 6.1, 30)], [(C, 40), (C, 216)]], 3: [[(36 + i * 23, 64 if i % 5 else 60), (34 + i * 23, 190)] for i in range(8)] + [[(30, 150), (150, 90)]]}[kind]
    for s in pts:
        for p, q in zip(s, s[1:]):
            line(a, p, q, 13, 1.0)
            if rnd() < 0.7: L = rnd(20, 60); line(a, q, (q[0], q[1] + L), 3, 0.9)
    soft = cv2.GaussianBlur(a, (0, 0), 5); return 0.75 + 0.15 * (grain(1) - 0.5), g, np.clip(a * (0.7 + 0.4 * fbm(12, 3)) + soft * 0.3 * (grain(0.6) > 0.55), 0, 1)
def arrow():
    a = Z(); poly(a, [(C, 14), (C + 48, 98), (C + 14, 98), (C + 14, 242), (C - 14, 242), (C - 14, 98), (C - 48, 98)], 1.0); return Z(0.9), Z(), a * sm(0.25, 0.5, fbm(14, 5) + 0.2)
def hazard(): m = (np.abs(X - C) < 118) & (np.abs(Y - C) < 34); return Z(0.85), (((X + Y) % 48) < 24) * 1.0, m * sm(0.2, 0.42, fbm(12, 5) + 0.2)
def holes():
    d, a = Z(0.1), Z()
    for i in range(9): x, y, r = rnd(40, 216), rnd(40, 216), rnd(4, 8); dot(a, x, y, r * 2.2, 0.55); dot(d, x, y, r * 2.2, 0.8); dot(d, x, y, r, 0.03); dot(a, x, y, r, 1.0)
    return d, Z(), a
def shards():
    d, a = Z(0.5), Z()
    for i in range(70):
        r, t = abs(paint.rng.normal(0, 0.4)) * C, rnd(0, 6.28); x, y, s = C + r * np.cos(t), C + r * np.sin(t), rnd(2, 11)
        if r < C * 0.86: an = rnd(0, 6.28); q = [(x + s * rnd(0.5, 1.2) * np.cos(an + j * 2.1), y + s * rnd(0.5, 1.2) * np.sin(an + j * 2.1)) for j in range(3)]; poly(d, q, rnd(0.55, 1)); poly(a, q, rnd(0.5, 0.95))
    return d, Z(), a
def tendrils(n=11, w0=9, inward=False):
    d, g, a = Z(0.3), Z(), Z()
    for k in range(n):
        t = k * 6.28 / n + rnd(-0.3, 0.3); x, y = (C + 118 * np.cos(t), C + 118 * np.sin(t)) if inward else (C, C); t = t + (3.14 if inward else 0); L = int(rnd(22, 42)); w = rnd(0.5, 1) * w0
        for i in range(L):
            t += rnd(-0.32, 0.32); x += 3.2 * np.cos(t); y += 3.2 * np.sin(t); ww = w * (1 - i / (L + 2))
            if not (4 < x < S - 4 and 4 < y < S - 4): break
            dot(a, x, y, ww); dot(d, x, y, ww, 0.42); dot(d, x - ww * 0.3, y - ww * 0.3, ww * 0.5, 0.95); dot(g, x - ww * 0.2, y - ww * 0.2, ww * 0.35, float(i % 6 == 0))
    halo = cv2.GaussianBlur(a, (0, 0), 4) * 0.4; d = np.where(a > 0.3, d, 0.1); return d, g, np.maximum(a, halo)
def growth():
    d, g, a = tendrils(9, 10); m = blob(0.4, 0.5, 0.03); pore, _, _, rr = cells(100); d2 = 0.55 + 0.3 * fbm(5, 4); d = np.where(m > 0.5, d2, d); g = np.maximum(g, m * (pore < 5)); return d, g, np.maximum(a, m)
def eye():
    d, g, a = tendrils(8, 7); m = 1 - sm(0.95, 1, np.sqrt(((X - C) / 74) ** 2 + ((Y - C) / 44) ** 2)); iris = np.hypot(X - C, Y - C); d = np.where(m > 0.5, 0.95 - 0.3 * (iris > 50), d); g = np.where(m > 0.5, (iris < 27) * 1.0, g); d = np.where((m > 0.5) & (iris < 27), 0.75 - 0.4 * (np.sin(np.arctan2(Y - C, X - C) * 22) > 0.4), d); d = np.where((m > 0.5) & (np.abs(X - C) < 6) & (np.abs(Y - C) < 24), 0.02, d); return d, g, np.maximum(a, m)
def sigil():
    a = Z(); q = R * C
    for r0, w in ((104, 4), (94, 2), (46, 3)): a = np.maximum(a, 1 - sm(w - 1, w + 0.8, np.abs(q - r0)))
    p = [(C + 94 * np.cos(k * 2 * np.pi / 7 * 3 - 1.57), C + 94 * np.sin(k * 2 * np.pi / 7 * 3 - 1.57)) for k in range(8)]
    for u, v in zip(p, p[1:]): line(a, u, v, 3)
    for k in range(14): t = k * 6.28 / 14; line(a, (C + 99 * np.cos(t), C + 99 * np.sin(t)), (C + 112 * np.cos(t + 0.1), C + 112 * np.sin(t + 0.1)), 4)
    return 0.8 + 0.2 * fbm(5, 3), Z(), a * sm(0.2, 0.45, fbm(10, 4) + 0.2)
def rift_crack(): d, g, a = crack(7, 7); core = sm(0.7, 0.95, a); return Z(0.9), core, np.clip(cv2.GaussianBlur(a, (0, 0), 6) * 0.9 + a, 0, 1) * fade()
def dust(): f = fbm(4, 6); return 0.7 + 0.2 * (f - 0.5), Z(), sm(0.4, 0.9, f) * fade(0.3, 0.95) * 0.5
def footprints():
    a = Z()
    for i in range(6):
        x, y = C + (22 if i % 2 else -22), 236 - i * 41; cv2.ellipse(a, (int(x), int(y)), (8, 14), 0, 0, 360, 0.75, -1, cv2.LINE_AA); cv2.ellipse(a, (int(x), int(y + 20)), (7, 6), 0, 0, 360, 0.75, -1, cv2.LINE_AA)
    return Z(0.3), Z(), a * (0.6 + 0.4 * fbm(16, 3))
CELLS = [('crack_a', crack), ('crack_b', lambda: crack(4, 2.4)), ('crack_c', lambda: crack(7, 3)), ('crack_long', longcrack), ('patch_a', patch), ('patch_b', patch), ('stain_a', stain), ('stain_b', stain),
    ('oil_a', oil), ('oil_b', oil), ('oil_c', oil), ('skid_a', skid), ('skid_b', lambda: skid(1)), ('manhole', manhole), ('drain', drain), ('hazard', hazard),
    ('leaves_a', lambda: leafpile(90, 0.4)), ('leaves_b', lambda: leafpile(45, 0.45)), ('leaves_c', lambda: leafpile(22, 0.5)), ('leaves_d', lambda: leafpile(150, 0.34)), ('litter_a', litter), ('litter_b', lambda: litter(6)), ('litter_c', lambda: litter(14)), ('papers', lambda: litter(4)),
    ('pebbles_a', pebbles), ('pebbles_b', lambda: pebbles(70, 9)), ('pebbles_c', lambda: pebbles(220, 3)), ('puddle_a', puddle), ('puddle_b', puddle), ('puddle_c', puddle), ('weeds_a', weeds), ('weeds_b', lambda: weeds(28)),
    ('weeds_row', lambda: weeds(60, True)), ('moss_a', moss), ('moss_b', moss), ('splatter_a', splatter), ('splatter_b', splatter), ('drag', drag), ('scorch_a', scorch), ('scorch_b', scorch),
    ('drips_a', drips), ('drips_b', drips), ('grime_a', grime), ('grime_b', grime), ('poster_a', poster), ('poster_b', lambda: poster(True)), ('scrawl_a', lambda: scrawl(0)), ('scrawl_x', lambda: scrawl(1)),
    ('scrawl_ring', lambda: scrawl(2)), ('scrawl_tally', lambda: scrawl(3)), ('arrow', arrow), ('holes', holes), ('glass', shards), ('dust_a', dust), ('dust_b', dust), ('footprints', footprints),
    ('tendrils_a', tendrils), ('tendrils_b', lambda: tendrils(16, 6)), ('tendrils_in', lambda: tendrils(18, 9, True)), ('growth_a', growth), ('growth_b', growth), ('eye', eye), ('sigil', sigil), ('rift_crack', rift_crack)]
if __name__ == '__main__':
    assert len(CELLS) == 64; sheet = np.zeros((8 * S, 8 * S, 4), np.uint8)
    for i, (name, f) in enumerate(CELLS):
        paint.rng = np.random.default_rng(zlib.crc32(name.encode())); d, g, a = f(); edge = sm(0, 4, np.minimum(np.minimum(X, S - 1 - X), np.minimum(Y, S - 1 - Y))); r, c = divmod(i, 8)
        sheet[r * S:(r + 1) * S, c * S:(c + 1) * S] = (np.clip(np.dstack([d, g, np.zeros_like(d), a * edge]), 0, 1) * 255).astype(np.uint8)
    Image.fromarray(sheet).save(f'{paint.OUT}/decals.webp', quality=78, method=5, exact=True); print(' '.join(n for n, _ in CELLS))
