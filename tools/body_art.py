"""Draws the see-through body used by the app and the website.

    python tools/body_art.py        ->  web/img/body.webp

Everything is maths, no outside artwork: thin glowing shells are added up along
the line of sight, the way an X-ray adds up edges. Units are centimetres.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter, zoom

SCALE = float(sys.argv[1]) if len(sys.argv) > 1 else 11.0  # pixels per cm
X0, X1, Y0, Y1 = -38, 38, 56, 174
W, H = int((X1 - X0) * SCALE), int((Y1 - Y0) * SCALE)
rng = np.random.default_rng(4)
LOW = 2.2  # solids are worked out this much coarser, then smoothed up
xs = np.linspace(X0, X1, int(W / LOW), dtype=np.float32)[None, :]
ys = np.linspace(Y1, Y0, int(H / LOW), dtype=np.float32)[:, None]


def smin(a, b, k):
    m = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b + (a - b) * m - k * m * (1 - m)


def ellipsoid(c, r, tilt=0.0):
    ca, sa = np.cos(tilt), np.sin(tilt)
    def f(x, y, z):
        x, y, z = x - c[0], y - c[1], z - c[2]
        x, y = ca * x + sa * y, -sa * x + ca * y
        k = np.sqrt((x / r[0]) ** 2 + (y / r[1]) ** 2 + (z / r[2]) ** 2)
        g = np.sqrt((x / r[0] ** 2) ** 2 + (y / r[1] ** 2) ** 2 + (z / r[2] ** 2) ** 2) + 1e-4
        return k * (k - 1) / g
    return f


def cone(p, q, ra, rb, flat=1.0):
    p, q = np.array(p, float), np.array(q, float)
    d = q - p
    def f(x, y, z):
        t = np.clip(((x - p[0]) * d[0] + (y - p[1]) * d[1] + (z - p[2]) * d[2]) / (d @ d), 0, 1)
        return np.sqrt((x - p[0] - t * d[0]) ** 2 + (y - p[1] - t * d[1]) ** 2 + ((z - p[2] - t * d[2]) / flat) ** 2) - (ra + (rb - ra) * t)
    return f


_y = [76, 79, 83, 90, 96, 102, 108, 114, 120, 126, 131, 135, 138.5, 141.5, 144, 147]
half_width = PchipInterpolator(_y, [3.5, 9.5, 15.6, 16.6, 15.6, 13.9, 13.3, 13.9, 15.2, 16.5, 17.0, 16.7, 14.6, 10.2, 6.2, 4.2])
half_depth = PchipInterpolator(_y, [3.0, 6.4, 9.2, 9.6, 9.2, 8.8, 8.7, 9.2, 10.0, 10.4, 10.2, 9.6, 8.4, 7.0, 5.4, 4.2])


def torso(x, y, z):
    yy = np.clip(y, 76, 147)
    a, b = half_width(yy).astype(np.float32), half_depth(yy).astype(np.float32)
    d = (np.sqrt((x / a) ** 2 + (z / b) ** 2) - 1) * np.minimum(a, b)
    return np.maximum(d, np.maximum(76 - y, y - 147))


def body(x, y, z):
    m = np.abs(x)
    d = torso(x, y, z)
    d = smin(d, cone((0, 140, -.5), (0, 153, .5), 5.6, 5.1)(x, y, z), 3)
    head = smin(ellipsoid((0, 160.5, 0), (7.3, 9.4, 9))(x, y, z), ellipsoid((0, 153.2, 2), (5.2, 5.7, 6))(x, y, z), 3.4)
    head = smin(head, ellipsoid((7.4, 157.6, -.5), (.9, 2.6, 1.6), -.12)(m, y, z), .8)
    d = smin(d, head, 1.8)
    d = smin(d, ellipsoid((16.6, 136.2, 0), (5.4, 6, 5.6))(m, y, z), 3.5)
    arm = smin(cone((18.6, 135, 0), (22.6, 111, -.5), 4.6, 3.6)(m, y, z), cone((22.7, 111, -.5), (27, 87, 2), 3.75, 2.3)(m, y, z), 2.2)
    arm = smin(arm, cone((27.2, 85.5, 2), (28.6, 78, 3), 2.9, 3.3, .5)(m, y, z), 1.2)
    for i, (dx, dy, r) in enumerate([(-3.0, -9.2, .8), (-1.3, -10.6, .82), (.5, -10.2, .8), (2.1, -8.6, .72)]):
        arm = smin(arm, cone((28.6 + dx * .55, 77.6, 3), (28.6 + dx, 77.6 + dy * .92, 3.6), 1.0, r)(m, y, z), .5)
    arm = smin(arm, cone((25.7, 83.5, 3), (24.0, 76.4, 4.6), 1.3, .8)(m, y, z), .7)
    d = smin(d, arm, 1.6)
    leg = cone((8.6, 86, 0), (9.6, 48, 0), 9.0, 6.0)(m, y, z)
    return smin(d, leg, 1.4)


def shell(f, width, z0=-13, z1=13, step=.45):
    """Adds a thin glowing skin along z; edges seen side-on come out bright."""
    total = np.zeros((ys.shape[0], xs.shape[1]), np.float32)
    front = np.full_like(total, np.nan)
    for z in np.arange(z1, z0, -step, dtype=np.float32):
        d = f(xs, ys, z)
        total += np.exp(-(d / width) ** 2) * step
        new = np.isnan(front) & (d < 0)
        front[new] = z
    return total, front


def up(a, order=1):
    return zoom(a, (H / a.shape[0], W / a.shape[1]), order=order)[:H, :W]


canvas = np.zeros((H, W), np.float32)


def tube(points, r0, r1, gain, hollow=.75):
    """A see-through tube: bright walls, faint middle."""
    global canvas
    pts = np.asarray(points, float)
    n = len(pts) - 1
    r = np.linspace(r0, r1, n + 1)
    pad = max(r0, r1) + .5
    ax, ay = max(int((pts[:, 0].min() - pad - X0) * SCALE), 0), max(int((Y1 - pts[:, 1].max() - pad) * SCALE), 0)
    bx, by = min(int((pts[:, 0].max() + pad - X0) * SCALE) + 1, W), min(int((Y1 - pts[:, 1].min() + pad) * SCALE) + 1, H)
    if bx <= ax or by <= ay:
        return
    gx, gy = (np.arange(ax, bx) + .5) / SCALE + X0, Y1 - (np.arange(ay, by) + .5) / SCALE
    u = np.full((by - ay, bx - ax), 9, np.float32)
    for i in range(n):
        p, d = pts[i], pts[i + 1] - pts[i]
        t = np.clip(((gx[None] - p[0]) * d[0] + (gy[:, None] - p[1]) * d[1]) / (d @ d + 1e-9), 0, 1)
        u = np.minimum(u, np.hypot(gx[None] - p[0] - t * d[0], gy[:, None] - p[1] - t * d[1]) / (r[i] + (r[i + 1] - r[i]) * t))
    soft = 1 / (max(r0, r1) * SCALE)
    inside = np.clip((1 - u) / soft + .5, 0, 1)
    canvas[ay:by, ax:bx] += gain * inside * ((1 - hollow) + hollow * np.clip(u, 0, 1) ** 4)


def curve(points, n=40):
    p = np.asarray(points, float)
    t = np.linspace(0, 1, len(p))
    return np.stack([PchipInterpolator(t, p[:, i])(np.linspace(0, 1, n)) for i in range(2)], 1)


def branch(p, angle, length, r, depth, gain, inside, spread=.55):
    """Vessels and airways: each one forks until it is too thin or leaves the organ."""
    if depth == 0 or r < .05:
        return
    pts = [np.array(p, float)]
    for _ in range(6):
        angle += rng.normal(0, .07)
        q = pts[-1] + length / 6 * np.array([np.cos(angle), np.sin(angle)])
        if not inside(q):
            break
        pts.append(q)
    if len(pts) < 2:
        return
    tube(pts, r, r * .78, gain, .35)
    for s in (-1, 1):
        branch(pts[-1], angle + s * spread * rng.uniform(.6, 1.25), length * rng.uniform(.68, .88), r * .72, depth - 1, gain * .92, inside, spread)


def main(out):
    global canvas
    # Skin
    skin, front = shell(body, .38)
    skin = up(skin)
    f = np.nan_to_num(front, nan=-13)
    f = gaussian_filter(f, 1.6)
    contour = np.exp(-((((f * 1.0) % 1.5) / 1.5 - .5) / .13) ** 2)
    mask = gaussian_filter(up((~np.isnan(front)).astype(np.float32)), SCALE * .05)
    contour = up(contour) * mask

    for s in (-1, 1):  # bones of the arm and leg, collar bone, shoulder blade, hip
        tube(curve([(s * 17.6, 136.5), (s * 19.8, 124), (s * 22.4, 111.5)]), 1.15, 1.0, .5)
        tube([(s * 17.3, 137), (s * 17.6, 136)], 2.1, 1.9, .3)
        tube([(s * 22.0, 111.3), (s * 23.6, 111)], 1.4, 1.3, .3)
        tube(curve([(s * 22.0, 110), (s * 23.8, 98), (s * 26.2, 87.5)]), .75, .6, .42)
        tube(curve([(s * 23.7, 110), (s * 25.8, 98), (s * 27.4, 87.5)]), .6, .75, .42)
        for i, (dx, dy) in enumerate([(-3.0, -9.2), (-1.3, -10.6), (.5, -10.2), (2.1, -8.6)]):
            a, b = np.array([s * (28 + dx * .3), 84.5]), np.array([s * (28.6 + dx * .55), 77.6])
            c = np.array([s * (28.6 + dx), 77.6 + dy * .85])
            tube([a, b], .34, .3, .36)
            for j, k in ((.06, .4), (.46, .7), (.76, .98)):
                tube([b + (c - b) * j, b + (c - b) * k], .3, .24, .36)
        tube([(s * 26.3, 84), (s * 25.3, 80.5)], .34, .3, .34); tube([(s * 25.1, 80), (s * 24.2, 77)], .3, .24, .34)
        tube(curve([(s * 1.6, 139.6), (s * 7, 141.2), (s * 12, 140.4), (s * 16.2, 140.2)]), .75, .6, .5)
        tube(curve([(s * 15.5, 139), (s * 9.2, 137), (s * 8, 131), (s * 10.6, 122.5), (s * 13.6, 131), (s * 15.8, 137)]), .35, .35, .22)
        tube(curve([(s * 9.8, 88), (s * 11.6, 82), (s * 10, 70), (s * 9.4, 56)]), 1.45, 1.35, .5)
        tube([(s * 8.7, 88.6), (s * 9.2, 88)], 2.2, 2.2, .34)
        tube(curve([(s * 2.6, 95), (s * 7, 101.5), (s * 12.6, 102), (s * 14, 97), (s * 11, 91), (s * 6.8, 86.5), (s * 3, 86.4), (s * 1.2, 87)]), .9, .8, .42)
        tube(curve([(s * 6.8, 86.5), (s * 6.6, 82.5), (s * 4, 80.5), (s * 1.6, 85)]), .7, .6, .34)
        for i in range(11):  # ribs
            top = 137.6 - i * 2.95
            w = [6.2, 9.0, 11.0, 12.4, 13.3, 13.9, 14.1, 13.9, 13.4, 12.6, 11.2][i]
            back = [(s * 1.6, top), (s * w * .62, top + 1.0), (s * w, top - 2.6 - i * .12)]
            tube(curve(back, 26), .48, .46, .30)
            if i < 10:
                end = [(1.6, 1), (1.7, 1), (1.8, 1), (1.9, 1), (2.0, 1), (2.2, 1), (3.2, 1), (4.6, 1), (6.2, 1), (7.8, 1)][i][0]
                fy = max(top - 7.2 - i * .55, 137.6 - 10 * 2.95 - (i - 6) * 1.2 - 2) if i < 7 else top - 7.4 - (i - 6) * .4
                tube(curve([(s * w, top - 2.6 - i * .12), (s * w * .86, top - 6.4 - i * .4), (s * (w * .4 + end * .6), fy - .6), (s * end, fy + (1.2 if i < 6 else 2.6))], 30), .46, .5, .46)
    tube(curve([(0, 138.4), (0, 133), (0, 122), (0, 117.5)]), 1.7, .8, .3)
    for i in range(24):  # spine
        y = 152 - i * 2.55 if i < 7 else 134.4 - (i - 7) * 2.42
        r = .95 + i * .036
        tube([(-r * .8, y), (r * .8, y)], .92, .92, .24, .85)
        tube([(-r - 1.0, y + .1), (-r, y)], .28, .4, .2); tube([(r, y), (r + 1.0, y + .1)], .4, .28, .2)
    tube(curve([(0, 93), (0, 89), (0, 85.6)]), 3.0, .8, .26)

    # Skull, brain
    head = lambda q: (q[0] / 6.0) ** 2 + ((q[1] - 162.4) / 6.0) ** 2 < 1
    solids = [
        (lambda x, y, z: smin(ellipsoid((0, 161.6, 0), (6.5, 7.6, 8))(x, y, z), ellipsoid((0, 153.6, 3), (4.4, 4.6, 4.5))(x, y, z), 2), .3, .34),
        (lambda x, y, z: ellipsoid((2.9, 163, 0), (2.95, 5.2, 6.6))(np.abs(x), y, z) + .38 * np.sin(1.9 * x + 1.4 * np.sin(1.3 * y)) * np.sin(1.7 * y + 1.2 * np.sin(1.5 * x + z)), .34, .30),
        (lambda x, y, z: ellipsoid((0, 156.9, -3), (3.8, 1.9, 2.6))(x, y, z), .25, .25),
        (lambda x, y, z: ellipsoid((2.6, 158.2, 6), (1.5, 1.35, 1.5))(np.abs(x), y, z), .22, .24),
        # lungs, heart, liver, stomach, kidneys, bladder
        (lambda x, y, z: np.maximum(smin(ellipsoid((-7.4, 124, 0), (5.6, 13.4, 7), .06)(x, y, z), ellipsoid((-6.0, 133, 0), (3.6, 6.4, 5))(x, y, z), 3), -(y - 113.8 - .035 * (x + 7.4) ** 2)), .3, .40),
        (lambda x, y, z: np.maximum(np.maximum(smin(ellipsoid((7.6, 124, 0), (5.3, 13.4, 7), -.06)(x, y, z), ellipsoid((6.0, 133, 0), (3.6, 6.4, 5))(x, y, z), 3), -(y - 113 - .035 * (x - 7.6) ** 2)), -ellipsoid((3.6, 119.5, 3), (4.6, 6, 9), .5)(x, y, z)), .3, .40),
        (lambda x, y, z: smin(ellipsoid((2.4, 121.4, 3), (4.0, 5.6, 4), .62)(x, y, z), ellipsoid((.4, 125.4, 2), (3.4, 3.2, 3.2))(x, y, z), 1.6), .3, .62),
        (lambda x, y, z: smin(ellipsoid((-6.4, 108.8, 1), (6.4, 5.4, 6), .22)(x, y, z), ellipsoid((1.0, 110.6, 2), (5.6, 2.6, 4), .16)(x, y, z), 2.4), .3, .46),
        (lambda x, y, z: smin(smin(ellipsoid((6.0, 108.8, 2), (3.4, 4.6, 3.6), .25)(x, y, z), cone((4.8, 105.6, 2), (.8, 102.6, 3), 2.3, 1.1)(x, y, z), 1.8), cone((3.4, 114, 0), (4.8, 111, 1), .8, 1.2)(x, y, z), 1.2), .28, .52),
        (lambda x, y, z: np.maximum(ellipsoid((6.3, 101.8, -4), (2.0, 3.7, 1.8), -.14)(np.abs(x), y, z), -ellipsoid((4.0, 101.8, -4), (1.3, 1.6, 3))(np.abs(x), y, z)), .25, .34),
        (lambda x, y, z: ellipsoid((0, 86.6, 3), (3.0, 2.5, 2.6))(x, y, z), .25, .36),
    ]
    organs = np.zeros((H, W), np.float32)
    for f3, w, g in solids:
        s, _ = shell(f3, w, -9, 11, .4)
        organs += g * up(s)

    # Airways and vessels
    tube(curve([(0, 150), (0, 141), (0, 130.4)]), .85, .8, .45)
    for i in range(12):
        tube([(-.8, 149 - i * 1.5), (.8, 149 - i * 1.5)], .16, .16, .3)
    right = lambda q: ((q[0] + 7.4) / 5.2) ** 2 + ((q[1] - 124.4) / 12) ** 2 < 1 and q[1] > 115
    left = lambda q: ((q[0] - 8.0) / 4.8) ** 2 + ((q[1] - 124.4) / 12) ** 2 < 1 and q[1] > 115 and (q[0] - 3.6) ** 2 / 20 + (q[1] - 119.5) ** 2 / 34 > 1
    tube([(0, 130.6), (-3.2, 127.6)], .62, .5, .5); tube([(0, 130.6), (3.8, 127.8)], .62, .5, .5)
    for a, l in ((2.4, 3.8), (3.5, 3.8), (4.3, 4.6)):
        branch((-3.2, 127.6), a, l, .34, 6, .42, right)
    for a, l in ((.75, 3.8), (-.3, 3.8), (-1.15, 4.4)):
        branch((3.9, 127.8), a, l, .34, 6, .42, left)
    liver = lambda q: ((q[0] + 5) / 7.4) ** 2 + ((q[1] - 109.2) / 4.9) ** 2 < 1
    for a in (2.4, 3.1, 3.9, .4):
        branch((-1.6, 107.4), a, 3.2, .3, 5, .36, liver)
    tube(curve([(.8, 127), (.6, 131.4), (-1.0, 132.2), (1.8, 131.6), (1.9, 126), (.8, 113), (.4, 98)]), .75, .55, .34)
    for s in (-1, 1):
        tube(curve([(s * .8, 131), (s * 2.5, 137), (s * 2.9, 146), (s * 3.3, 154)]), .34, .26, .34)
        tube(curve([(s * 1.4, 134), (s * 9, 138.4), (s * 16, 134), (s * 20.4, 121), (s * 22.8, 109), (s * 25.4, 94), (s * 27.2, 84)]), .34, .16, .34)
        tube(curve([(s * .4, 98.4), (s * 4, 93), (s * 7.2, 85), (s * 7.6, 70), (s * 8, 56)]), .46, .3, .34)
        tube(curve([(s * .8, 104), (s * 4.4, 102.4)]), .26, .2, .34)
        for a in (.6, 1.35, 2.1):
            branch((s * 1.6, 158.8), np.pi / 2 - s * (1.57 - a), 2.8, .2, 5, .26, head)
        for y0, a in ((126, -1.9), (116, -1.7), (104, -1.5), (95, -1.4)):
            x0 = np.interp(y0, [84, 94, 109, 121, 134], [27.2, 25.4, 22.8, 20.4, 16])
            branch((s * x0, y0), a if s > 0 else np.pi - a, 3.4, .14, 4, .24, lambda q: 16 < abs(q[0]) < 30, .4)
        for y0 in (82, 74, 67):
            branch((s * 7.6, y0), -1.2 if s > 0 else np.pi + 1.2, 4, .18, 4, .24, lambda q: 2 < abs(q[0]) < 15, .4)
    # Bowel
    tube(curve([(-8.6, 90.6), (-9.0, 96), (-8.8, 101.6), (-5, 101.0), (0, 99.2), (5, 101.2), (8.9, 102.4), (9.1, 96), (8.2, 91), (4.4, 89.2), (1, 90.6), (0, 87)], 80), 1.3, 1.0, .30, .8)
    y = np.linspace(98.2, 90.4, 5)
    loop = [(-6.4 if i % 2 == j else 6.2, yy - j * .5) for i, yy in enumerate(y) for j in (0, 1)]
    wig = curve([(x, yy) for x, yy in loop], 160)
    wig[:, 1] += .45 * np.sin(np.linspace(0, 46, 160))
    tube(wig, .8, .75, .30, .8)

    deep = 1.55 * canvas + .60 * np.clip(organs - .10, 0, None) ** 1.25
    grain = gaussian_filter(rng.normal(0, 1, (H, W)).astype(np.float32), .8)
    light = .25 * np.clip(skin - 1.42, 0, None) + .040 * contour + .018 * mask + .50 * deep * (mask > .5)
    light = light * (1 + .10 * grain)
    glow = gaussian_filter(light, SCALE * .8)
    light = 1 - np.exp(-1.25 * (light + .35 * glow))
    yy = np.linspace(0, 1, H)[:, None]
    light *= np.clip((1 - yy) / .24, 0, 1) ** 1.3  # fades out at the thighs
    a = np.clip(light, 0, 1)
    tone = np.clip(a * 1.15, 0, 1)[..., None]
    rgb = np.array([150, 168, 186]) * (1 - tone) + np.array([250, 252, 255]) * tone
    img = np.dstack([rgb, a[..., None] * 255]).round().astype(np.uint8)
    out.parent.mkdir(exist_ok=True)
    Image.fromarray(img, "RGBA").save(out, quality=82, method=6, alpha_quality=88)
    print(out, img.shape[1::-1], out.stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main(Path(__file__).parent.parent / "web" / "img" / "body.webp")
