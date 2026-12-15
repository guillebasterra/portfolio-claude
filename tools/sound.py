#!/usr/bin/env python3
"""List the pictures in assets/sound/ for the Sound section.

Drop jpg, png or webp files into assets/sound/, then run from the repo root:

    python3 tools/sound.py

Writes assets/data/sound.json. Pictures show in filename order; the first three are used.
Anything wider or taller than 1600px is resized in place (web copies only, keep originals elsewhere).
"""
import json, os, sys
from PIL import Image, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'assets', 'sound')
OUT = os.path.join(ROOT, 'assets', 'data', 'sound.json')
MAX = 1600

pictures = []
for name in sorted(os.listdir(SRC)):
    if name.startswith('.') or os.path.splitext(name)[1].lower() not in ('.jpg', '.jpeg', '.png', '.webp'):
        if not name.startswith('.'): print(f'  skipped {name}: export a jpg, png or webp')
        continue
    path = os.path.join(SRC, name)
    try:
        im = ImageOps.exif_transpose(Image.open(path))
    except Exception:
        print(f'  skipped {name}: could not read it as a picture'); continue
    if max(im.size) > MAX:
        im.thumbnail((MAX, MAX))
        im.convert('RGB').save(path, quality=86) if name.lower().endswith(('.jpg', '.jpeg')) else im.save(path)
        print(f'  resized {name} to {im.size[0]}x{im.size[1]}')
    pictures.append({'src': f'sound/{name}', 'w': im.size[0], 'h': im.size[1], 'alt': ''})

json.dump({'pictures': pictures}, open(OUT, 'w'), indent=1)
print(f'{len(pictures)} picture(s) -> assets/data/sound.json')
