#!/usr/bin/env python3
"""Place my pictures on a 2D map by how alike they look.

Reads assets/data/work.json, computes a small feature vector per thumbnail
(coarse colour layout, tone histogram, edge energy), reduces to 2D with PCA,
relaxes overlaps, and writes assets/data/tastemap.json. Run from the repo root:

    python3 tools/tastemap.py
"""
import json
import numpy as np
from PIL import Image, ImageFilter

CELLS = 9  # long side of the coarse raster each picture is drawn with

work = json.load(open('assets/data/work.json'))
items = [dict(x, kind=k) for k in ('art', 'photography') for x in work[k]]

def features(im):
    rgb = np.asarray(im.convert('RGB').resize((6, 6), Image.LANCZOS), float) / 255
    # opponent colour axes: lightness, red-green, blue-yellow
    L = rgb.mean(2); rg = rgb[..., 0] - rgb[..., 1]; by = rgb[..., 2] - (rgb[..., 0] + rgb[..., 1]) / 2
    g = np.asarray(im.convert('L').resize((64, 64), Image.LANCZOS), float) / 255
    hist = np.histogram(g, bins=8, range=(0, 1))[0] / g.size
    e = np.asarray(im.convert('L').resize((64, 64)).filter(ImageFilter.FIND_EDGES), float) / 255
    sat = (rgb.max(2) - rgb.min(2))
    return np.concatenate([L.ravel() * 0.8, rg.ravel() * 1.6, by.ravel() * 1.6, hist * 2.0,
                           [e.mean() * 6, e.std() * 4, sat.mean() * 4, g.mean() * 3, g.std() * 3]])

X, out = [], []
for it in items:
    im = Image.open('assets/' + it['thumb'])
    X.append(features(im))
    w, h = im.size
    cw, ch = (CELLS, max(3, round(CELLS * h / w))) if w >= h else (max(3, round(CELLS * w / h)), CELLS)
    g = np.asarray(im.convert('L').resize((cw, ch), Image.LANCZOS), float) / 255
    lo, hi = np.percentile(g, 4), np.percentile(g, 96)
    g = np.clip((g - lo) / max(1e-3, hi - lo), 0, 1)
    out.append({'thumb': it['thumb'], 'src': it['src'], 'caption': it['caption'], 'kind': it['kind'],
                'w': w, 'h': h, 'cw': cw, 'ch': ch,
                'cells': ''.join('0123456789abcdef'[int(round((1 - v) * 15))] for v in g.ravel())})

X = np.array(X); X = (X - X.mean(0))
U, S, Vt = np.linalg.svd(X, full_matrices=False)
P = U[:, :2] * S[:2]
P = P / np.abs(P).max(0)            # each axis to [-1, 1]
P[:, 0] *= 1.0; P[:, 1] *= 0.62     # the figure is wider than tall

# push apart anything that sits on top of something else
rng = np.random.default_rng(7)
for _ in range(400):
    moved = False
    for i in range(len(P)):
        for j in range(i + 1, len(P)):
            d = P[i] - P[j]; d[1] /= 0.62
            r = np.hypot(*d)
            if r < 0.25:
                if r < 1e-6: d = rng.normal(size=2); r = np.hypot(*d)
                push = (0.25 - r) / 2 * d / r; push[1] *= 0.62
                P[i] += push; P[j] -= push; moved = True
    if not moved: break
P -= (P.max(0) + P.min(0)) / 2
P /= np.abs(P).max(0)

# nearest neighbours in feature space: the hairlines between like and like
D = np.linalg.norm(X[:, None] - X[None], axis=2); np.fill_diagonal(D, 1e9)
links = set()
for i in range(len(X)):
    j = int(D[i].argmin()); links.add((min(i, j), max(i, j)))

for o, p in zip(out, P): o['x'], o['y'] = round(float(p[0]), 4), round(float(p[1]), 4)
json.dump({'n': len(out), 'var': [round(float(v), 3) for v in (S[:2] ** 2 / (S ** 2).sum())],
           'items': out, 'links': sorted(links)},
          open('assets/data/tastemap.json', 'w'), separators=(',', ':'), ensure_ascii=False)
print(len(out), 'pictures;', len(links), 'links; variance explained', S[:2] ** 2 / (S ** 2).sum())
