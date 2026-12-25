"""Lay a painted sheet back onto the basic meshes it was drawn from.

python3 tools/art/paint-over/lay.py art/nano-banana/meshes/<sheet>.json.gz <painted picture> [--only sofa,bed] [--scope world-giants-rest]

Reads the sheet's saved cameras, lines each painted cell up with its mesh, copies the paint onto the surface and writes one
small GLB per object to client/public/assets/painted/, then rewrites client/src/build/Painted.js. Needs numpy, scipy, opencv, pillow, xatlas.
"""
import argparse, gzip, io, json, pathlib, struct
import cv2, numpy as np, xatlas
from PIL import Image
from scipy.spatial import cKDTree

ROOT = pathlib.Path(__file__).resolve().parents[3]
OUT, INDEX = ROOT / 'client/public/assets/painted', ROOT / 'client/src/build/Painted.js'
linear = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def fill(tris2, values, w, h, depth=None):
    """Draw triangles into a grid. tris2: n,3,2 pixel positions. values: n,3,k. With depth (n,3) the nearest one wins."""
    out, near, hit = np.zeros((h, w, values.shape[2]), np.float32), np.full((h, w), -1e9, np.float32), np.zeros((h, w), bool)
    lo, hi = np.floor(tris2.min(1) - 0.5).astype(int), np.ceil(tris2.max(1) + 0.5).astype(int)
    lo, hi = np.maximum(lo, 0), np.minimum(hi, [w - 1, h - 1])
    a, b, c = tris2[:, 0], tris2[:, 1], tris2[:, 2]
    area = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0])
    for i in np.nonzero(np.abs(area) > 1e-9)[0]:
        (x0, y0), (x1, y1) = lo[i], hi[i]
        if x1 < x0 or y1 < y0: continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        u = ((b[i, 0] - X) * (c[i, 1] - Y) - (b[i, 1] - Y) * (c[i, 0] - X)) / area[i]
        v = ((c[i, 0] - X) * (a[i, 1] - Y) - (c[i, 1] - Y) * (a[i, 0] - X)) / area[i]
        t, slack = 1 - u - v, -0.02 if depth is None else -1e-4
        ok = (u >= slack) & (v >= slack) & (t >= slack)
        box = np.s_[y0:y1 + 1, x0:x1 + 1]
        if depth is not None:
            z = u * depth[i, 0] + v * depth[i, 1] + t * depth[i, 2]; ok &= z > near[box]; near[box][ok] = z[ok]
        out[box][ok] = (u[..., None] * values[i, 0] + v[..., None] * values[i, 1] + t[..., None] * values[i, 2])[ok]
        hit[box] |= ok
    return out, near, hit


def line_up(cell, mask):
    """Small shift and stretch that puts the painted object on the mesh outline."""
    edge = np.concatenate([cell[:6].reshape(-1, 3), cell[-6:].reshape(-1, 3), cell[:, :6].reshape(-1, 3), cell[:, -6:].reshape(-1, 3)])
    back = np.median(edge, 0); found = (np.abs(cell.astype(np.float32) - back).max(2) > 22).astype(np.uint8)
    found = cv2.morphologyEx(cv2.morphologyEx(found, cv2.MORPH_OPEN, np.ones((3, 3))), cv2.MORPH_CLOSE, np.ones((15, 15)))
    score = lambda m: (m & mask).sum() / max(1, (m | mask).sum())
    small = lambda m: cv2.GaussianBlur(cv2.resize(m.astype(np.float32), None, fx=0.25, fy=0.25, interpolation=cv2.INTER_AREA), (0, 0), 1.5); A, B = small(mask), small(found)
    warp, before = np.eye(2, 3, dtype=np.float32), score(found.astype(bool))
    try: _, warp = cv2.findTransformECC(A, B, warp, cv2.MOTION_AFFINE, (3, 80, 1e-6)); warp[:, 2] *= 4
    except cv2.error: return np.eye(2, 3), before, before
    h, w = mask.shape; after = score(cv2.warpAffine(found, warp, (w, h), flags=cv2.INTER_NEAREST | cv2.WARP_INVERSE_MAP).astype(bool))
    calm = abs(warp[0, 0] - 1) < 0.12 and abs(warp[1, 1] - 1) < 0.12 and abs(warp[0, 1]) < 0.06 and abs(warp[1, 0]) < 0.06
    return (warp, before, after) if after > before and calm else (np.eye(2, 3), before, before)


def lay(obj, sheet, picture, size):
    pos = np.concatenate([np.array(p['pos'], np.float32).reshape(-1, 3) for p in obj['parts']]); nor = np.concatenate([np.array(p['nor'], np.float32).reshape(-1, 3) for p in obj['parts']])
    slot = np.concatenate([np.full(len(p['pos']) // 9, i) for i, p in enumerate(obj['parts'])]); nor /= np.maximum(np.linalg.norm(nor, axis=1, keepdims=True), 1e-6)
    K = picture.shape[1] / sheet['w']; cw, ch = round(sheet['w'] / sheet['cols'] * K), round(sheet['h'] / sheet['rows'] * K)

    welded, idx = np.unique(np.round(np.concatenate([pos, nor * 0.05], 1), 4), axis=0, return_inverse=True); idx = idx.reshape(-1, 3)
    atlas = xatlas.Atlas(); atlas.add_mesh(welded[:, :3], idx.astype(np.uint32), welded[:, 3:] / 0.05)
    pack = xatlas.PackOptions(); pack.resolution = size; pack.padding = 3; pack.bilinear = True; pack.blockAlign = True; chart = xatlas.ChartOptions(); chart.max_cost = 4
    atlas.generate(chart, pack); vmap, faces, uv = atlas[0]; tw, th = atlas.width, atlas.height
    P, N = welded[vmap, :3], welded[vmap, 3:] / 0.05; faces = faces.reshape(-1, 3).astype(int)
    grid, _, used = fill(uv[faces] * [tw, th], np.concatenate([P[faces], N[faces]], 2), tw, th)
    at = grid[used]; p, n = at[:, :3], at[:, 3:]; n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-6)

    total, weight, fits = np.zeros((len(p), 3)), np.zeros(len(p)), []
    tri = pos.reshape(-1, 3, 3)
    for col, v in enumerate(obj['views']):
        R, U, B = (np.array(v[k]) for k in ('right', 'up', 'back')); s = v['scale'] * K
        to = lambda q: np.stack([(q @ R - v['centre'][0]) * s + cw / 2, ch / 2 - (q @ U - v['centre'][1]) * s], -1)
        _, near, mask = fill(to(tri), np.zeros((len(tri), 3, 1)), cw, ch, tri @ B)
        x0, y0 = round(col * sheet['w'] / sheet['cols'] * K), round(obj['row'] * sheet['h'] / sheet['rows'] * K); cell = picture[y0:y0 + ch, x0:x0 + cw]
        warp, before, after = line_up(cell, mask); fits.append(after)
        inside = cv2.distanceTransform(mask.astype(np.uint8), cv2.DIST_L2, 5); jump = np.maximum.reduce([np.abs(near - np.roll(near, d, a)) for d, a in ((1, 0), (-1, 0), (1, 1), (-1, 1))]) > 0.12
        inside = np.minimum(inside, cv2.distanceTransform((~jump).astype(np.uint8), cv2.DIST_L2, 5))
        q = to(p); xi, yi = np.clip(q[:, 0].astype(int), 0, cw - 1), np.clip(q[:, 1].astype(int), 0, ch - 1); face = n @ B
        seen = (face > 0.08) & (near[yi, xi] - p @ B < 0.012 + 1.5 / s * np.sqrt(np.maximum(0, 1 - face ** 2)) / np.maximum(face, 0.15))
        mx, my = warp[0, 0] * q[:, 0] + warp[0, 1] * q[:, 1] + warp[0, 2] - 0.5, warp[1, 0] * q[:, 0] + warp[1, 1] * q[:, 1] + warp[1, 2] - 0.5
        colour = np.concatenate([cv2.remap(cell, mx[i:i + 30000].astype(np.float32)[None], my[i:i + 30000].astype(np.float32)[None], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)[0] for i in range(0, len(mx), 30000)])
        w = seen * np.maximum(face, 0) ** 6 * np.clip((inside[yi, xi] - 1) / 3, 0.0005, 1); total += colour * w[:, None]; weight += w
    good = weight > 1e-7; paint = np.zeros((len(p), 3), np.float32); paint[good] = total[good] / weight[good, None]
    if (~good).any() and good.any():
        pick = np.nonzero(good)[0]; pick = pick[np.random.default_rng(1).permutation(len(pick))[:40000]]; reach = np.ptp(pos, 0).max() * 0.25
        _, j = cKDTree(np.concatenate([p[pick], n[pick] * reach], 1), balanced_tree=False).query(np.concatenate([p[~good], n[~good] * reach], 1), eps=0.5, workers=-1); paint[~good] = paint[pick[j]]
    tex = np.zeros((th, tw, 3), np.uint8); tex[used] = np.clip(paint, 0, 255)
    near = cv2.distanceTransformWithLabels((~used).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)[1]; table = np.zeros((near.max() + 1, 3), np.uint8); table[near[used]] = tex[used]; tex = table[near]

    centres = P[faces].mean(1); _, src = cKDTree(np.concatenate([tri.mean(1), nor.reshape(-1, 3, 3).mean(1) * 0.05], 1), balanced_tree=False).query(np.concatenate([centres, N[faces].mean(1) * 0.05], 1)); part = slot[src]
    mean = []
    for i in range(len(obj['parts'])):
        f = faces[part == i]
        if not len(f): mean.append(None); continue
        q = np.clip((uv[f].mean(1) * [tw, th]).astype(int), 0, [tw - 1, th - 1]); size_ = np.linalg.norm(np.cross(P[f[:, 1]] - P[f[:, 0]], P[f[:, 2]] - P[f[:, 0]]), axis=1) + 1e-9
        mean.append([round(float(v), 4) for v in np.average(linear(tex[q[:, 1], q[:, 0]] / 255), axis=0, weights=size_)])
    return dict(P=P, N=N, uv=uv, faces=faces, part=part, slots=[q['slot'] for q in obj['parts']], mean=mean, tex=tex, fits=fits, seen=float(good.mean()))


def glb(m, path):
    pic = io.BytesIO(); Image.fromarray(m['tex']).save(pic, 'WEBP', quality=86, method=6); chunks, views, access, nodes, meshes = [], [], [], [], []
    def put(raw, target=None):
        at = sum(len(c) for c in chunks); chunks.append(raw + b'\0' * (-len(raw) % 4)); views.append({'buffer': 0, 'byteOffset': at, 'byteLength': len(raw), **({'target': target} if target else {})}); return len(views) - 1
    def arr(a, kind, comp, target, **o): access.append({'bufferView': put(a.tobytes(), target), 'componentType': comp, 'count': len(a) if kind != 'SCALAR' else a.size, 'type': kind, **o}); return len(access) - 1
    for i, name in enumerate(m['slots']):
        f = m['faces'][m['part'] == i]
        if not len(f): continue
        ids, flat = np.unique(f, return_inverse=True); P = m['P'][ids].astype(np.float32)
        attr = {'POSITION': arr(P, 'VEC3', 5126, 34962, min=P.min(0).tolist(), max=P.max(0).tolist()), 'NORMAL': arr(m['N'][ids].astype(np.float32), 'VEC3', 5126, 34962), 'TEXCOORD_0': arr(m['uv'][ids].astype(np.float32), 'VEC2', 5126, 34962)}
        meshes.append({'primitives': [{'attributes': attr, 'indices': arr(flat.astype(np.uint16 if len(ids) < 65535 else np.uint32).reshape(-1), 'SCALAR', 5123 if len(ids) < 65535 else 5125, 34963), 'material': 0}]})
        nodes.append({'mesh': len(meshes) - 1, 'name': name, 'extras': {'slot': name, 'mean': m['mean'][i]}})
    image = put(pic.getvalue()); blob = b''.join(chunks)
    doc = {'asset': {'version': '2.0', 'generator': 'paint-over'}, 'extensionsUsed': ['EXT_texture_webp'], 'extensionsRequired': ['EXT_texture_webp'], 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes,
           'materials': [{'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': 0.85}}], 'textures': [{'extensions': {'EXT_texture_webp': {'source': 0}}}], 'images': [{'bufferView': image, 'mimeType': 'image/webp'}], 'accessors': access, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
    head = json.dumps(doc, separators=(',', ':')).encode(); head += b' ' * (-len(head) % 4)
    path.write_bytes(struct.pack('<III', 0x46546C67, 2, 28 + len(head) + len(blob)) + struct.pack('<II', len(head), 0x4E4F534A) + head + struct.pack('<II', len(blob), 0x004E4942) + blob)


def index():
    """One entry per file. A file in a folder belongs to that map or room style only."""
    rows = []
    for f in sorted(OUT.rglob('*.glb')):
        q = f.relative_to(OUT); scope = '*' if len(q.parts) == 1 else q.parts[0]; rows.append(f"    '{scope}|{f.stem}|': {{ file: '/assets/painted/{q.with_suffix('').as_posix()}' }}")
    INDEX.write_text('export const PAINTED = Object.freeze({' + ('\n' + ',\n'.join(rows) + '\n' if rows else '') + '});\n')


if __name__ == '__main__':
    a = argparse.ArgumentParser(); a.add_argument('meshes'); a.add_argument('picture'); a.add_argument('--only', default=''); a.add_argument('--scope', default=''); a.add_argument('--size', type=int, default=1024); a.add_argument('--fit', type=float, default=0.85, help='lowest outline match that is accepted'); a = a.parse_args()
    data = json.loads((gzip.open if a.meshes.endswith('.gz') else open)(a.meshes, 'rb').read()); picture = np.array(Image.open(a.picture).convert('RGB')); shape = data['sheet']['w'] / data['sheet']['h']
    if abs(picture.shape[1] / picture.shape[0] / shape - 1) > 0.02: raise SystemExit(f'The picture must be 16:9 like the blank sheet, not {picture.shape[1]} x {picture.shape[0]}.')
    K = max(1, picture.shape[1] / data['sheet']['w']); picture = cv2.resize(picture, (round(data['sheet']['w'] * K), round(data['sheet']['h'] * K)), interpolation=cv2.INTER_CUBIC)
    out = OUT / a.scope if a.scope else OUT; out.mkdir(parents=True, exist_ok=True)
    for obj in data['objects']:
        if a.only and obj['kind'] not in a.only.split(','): continue
        m = lay(obj, data['sheet'], picture, a.size); path = out / f"{obj['kind']}.glb"
        if min(m['fits']) < a.fit: print(f"{obj['kind']:16s} LEFT OUT: views {[i + 1 for i, f in enumerate(m['fits']) if f < a.fit]} no longer fit the mesh ({min(m['fits']):.2f}). Ask for row {obj['row'] + 1} again."); continue
        glb(m, path)
        print(f"{obj['kind']:16s} outline match {min(m['fits']):.2f} to {max(m['fits']):.2f}   painted directly {m['seen']:.0%}   {len(m['faces'])} triangles   {path.stat().st_size // 1024} KB")
    index()
