"""Shapes the head of the 3D figure. Used by tools/anatomy.py.

The BodyParts3D skin has no ears and only open slits for eyes. This makes a calm, stylised mannequin head from it:
closed eyelids over the real eyeballs, plain modelled ears at the real ear openings, and softened, symmetrical features.
The head, eyelids and ears are therefore a design, not a scan. Nothing inside the body is changed here.
Axes: x to the person's left, y to the back, z up, in millimetres from the middle of the body.
"""

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

NECK = 585.0  # the figure below this height is left as it was


def bell(p, at, size):
    """1 at a place, fading to 0 around it. size: how far, per axis."""
    return np.exp(-(((p - np.array(at)) / np.array(size)) ** 2).sum(1))


def points(me):
    v = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get("co", v)
    return v.reshape(-1, 3)


def soften(v, edges, weight, times, inflate=True):
    """Even out bumps where weight is above 0, without shrinking (Taubin)."""
    e = edges[(weight[edges] > 1e-3).any(1)]
    use, e = np.unique(e, return_inverse=True)
    e = e.reshape(-1, 2); n = len(use); w = weight[use][:, None]
    x = v[use]
    held = np.bincount(e.ravel(), minlength=n)[:, None].clip(1)
    for i in range(times * (2 if inflate else 1)):
        mean = np.stack([np.bincount(e[:, 0], x[e[:, 1], k], n) + np.bincount(e[:, 1], x[e[:, 0], k], n) for k in range(3)], 1) / held
        x = x + (mean - x) * w * (0.55 if i % 2 == 0 or not inflate else -0.57)
    v = v.copy(); v[use] = np.where(w > 1e-3, x, v[use])
    return v


def ear(side):
    """A plain outer ear: rim, inner fold, bowl, small front flap and lobe, as a closed shape."""
    turn, out = np.linspace(0, 2 * np.pi, 96, endpoint=False), np.linspace(0, 1, 34)
    a, r = np.meshgrid(turn, out, indexing="ij")
    up, back = np.sin(a), np.cos(a)
    wide = np.interp(np.degrees(a), [0, 50, 90, 135, 180, 225, 262, 280, 310, 335, 360], [16, 18.5, 19, 14, 11, 10, 10.5, 11, 12, 14, 16])
    tall = np.where(up > 0, 28.5, 30.0)
    u, v = r * wide * back, r * tall * up
    g = lambda x, c, w: np.exp(-(((x - c) / w) ** 2))
    lobe = g(np.degrees(a), 268, 32)
    front = g(np.degrees(a), 188, 40)
    h = 3.2 * g(r, 0.90, 0.10) * (1 - 0.85 * lobe) * (1 - 0.55 * front)                       # rim
    h -= 1.5 * g(r, 0.73, 0.09) * (1 - lobe) * (1 - front)                                    # groove inside the rim
    h += 2.9 * g(np.hypot((u + 1.0) / 11.0, (v - 0.5) / 17.5), 1.0, 0.17) * (back > -0.35) * np.clip(1.25 - 0.5 * np.maximum(up, 0), 0, 1) * (1 - 0.5 * lobe)  # inner fold
    h -= 7.5 * np.exp(-(((u + 2.5) / 8.5) ** 2 + ((v + 2.0) / 13.5) ** 2) ** 1.5)             # bowl
    h += 4.6 * np.exp(-(((u + 9.0) / 3.8) ** 2 + ((v + 4.0) / 6.0) ** 2))                     # front flap
    h += 1.6 * np.exp(-(((u - 1.0) / 7.5) ** 2 + ((v + 26.0) / 6.5) ** 2))                    # lobe
    base = 5.0 + 0.36 * (u + 11) + 0.004 * v * v * (v > 0)                                    # stands away from the head towards the back
    edge = np.sqrt(np.clip(1 - r ** 6, 0, 1))
    front_face, rear_face = base + h * (0.35 + 0.65 * edge) + 2.0 * edge, base - 2.4 * edge - 9.0 * np.clip(1 - r * 1.35, 0, 1)
    tilt = np.radians(11)
    vs = []
    for w in (front_face, rear_face):
        y = u * np.cos(tilt) + v * np.sin(tilt)
        z = v * np.cos(tilt) - u * np.sin(tilt)
        vs.append(np.stack([w, y, z], 2).reshape(-1, 3))
    n, m = len(turn), len(out)
    fs = []
    for i in range(n):
        j = (i + 1) % n
        for k in range(m - 1):
            q = [i * m + k, i * m + k + 1, j * m + k + 1, j * m + k]
            fs.append(q); fs.append([x + n * m for x in reversed(q)])
        q = [i * m + m - 1, i * m + m - 1 + n * m, j * m + m - 1 + n * m, j * m + m - 1]
        fs.append(q)
    vs = np.concatenate(vs)
    vs[:, 0] *= side
    return vs, [f if side > 0 else f[::-1] for f in fs]


def ball(at, size, n=48):
    a, b = np.meshgrid(np.linspace(0, 2 * np.pi, n, endpoint=False), np.linspace(0, np.pi, n // 2 + 1)[1:-1], indexing="ij")
    vs = np.stack([np.cos(a) * np.sin(b), np.sin(a) * np.sin(b), np.cos(b)], 2).reshape(-1, 3)
    vs = np.concatenate([vs, [[0, 0, 1], [0, 0, -1]]]) * size + at
    m = n // 2 - 1
    fs = [[i * m + k, i * m + k + 1, (i + 1) % n * m + k + 1, (i + 1) % n * m + k] for i in range(n) for k in range(m - 1)]
    fs += [[n * m, i * m, (i + 1) % n * m] for i in range(n)] + [[n * m + 1, (i + 1) % n * m + m - 1, i * m + m - 1] for i in range(n)]
    return vs, fs


def make(name, parts):
    vs, fs, n = [], [], 0
    for v, f in parts:
        vs.append(np.asarray(v)); fs += [[int(i) + n for i in q] for q in f]; n += len(v)
    me = bpy.data.meshes.new(name); me.from_pydata(np.concatenate(vs).tolist(), [], fs)
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    return ob


def shape(v, f, eyes, ears, grain=1.25):
    """v, f: the skin of the head and neck, closed. eyes: middle and radius of the left and right eyeball. ears: the left ear opening."""
    parts = [(v, f)]
    for at, radius in eyes:
        parts.append(ball(np.array(at) + [0, 0.6, 0], np.array([radius + 2.6, radius + 1.0, radius + 1.2])))
    for side in (1, -1):
        e, q = ear(side)
        parts.append((e + np.array(ears) * [side, 1, 1], q))
    ob = make("head", parts)
    mod = ob.modifiers.new("r", "REMESH"); mod.mode = "VOXEL"; mod.voxel_size = grain; mod.adaptivity = 0
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    # keep the outer surface only: the largest connected piece
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.triangulate(bm, faces=bm.faces)
    left, best = set(bm.verts), []
    while left:
        todo, piece = [left.pop()], []
        while todo:
            x = todo.pop(); piece.append(x)
            for e in x.link_edges:
                y = e.other_vert(x)
                if y in left: left.discard(y); todo.append(y)
        if len(piece) > len(best): best = piece
    keep = set(best); bmesh.ops.delete(bm, geom=[x for x in bm.verts if x not in keep], context="VERTS")
    bm.to_mesh(me); bm.free()
    p = points(me)
    edges = np.empty(len(me.edges) * 2, int); me.edges.foreach_get("vertices", edges); edges = edges.reshape(-1, 2)
    tris = np.empty(len(me.polygons) * 3, int); me.polygons.foreach_get("vertices", tris); tris = tris.reshape(-1, 3)

    fade = np.clip((p[:, 2] - NECK) / 25, 0, 1)
    # both halves the same: meet the mirrored surface half way
    for _ in range(3):
        tree = BVHTree.FromPolygons((p * [-1, 1, 1]).tolist(), tris[:, ::-1].tolist())
        near = np.array([tree.find_nearest(Vector(x))[0] for x in p])
        p += (near - p) * 0.5 * fade[:, None]
    return p, edges, tris, fade


def features(p, edges, eyes, ears):
    """Soften the hard brow, flat lips and seams; then draw the closed eyelids."""
    side = np.sign(p[:, 0]) + (p[:, 0] == 0)
    half = lambda: np.stack([abs(p[:, 0]), p[:, 1], p[:, 2]], 1)
    fade = np.clip((p[:, 2] - NECK) / 25, 0, 1)
    q = half()
    eye = np.array(eyes[0][0], float); eye[0] = abs(eye[0])
    is_ear = (q[:, 0] > ears[0] - 3) & (abs(q[:, 1] - ears[1]) < 36) & (abs(q[:, 2] - ears[2]) < 42)
    near_ear = np.clip(1.6 * bell(q, ears, [22, 34, 44]), 0, 1)
    p = soften(p, edges, fade, 6, False)                                                       # the steps left by the grid
    p = soften(p, edges, fade * np.clip((q[:, 2] - 756) / 16, 0, 1), 90, False)
    p = soften(p, edges, fade * np.clip(1.5 * bell(q, [70, 10, 748], [22, 70, 26]), 0, 1) * (1 - near_ear), 90, False)
    p = soften(p, edges, fade * np.clip(1.6 * bell(q, [ears[0] - 1, ears[1] - 13, ears[2]], [9, 7, 30]), 0, 1), 20, False)   # the ear grows out of the cheek
    p = soften(p, edges, fade * np.clip(1.5 * bell(q, [28, -62, 755], [34, 30, 11]), 0, 1), 110, False)                       # a gentler brow
    p = soften(p, edges, fade * np.clip(1.5 * bell(q, [44, -60, 706], [26, 34, 26]), 0, 1), 60, False)                        # and cheek
    # closed lids: a skin stretched over the eye opening, rounded by the eyeball beneath
    q = half(); d = q - eye
    lid = np.clip(3.2 - 2.4 * np.hypot((d[:, 0] - 0.5) / 18.5, (d[:, 2] + 0.5) / 11.5), 0, 1) * (d[:, 1] < 6) * fade
    p = soften(p, edges, lid, 420, False)
    q = half(); d = q - eye; front = (d[:, 1] < 8) * fade
    p[:, 1] -= 4.6 * np.exp(-((d[:, 0] / 14.5) ** 2 + ((d[:, 2] + 0.5) / 8.6) ** 2)) * front
    line = -2.2 - 3.0 * np.clip(1 - (d[:, 0] / 15.5) ** 2, -0.4, 1) + 0.05 * d[:, 0]            # the lashes' line, low and curved
    ends = np.clip((16.5 - abs(d[:, 0] - 0.5)) / 6, 0, 1) * front
    p[:, 1] -= 0.7 * np.exp(-(((d[:, 2] - line - 2.2) / 1.7) ** 2)) * ends                      # the upper lid rests on the lower
    p[:, 1] += 1.5 * np.exp(-(((d[:, 2] - line + 0.3) / 1.0) ** 2)) * ends
    fold = 7.4 - 0.016 * d[:, 0] ** 2
    p[:, 1] += 1.0 * np.exp(-(((d[:, 2] - fold) / 1.7) ** 2)) * np.clip((18 - abs(d[:, 0] - 1)) / 8, 0, 1) * front
    # mouth: narrower, fuller, with a quiet line between the lips
    q = half(); face = (q[:, 1] < -45) * fade
    p[:, 0] -= side * q[:, 0] * 0.16 * np.exp(-((q[:, 0] / 34) ** 4) - ((q[:, 2] - 676) / 12) ** 2) * face
    q = half(); x, z = q[:, 0], q[:, 2]
    p = soften(p, edges, face * np.clip(1.4 * bell(q, [0, -82, 676], [33, 34, 13]), 0, 1), 26, False)
    seam = 676.2 + 0.0042 * x ** 2
    p[:, 1] -= 3.0 * np.exp(-((x / 15.5) ** 4) - ((z - 671.0 - 0.002 * x ** 2) / 3.9) ** 2) * face
    p[:, 1] -= 2.3 * (np.exp(-(((x - 7) / 9.5) ** 2) - ((z - 680.6 + 0.10 * x) / 2.9) ** 2)) * face
    p[:, 1] += 1.7 * np.exp(-(((z - seam) / 1.15) ** 2)) * np.clip((22.5 - x) / 6, 0, 1) * face
    p[:, 1] += 0.9 * np.exp(-((x / 13) ** 2) - ((z - 662.5) / 3.2) ** 2) * face                 # under the lower lip
    p = soften(p, edges, fade * np.clip(1.5 * bell(q, [0, -90, 700], [60, 50, 60]), 0, 1), 2, False)
    return p, is_ear
