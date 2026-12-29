"""Builds web/img/body.dat, the 3D body, from BodyParts3D.

    blender -b --factory-startup -P tools/anatomy.py -- <folder with the .obj files and index.json> [layers to build again]

Source: BodyParts3D, (c) The Database Center for Life Science, CC Attribution 4.0 International.
https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html (partof_BP3D_4.0_obj_99.zip)

Bones and organs are only joined, thinned and stored more compactly. None is moved or reshaped. Three things are ours:
- the head has closed eyelids, plain ears and softer features, like a teaching mannequin (tools/head.py);
- the shorts are clothing;
- the muscle of the heart's two lower chambers. The source has only the space inside them, so the muscle is that space
  grown outwards until it meets the heart's own surface vessels.
The set has no surface for the lungs and no spleen. The lungs are shown by their airways and blood vessels only.
"""

import gzip
import json
import re
import struct
import sys
import time
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
import head as mannequin

ARGS = sys.argv[sys.argv.index("--") + 1:]
SRC, AGAIN = Path(ARGS[0]), ARGS[1:]
OUT = Path(__file__).resolve().parent.parent / "web" / "img" / "body.dat"
KEEP = SRC / "made"
INDEX = json.loads((SRC / "index.json").read_text())
CUT = 588.0  # where the head meets the body
ARM = r"humerus|radius$|ulna$|metacarpal|finger|thumb|capitate|hamate|lunate|pisiform|scaphoid|trapezi|triquetral"

# layer: (which names, which not, most triangles to keep)
LAYERS = {
    "nose_in": (r"nasal concha|^Vomer$|nasal cartilage|alar cartilage", None, 6000),
    "brain": (r"gyrus|lobule|occipital lobe|insula|^Cerebellum|^Pons|Medulla obl|^Midbrain|lobe of cerebr|precuneus|cuneus", None, 20000),
    "gland": (r"^Pancreas$|Gallbladder|submandibular", None, 3000),
    "mouth": (r"^Tongue$|Gingiva|tooth|Uvular", None, 3500),
    "airway": (r"^Trachea$|bronch", r"arter|vein|esoph", 13000),
    "lung": (r"segmental (artery|vein)|pulmonary (artery|vein)|lingular (artery|vein)|(part|branch|trunk) of .*segmental", r"hepat|liver|renal|bronchial|cereb|valve", 11000),
    "liver": (r"^Hepatovenous segment|^Caudate lobe of liver$", None, 11000),
    "heart": (r"wall of (left|right) (atrium|ventricle)|ascending aorta|arch of aorta|pulmonary trunk|superior vena|coronary", r"cavity", 11000),
    "stomach": (r"^Stomach$|^Esophagus$|^Duodenum$", None, 4000),
    "bowel": (r"colon|ileum|jejunum|Rectum|Appendix|Ileocecal|cecum", r"arter|vein|taenia|meso", 15000),
    "kidney": (r"^(Left|Right) (kidney|ureter)$|Urinary bladder", None, 4000),
    "bone": (r"bone|\brib$|costal cart|vertebra|sacrum|sternum|manubrium|xiphoid|femur|fibula|tibia|humerus|radius$|ulna$|scapula|clavicle|patella|"
             r"calcaneus|talus|capitate|hamate|lunate|pisiform|scaphoid|trapezi|triquetral|cuneiform|cuboid|mandible|maxilla|ethmoid|atlas|^axis|metacarpal|metatarsal|phalanx|navicular|coccyx",
             r"arter|vein|ligament|muscle|nerve|canal|concha|tract", 44000),
}


def read(name):
    v, f = [], []
    for line in (SRC / "obj" / f"{name}.obj").open(encoding="utf8", errors="replace"):
        if line.startswith("v "):
            v.append([float(x) for x in line.split()[1:4]])
        elif line.startswith("f "):
            f.append([int(x.split("/")[0]) - 1 for x in line.split()[1:4]])
    return np.array(v), np.array(f)


def names(want, but=None):
    return [x for x in INDEX if re.search(want, x[2], re.I) and not (but and re.search(but, x[2], re.I))]


def arrays(me):
    me.calc_loop_triangles()
    f = np.empty(len(me.loop_triangles) * 3, int); me.loop_triangles.foreach_get("vertices", f)
    return mannequin.points(me), f.reshape(-1, 3)


def joined(parts):
    vs, fs, n = [], [], 0
    for v, f in parts:
        vs.append(v); fs.append(f + n); n += len(v)
    return np.concatenate(vs), np.concatenate(fs)


def mesh(v, f, weld=0.0):
    me = bpy.data.meshes.new("m"); me.from_pydata(v.tolist(), [], f.tolist())
    if weld:
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=weld); bm.to_mesh(me); bm.free()
    return me


def changed(me, kind, **settings):
    ob = bpy.data.objects.new("o", me); bpy.context.collection.objects.link(ob)
    mod = ob.modifiers.new("x", kind)
    for k, x in settings.items():
        setattr(mod, k, x)
    out = arrays(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh())
    bpy.data.objects.remove(ob)
    return out


def thin(v, f, most, weld=0.0):
    me = mesh(v, f, weld)
    return changed(me, "DECIMATE", ratio=min(1, most / len(me.polygons)), use_collapse_triangulate=True)


def melted(parts, grain):
    """Several closed shapes as one outer surface."""
    v, f = changed(mesh(*joined(parts)), "REMESH", mode="VOXEL", voxel_size=grain, adaptivity=0)
    return largest(v, f)


def links(f):
    e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1)
    return np.unique(e, axis=0)


def pieces(e, n):
    """The same number for all points that hang together."""
    tag = np.arange(n)
    while True:
        low = np.minimum(tag[e[:, 0]], tag[e[:, 1]]); old = tag.copy()
        np.minimum.at(tag, e[:, 0], low); np.minimum.at(tag, e[:, 1], low); tag = tag[tag]
        if (tag == old).all():
            return tag


def largest(v, f, by="points"):
    """The biggest connected piece."""
    tag = pieces(links(f), len(v))
    kinds, count = np.unique(tag, return_counts=True)
    if by == "size":  # the widest one: the outside of the skin, not its inside
        count = [np.ptp(v[tag == k], axis=0).sum() if c > 500 else 0 for k, c in zip(kinds, count)]
    return only(v, f, (tag == kinds[np.argmax(count)])[f].all(1))


def only(v, f, keep):
    use, f = np.unique(f[keep], return_inverse=True)
    return v[use], f.reshape(-1, 3)


def cut(v, f, at, above):
    bm = bmesh.new(); bm.from_mesh(mesh(v, f, 0.02))
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, at), plane_no=(0, 0, 1), clear_inner=above, clear_outer=not above)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    me = bpy.data.meshes.new("c"); bm.to_mesh(me); bm.free()
    return arrays(me)


def rim(v, f, at):
    """The points of the open edge near a height, in order around it."""
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
    key = np.sort(e, 1); _, back, count = np.unique(key, axis=0, return_inverse=True, return_counts=True)
    e = e[count[back.ravel()] == 1]; e = e[(abs(v[e][:, :, 2] - at) < 4).all(1)]
    after = dict(e.tolist()); start = next(iter(after)); ring = [start]
    while after.get(ring[-1], start) != start:
        ring.append(after[ring[-1]])
    return ring


def sewn(top, bottom, at_top, at_bottom):
    """Close the thin gap between the head and the body."""
    v, f = joined([top, bottom])
    a, b = rim(*top, at_top)[::-1], [i + len(top[0]) for i in rim(*bottom, at_bottom)]
    print("  neck", len(a), len(b), "points")
    mid = v[a].mean(0)
    def sort(r):
        way = np.unwrap(np.arctan2(v[r][:, 1] - mid[1], v[r][:, 0] - mid[0])); turn = np.sign(way[-1] - way[0])
        k = int(np.argmin((way * turn) % (2 * np.pi))); r = r[k:] + r[:k]
        way = np.unwrap(np.arctan2(v[r][:, 1] - mid[1], v[r][:, 0] - mid[0])) * turn
        return r + r[:1], np.append(way, way[0] + 2 * np.pi), turn
    (a, wa, ta), (b, wb, tb) = sort(a), sort(b)
    assert ta == tb, "the two edges run in opposite directions"
    i = j = 0; new = []
    while i < len(a) - 1 or j < len(b) - 1:
        if j == len(b) - 1 or (i < len(a) - 1 and wa[i + 1] < wb[j + 1]):
            new.append([a[i], b[j], a[i + 1]] if ta < 0 else [a[i + 1], b[j], a[i]]); i += 1
        else:
            new.append([a[i], b[j], b[j + 1]] if ta < 0 else [b[j + 1], b[j], a[i]]); j += 1
    new = np.array(new)
    n = np.cross(v[new[:, 1]] - v[new[:, 0]], v[new[:, 2]] - v[new[:, 0]]); out = v[new].mean(1) - mid
    if (n * out)[:, :2].sum() < 0:
        new = new[:, ::-1]
    return v, np.concatenate([f, new])


def facing(v, f):
    """Smooth directions, the way three.js works them out."""
    n = np.cross(v[f[:, 2]] - v[f[:, 1]], v[f[:, 0]] - v[f[:, 1]]); out = np.zeros_like(v)
    for k in range(3):
        np.add.at(out, f[:, k], n)
    return out / np.linalg.norm(out, axis=1, keepdims=True).clip(1e-12)


def skin(centre):
    v, f = read(names("^Skin$")[0][0]); v = v - centre
    top = v[:, 2] > 540
    hv, hf = only(v, f, top[f].all(1))
    bm = bmesh.new(); bm.from_mesh(mesh(hv, hf, 0.02))
    bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary]); bmesh.ops.triangulate(bm, faces=bm.faces)
    me = bpy.data.meshes.new("h"); bm.to_mesh(me); bm.free(); hv, hf = arrays(me)
    eyes = [((s * 30, -50, 736), 13) for s in (1, -1)]
    side = BVHTree.FromPolygons(hv.tolist(), hf.tolist()).ray_cast(Vector((400, 14, 722)), Vector((-1, 0, 0)))[0].x
    ears = [side - 5, 15, 725]
    p, e, t, _ = mannequin.shape(hv, [tuple(x) for x in hf.tolist()], eyes, ears)
    p, _ = mannequin.features(p, e, eyes, ears)
    face = largest(*cut(p, t, CUT + 2, True))
    body = largest(*cut(v, f, CUT - 1.5, False), by="size")
    e = links(body[1]); calm = np.clip((abs(body[0][:, 0]) < 175) & (body[0][:, 2] > -640), 0, 1).astype(float)
    body = (mannequin.soften(body[0], e, calm, 4), body[1])
    print("  skin at full size: head", len(face[1]), "body", len(body[1]))
    fine = joined([face, body]); fine_n = facing(*fine)
    v, f = sewn(thin(*face, 19000), thin(*body, 41000), CUT + 2, CUT - 1.5)
    tree = BVHTree.FromPolygons(fine[0].tolist(), fine[1].tolist()); n = np.empty_like(v); rough = facing(v, f)
    for i, x in enumerate(v):  # the direction of the full-size surface at the same place
        at, _, face_no, _ = tree.find_nearest(Vector(x)); q = fine[1][face_no]
        w = 1 / (np.linalg.norm(fine[0][q] - np.array(at), axis=1) + 0.05); m = (fine_n[q] * w[:, None]).sum(0)
        n[i] = m if (m * rough[i]).sum() > 0 else rough[i]
    return v, f, n / np.linalg.norm(n, axis=1, keepdims=True)


def heart():
    """The source's own heart, with muscle around the two lower chambers up to its surface vessels."""
    parts = [read(x[0]) for x in names(LAYERS["heart"][0], LAYERS["heart"][1])]
    grown = []
    for title, by in (("Cavity of left ventricle", 8.2), ("Cavity of right ventricle", 3.4)):
        v, f = melted([read(names(f"^{title}$")[0][0])], 1.6)
        v = mannequin.soften(v, links(f), np.ones(len(v)), 12, False)
        n = facing(v, f)
        for _ in range(8):
            v = v + n * by / 8; n = facing(v, f)
        grown.append((v, f))
    v, f = melted(grown, 1.3)
    v = mannequin.soften(v, links(f), np.ones(len(v)), 26, False)
    return joined(parts + [thin(v, f, 9000)])


TOP, HEM = 112.0, -132.0


def shorts(p, arm):
    """Plain shorts, so the body is decently covered. This is clothing, not anatomy."""
    turn = np.linspace(0, 2 * np.pi, 72, endpoint=False); way = np.stack([np.cos(turn), np.sin(turn)], 1)
    p = p[arm < 0.5]
    def tube(heights, pick, room):
        rings = []
        for h in heights:
            q = p[(abs(p[:, 2] - h) < 8)]; q = q[pick(q, h)][:, :2]
            mid = (q.min(0) + q.max(0)) / 2
            rings.append(np.concatenate([mid, ((q - mid) @ way.T).max(0) + room]))
        rings = np.array(rings)
        for _ in range(8):
            rings[1:-1] = (rings[:-2] + 2 * rings[1:-1] + rings[2:]) / 4
        vs, fs, m = [], [], len(turn)
        for h, r in zip(heights, rings):
            for k in range(m):
                j = (k + 1) % m
                vs.append([*(np.linalg.solve(np.stack([way[k], way[j]]), [r[2 + k], r[2 + j]]) + r[:2]), h])
        for i in range(len(heights) - 1):
            for k in range(m):
                a, b, c, d = i * m + k, i * m + (k + 1) % m, (i + 1) * m + (k + 1) % m, (i + 1) * m + k
                fs += [[a, c, b], [a, d, c]]
        for i, flip in ((0, False), (len(heights) - 1, True)):
            vs.append([*np.mean(vs[i * m:(i + 1) * m], 0)[:2], heights[i]])
            fs += [[len(vs) - 1, i * m + (k + 1) % m, i * m + k][:: -1 if flip else 1] for k in range(m)]
        return np.array(vs), np.array(fs)
    thigh = lambda q: q[(abs(q[:, 0]) > 60) & (abs(q[:, 0]) < 115)][:, 1].min()  # a plain front, level with the thighs
    parts = [tube(np.linspace(TOP + 30, -42, 22), lambda q, h: q[:, 1] > (thigh(q) if h < 60 else -999), 5)]
    for s in (1, -1):
        parts.append(tube(np.linspace(0, HEM - 30, 18), lambda q, h, s=s: (q[:, 0] * s > 4) & (q[:, 1] > thigh(q)), 6))
    v, f = melted(parts, 3.0); e = links(f)
    v = mannequin.soften(v, e, np.ones(len(v)), 60, False)
    out = facing(v, f)
    v = v + out * 3.5
    v, f = cut(*cut(v, f, TOP, False), HEM, True)
    v, f = thin(v, f, 5200)
    return v, f, facing(v, f)


def near_arm(v, f):
    """1 on the arms and hands, 0 elsewhere: whichever bone is nearest decides."""
    pts, kind = [], []
    for ident, _, title, *_ in names(*LAYERS["bone"][:2]):
        p = read(ident)[0][::7]; pts.append(p); kind += [bool(re.search(ARM, title, re.I)) and not re.search("toe", title, re.I)] * len(p)
    pts = np.concatenate(pts) - CENTRE; tree = KDTree(len(pts))
    for i, p in enumerate(pts):
        tree.insert(p, i)
    tree.balance()
    near = np.array([kind[tree.find(x)[1]] for x in v], float)
    # below the armpit the arms hang free: there a loose piece is either all arm or none of it
    low = np.flatnonzero(v[:, 2] < 300); place = np.full(len(v), -1); place[low] = np.arange(len(low))
    e = place[links(f)]; e = e[(e >= 0).all(1)]; tag = pieces(e, len(low))
    for k in np.unique(tag):
        i = low[tag == k]; near[i] = float(np.median(abs(v[i][:, 0])) > 190)
    return near


def shade(v, n, around, reach, rays=40):
    """How open to the light each point is, 0 to 1."""
    tree = BVHTree.FromPolygons(around[0].tolist(), around[1].tolist())
    k = np.arange(rays) + 0.5; z = np.sqrt(1 - k / rays); a = np.pi * (1 + 5 ** 0.5) * k; r = np.sqrt(1 - z * z)
    fan = np.stack([r * np.cos(a), r * np.sin(a), z], 1)
    up = np.where(abs(n[:, 2:3]) < 0.9, [[0, 0, 1.0]], [[1.0, 0, 0]]); s = np.cross(up, n); s /= np.linalg.norm(s, axis=1, keepdims=True); t = np.cross(n, s)
    out = np.empty(len(v))
    for i in range(len(v)):
        start = Vector(v[i] + n[i] * 0.6); lost = 0.0
        for d in fan @ np.stack([s[i], t[i], n[i]]):
            hit = tree.ray_cast(start, d, reach)[3]
            if hit is not None:
                lost += 1 - (hit / reach) ** 0.7 * 0.8
        out[i] = 1 - lost / rays
    return out


def made(name, make):
    """Slow steps are kept in the source folder; name a layer on the command line to build it again."""
    KEEP.mkdir(exist_ok=True); file = KEEP / f"{name}.npz"
    if not file.exists() or name in AGAIN:
        t = time.time(); got = make(); np.savez(file, *got); print(name, len(got[1]), "triangles", round(time.time() - t), "s", flush=True)
    kept = np.load(file)
    return [kept[f"arr_{i}"] for i in range(len(kept.files))]


def organ(name):
    want, but, most = LAYERS[name]
    found = names(want, but)
    if name == "lung":  # vessels with the same kind of name exist in the belly
        found = [x for x in found if x[5][2] > CENTRE[2] + 380]
    parts = [read(x[0]) for x in found]
    if name == "heart":
        v, f = heart()
    elif name == "liver":  # its segments as one organ, without the joints between them
        v, f = melted(parts, 1.3); v = mannequin.soften(v, links(f), np.ones(len(v)), 5)
    else:
        v, f = joined(parts)
    v, f = thin(v, f, most, 0.02); v = v - CENTRE
    v, f = only(v, f, np.ones(len(f), bool)); n = facing(v, f)
    return v, f, n, shade(v, n, (v, f), {"bone": 45, "brain": 22, "lung": 12, "airway": 14}.get(name, 34), 24)


def outside():
    v, f, n = made("surface", lambda: skin(CENTRE))
    arm = near_arm(v, f); e = links(f); count = np.bincount(e.ravel(), minlength=len(v)).clip(1)
    calm = lambda w, k: [w := (w + (np.bincount(e[:, 0], w[e[:, 1]], len(v)) + np.bincount(e[:, 1], w[e[:, 0]], len(v))) / count) / 2 for _ in range(k)][-1]
    arm = calm(np.where(v[:, 2] > 600, 0, arm), 3)
    # breathing: only the front of the chest and upper belly; nothing at the neck, shoulders, waist or limbs
    step = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
    move = step(v[:, 2], 215, 370) * (1 - step(v[:, 2], 455, 545)) * (1 - step(abs(v[:, 0]), 95, 158)) * step(-v[:, 1], -20, 70)
    move = calm(move * (1 - np.clip(arm * 4, 0, 1)), 30) * (1 - np.clip(arm * 4, 0, 1))
    move = np.clip((move - 0.14) / 0.84, 0, 1)  # nothing at all beyond the edge
    return v, f, n, shade(v, n, (v, f), 150), arm, move


def main():
    global CENTRE
    bpy.ops.wm.read_factory_settings(use_empty=True)
    all_skin = made("source", lambda: read(names("^Skin$")[0][0]))[0]
    low, high = all_skin.min(0), all_skin.max(0)
    CENTRE, half = (low + high) / 2, (high - low).max() / 2
    v, f, n, light, arm, move = made("skin", outside)
    cloth = made("shorts", lambda: (lambda s: (*s, shade(s[0], s[2], s[:2], 60)))(shorts(v, arm)))
    hidden = (v[:, 2] < TOP - 8) & (v[:, 2] > HEM + 8) & (arm < 0.3)
    print("arm at the hips", int((hidden & (abs(v[:, 0]) > 200)).sum()))
    layers = {"skin": (v, f[~hidden[f].all(1)], n, light, arm, move), "shorts": cloth}
    layers |= {name: made(name, lambda: organ(name)) for name in LAYERS}
    head, blob = [], b""
    for name, (v, f, n, light, *more) in layers.items():
        # number the points in the order they are first used, so the list of triangles packs well
        order, first = np.unique(f.ravel(), return_index=True); order = order[np.argsort(first)]
        new = np.zeros(len(v), int); new[order] = np.arange(len(order))
        v, n, f, light = v[order], n[order], new[f], light[order]
        q = np.clip(np.round(v / half * 32000), -32767, 32767).astype("<i2")
        dv = np.diff(q, axis=0, prepend=np.zeros((1, 3), "<i2")).astype("<i2")
        part = b"".join(dv[:, k].tobytes() for k in range(3)) + np.diff(f.ravel(), prepend=0).astype("<i4").tobytes()
        bytes_ = [np.round(light * 255)] + [np.round(m[order].clip(0, 1) * 255) for m in more]
        info = {"name": name, "points": len(v), "triangles": len(f), "bytes": ["light", "arm", "move"][:len(bytes_)]}
        part += b"".join(x.astype("u1").tobytes() for x in bytes_)
        if name == "skin":  # how the full-size surface leans away from this thinner one
            lean = (n - facing(q.astype(float), f)).clip(-0.4, 0.4); info["lean"] = round(float(abs(lean).max()), 4)
            part += b"".join(np.round(lean[:, k] / info["lean"] * 127).astype("i1").tobytes() for k in range(3))
        head.append(info); blob += part + b"\0" * (-len(part) % 4)
        print(name, len(v), "points", len(f), "triangles", info.get("lean", ""))
    info = json.dumps({"mm": half / 32000, "layers": head}).encode()
    info += b" " * (-len(info) % 4)
    OUT.write_bytes(gzip.compress(struct.pack("<I", len(info)) + info + blob, 9, mtime=0))
    print("wrote", OUT.stat().st_size // 1024, "KB; centre", CENTRE.round(1).tolist(), "half", round(half, 1))
    (SRC / "used.json").write_text(json.dumps({n: [x[2] for x in names(*s[:2])] for n, s in LAYERS.items()}, indent=0))


main()
