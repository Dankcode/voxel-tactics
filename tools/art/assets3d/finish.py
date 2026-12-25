"""Blender step: clean, size, simplify, unwrap, colour from the drawn angles, export.
In Blender:  NAME='generator'; exec(open('<repo>/tools/art/assets3d/finish.py').read())
Works in its own scene ("Assets3D") and leaves the rest of the open file alone."""
import json, math, os, time
import bpy, bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

REPO = globals().get('REPO', '/Users/lx/Documents/GitHub/voxel-tactics')
WORK, TOOLS = REPO + '/output/assets3d', REPO + '/tools/art/assets3d'
DEST = REPO + '/client/public/assets/objects'
ns = {}
exec(open(TOOLS + '/prompts.py').read(), ns)
ASSETS, META = ns['ASSETS'], json.load(open(TOOLS + '/meta.json'))
TEX = globals().get('TEX', 1024)
NO_TOP = {'boiler_saint', 'mossback'}   # their top drawing is a plain plan, not an outline to trim to
# view -> direction to the camera, picture right, picture up; x right, y up, z towards the front
hd = np.array([.62, .42, .8]) / np.linalg.norm([.62, .42, .8])
hr = np.array([hd[2], 0, -hd[0]]) / np.hypot(hd[0], hd[2])
VIEWS = {'front': ((0, 0, 1), (1, 0, 0), (0, 1, 0)), 'left': ((1, 0, 0), (0, 0, -1), (0, 1, 0)), 'back': ((0, 0, -1), (-1, 0, 0), (0, 1, 0)),
         'right': ((-1, 0, 0), (0, 0, 1), (0, 1, 0)), 'top': ((0, 1, 0), (1, 0, 0), (0, 0, -1)), 'hero': (hd, hr, np.cross(hd, hr))}


def picture(path, grey=False):
    im = bpy.data.images.load(path, check_existing=False)
    im.colorspace_settings.name = 'Non-Color'
    w, h = im.size
    a = np.empty(w * h * 4, np.float32)
    im.pixels.foreach_get(a)
    bpy.data.images.remove(im)
    a = a.reshape(h, w, 4)[::-1]
    return a[..., 0] if grey else a[..., :3]


def spread(col, known, rounds=64):
    """Grow known colours outwards so edges never pick up the background."""
    col, known = col * known[..., None], known.astype(np.float32)
    for _ in range(rounds):
        if known.min() > 0:
            break
        c, k = np.zeros_like(col), np.zeros_like(known)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1)):
            c += np.roll(col, (dy, dx), (0, 1)); k += np.roll(known, (dy, dx), (0, 1))
        new = (known == 0) & (k > 0)
        col[new] = c[new] / k[new][:, None]
        known[new] = 1
    return col


def mesh_arrays(ob):
    me = ob.data
    me.calc_loop_triangles()
    v = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', v)
    t = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', t)
    return v.reshape(-1, 3), t.reshape(-1, 3)


def outline(v, view, n=96):
    d, r, u = (np.array(k, float) for k in VIEWS[view])
    g = np.zeros((n, n), bool)
    x, y = ((v @ r + 1) / 2 * n).astype(int).clip(0, n - 1), ((1 - v @ u) / 2 * n).astype(int).clip(0, n - 1)
    g[y, x] = True
    return g


def finish(name):
    t0 = time.time()
    cx, cy, cz, half = META[name]
    centre = np.array([cx, cy, cz])
    budget = ASSETS[name][2]
    masks = {k: picture(f'{WORK}/views/{name}/{k}_mask.png', True) > .5 for k in VIEWS}
    scene = bpy.data.scenes.get('Assets3D') or bpy.data.scenes.new('Assets3D')
    window = bpy.context.window or bpy.context.window_manager.windows[0]
    before, keep, scenes0 = window.scene, set(bpy.data.objects), set(bpy.data.scenes)
    window.scene = scene
    for ob in [o for o in scene.objects if o.name.split('.')[0] in (name, name + '_hi')]:
        bpy.data.objects.remove(ob)
    bpy.ops.import_scene.gltf(filepath=f'{WORK}/raw/{name}.glb')
    got = [o for o in scene.objects if o not in keep and o.type == 'MESH' and o.name not in ASSETS]
    hi = max(got, key=lambda o: len(o.data.vertices))
    hi.name = name + '_hi'
    w = np.array(hi.matrix_world)
    v, f = mesh_arrays(hi)
    v = v @ w[:3, :3].T + w[:3, 3]
    v = v[:, [0, 2, 1]] * [1, 1, -1]                     # back to y up, front +z
    # drop loose crumbs
    bm = bmesh.new()
    me = bpy.data.meshes.new('t'); me.from_pydata(v.tolist(), [], f.tolist()); bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=1e-5)
    left, islands = set(bm.verts), []
    while left:
        q = [left.pop()]
        for a in q:
            for e in a.link_edges:
                o = e.other_vert(a)
                if o in left:
                    left.remove(o); q.append(o)
        islands.append(q)
    big = max(map(len, islands))
    crumbs = [a for q in islands if len(q) < max(60, big * .0015) for a in q]
    bmesh.ops.delete(bm, geom=crumbs, context='VERTS')
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new('t', me)
    v, f = mesh_arrays(ob)
    # which way round: compare outlines with the drawn masks
    def span(m):
        y, x = np.where(m); n = m.shape[0]
        return (x.min() / n * 2 - 1) * half, ((x.max() + 1) / n * 2 - 1) * half, (1 - (y.max() + 1) / n * 2) * half, (1 - y.min() / n * 2) * half
    fr, lf, tp = span(masks['front']), span(masks['left']), span(masks['top'])
    lo = np.array([min(fr[0], tp[0]) + cx, min(fr[2], lf[2]) + cy, -lf[1] + cz])
    hi_ = np.array([max(fr[1], tp[1]) + cx, max(fr[3], lf[3]) + cy, -lf[0] + cz])
    best = None
    for k in range(4):
        a = k * math.pi / 2
        R = np.array([[math.cos(a), 0, math.sin(a)], [0, 1, 0], [-math.sin(a), 0, math.cos(a)]])
        q = v @ R.T
        p = (q - q.min(0)) / np.ptp(q, axis=0) * (hi_ - lo) + lo
        stretch = (hi_ - lo) / np.ptp(q, axis=0)
        s = []
        for view in ('front', 'left', 'top'):
            g = outline((p - centre) / half, view)
            m = masks[view]; n = m.shape[0]; ii = (np.arange(96) * n / 96 + n / 192).astype(int)
            m = m[np.ix_(ii, ii)]
            s.append((g & m).sum() / (g | m).sum())
        score = np.mean(s) - .15 * (stretch.max() / stretch.min() - 1)
        if best is None or score > best[0]:
            best = (score, k, p, s, stretch / stretch.min())
    _, turn, v, fit, stretch = best
    # Hunyuan only sees the four sides, so round things come out square from above: pull them in to the top outline
    if name not in NO_TOP:
        m = masks['top']; n = m.shape[0]
        px = np.stack([((v[:, 0] - cx) / half + 1) / 2 * n, ((v[:, 2] - cz) / half + 1) / 2 * n], 1)
        ij = px.astype(int).clip(0, n - 1)
        rim = m & ~(np.roll(m, 1, 0) & np.roll(m, -1, 0) & np.roll(m, 1, 1) & np.roll(m, -1, 1))
        ry_, rx_ = np.where(rim)
        kd2 = KDTree(len(ry_))
        for k, (a, b) in enumerate(zip(rx_.tolist(), ry_.tolist())):
            kd2.insert((a + .5, b + .5, 0), k)
        kd2.balance()
        outside = np.where(~m[ij[:, 1], ij[:, 0]])[0]
        for i in outside.tolist():
            q = kd2.find((px[i, 0], px[i, 1], 0))[0]
            v[i, 0] = (q[0] / n * 2 - 1) * half + cx; v[i, 2] = (q[1] / n * 2 - 1) * half + cz
        trimmed = len(outside) / len(v)
    else:
        trimmed = 0
    v = v.astype(np.float32)
    me.vertices.foreach_set('co', v.ravel()); me.update()
    tree = BVHTree.FromPolygons(v.tolist(), f.tolist(), all_triangles=True)
    # low-poly copy, in Blender axes so export and shading behave
    ob.name = name + '_hi'; bpy.data.objects.remove(hi); scene.collection.objects.link(ob); hi = ob
    b = np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1); me.vertices.foreach_set('co', b.ravel()); me.update()
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    sm = hi.modifiers.new('s', 'SMOOTH'); sm.iterations = 3; sm.factor = .4
    lowme = me.copy(); low = bpy.data.objects.new(name, lowme); scene.collection.objects.link(low)
    bpy.ops.object.select_all(action='DESELECT'); low.select_set(True); window.view_layer.objects.active = low
    m = low.modifiers.new('s', 'SMOOTH'); m.iterations = 3; m.factor = .4
    bpy.ops.object.modifier_apply(modifier='s')
    low.data.remesh_voxel_size = 2 * half / 340         # one closed skin: no inner walls, no loose sheets
    low.data.remesh_voxel_adaptivity = 0
    low.data.use_remesh_fix_poles = False
    bpy.ops.object.voxel_remesh()
    m = low.modifiers.new('s', 'SMOOTH'); m.iterations = 2; m.factor = .4
    bpy.ops.object.modifier_apply(modifier='s')
    for step in range(3):
        low.data.calc_loop_triangles()
        if len(low.data.loop_triangles) <= budget * 1.02:
            break
        m = low.modifiers.new('d', 'DECIMATE'); m.ratio = budget / len(low.data.loop_triangles); m.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier='d')
    # simplifying can throw a stray corner far away: put those back on the surface
    loB, hiB = v.min(0) - .004 * half, v.max(0) + .004 * half
    stray = 0
    for vert in low.data.vertices:
        q = np.array([vert.co.x, vert.co.z, -vert.co.y])
        if (q < loB).any() or (q > hiB).any() or tree.find_nearest(q.clip(loB, hiB).tolist())[3] > .06 * half:
            q = tree.find_nearest(q.clip(loB, hiB).tolist())[0]
            vert.co = (q[0], -q[2], q[1]); stray += 1
    bpy.ops.object.shade_auto_smooth(angle=math.radians(50)) if hasattr(bpy.ops.object, 'shade_auto_smooth') else None
    for mod in list(low.modifiers):
        bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=.004, area_weight=.3)
    bpy.ops.object.mode_set(mode='OBJECT')
    # texel -> surface point
    lm = low.data; lm.calc_loop_triangles()
    uv = np.empty(len(lm.loops) * 2, np.float32); lm.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2) * TEX
    co = np.empty(len(lm.vertices) * 3, np.float32); lm.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    co = np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1)
    pos = np.zeros((TEX, TEX, 3), np.float32); nor = np.zeros_like(pos); used = np.zeros((TEX, TEX), bool)
    for t in lm.loop_triangles:
        (ax, ay), (bx_, by), (cx_, cy_) = (uv[i] for i in t.loops)
        P = co[list(t.vertices)]
        det = (by - cy_) * (ax - cx_) + (cx_ - bx_) * (ay - cy_)
        if abs(det) < 1e-9:
            continue
        x0, x1 = int(max(0, min(ax, bx_, cx_) - 1)), int(min(TEX - 1, max(ax, bx_, cx_) + 1))
        y0, y1 = int(max(0, min(ay, by, cy_) - 1)), int(min(TEX - 1, max(ay, by, cy_) + 1))
        X, Y = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5)
        l1 = ((by - cy_) * (X - cx_) + (cx_ - bx_) * (Y - cy_)) / det
        l2 = ((cy_ - ay) * (X - cx_) + (ax - cx_) * (Y - cy_)) / det
        l3 = 1 - l1 - l2
        pad = .75 / max(1, abs(det) ** .5)
        ok = (l1 >= -pad) & (l2 >= -pad) & (l3 >= -pad)
        n_ = np.cross(P[1] - P[0], P[2] - P[0]); n_ /= np.linalg.norm(n_) + 1e-12
        yy, xx = Y[ok].astype(int), X[ok].astype(int)
        pos[yy, xx] = l1[ok][:, None] * P[0] + l2[ok][:, None] * P[1] + l3[ok][:, None] * P[2]
        nor[yy, xx] = n_; used[yy, xx] = True
    ty, tx = np.where(used); p, n_ = pos[ty, tx], nor[ty, tx]
    # snap to the detailed surface and use its normal
    hit = [tree.find_nearest(q) for q in p.tolist()]
    sp = np.array([h[0] for h in hit], np.float32); sn = np.array([h[1] for h in hit], np.float32)
    sn = np.where((sn * n_).sum(1, keepdims=True) < -.2, n_, sn)
    nn = sn * .5 + n_ * .5; nn /= np.linalg.norm(nn, axis=1, keepdims=True) + 1e-9
    col, wt = np.zeros((len(p), 3), np.float32), np.zeros(len(p), np.float32)
    seen = {}
    for view, (d, r, u) in VIEWS.items():
        d, r, u = (np.array(k, np.float32) for k in (d, r, u))
        img, m = picture(f'{WORK}/views/{name}/{view}_raw.png'), masks[view]
        inner = m.copy()
        for _ in range(3):
            inner &= np.roll(m, _ + 1, 0) & np.roll(m, -_ - 1, 0) & np.roll(m, _ + 1, 1) & np.roll(m, -_ - 1, 1)
        img = spread(img.copy(), inner)
        s = img.shape[0]
        q = (sp - centre) / half
        x, y = ((q @ r + 1) / 2 * s - .5).clip(0, s - 1.01), ((1 - q @ u) / 2 * s - .5).clip(0, s - 1.01)
        x0, y0 = x.astype(int), y.astype(int); fx, fy = (x - x0)[:, None], (y - y0)[:, None]
        c = (img[y0, x0] * (1 - fx) + img[y0, x0 + 1] * fx) * (1 - fy) + (img[y0 + 1, x0] * (1 - fx) + img[y0 + 1, x0 + 1] * fx) * fy
        face = nn @ d
        weight = np.where(face > .12, face, 0) ** 5 * (.12 if view == 'hero' else 1)
        D = 288
        depth = np.full((D, D), -1e9, np.float32)
        hv = (v - centre) / half
        gx, gy = ((hv @ r + 1) / 2 * D).astype(int).clip(0, D - 1), ((1 - hv @ u) / 2 * D).astype(int).clip(0, D - 1)
        np.maximum.at(depth, (gy, gx), hv @ d)
        wide = depth.copy()
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                wide = np.maximum(wide, np.roll(depth, (dy, dx), (0, 1)))
        slope = np.sqrt(np.maximum(0, 1 - face ** 2)) / np.maximum(face, .12)
        px_, py_ = ((q @ r + 1) / 2 * D).astype(int).clip(0, D - 1), ((1 - q @ u) / 2 * D).astype(int).clip(0, D - 1)
        z = q @ d
        near_ = z >= depth[py_, px_] - (.014 + slope * 2 / D)
        safe = z >= wide[py_, px_] - (.014 + slope * 4 / D)
        vis = np.where(safe, 1, np.where(near_, .004, 0)).astype(np.float32)
        weight *= vis
        seen[view] = float(vis.mean())
        col += c * weight[:, None]; wt += weight
    ok = wt > 1e-6
    col[ok] /= wt[ok][:, None]
    # places no drawing shows take the colour of the nearest painted surface facing a similar way
    src = np.where(ok)[0][::7]
    kd = KDTree(len(src))
    for k, i in enumerate(src.tolist()):
        kd.insert(sp[i].tolist() + [] if False else sp[i], k)
    kd.balance()
    for i in np.where(~ok)[0].tolist():
        near = kd.find_n(sp[i], 6)
        js = [src[k] for _, k, _ in near]
        g = max(js, key=lambda j: float(sn[j] @ sn[i]) - 4 * float(np.linalg.norm(sp[j] - sp[i])) / half)
        col[i] = col[g] * .82
    tex = np.zeros((TEX, TEX, 3), np.float32); tex[ty, tx] = col
    tex = spread(tex, used, 24)
    out = np.ones((TEX, TEX, 4), np.float32); out[..., :3] = tex
    for old in [i for i in bpy.data.images if i.name.startswith(name + '_colour')]:
        bpy.data.images.remove(old)
    image = bpy.data.images.new(name + '_colour', TEX, TEX); image.pixels.foreach_set(out.ravel()); image.update()
    image.filepath_raw = f'{WORK}/tex_{name}.png'; image.file_format = 'PNG'; image.save(); image.pack()
    mat = bpy.data.materials.new(name); mat.use_nodes = True
    nt = mat.node_tree; bs = next(k for k in nt.nodes if k.type == 'BSDF_PRINCIPLED')
    ti = nt.nodes.new('ShaderNodeTexImage'); ti.image = image
    nt.links.new(ti.outputs['Color'], bs.inputs['Base Color']); bs.inputs['Roughness'].default_value = .82; bs.inputs['Metallic'].default_value = 0
    # fine relief from the detailed mesh
    nm = bpy.data.images.new(name + '_colour_n', TEX, TEX); nm.colorspace_settings.name = 'Non-Color'
    tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = nm
    lm.materials.clear(); lm.materials.append(mat)
    scene.render.engine = 'CYCLES'; scene.cycles.samples = 1; scene.cycles.device = 'CPU'
    bpy.ops.object.select_all(action='DESELECT'); hi.hide_set(False); hi.select_set(True); low.select_set(True); window.view_layer.objects.active = low
    nt.nodes.active = tn
    bpy.ops.object.bake(type='NORMAL', use_selected_to_active=True, cage_extrusion=.02 * half, max_ray_distance=.05 * half, margin=8)
    nm.filepath_raw = f'{WORK}/nor_{name}.png'; nm.file_format = 'PNG'; nm.save(); nm.scale(TEX // 2, TEX // 2); nm.pack()
    mp = nt.nodes.new('ShaderNodeNormalMap'); mp.inputs['Strength'].default_value = .7
    nt.links.new(tn.outputs['Color'], mp.inputs['Color']); nt.links.new(mp.outputs['Normal'], bs.inputs['Normal'])
    # stand on the floor, centred
    c2 = co.min(0), co.max(0)
    low.data.transform(__import__('mathutils').Matrix.Translation((-(c2[0][0] + c2[1][0]) / 2, (c2[0][2] + c2[1][2]) / 2, -c2[0][1])))
    os.makedirs(DEST, exist_ok=True)
    bpy.ops.object.select_all(action='DESELECT'); low.select_set(True); window.view_layer.objects.active = low
    bpy.ops.export_scene.gltf(filepath=f'{DEST}/{name}.glb', export_format='GLB', use_selection=True, use_active_scene=True, export_image_format='WEBP', export_image_quality=82, export_yup=True, export_animations=False)
    bpy.data.objects.remove(hi)
    size = (c2[1] - c2[0]).round(3).tolist()
    info = dict(name=name, seconds=round(time.time() - t0, 1), rawTriangles=len(f), triangles=len(lm.loop_triangles), turn=turn * 90, outline=[round(float(k), 3) for k in fit],
                stray=stray, trimmed=round(trimmed, 3), stretch=[round(float(k), 3) for k in stretch], seen={k: round(k2, 3) for k, k2 in seen.items()}, painted=round(float(ok.mean()), 3), size=size, bytes=os.path.getsize(f'{DEST}/{name}.glb'))
    json.dump(info, open(f'{WORK}/info_{name}.json', 'w'))
    window.scene = before
    for extra in [q for q in bpy.data.scenes if q not in scenes0 and q != scene]:   # the importer leaves empty ones
        bpy.data.scenes.remove(extra)
    return info


result = finish(NAME)
