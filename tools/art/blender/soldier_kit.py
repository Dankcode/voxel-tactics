"""Field soldier kit: rounded, layered soldiers that match the painted portraits.

Runs in Blender (through the Blender MCP, the Text editor or `blender -b -P`) and in the `bpy` module.
Every mesh is authored in game axes (x right-to-left, y up, z forward, metres) around its bone pivot and is
named `<bone>__<variant>__<slot>`. CharacterModel.js picks variants per unit and assigns materials per slot.

    OUT=/abs/path/soldier-kit.glb blender -b -P tools/art/blender/soldier_kit.py
"""
import bpy, bmesh, math, os, random
from mathutils import Vector, Matrix, noise
from mathutils.bvhtree import BVHTree

BONES = {  # pivots in standing pose, metres
    'pelvis': (0, .86, 0), 'thigh': (0, .84, 0), 'shin': (0, .45, 0), 'torso': (0, .90, 0),
    'head': (0, 1.42, 0), 'upper': (0, 0, 0), 'fore': (0, 0, 0), 'gun': (0, 0, 0), 'prop': (0, 0, 0)}
PARTS = {}


def add(bone, variant, slot, verts, faces, mirror=False):
    key = (bone, variant, slot)
    vs, fs = PARTS.setdefault(key, ([], []))
    for side in ((1, -1) if mirror else (1,)):
        o = len(vs)
        vs += [Vector((v[0] * side, v[1], v[2])) for v in verts]
        fs += [tuple(i + o for i in (f if side == 1 else reversed(f))) for f in faces]


def loft(rings, seg=14, caps=True, warp=None, arc=None):
    """rings: (centre xyz, rx, rz, power) stacked along y; arc=(a0,a1) makes an open shell."""
    vs, fs = [], []
    n = seg if not arc else seg + 1
    for (cx, cy, cz), rx, rz, p in rings:
        for i in range(n):
            a = (i / seg) * math.tau if not arc else arc[0] + (arc[1] - arc[0]) * i / seg
            c, s = math.sin(a), math.cos(a)
            v = Vector((cx + rx * math.copysign(abs(c) ** (2 / p), c), cy, cz + rz * math.copysign(abs(s) ** (2 / p), s)))
            vs.append(warp(v) if warp else v)
    m = n if not arc else n - 1
    for r in range(len(rings) - 1):
        for i in range(m):
            j = (i + 1) % n
            fs.append((r * n + i, r * n + j, (r + 1) * n + j, (r + 1) * n + i))
    if caps and not arc:
        fs.append(tuple(reversed(range(n))))
        fs.append(tuple((len(rings) - 1) * n + i for i in range(n)))
    return vs, fs


def folds(amount, scale=9, seed=0, squash=.45):
    """Cloth creases: stretched noise pushes the surface along its horizontal normal."""
    def f(v):
        k = noise.noise(Vector((v.x * scale * squash + seed, v.y * scale * 1.9, v.z * scale * squash)))
        d = Vector((v.x, 0, v.z))
        return v + (d.normalized() if d.length > 1e-4 else Vector((0, 0, 0))) * k * amount
    return f


def from_bm(bm):
    bm.verts.ensure_lookup_table()
    bm.verts.index_update()
    out = [v.co.copy() for v in bm.verts], [tuple(v.index for v in f.verts) for f in bm.faces]
    bm.free()
    return out


def rot(x=0, y=0, z=0):
    return Matrix.Rotation(y, 4, 'Y') @ Matrix.Rotation(x, 4, 'X') @ Matrix.Rotation(z, 4, 'Z')


def box(size, at=(0, 0, 0), r=.012, turn=(0, 0, 0), seg=1, bend=0, taper=1):
    """Bevelled box; bend wraps it round the body (radius of curvature in metres), taper scales the top."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    if bend:
        bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if abs(e.verts[0].co.x - e.verts[1].co.x) > .5], cuts=3)
    for v in bm.verts:
        t = taper if v.co.y > 0 else 1
        v.co = Vector((v.co.x * size[0] * t, v.co.y * size[1], v.co.z * size[2]))
    r = min(r, min(size) * .45)
    if r > 0:
        edges = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > .6]
        bmesh.ops.bevel(bm, geom=edges, offset=r, segments=seg, affect='EDGES', profile=.6)
    m = Matrix.Translation(Vector(at)) @ rot(*turn)
    for v in bm.verts:
        if bend:
            v.co.z -= abs(bend) - math.sqrt(max(1e-6, bend * bend - v.co.x ** 2)) if bend > 0 else -(abs(bend) - math.sqrt(max(1e-6, bend * bend - v.co.x ** 2)))
        v.co = m @ v.co
    return from_bm(bm)


def tube(a, b, r0, r1=None, seg=10, r=0):
    """Cylinder or cone from a to b; r rounds the rims."""
    a, b = Vector(a), Vector(b)
    r1 = r0 if r1 is None else r1
    d = b - a
    L = d.length
    q = Vector((0, 1, 0)).rotation_difference(d.normalized()).to_matrix().to_4x4()
    prof = [(0, r0), (L, r1)] if not r else [(0, r0 - r), (r, r0), (L - r, r1), (L, r1 - r)]
    vs, fs = loft([((0, y, 0), k, k, 2) for y, k in prof], seg)
    m = Matrix.Translation(a) @ q
    return [m @ v for v in vs], fs


def ball(at, r, seg=10, rings=6, scale=(1, 1, 1)):
    rs = []
    for i in range(rings + 1):
        t = math.pi * (i / rings) - math.pi / 2
        rs.append(((at[0], at[1] + math.sin(t) * r * scale[1], at[2]), max(.0008, math.cos(t)) * r * scale[0], max(.0008, math.cos(t)) * r * scale[2], 2))
    return loft(rs, seg)


def strap(points, w, t=.012, side=(1, 0, 0)):
    """Flat webbing swept through points; side is its width direction."""
    vs, fs = [], []
    P = [Vector(p) for p in points]
    s = Vector(side).normalized() * w / 2
    for i, p in enumerate(P):
        d = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
        n = d.cross(s).normalized() * t / 2
        vs += [p - s - n, p + s - n, p + s + n, p - s + n]
    for i in range(len(P) - 1):
        for j in range(4):
            k = (j + 1) % 4
            fs.append((i * 4 + j, i * 4 + k, i * 4 + 4 + k, i * 4 + 4 + j))
    fs += [(3, 2, 1, 0), tuple(len(vs) - 4 + i for i in range(4))]
    return vs, fs


def dome(c, rx, ry, rz, low, seg=18, rings=6, p=2.15, grow=0):
    """Helmet / hat shell; low(angle) is the rim height as a fraction of ry at that heading (0 = front)."""
    vs, fs = [], []
    for sgn, k in ((1, 1), (-1, .93)):
        o = len(vs)
        for r in range(rings):
            for i in range(seg):
                a = i / seg * math.tau
                t0 = math.asin(max(-.95, min(.95, low(a))))
                t = t0 + (math.pi / 2 - t0) * r / rings
                c0, s0 = math.sin(a), math.cos(a)
                e = 2 / p
                vs.append(Vector((c[0] + (rx + grow) * k * math.cos(t) * math.copysign(abs(c0) ** e, c0), c[1] + (ry + grow) * k * math.sin(t), c[2] + (rz + grow) * k * math.cos(t) * math.copysign(abs(s0) ** e, s0))))
        vs.append(Vector((c[0], c[1] + (ry + grow) * k, c[2])))
        for r in range(rings):
            for i in range(seg):
                j = (i + 1) % seg
                f = (o + r * seg + i, o + r * seg + j, o + (r + 1) * seg + j, o + (r + 1) * seg + i) if r < rings - 1 else (o + r * seg + i, o + r * seg + j, len(vs) - 1)
                fs.append(f if sgn > 0 else tuple(reversed(f)))
        if sgn < 0:
            fs += [(i, o + i, o + (i + 1) % seg, (i + 1) % seg) for i in range(seg)]
    return vs, fs


# ---------------------------------------------------------------- legs
def legs():
    for v, w in (('std', 1), ('heavy', 1.12)):
        add('thigh', v, 'pants', *loft([((0, -.41, .004), .062 * w, .068 * w, 2.2), ((0, -.35, .006), .067 * w, .073 * w, 2.2), ((0, -.27, 0), .071 * w, .077 * w, 2.2),
            ((0, -.18, -.002), .079 * w, .086 * w, 2.2), ((0, -.08, -.004), .087 * w, .095 * w, 2.3), ((0, .0, -.006), .089 * w, .100 * w, 2.3), ((0, .05, -.006), .080 * w, .094 * w, 2.3)], 14, warp=folds(.016, 11, 3)))
        add('shin', v, 'pants', *loft([((0, -.29, -.004), .056 * w, .062 * w, 2.1), ((0, -.265, -.006), .068 * w, .074 * w, 2.1), ((0, -.21, -.010), .066 * w, .075 * w, 2.1),
            ((0, -.12, -.012), .062 * w, .072 * w, 2.1), ((0, -.04, -.002), .061 * w, .067 * w, 2.1), ((0, .03, .002), .060 * w, .066 * w, 2.1)], 14, warp=folds(.015, 13, 8)))
    # cargo pocket on the outside (+x is outside; the right leg is mirrored at runtime)
    add('thigh', 'std', 'pants', *box((.030, .13, .105), (.084, -.22, -.004), .010, taper=.98))
    add('thigh', 'std', 'pants', *box((.034, .035, .110), (.086, -.165, -.004), .008))
    add('thigh', 'heavy', 'gear', *box((.036, .15, .115), (.092, -.22, 0), .012))
    # knee pad: a curved cup with a raised centre plate and strap
    add('shin', 'pad', 'hard', *loft([((0, -.075, .012), .040, .066, 2.6), ((0, -.05, .012), .058, .078, 2.6), ((0, .0, .012), .064, .086, 2.6), ((0, .045, .010), .057, .080, 2.6), ((0, .068, .008), .038, .066, 2.6)], 8, arc=(-1.25, 1.25)))
    add('shin', 'pad', 'hard', *box((.052, .070, .016), (0, .002, .097), .010, bend=.07))
    add('shin', 'pad', 'gear', *loft([((0, -.052, -.004), .068, .078, 2.1), ((0, -.030, -.004), .068, .078, 2.1)], 14, caps=False))
    # boot
    add('shin', 'boot', 'boot', *loft([((0, -.385, -.012), .047, .058, 2.3), ((0, -.34, -.012), .050, .058, 2.2), ((0, -.28, -.012), .053, .060, 2.2), ((0, -.255, -.012), .055, .062, 2.2)], 12))
    vs, fs = loft([((0, -.095, 0), .036, .024, 2.6), ((0, -.075, 0), .046, .034, 2.6), ((0, -.02, .002), .047, .042, 2.6), ((0, .06, .012), .050, .056, 2.6), ((0, .105, .006), .046, .050, 2.6), ((0, .125, .0), .034, .036, 2.6)][::1], 12)
    # that loft ran along y; lay it down so its length runs heel to toe
    def lay(v): return Vector((v.x, -.402 + v.z * -1 * .9, -v.y * 1.18 + .040))
    add('shin', 'boot', 'boot', [lay(v) for v in vs], fs)
    add('shin', 'boot', 'dark', *box((.100, .024, .268), (0, -.438, .036), .010))
    for i in range(3):
        add('shin', 'boot', 'dark', *box((.050, .008, .010), (0, -.37 + i * .035, .050 - i * .001), .003))


def pelvis():
    for v, w in (('std', 1), ('heavy', 1.14)):
        add('pelvis', v, 'pants', *loft([((0, -.115, -.004), .055 * w, .070 * w, 2.4), ((0, -.07, -.006), .135 * w, .098 * w, 2.5), ((0, 0, -.008), .162 * w, .110 * w, 2.5), ((0, .07, -.004), .152 * w, .103 * w, 2.4), ((0, .10, 0), .146 * w, .1 * w, 2.4)], 16, warp=folds(.010, 9, 5)))
        add('pelvis', v, 'gear', *loft([((0, .030, -.004), .160 * w, .112 * w, 2.5), ((0, .034, -.004), .168 * w, .119 * w, 2.5), ((0, .072, -.002), .166 * w, .117 * w, 2.5), ((0, .076, -.002), .157 * w, .110 * w, 2.5)], 16, caps=False))
        add('pelvis', v, 'metal', *box((.050, .036, .014), (0, .053, .119 * w), .005))
    # belt pouches, canteen and holster
    for x, z, t, s in ((.135, -.075, 2.25, (.075, .10, .048)), (-.12, -.085, -2.35, (.080, .10, .050)), (.0, -.128, 0, (.12, .085, .044))):
        add('pelvis', 'pouches', 'gear', *box(s, (x, .010, z), .012, (0, t, 0)))
        add('pelvis', 'pouches', 'gear', *box((s[0] * 1.04, .032, s[2] * 1.12), (x, .048, z), .008, (0, t, 0)))
    add('pelvis', 'holster', 'gear', *box((.040, .16, .075), (-.182, -.10, .010), .012, (0.1, 0, -.06)))
    add('pelvis', 'holster', 'dark', *box((.026, .055, .046), (-.186, .008, -.008), .008, (-.25, 0, -.06)))


def torso():
    def rings(w, d, neck=.062):
        return [((0, -.04, -.002), .143 * w, .098 * d, 2.4), ((0, .03, 0), .146 * w, .100 * d, 2.4), ((0, .11, .002), .158 * w, .108 * d, 2.4), ((0, .21, .002), .176 * w, .118 * d, 2.4), ((0, .31, -.002), .186 * w, .118 * d, 2.4),
                ((0, .385, -.010), .180 * w, .104 * d, 2.3), ((0, .435, -.014), .142 * w, .086 * d, 2.2), ((0, .468, -.012), .094 * w, .070, 2.0), ((0, .495, -.006), neck, .062, 2.0), ((0, .53, 0), neck * .98, .060, 2.0)]
    add('torso', 'std', 'top', *loft(rings(1, 1), 18, warp=folds(.011, 9, 1)))
    add('torso', 'heavy', 'top', *loft(rings(1.16, 1.16, .074), 18, warp=folds(.010, 9, 2)))
    # collar
    add('torso', 'collar', 'top', *loft([((0, .455, -.012), .096, .078, 2), ((0, .480, -.006), .086, .080, 2), ((0, .515, .0), .080, .078, 2), ((0, .512, .0), .070, .068, 2), ((0, .47, 0), .070, .066, 2)], 14, caps=False))
    for v, w, d in (('vest', 1, 1), ('vest_heavy', 1.15, 1.16)):
        # plate carrier: curved plates, cummerbund, shoulder straps
        add('torso', v, 'gear', *box((.262 * w, .315, .044), (0, .235, .128 * d), .018, (-.05, 0, 0), 2, bend=.30 * w, taper=.80))
        add('torso', v, 'gear', *box((.276 * w, .335, .044), (0, .240, -.130 * d), .018, (.05, 0, 0), 2, bend=-.32 * w, taper=.84))
        add('torso', v, 'gear', *loft([((0, .075, 0), .160 * w, .117 * d, 2.7), ((0, .082, 0), .174 * w, .128 * d, 2.7), ((0, .205, 0), .190 * w, .134 * d, 2.7), ((0, .212, 0), .176 * w, .120 * d, 2.7)], 18, caps=False))
        for s in (1, -1):
            x = .098 * w * s
            add('torso', v, 'gear', *strap([(x, .36, .124 * d), (x * 1.02, .415, .098 * d), (x * 1.0, .455, .040), (x * 1.0, .462, -.020), (x * 1.02, .43, -.080), (x, .37, -.124 * d)], .058, .022))
            add('torso', v, 'metal', *box((.034, .022, .010), (x, .385, .128 * d), .004, (-.35, 0, 0)))
        # webbing rows read as real MOLLE at close range
        for y in (.305, .335, .365):
            add('torso', v, 'gear2', *box((.170 * w, .013, .008), (0, y - .015, .158 * d), .003, (-.05, 0, 0), bend=.30 * w))
        add('torso', v, 'trim', *box((.052, .030, .008), (.052 * w, .345, .1585 * d), .004, (-.05, .16, 0)))
        # magazine pouches with visible magazines
        for i in (-1, 0, 1):
            x = i * .083 * w
            zz = .166 * d - abs(i) * .012
            add('torso', v, 'gear2', *box((.072, .115, .038), (x, .150, zz), .010, (0, i * .25, 0)))
            add('torso', v, 'dark', *box((.050, .050, .022), (x, .215, zz - .002), .006, (0, i * .25, 0)))
            add('torso', v, 'gear', *box((.022, .070, .008), (x + i * .004, .178, zz + .021), .003, (0, i * .25, 0)))
        add('torso', v, 'gear2', *box((.050, .10, .070), (.186 * w, .150, .010), .010))
        add('torso', v, 'gear2', *box((.044, .085, .060), (-.186 * w, .140, .020), .010))
    # radio and antenna on the left back
    add('torso', 'radio', 'dark', *box((.050, .120, .034), (.145, .290, -.135), .008))
    add('torso', 'radio', 'dark', *tube((.158, .34, -.138), (.166, .56, -.150), .0055, .0035, 6))
    # assault pack
    add('torso', 'pack', 'gear2', *box((.250, .315, .110), (0, .250, -.205), .034, (.03, 0, 0), 2, taper=.86))
    add('torso', 'pack', 'gear2', *box((.200, .150, .050), (0, .175, -.272), .020, (.02, 0, 0), 2))
    add('torso', 'pack', 'gear2', *box((.170, .070, .040), (0, .330, -.262), .016, (.10, 0, 0), 2))
    add('torso', 'pack', 'gear', *box((.026, .33, .010), (.070, .245, -.262), .003, (.03, 0, 0)))
    add('torso', 'pack', 'gear', *box((.026, .33, .010), (-.070, .245, -.262), .003, (.03, 0, 0)))
    add('torso', 'pack', 'gear', *tube((-.10, .435, -.215), (.10, .435, -.215), .030, None, 10, .008))
    add('torso', 'smallpack', 'gear2', *box((.200, .230, .070), (0, .245, -.185), .024, (.03, 0, 0), 2, taper=.9))
    add('torso', 'smallpack', 'gear', *box((.120, .100, .030), (0, .200, -.226), .012, (.03, 0, 0)))
    # tech pack: electronics case and whip aerials
    add('torso', 'techpack', 'dark', *box((.235, .300, .115), (0, .245, -.205), .018, (0, 0, 0), 2))
    for x in (-.065, .065):
        add('torso', 'techpack', 'trim2', *box((.080, .110, .040), (x, .175, -.272), .010))
    for y in (.29, .315, .34):
        add('torso', 'techpack', 'metal', *box((.150, .008, .010), (0, y, -.264), .003))
    for x, h in ((.095, .74), (-.095, .68), (.055, .60)):
        add('torso', 'techpack', 'dark', *tube((x, .38, -.21), (x * 1.08, h, -.225), .007, .004, 6))
    # flamethrower tanks
    for s in (1, -1):
        add('torso', 'tanks', 'metal', *loft([((s * .072, .06, -.205), .020, .020, 2), ((s * .072, .075, -.205), .050, .050, 2), ((s * .072, .100, -.205), .060, .060, 2), ((s * .072, .360, -.205), .060, .060, 2), ((s * .072, .395, -.205), .046, .046, 2), ((s * .072, .410, -.205), .018, .018, 2), ((s * .072, .440, -.205), .018, .018, 2)], 14))
        for y in (.13, .33):
            add('torso', 'tanks', 'dark', *loft([((s * .072, y, -.205), .063, .063, 2), ((s * .072, y + .022, -.205), .063, .063, 2)], 14))
    add('torso', 'tanks', 'trim', *tube((-.09, .43, -.205), (.09, .43, -.205), .010, None, 8))
    add('torso', 'tanks', 'dark', *box((.200, .26, .030), (0, .23, -.148), .010))
    for s in (1, -1):
        add('torso', 'tanks', 'gear', *strap([(s * .085, .02, .108), (s * .092, .16, .122), (s * .090, .30, .126), (s * .085, .40, .098), (s * .082, .450, .036), (s * .080, .455, -.03), (s * .078, .40, -.115)], .040, .014))
    add('torso', 'tanks', 'gear', *loft([((0, .150, 0), .170, .118, 2.5), ((0, .156, 0), .178, .126, 2.5), ((0, .190, 0), .182, .128, 2.5), ((0, .196, 0), .174, .120, 2.5)], 18, caps=False))
    add('torso', 'tanks', 'metal', *box((.046, .040, .014), (0, .173, .130), .005))
    # hood rolled on the shoulders (for beanie jackets)
    add('torso', 'hoodroll', 'top', *loft([((0, .445, -.030), .118, .098, 2.1), ((0, .475, -.036), .132, .112, 2.1), ((0, .510, -.030), .118, .104, 2.1), ((0, .522, -.022), .092, .084, 2.1), ((0, .49, -.012), .078, .070, 2.1)], 16, caps=False, warp=folds(.018, 10, 4)))


# ---------------------------------------------------------------- heads (pivot at neck base, skull centre at y .17)
C = (0, .165, .012)


def skull(grow=0, seg=16):
    prof = [(-.112, .034, .036, .030), (-.102, .048, .050, .026), (-.080, .060, .066, .018), (-.050, .068, .078, .012), (-.015, .073, .088, .006), (.025, .077, .094, 0), (.060, .075, .092, -.003), (.092, .061, .076, -.005), (.113, .038, .050, -.006), (.121, .012, .016, -.006)]
    return loft([((0, C[1] + y, C[2] + z), rx + grow, rz + grow, 2.15) for y, rx, rz, z in prof], seg)


def eyes():
    for s in (1, -1):
        add('head', 'face', 'dark', *box((.036, .017, .010), (s * .031, C[1] + .013, C[2] + .0845), .006, (0, s * .32, 0)))
        add('head', 'face', 'white', *ball((s * .031, C[1] + .0115, C[2] + .0868), .0088, 8, 4, (1.2, .55, .45)))
        add('head', 'face', 'dark', *ball((s * .0305, C[1] + .0118, C[2] + .0905), .0046, 6, 4, (1, 1, .4)))
        add('head', 'face', 'skin', *box((.044, .012, .016), (s * .032, C[1] + .0285, C[2] + .0835), .005, (.2, s * .30, s * -.10)))


def heads():
    vs, fs = skull()
    add('head', 'face', 'skin', vs, fs)
    add('head', 'face', 'skin', *loft([((0, -.03, 0), .054, .056, 2), ((0, .04, .002), .052, .055, 2), ((0, .075, .010), .050, .054, 2)], 12))
    add('head', 'face', 'skin', *box((.020, .040, .030), (0, C[1] - .008, C[2] + .098), .008, (-.30, 0, 0), taper=.6))
    for s in (1, -1):
        add('head', 'face', 'skin', *ball((s * .078, C[1] + .002, C[2] - .004), .022, 8, 4, (.35, 1.1, .75)))
    eyes()
    # balaclava: the skull shell without the eye slot
    vs, fs = skull(.0065, 20)
    keep = []
    for f in fs:
        m = sum((vs[i] for i in f), Vector()) / len(f)
        if m.z > C[2] + .035 and C[1] - .012 < m.y < C[1] + .046 and abs(m.x) < .062: continue
        keep.append(f)
    add('head', 'balaclava', 'mask', vs, keep)
    add('head', 'balaclava', 'mask', *box((.026, .034, .024), (0, C[1] - .028, C[2] + .098), .010, (-.25, 0, 0), taper=.7))
    lower = [f for f in fs if max(vs[i].y for i in f) < C[1] + .002]
    add('head', 'gaiter', 'mask', vs, lower)
    add('head', 'gaiter', 'mask', *box((.030, .036, .028), (0, C[1] - .028, C[2] + .098), .012, (-.25, 0, 0), taper=.7))
    for v in ('balaclava', 'gaiter'):
        add('head', v, 'mask', *loft([((0, -.035, 0), .066, .066, 2), ((0, -.005, 0), .062, .064, 2), ((0, .03, .004), .062, .066, 2), ((0, .075, .016), .058, .068, 2)], 14, caps=False, warp=folds(.012, 16, 7)))

    # high-cut ballistic helmet with rails, shroud, pads and headset
    hc = (0, C[1] + .022, C[2] - .008)
    def cut(a):
        side = abs(math.sin(a)) ** 1.6
        front = max(0, math.cos(a))
        return .10 * front + .24 * side - .30 * max(0, -math.cos(a)) ** 1.5
    add('head', 'helmet', 'helmet', *dome(hc, .103, .122, .124, cut, 22, 6))
    add('head', 'helmet', 'dark', *box((.036, .040, .016), (0, hc[1] + .062, hc[2] + .114), .005, (-.42, 0, 0)))
    add('head', 'helmet', 'dark', *box((.020, .018, .016), (0, hc[1] + .062, hc[2] + .124), .004, (-.42, 0, 0)))
    for s in (1, -1):
        add('head', 'helmet', 'dark', *box((.012, .022, .105), (s * .101, hc[1] + .040, hc[2] - .002), .005))
        add('head', 'helmet', 'gear', *strap([(s * .090, hc[1] + .010, hc[2] + .050), (s * .083, hc[1] - .060, hc[2] + .046), (s * .052, hc[1] - .125, hc[2] + .060)], .014, .005, (0, 0, 1)))
    add('head', 'helmet', 'gear', *box((.060, .006, .060), (0, hc[1] + .121, hc[2]), .002))
    add('head', 'helmet', 'gear', *box((.060, .034, .024), (0, hc[1] + .010, hc[2] - .128), .008))
    for s in (1, -1):
        add('head', 'headset', 'dark', *loft([((0, -.046, 0), .034, .024, 2.4), ((0, -.036, 0), .042, .032, 2.4), ((0, -.012, 0), .042, .032, 2.4), ((0, 0, 0), .030, .022, 2.4)], 12)) if False else None
        x = s * .080
        vs2, fs2 = loft([((0, 0, 0), .032, .040, 2.5), ((0, .006, 0), .037, .046, 2.5), ((0, .026, 0), .037, .046, 2.5), ((0, .036, 0), .026, .034, 2.5)], 12)
        add('head', 'headset', 'dark', [Vector((x + s * v.y, C[1] - .006 + v.z, C[2] - .006 + v.x)) for v in vs2], fs2 if s < 0 else [tuple(reversed(f)) for f in fs2])
    add('head', 'headset', 'dark', *tube((-.092, C[1] - .030, C[2] + .020), (-.050, C[1] - .062, C[2] + .098), .0045, None, 6))
    add('head', 'headset', 'dark', *ball((-.044, C[1] - .063, C[2] + .102), .009, 6, 4))
    # goggles
    def gog(at_y, tilt, variant, dz=0):
        add('head', variant, 'dark', *box((.142, .054, .030), (0, at_y, C[2] + .090 + dz), .013, (tilt, 0, 0), 2, bend=.10))
        add('head', variant, 'lens', *box((.122, .036, .012), (0, at_y, C[2] + .1045 + dz), .005, (tilt, 0, 0), 1, bend=.10))
        for s in (1, -1):
            add('head', variant, 'gear', *strap([(s * .064, at_y, C[2] + .058 + dz), (s * .100, at_y + .006, C[2] + .010), (s * .098, at_y + .008, C[2] - .05)], .022, .006, (0, 1, 0)))
    gog(C[1] + .014, 0, 'goggles')
    # goggles parked on the helmet
    add('head', 'nods', 'dark', *box((.040, .030, .040), (0, hc[1] + .098, hc[2] + .118), .008, (-.5, 0, 0)))
    for s in (1, -1):
        add('head', 'nods', 'dark', *tube((s * .026, hc[1] + .098, hc[2] + .112), (s * .026, hc[1] + .152, hc[2] + .150), .019, .021, 12, .004))
        add('head', 'nods', 'lens', *tube((s * .026, hc[1] + .149, hc[2] + .148), (s * .026, hc[1] + .155, hc[2] + .1522), .016, None, 12))
    # riot helmet: deep shell, wraparound visor, red strip
    def deep(a): return -.38 * max(0, -math.cos(a)) ** .7 - .30 * abs(math.sin(a)) + .34 * max(0, math.cos(a)) ** 1.5
    add('head', 'riot', 'helmet', *dome((0, C[1] + .016, C[2] - .004), .116, .130, .132, deep, 22, 7))
    add('head', 'riot', 'lens', *loft([((0, C[1] - .078, C[2] + .004), .086, .112, 2.3), ((0, C[1] - .03, C[2] + .004), .106, .134, 2.3), ((0, C[1] + .030, C[2] + .002), .112, .139, 2.3), ((0, C[1] + .066, C[2] - .002), .110, .134, 2.3)], 12, arc=(-1.2, 1.2)))
    add('head', 'riot', 'trim', *loft([((0, C[1] + .058, C[2]), .1145, .1385, 2.3), ((0, C[1] + .068, C[2] - .002), .1155, .1395, 2.3)], 12, arc=(-1.15, 1.15)))
    for s in (1, -1):
        add('head', 'riot', 'dark', *tube((s * .108, C[1] + .036, C[2] + .012), (s * .126, C[1] + .036, C[2] + .012), .022, None, 10, .004))
    add('head', 'riot', 'dark', *loft([((0, C[1] - .118, C[2] - .006), .070, .076, 2.2), ((0, C[1] - .078, C[2]), .086, .102, 2.2), ((0, C[1] - .064, C[2]), .084, .100, 2.2)], 14, caps=False))
    # hood
    def hood(a): return .52 * max(0, math.cos(a)) ** 3 - .50 * (1 - max(0, math.cos(a)) ** 3)
    vs, fs = dome((0, C[1] + .008, C[2] - .018), .106, .138, .128, hood, 22, 7, 2.0)
    w = folds(.012, 13, 2)
    add('head', 'hood', 'top', [w(v) + Vector((0, 0, .022 * max(0, (v.y - C[1]) / .13) if v.z > C[2] else 0)) for v in vs], fs)
    add('head', 'hood', 'top', *loft([((0, -.035, -.022), .124, .100, 2.1), ((0, .010, -.024), .122, .108, 2.1), ((0, .055, -.022), .108, .108, 2.1), ((0, .098, -.018), .102, .112, 2.1)], 18, caps=False, arc=(.62, math.tau - .62), warp=folds(.012, 12, 5)))
    # hood lip frames the face
    pts = []
    for i in range(15):
        t = -2.35 + 4.70 * i / 14
        pts.append((math.sin(t) * .083, C[1] + .008 + math.cos(t) * .128, C[2] + .066 + .022 * max(0, math.cos(t))))
    add('head', 'hood', 'top', *strap(pts, .030, .016, (0, 0, 1)))
    # knitted beanie
    vs, fs = dome((0, C[1] + .026, C[2] - .008), .089, .112, .108, lambda a: .10, 24, 6, 2.05)
    add('head', 'beanie', 'trim2', [v * 1 if i % 2 else v + Vector((v.x, 0, v.z - C[2])).normalized() * .003 for i, v in enumerate(vs)], fs)
    vs, fs = loft([((0, C[1] + .022, C[2] - .008), .090, .108, 2.05), ((0, C[1] + .026, C[2] - .008), .098, .116, 2.05), ((0, C[1] + .066, C[2] - .008), .097, .115, 2.05), ((0, C[1] + .071, C[2] - .008), .088, .106, 2.05)], 32, caps=False)
    add('head', 'beanie', 'trim2', [v if i % 2 else v + Vector((v.x, 0, v.z - C[2])).normalized() * .0035 for i, v in enumerate(vs)], fs)
    # ball cap
    add('head', 'cap', 'mask', *dome((0, C[1] + .030, C[2] - .006), .087, .100, .106, lambda a: .06, 20, 5, 2.1))
    vs, fs = loft([((0, C[1] + .034, C[2] + .082), .072, .078, 2.6), ((0, C[1] + .041, C[2] + .080), .074, .082, 2.6)], 16)
    add('head', 'cap', 'mask', [Vector((v.x, v.y - 9 * (v.x ** 2) * .35 - max(0, v.z - C[2] - .09) * .18, v.z)) for v in vs], fs)
    add('head', 'cap', 'mask', *ball((0, C[1] + .131, C[2] - .006), .009, 6, 4, (1, .5, 1)))
    # boonie hat
    add('head', 'boonie', 'helmet', *dome((0, C[1] + .040, C[2] - .006), .090, .094, .108, lambda a: .02, 20, 5, 2.5))
    vs, fs = loft([((0, C[1] + .040, C[2] - .006), .088, .106, 2.1), ((0, C[1] + .034, C[2] - .006), .150, .170, 2.05), ((0, C[1] + .040, C[2] - .006), .152, .172, 2.05), ((0, C[1] + .048, C[2] - .006), .088, .106, 2.1)], 22, caps=False)
    add('head', 'boonie', 'helmet', [v + Vector((0, .010 * math.sin(math.atan2(v.x, v.z) * 2 + 1.2) + .012 * abs(math.sin(math.atan2(v.x, v.z))) if math.hypot(v.x, v.z - C[2]) > .12 else 0, 0)) for v in vs], fs)
    add('head', 'boonie', 'gear', *loft([((0, C[1] + .046, C[2] - .006), .0925, .1105, 2.4), ((0, C[1] + .064, C[2] - .006), .0915, .1095, 2.4)], 20, caps=False))
    # hazmat hood and respirator
    add('head', 'hazmat', 'top', *dome((0, C[1] + .004, C[2] - .008), .104, .132, .120, lambda a: -.55, 20, 7, 2.1))
    add('head', 'hazmat', 'top', *loft([((0, -.04, -.004), .112, .098, 2.1), ((0, .01, -.002), .100, .094, 2.1), ((0, .06, .002), .088, .098, 2.1), ((0, .10, .002), .086, .100, 2.1)], 18, caps=False, warp=folds(.012, 13, 9)))
    add('head', 'hazmat', 'dark', *box((.150, .066, .036), (0, C[1] + .020, C[2] + .104), .018, (0, 0, 0), 2, bend=.11))
    for s in (1, -1):
        add('head', 'hazmat', 'lens', *tube((s * .034, C[1] + .020, C[2] + .112), (s * .037, C[1] + .020, C[2] + .127), .027, .025, 14, .003))
        add('head', 'hazmat', 'metal', *tube((s * .040, C[1] - .048, C[2] + .100), (s * .074, C[1] - .060, C[2] + .134), .026, .029, 14, .004))
        add('head', 'hazmat', 'trim', *tube((s * .066, C[1] - .057, C[2] + .126), (s * .071, C[1] - .059, C[2] + .131), .0305, None, 14))
    add('head', 'hazmat', 'dark', *box((.074, .080, .056), (0, C[1] - .044, C[2] + .098), .022, (.15, 0, 0), 2, taper=.8))
    # bald head stubble cap / shaved scalp shade
    add('head', 'bald', 'skin', *dome((0, C[1] + .018, C[2] - .006), .0785, .104, .0955, lambda a: .15, 18, 5, 2.1))
    # full steel face plate for heavies
    add('head', 'faceplate', 'hard', *loft([((0, C[1] - .096, C[2] + .012), .050, .080, 2.4), ((0, C[1] - .05, C[2] + .008), .084, .112, 2.4), ((0, C[1] + .0, C[2] + .006), .092, .120, 2.4)], 10, arc=(-1.15, 1.15)))


def arms():
    # pivot at the shoulder, limb hangs along -y; -z is the back of the arm, +z the front
    for v, w in (('std', 1), ('heavy', 1.2)):
        add('upper', v, 'top', *loft([((0, -.285, 0), .044 * w, .046 * w, 2.1), ((0, -.23, 0), .049 * w, .052 * w, 2.1), ((0, -.15, 0), .052 * w, .055 * w, 2.1), ((0, -.07, 0), .057 * w, .061 * w, 2.1), ((0, -.01, 0), .060 * w, .064 * w, 2.1), ((0, .035, 0), .048 * w, .053 * w, 2.1), ((0, .055, 0), .020 * w, .024 * w, 2.1)], 12, warp=folds(.012, 14, 2)))
        add('fore', v, 'top', *loft([((0, -.215, 0), .035 * w, .037 * w, 2.1), ((0, -.20, 0), .040 * w, .042 * w, 2.1), ((0, -.13, 0), .045 * w, .047 * w, 2.1), ((0, -.05, 0), .049 * w, .050 * w, 2.1), ((0, .0, 0), .047 * w, .049 * w, 2.1), ((0, .035, 0), .034 * w, .036 * w, 2.1)], 12, warp=folds(.012, 16, 6)))
    # bare arms with rolled sleeve
    add('upper', 'bare', 'top', *loft([((0, -.165, 0), .066, .070, 2.1), ((0, -.10, 0), .069, .073, 2.1), ((0, -.01, 0), .073, .076, 2.1), ((0, .04, 0), .056, .061, 2.1), ((0, .062, 0), .022, .026, 2.1)], 12, warp=folds(.010, 14, 2)))
    add('upper', 'bare', 'skin', *loft([((0, -.29, 0), .045, .047, 2), ((0, -.23, .004), .053, .058, 2), ((0, -.16, .006), .058, .064, 2)], 12))
    add('fore', 'bare', 'skin', *loft([((0, -.22, 0), .034, .034, 2), ((0, -.14, 0), .045, .046, 2), ((0, -.06, .002), .053, .054, 2), ((0, .0, 0), .048, .050, 2), ((0, .035, 0), .034, .036, 2)], 12))
    # soft shoulder pad / armour cap, elbow pad, shoulder patch
    add('upper', 'pad', 'hard', *loft([((.004, -.135, 0), .061, .062, 2.4), ((.006, -.09, 0), .068, .070, 2.4), ((.006, -.02, 0), .071, .074, 2.4), ((.002, .035, 0), .058, .062, 2.4), ((0, .066, 0), .022, .026, 2.4)], 10, arc=(.0, math.pi)))
    add('upper', 'patch', 'trim', *box((.010, .046, .040), (.060, -.085, 0), .003))
    add('fore', 'elbow', 'hard', *loft([((0, -.055, -.002), .040, .046, 2.4), ((0, -.02, -.004), .052, .058, 2.4), ((0, .025, -.002), .048, .054, 2.4), ((0, .05, 0), .030, .036, 2.4)], 8, arc=(math.pi - 1.35, math.pi + 1.35)))
    # gloved fist: palm, wrapped fingers, thumb. The grip centre sits at y -.275
    add('fore', 'glove', 'glove', *loft([((0, -.235, 0), .034, .036, 2.2), ((0, -.215, 0), .040, .042, 2.2), ((0, -.175, 0), .044, .046, 2.2), ((0, -.170, 0), .038, .040, 2.2)], 12))
    add('fore', 'glove', 'glove', *box((.040, .088, .074), (-.012, -.266, 0), .016, (0, 0, 0), 2))
    for i in range(4):
        z = -.030 + i * .0205
        add('fore', 'glove', 'glove', *tube((.004, -.306, z), (.034, -.292, z), .0115, .0105, 7, .003))
        add('fore', 'glove', 'glove', *tube((.034, -.294, z), (.032, -.262, z), .0108, .0095, 7, .003))
    add('fore', 'glove', 'glove', *tube((-.004, -.240, .036), (.030, -.262, .044), .0125, .010, 7, .003))
    add('fore', 'glove', 'hard', *box((.012, .034, .066), (-.034, -.284, 0), .006))


# ---------------------------------------------------------------- weapons without a mesh in gun-kit.glb; grip at origin, +z muzzle
def guns():
    add('gun', 'pistol', 'gun', *box((.028, .036, .190), (0, .052, .070), .006))
    add('gun', 'pistol', 'gun', *box((.026, .030, .165), (0, .026, .062), .006))
    add('gun', 'pistol', 'dark', *box((.028, .105, .046), (0, -.032, -.004), .010, (.22, 0, 0)))
    add('gun', 'pistol', 'gun', *tube((0, .052, .160), (0, .052, .172), .0085, None, 10))
    add('gun', 'pistol', 'dark', *box((.010, .008, .046), (0, -.002, .040), .003))
    add('gun', 'pistol', 'dark', *box((.010, .034, .008), (0, .012, .064), .003))
    # belt-fed machine gun
    add('gun', 'lmg', 'gun', *box((.056, .080, .300), (0, .052, .080), .010))
    add('gun', 'lmg', 'gun', *box((.046, .026, .240), (0, .104, .080), .008))
    add('gun', 'lmg', 'dark', *box((.034, .100, .044), (0, -.028, -.004), .010, (.25, 0, 0)))
    add('gun', 'lmg', 'dark', *box((.042, .096, .200), (0, .036, -.170), .014, (-.05, 0, 0), taper=.8))
    add('gun', 'lmg', 'dark', *box((.054, .056, .210), (0, .052, .330), .012))
    add('gun', 'lmg', 'gun', *tube((0, .062, .42), (0, .062, .700), .0125, None, 10))
    add('gun', 'lmg', 'gun', *tube((0, .062, .690), (0, .062, .745), .019, None, 10, .004))
    add('gun', 'lmg', 'gear', *box((.070, .110, .120), (.020, -.045, .110), .014))
    for s in (1, -1):
        add('gun', 'lmg', 'gun', *tube((s * .010, .040, .500), (s * .030, .020, .300), .0065, None, 6))
    # grenade launcher: rotary drum
    add('gun', 'launcher', 'gun', *tube((0, .060, .080), (0, .060, .235), .062, None, 14, .008))
    for i in range(6):
        a = i / 6 * math.tau
        add('gun', 'launcher', 'dark', *tube((math.cos(a) * .038, .060 + math.sin(a) * .038, .230), (math.cos(a) * .038, .060 + math.sin(a) * .038, .240), .015, None, 10))
    add('gun', 'launcher', 'gun', *tube((0, .088, .235), (0, .088, .520), .029, None, 14, .003))
    add('gun', 'launcher', 'dark', *box((.034, .100, .044), (0, -.022, -.004), .010, (.25, 0, 0)))
    add('gun', 'launcher', 'gun', *box((.040, .056, .120), (0, .046, .030), .010))
    add('gun', 'launcher', 'dark', *box((.040, .090, .190), (0, .030, -.140), .014, taper=.8))
    add('gun', 'launcher', 'dark', *box((.036, .090, .036), (0, .010, .330), .010))
    # flame projector
    add('gun', 'flamer', 'gun', *tube((0, .050, -.12), (0, .050, .300), .034, None, 12, .006))
    add('gun', 'flamer', 'metal', *tube((0, .050, .290), (0, .050, .560), .018, None, 12))
    for z in (.32, .36, .40, .44, .48):
        add('gun', 'flamer', 'metal', *tube((0, .050, z), (0, .050, z + .014), .029, None, 12, .003))
    add('gun', 'flamer', 'gun', *tube((0, .050, .545), (0, .050, .605), .024, .032, 12))
    add('gun', 'flamer', 'trim', *tube((0, .012, .500), (0, .024, .610), .008, None, 8))
    add('gun', 'flamer', 'dark', *box((.034, .100, .044), (0, -.022, -.004), .010, (.25, 0, 0)))
    add('gun', 'flamer', 'trim2', *box((.036, .080, .040), (0, .002, .230), .010))
    # sledgehammer, blade, baton
    add('gun', 'maul', 'wood', *tube((0, -.02, -.22), (0, -.02, .560), .016, .018, 10, .004))
    add('gun', 'maul', 'metal', *box((.105, .200, .100), (0, -.02, .585), .016, (0, 0, 0), 2))
    add('gun', 'maul', 'dark', *tube((0, -.02, -.20), (0, -.02, -.02), .020, None, 10, .003))
    add('gun', 'blade', 'dark', *box((.028, .034, .125), (0, .0, .0), .010))
    add('gun', 'blade', 'dark', *box((.034, .056, .014), (0, .002, .068), .005))
    vs, fs = loft([((0, .072, .004), .0035, .019, 2), ((0, .30, .004), .0035, .021, 2), ((0, .37, -.002), .003, .015, 2), ((0, .42, -.012), .0012, .002, 2)], 6)
    add('gun', 'blade', 'metal', [Vector((v.x, v.z, v.y)) for v in vs], [tuple(reversed(f)) for f in fs])
    add('gun', 'baton', 'dark', *tube((0, 0, -.08), (0, 0, .09), .017, None, 10, .004))
    add('gun', 'baton', 'gun', *tube((0, 0, .09), (0, 0, .440), .011, None, 10, .002))
    add('gun', 'baton', 'trim', *tube((0, 0, .36), (0, 0, .425), .015, None, 10, .003))
    # riot shield, held off the left forearm
    vs, fs = box((.42, .84, .016), (0, 0, 0), .007, bend=.42)
    add('gun', 'shield', 'hard', vs, fs)
    add('gun', 'shield', 'lens', *box((.25, .125, .022), (0, .235, -.001), .008, bend=.42))
    add('gun', 'shield', 'dark', *box((.29, .165, .019), (0, .235, -.0005), .010, bend=.42))
    for y in (-.26, -.10, .06):
        add('gun', 'shield', 'dark', *box((.36, .012, .022), (0, y, 0), .004, bend=.42))


# ---------------------------------------------------------------- ordnance
def props():
    g = [((0, -.046, 0), .012, .012, 2), ((0, -.040, 0), .026, .026, 2), ((0, -.018, 0), .035, .035, 2), ((0, .008, 0), .035, .035, 2), ((0, .030, 0), .025, .025, 2), ((0, .037, 0), .014, .014, 2)]
    add('prop', 'frag', 'shell', *loft(g, 14))
    add('prop', 'frag', 'metal', *tube((0, .036, 0), (0, .058, 0), .013, None, 10, .003))
    add('prop', 'frag', 'metal', *strap([(0, .060, .0), (0, .062, .018), (0, .040, .034), (0, .004, .041)], .013, .004))
    add('prop', 'can', 'shell', *tube((0, -.065, 0), (0, .052, 0), .030, None, 14, .005))
    add('prop', 'can', 'trim', *tube((0, .012, 0), (0, .032, 0), .0308, None, 14))
    add('prop', 'can', 'metal', *tube((0, .050, 0), (0, .074, 0), .012, None, 10, .003))
    add('prop', 'can', 'metal', *strap([(0, .074, .0), (0, .076, .016), (0, .052, .034), (0, .0, .036)], .012, .004))
    # low-drag bomb, nose down
    add('prop', 'bomb', 'shell', *loft([((0, -.78, 0), .006, .006, 2), ((0, -.72, 0), .050, .050, 2), ((0, -.58, 0), .105, .105, 2), ((0, -.38, 0), .142, .142, 2), ((0, -.12, 0), .150, .150, 2), ((0, .14, 0), .138, .138, 2), ((0, .42, 0), .094, .094, 2), ((0, .66, 0), .055, .055, 2), ((0, .74, 0), .050, .050, 2)], 16))
    add('prop', 'bomb', 'trim', *loft([((0, -.505, 0), .1255, .1255, 2), ((0, -.455, 0), .1345, .1345, 2)], 16, caps=False))
    for i in range(4):
        a = i * math.pi / 2 + math.pi / 4
        bm = box((.17, .24, .010), (0, 0, 0), .003, taper=.95)
        m = Matrix.Rotation(a, 4, 'Y') @ Matrix.Translation((.115, .56, 0)) @ Matrix.Rotation(-.18, 4, 'Z')
        add('prop', 'bomb', 'shell', [m @ v for v in bm[0]], bm[1])
    # quadcopter body, arms and gimbal
    add('prop', 'drone', 'shell', *loft([((0, -.050, .0), .070, .105, 2.6), ((0, -.036, 0), .110, .165, 2.8), ((0, .0, 0), .125, .190, 2.8), ((0, .034, -.004), .108, .160, 2.6), ((0, .060, -.008), .060, .100, 2.4)], 16))
    add('prop', 'drone', 'dark', *box((.110, .030, .150), (0, .062, -.010), .010))
    for sx in (1, -1):
        for sz in (1, -1):
            add('prop', 'drone', 'shell', *tube((sx * .075, .008, sz * .095), (sx * .28, .018, sz * .28), .024, .015, 8))
            add('prop', 'drone', 'dark', *tube((sx * .28, -.012, sz * .28), (sx * .28, .060, sz * .28), .032, .028, 12, .005))
            add('prop', 'drone', 'trim', *tube((sx * .28, -.018, sz * .28), (sx * .28, -.010, sz * .28), .020, None, 10))
        add('prop', 'drone', 'dark', *strap([(sx * .070, -.04, .06), (sx * .115, -.120, .075), (sx * .115, -.128, -.09), (sx * .070, -.04, -.07)], .012, .010))
    add('prop', 'drone', 'dark', *ball((0, -.072, -.135), .046, 12, 7))


# ---------------------------------------------------------------- output
def world(bone, v):
    p = BONES[bone]
    return Vector((v.x + p[0], v.y + p[1], v.z + p[2]))


def build(out=None, collection='SoldierKit', ao=True):
    old = bpy.data.collections.get(collection)
    if old:
        for o in list(old.objects):
            me = o.data
            bpy.data.objects.remove(o)
            if me.users == 0: bpy.data.meshes.remove(me)
        bpy.data.collections.remove(old)
    PARTS.clear()
    random.seed(7)
    for f in (legs, pelvis, torso, heads, arms, guns, props): f()
    col = bpy.data.collections.new(collection)
    bpy.context.scene.collection.children.link(col)
    # occluder for baked creases: one clean standing body
    ov, of = [], []
    for (bone, var, slot), (vs, fs) in PARTS.items():
        if (bone, var) in {('pelvis', 'std'), ('torso', 'std'), ('torso', 'vest'), ('head', 'face')}:
            o = len(ov); ov += [world(bone, v) for v in vs]; of += [tuple(i + o for i in f) for f in fs]
    body = BVHTree.FromPolygons(ov, of)
    dirs = []
    for i in range(28):
        y = 1 - 2 * (i + .5) / 28; r = math.sqrt(1 - y * y); a = i * 2.39996
        dirs.append(Vector((r * math.cos(a), y, r * math.sin(a))))
    objs, stats = [], {}
    variants = {}
    for (bone, var, slot), (vs, fs) in PARTS.items():
        o = variants.setdefault((bone, var), ([], [])); k = len(o[0]); o[0].extend(vs); o[1].extend(tuple(i + k for i in f) for f in fs)
    for (bone, var, slot), (vs, fs) in PARTS.items():
        name = f'{bone}__{var}__{slot}'
        me = bpy.data.meshes.new(name)
        me.from_pydata([(v.x, -v.z, v.y) for v in vs], [], fs)
        bm = bmesh.new(); bm.from_mesh(me)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0004)
        bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=.0003)
        shell = (bone, var) in {('head', 'balaclava'), ('head', 'gaiter')} or slot == 'lens' and var == 'riot'
        if not shell and var not in ('pad', 'elbow', 'riot', 'faceplate', 'collar'):
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bmesh.ops.triangulate(bm, faces=bm.faces)
        uv = bm.loops.layers.uv.new('UVMap')
        for f in bm.faces:  # box projection at a fixed texel density: one tile = 0.32 m
            n = f.normal
            ax = max(range(3), key=lambda i: abs(n[i]))
            for l in f.loops:
                c = l.vert.co
                l[uv].uv = ((c.y if ax == 0 else c.x) / .32, (c.y if ax == 2 else c.z) / .32)
        bm.to_mesh(me); bm.free()
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        me.set_sharp_from_angle(angle=math.radians(48))
        if ao:
            own = BVHTree.FromPolygons(*variants[(bone, var)])
            c = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
            me.update()
            for i, v in enumerate(me.vertices):
                p = Vector((v.co.x, v.co.z, -v.co.y)); n = Vector((v.normal.x, v.normal.z, -v.normal.y))
                hit = tot = 0
                for d in dirs:
                    k = d.dot(n)
                    if k <= .1: continue
                    tot += k
                    if own.ray_cast(p + n * .003, d, .16)[0]: hit += k
                    elif bone in ('pelvis', 'torso', 'head') and body.ray_cast(world(bone, p) + n * .004, d, .16)[0]: hit += k
                s = 1 - .72 * (hit / tot if tot else 0)
                c.data[i].color = (s, s, s, 1)
            me.color_attributes.active_color = c
        ob = bpy.data.objects.new(name, me)
        ob['bone'], ob['variant'], ob['slot'] = bone, var, slot
        col.objects.link(ob); objs.append(ob)
        stats[name] = len(me.polygons)
    if out:
        for o in bpy.context.view_layer.objects: o.select_set(False)
        for o in objs: o.select_set(True)
        bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_yup=True, export_materials='NONE', export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_animations=False, export_skins=False, export_morph=False, export_extras=False, export_cameras=False, export_lights=False)
    return stats


if __name__ == '__main__' or os.environ.get('OUT'):
    if os.environ.get('OUT'):
        if bpy.app.background:
            bpy.ops.wm.read_factory_settings(use_empty=True)
        s = build(os.environ['OUT'])
        print('SOLDIER_KIT', len(s), 'meshes', sum(s.values()), 'triangles')
