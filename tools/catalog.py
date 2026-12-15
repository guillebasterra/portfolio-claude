#!/usr/bin/env python3
"""Catalogue the pictures the site shows.

Drop a jpg, png or webp into assets/art/ or assets/photography/, then run this
from the repo root:

    python3 tools/catalog.py

It turns each picture upright (EXIF), shrinks anything over 2000px on its long
side, makes the two smaller sizes the page loads first (assets/thumbs, assets/mid),
clears out sizes whose picture is gone, and rewrites assets/data/work.json.
Captions and `select` in work.json are yours: edit them by hand, they survive.
New pictures go after the ones already listed, in filename order.
"""
import json
import os
import subprocess
import sys
from PIL import Image, ImageOps

ROOT = 'assets'
DATA = os.path.join(ROOT, 'data', 'work.json')
KINDS = ('art', 'photography')
EXTS = {'.jpg', '.jpeg', '.png', '.webp'}
MAX_SIDE, MID_SIDE, THUMB_SHORT = 2000, 720, 180
FIELDS = ('src', 'thumb', 'mid', 'w', 'h', 'caption', 'n', 'select')


def small_name(name):
    """Name of the jpg made from a picture: same name for jpgs, name + .jpg otherwise."""
    return name if os.path.splitext(name)[1].lower() == '.jpg' else name + '.jpg'


def save(im, path):
    ext = os.path.splitext(path)[1].lower()
    if ext in ('.jpg', '.jpeg'):
        im.convert('RGB').save(path, 'JPEG', quality=86, optimize=True, progressive=True)
    elif ext == '.webp':
        im.save(path, 'WEBP', quality=86)
    else:
        im.save(path, optimize=True)


def tidy_original(path):
    """Bake in the EXIF rotation and cap the size. Returns (w, h)."""
    with Image.open(path) as im:
        turned = im.getexif().get(0x0112, 1) not in (1, None)
        big = max(im.size) > MAX_SIDE
        if not (turned or big):
            return im.size
        im = ImageOps.exif_transpose(im)
        if max(im.size) > MAX_SIDE:
            im.thumbnail((MAX_SIDE, MAX_SIDE), Image.LANCZOS)
        im.load()
    save(im, path)
    print(f'  rewrote {path}: now {im.size[0]}x{im.size[1]}')
    return im.size


def stale(out, src):
    return not os.path.exists(out) or os.path.getmtime(out) < os.path.getmtime(src) - 1


def make_small(src, out, size, short=False):
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with Image.open(src) as im:
        im = ImageOps.exif_transpose(im).convert('RGB')
        w, h = im.size
        k = size / (min(w, h) if short else max(w, h))
        if k < 1:
            im = im.resize((max(1, round(w * k)), max(1, round(h * k))), Image.LANCZOS)
        im.save(out, 'JPEG', quality=82, optimize=True, progressive=True)


def main():
    if not os.path.isdir(ROOT):
        sys.exit('run this from the repo root: python3 tools/catalog.py')
    old = json.load(open(DATA)) if os.path.exists(DATA) else {}
    work, made, dropped = {}, 0, 0
    for kind in KINDS:
        folder = os.path.join(ROOT, kind)
        os.makedirs(folder, exist_ok=True)
        names = sorted((f for f in os.listdir(folder)
                        if not f.startswith('.') and os.path.splitext(f)[1].lower() in EXTS), key=str.lower)
        known = {os.path.basename(x['src']): x for x in old.get(kind, [])}
        order = [n for n in (os.path.basename(x['src']) for x in old.get(kind, [])) if n in names]
        fresh = [n for n in names if n not in known]
        gone = [n for n in known if n not in names]
        items = []
        for name in order + fresh:
            src = os.path.join(folder, name)
            try:
                w, h = tidy_original(src)
            except Exception as e:  # not a picture PIL can read
                print(f'  skipped {src}: {e}')
                continue
            small = small_name(name)
            thumb, mid = os.path.join(ROOT, 'thumbs', kind, small), os.path.join(ROOT, 'mid', kind, small)
            if stale(thumb, src):
                make_small(src, thumb, THUMB_SHORT, short=True); made += 1
            if stale(mid, src):
                make_small(src, mid, MID_SIDE); made += 1
            it = dict(known.get(name, {}))
            it.update(src=f'{kind}/{name}', thumb=f'thumbs/{kind}/{small}', mid=f'mid/{kind}/{small}', w=w, h=h)
            it.setdefault('caption', '')
            it.setdefault('select', False)
            items.append(it)
        keep = {os.path.basename(x['thumb']) for x in items}
        for tier in ('thumbs', 'mid'):
            d = os.path.join(ROOT, tier, kind)
            for f in (os.listdir(d) if os.path.isdir(d) else []):
                if not f.startswith('.') and f not in keep:
                    os.remove(os.path.join(d, f)); dropped += 1
        work[kind] = items
        print(f'{kind}: {len(items)} pictures' + (f', new: {", ".join(fresh)}' if fresh else '')
              + (f', gone: {", ".join(gone)}' if gone else ''))

    # one picture per line, so captions are easy to edit by hand
    def line(it):
        keys = [k for k in FIELDS if k in it] + [k for k in it if k not in FIELDS]
        return '  {' + ', '.join(f'{json.dumps(k)}: {json.dumps(it[k], ensure_ascii=False)}' for k in keys) + '}'
    body = ',\n'.join(f' {json.dumps(k)}: [\n' + ',\n'.join(line(it) for it in work[k]) + '\n ]' for k in KINDS)
    with open(DATA, 'w') as f:
        f.write('{\n' + body + '\n}\n')
    print(f'wrote {DATA}; {made} small sizes made, {dropped} removed')

    # the taste map in the work section is drawn from the same pictures
    here = os.path.dirname(os.path.abspath(__file__))
    try:
        subprocess.run([sys.executable, os.path.join(here, 'tastemap.py')], check=True)
    except Exception as e:
        print(f'warning: tools/tastemap.py did not run ({e}); the taste map is out of date')


if __name__ == '__main__':
    main()
