"""Builds web/img/body.dat, the 3D body, from BodyParts3D.

    blender -b --factory-startup -P tools/anatomy.py -- <folder with the .obj files and index.json>

Source: BodyParts3D, (c) The Database Center for Life Science, CC Attribution 4.0 International.
https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html (partof_BP3D_4.0_obj_99.zip)
Structures are only joined, thinned and stored more compactly. None is moved, reshaped or invented.
The set has no full surface for the liver, spleen or lungs, so the viewer does not name them; the airways stand for the lungs.
"""

import gzip
import json
import re
import struct
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np

SRC = Path(sys.argv[sys.argv.index("--") + 1])
OUT = Path(__file__).resolve().parent.parent / "web" / "img" / "body.dat"
INDEX = json.loads((SRC / "index.json").read_text())

# layer: (which names, which not, most triangles to keep)
LAYERS = {
    "skin": (r"^Skin$", None, 52000),
    "nose_in": (r"nasal concha|^Vomer$|nasal cartilage|alar cartilage", None, 6000),
    "brain": (r"gyrus|lobule|occipital lobe|insula|^Cerebellum|^Pons|Medulla obl|^Midbrain|lobe of cerebr|precuneus|cuneus", None, 16000),
    "eye": (r"sclera", None, 4000),
    "iris": (r"^(Left|Right) (iris|lens)$", None, 1200),
    "gland": (r"^Pancreas$|Gallbladder|adrenal|submandibular|thymus|lacrimal gland|Prostate|spleen", None, 3000),
    "mouth": (r"^Tongue$|Gingiva|tooth|Uvular", None, 3500),
    "airway": (r"^Trachea$|bronch", r"arter|vein|esoph", 14000),
    "heart": (r"wall of (left|right) (atrium|ventricle)|ascending aorta|arch of aorta|pulmonary trunk|superior vena|coronary", r"cavity", 9000),
    "stomach": (r"^Stomach$|^Esophagus$|^Duodenum$", None, 4000),
    "bowel": (r"colon|ileum|jejunum|Rectum|Appendix|Ileocecal|cecum", r"arter|vein|taenia|meso", 12000),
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


def inner(bm):
    """The skin is modelled with a thickness. Find the faces of the hidden inside surface:
    from there, straight ahead and to the sides, almost every line of sight is blocked."""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    tree = BVHTree.FromBMesh(bm)
    bm.faces.ensure_lookup_table()
    seen = np.zeros(len(bm.faces))
    for f in bm.faces:
        n, c = f.normal, f.calc_center_median()
        side = n.orthogonal().normalized(); up = n.cross(side)
        for d in (n, n + side, n - side, n + up, n - up, n + side * 2.5, n - side * 2.5):
            if tree.ray_cast(c + n * 0.05, d.normalized(), 900)[0] is None:
                seen[f.index] += 1
    for _ in range(6):  # agree with the neighbours, so no single faces are lost
        seen = np.array([(seen[f.index] * 2 + sum(seen[g.index] for e in f.edges for g in e.link_faces if g is not f)) / (2 + sum(len(e.link_faces) - 1 for e in f.edges)) for f in bm.faces])
    return [f for f in bm.faces if seen[f.index] < 0.6]


TOP, HEM = 112.0, -132.0


def shorts(skin, centre):
    """Plain shorts, so the body is decently covered: a smooth tube round each side of the hips.
    This is clothing, not anatomy. Returns the shorts and the skin they hide."""
    p = skin - centre
    heights, turn = np.linspace(TOP, HEM, 26), np.linspace(0, 2 * np.pi, 40, endpoint=False)
    way = np.stack([np.cos(turn), np.sin(turn)], 1)
    vs, fs = [], []
    for side in (1, -1):
        rings = []
        for h in heights:
            c = p[(abs(p[:, 2] - h) < 9) & (p[:, 0] * side > (-60 if h > 0 else min(-1, -60 - h))) & (abs(p[:, 0]) < 190)]
            x, y = c[:, 0] * side, c[:, 1]
            front = y[(x > 60) & (x < 110)].min()  # front of the thigh; -y is forwards
            keep = y >= (front if h < 60 else y.min())
            q = np.stack([x[keep], y[keep]], 1)
            mid = np.array([85.0, (q[:, 1].min() + q[:, 1].max()) / 2])
            reach = ((q - mid) @ way.T).max(0)  # how far the body goes in each direction
            rings.append(np.concatenate([mid, reach + 5]))
        rings = np.array(rings)
        for _ in range(4):
            rings[1:-1] = (rings[:-2] + 2 * rings[1:-1] + rings[2:]) / 4
        n = len(vs)
        for h, ring in zip(heights, rings):
            r = ring[2:]
            # the outline that touches all those directions
            for k in range(40):
                j = (k + 1) % 40
                corner = np.linalg.solve(np.stack([way[k], way[j]]), [r[k], r[j]]) + ring[:2]
                vs.append([corner[0] * side, corner[1], h])
        for i in range(25):
            for k in range(40):
                a, b, c, d = n + i * 40 + k, n + i * 40 + (k + 1) % 40, n + (i + 1) * 40 + (k + 1) % 40, n + (i + 1) * 40 + k
                fs += [[a, c, b], [a, d, c]] if side > 0 else [[a, b, c], [a, c, d]]
    return np.array(vs) + centre, np.array(fs), (p[:, 2] < TOP - 6) & (p[:, 2] > HEM + 6) & (abs(p[:, 0]) < 196)


def layer(name, want, but, most):
    vs, fs, n, used = [], [], 0, []
    for ident, _, title, _, _, _ in INDEX:
        if re.search(want, title, re.I) and not (but and re.search(but, title, re.I)):
            v, f = read(ident)
            vs.append(v); fs.append(f + n); n += len(v); used.append(title)
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(np.concatenate(vs).tolist(), [], np.concatenate(fs).tolist())
    bm = bmesh.new(); bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.02)
    if name == "skin":
        bmesh.ops.delete(bm, geom=inner(bm), context="FACES")
    bm.to_mesh(mesh); bm.free()
    ob = bpy.data.objects.new(name, mesh); bpy.context.collection.objects.link(ob)
    before = len(mesh.polygons)
    mod = ob.modifiers.new("d", "DECIMATE"); mod.ratio = min(1, most / before); mod.use_collapse_triangulate = True
    done = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    done.calc_loop_triangles()
    v = np.empty(len(done.vertices) * 3); done.vertices.foreach_get("co", v)
    f = np.empty(len(done.loop_triangles) * 3, int); done.loop_triangles.foreach_get("vertices", f)
    print(name, len(used), "structures", before, "->", len(f) // 3)
    return v.reshape(-1, 3), f.reshape(-1, 3), used


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    made = {n: layer(n, *spec) for n, spec in LAYERS.items()}
    low, high = made["skin"][0].min(0), made["skin"][0].max(0)
    centre, half = (low + high) / 2, (high - low).max() / 2
    v, f, used = made["skin"]
    sv, sf, hidden = shorts(v, centre)
    made["skin"] = (v, f[~hidden[f].all(1)], used)
    made["shorts"] = (sv, sf, [])
    head, blob = [], b""
    for name, (v, f, used) in made.items():
        # number the points in the order they are first used, so the list of triangles packs well
        order, first = np.unique(f.ravel(), return_index=True)
        new = np.empty(len(v), int); new[order[np.argsort(first)]] = np.arange(len(order))
        v, f = v[order[np.argsort(first)]], new[f]
        q = np.clip(np.round((v - centre) / half * 32000), -32767, 32767).astype("<i2")
        dv = np.diff(q, axis=0, prepend=np.zeros((1, 3), "<i2")).astype("<i2")
        df = np.diff(f.ravel(), prepend=0).astype("<i4")
        part = b"".join(dv[:, k].tobytes() for k in range(3)) + df.tobytes()
        head.append({"name": name, "points": len(v), "triangles": len(f)})
        blob += part
    info = json.dumps({"mm": half / 32000, "layers": head}).encode()
    info += b" " * (-len(info) % 4)
    OUT.write_bytes(gzip.compress(struct.pack("<I", len(info)) + info + blob, 9, mtime=0))
    print("wrote", OUT.stat().st_size // 1024, "KB; centre", centre.round(1).tolist(), "half", round(half, 1))
    (SRC / "used.json").write_text(json.dumps({n: u for n, (_, _, u) in made.items()}, indent=0))
    # where things really are, for placing the regions
    def box(pattern):
        b = np.array([x[5] for x in INDEX if re.search(pattern, x[2], re.I)])
        return ((np.concatenate([b[:, :3], b[:, 3:]]).min(0) + np.concatenate([b[:, :3], b[:, 3:]]).max(0)) / 2 - centre).round().tolist()
    for k in ["Left sclera", "Septal nasal", "Tongue$", "Mandible", "Hyoid", "^Trachea$", "Body of sternum", "^Stomach$", "Urinary bladder", "Left temporal", "Left clavicle",
              "Left scapula", "Left humerus", "Left radius", "Left ulna", "Left capitate", "Left hip bone", "Left femur", "Left patella", "Left tibia", "Left talus", "Sacrum", "Frontal bone", "Left lunate"]:
        b = [x[5] for x in INDEX if re.search(k, x[2], re.I)]
        print(k, box(k), [round(a - c) for a, c in zip(b[0], list(centre) * 2)] if b else "")


main()
