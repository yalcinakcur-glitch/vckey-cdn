#!/usr/bin/env python3
import collections, json, math
from pathlib import Path
import numpy as np
from PIL import Image

TILES = Path("tiles_z5")

def rdp(pts, eps=2.4):
    if len(pts) < 3:
        return pts
    ax, ay = pts[0]; bx, by = pts[-1]
    abx, aby = bx - ax, by - ay
    ab2 = abx * abx + aby * aby
    bd, bi = -1.0, 0
    for i in range(1, len(pts) - 1):
        px, py = pts[i]
        d = math.hypot(px - ax, py - ay) if ab2 < 1e-6 else abs(abx * (ay - py) - (ax - px) * aby) / math.sqrt(ab2)
        if d > bd:
            bd, bi = d, i
    if bd > eps:
        return rdp(pts[:bi + 1], eps)[:-1] + rdp(pts[bi:], eps)
    return [pts[0], pts[-1]]

def trace_street(pin_x, pin_y):
    tx = max(0, min(31, int(pin_x // 128)))
    ty = max(0, min(31, int((4096.0 - pin_y) // 128)))
    tx0, tx1 = max(0, tx - 1), min(31, tx + 1)
    ty0, ty1 = max(0, ty - 1), min(31, ty + 1)
    canvas = Image.new("RGB", ((tx1 - tx0 + 1) * 512, (ty1 - ty0 + 1) * 512), (40, 56, 72))
    for cx in range(tx0, tx1 + 1):
        for cy in range(ty0, ty1 + 1):
            p = TILES / f"{cx}_{cy}.webp"
            if p.exists():
                canvas.paste(Image.open(p).convert("RGB"), ((cx - tx0) * 512, (cy - ty0) * 512))
    arr = np.asarray(canvas, dtype=np.int16)
    gx0, gy0 = tx0 * 512, ty0 * 512
    rc, gc, bc = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    span = np.maximum(np.maximum(rc, gc), bc) - np.minimum(np.minimum(rc, gc), bc)
    paved = (rc >= 186) & (gc >= 186) & (bc >= 178) & (span <= 35)
    hwy = (rc >= 198) & (gc >= 172) & (bc >= 98) & (bc <= 184) & ((rc - bc) >= 26) & ((gc - bc) >= 16)
    road = paved | hwy
    px = int(round((pin_x / 4096.0) * 16384.0 - gx0))
    py = int(round((1.0 - pin_y / 4096.0) * 16384.0 - gy0))
    H, W = road.shape; R = 250
    x0, y0 = max(0, px - R), max(0, py - R)
    x1, y1 = min(W, px + R), min(H, py + R)
    sub = road[y0:y1, x0:x1]
    ys, xs = np.nonzero(sub)
    if len(xs) < 20:
        return []
    lcx, lcy = px - x0, py - y0
    dists = np.hypot(xs - lcx, ys - lcy)
    mi = int(np.argmin(dists))
    if float(dists[mi]) > 80.0:
        return []
    sx, sy = int(xs[mi]), int(ys[mi])
    parent = {(sx, sy): None}
    q = collections.deque([(sx, sy, 0)])
    best_n, best_sc = (sx, sy), -1e9
    SH, SW = sub.shape
    while q:
        ux, uy, st = q.popleft()
        eu = math.hypot(ux - lcx, uy - lcy)
        if 80.0 <= eu <= 220.0:
            sc = eu + (uy - lcy) * 0.45 - st * 0.08
            if sc > best_sc:
                best_sc, best_n = sc, (ux, uy)
        if st >= 290:
            continue
        for dx, dy in [(-1,0),(1,0),(0,-1),(0,1),(-1,-1),(1,-1),(-1,1),(1,1)]:
            vx, vy = ux + dx, uy + dy
            if 0 <= vx < SW and 0 <= vy < SH and sub[vy, vx] and (vx, vy) not in parent:
                parent[(vx, vy)] = (ux, uy)
                q.append((vx, vy, st + 1))
    if best_n == (sx, sy):
        return []
    chain = []
    cur = best_n
    while cur is not None:
        chain.append((float(cur[0]), float(cur[1])))
        cur = parent[cur]
    simp = rdp(chain, eps=2.4)
    wps = [[round(((gx0 + x0 + lx) / 16384.0) * 4096.0, 2), round((1.0 - (gy0 + y0 + ly) / 16384.0) * 4096.0, 2)] for lx, ly in simp]
    if float(dists[mi]) <= 50.0:
        wps.append([round(pin_x, 2), round(pin_y, 2)])
    return wps

def main():
    m = json.loads(Path("posts_manifest.json").read_text(encoding="utf-8"))
    tasks = []
    for post in m["posts"]:
        for sl in post["slides"]:
            wps = trace_street(sl["coordX"], sl["coordY"]) if sl.get("allowRoute", True) else []
            tasks.append({
                "slideKey": sl["slideKey"],
                "coordX": sl["coordX"],
                "coordY": sl["coordY"],
                "zoom": sl.get("zoom", 16.6),
                "pitch": sl.get("pitch", 58.0),
                "bearing": sl.get("bearing", 0.0),
                "routeWaypoints": wps,
                "accentHex": post["accentHex"],
            })
    Path("map_tasks.json").write_text(json.dumps(tasks, indent=2), encoding="utf-8")
    print(f"[trace] Prepared {len(tasks)} live 3D map tasks!", flush=True)

if __name__ == "__main__":
    main()
