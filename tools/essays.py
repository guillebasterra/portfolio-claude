"""Pull the newsletter preview from Substack.

Substack is the source of truth. Every post in the feed gets its title,
subtitle, link, date, a short excerpt, a read time and its cover picture
(saved to assets/essays/<slug>.jpg, about 1200px wide). Run this again after
publishing; it picks up new posts and leaves pictures it already has.

usage (from the repo root): python3 tools/essays.py
writes assets/data/essays.json and assets/essays/*.jpg
"""
import html
import io
import json
import os
import re
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime

from PIL import Image, ImageOps

FEED = 'https://guillermobasterra.substack.com/feed'
CONTENT = '{http://purl.org/rss/1.0/modules/content/}encoded'
AGENT = {'User-Agent': 'Mozilla/5.0 (compatible; feed-reader)'}
EXCERPT = 280                                   # characters, cut at a sentence
WIDTH = 1200                                    # picture width on disk
WPM = 230                                       # reading speed
SKIP = ('subscribe', 'thanks for reading')      # Substack's own boilerplate paragraphs
OUT_JSON = 'assets/data/essays.json'
OUT_DIR = 'assets/essays'


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=30).read()


def paragraphs(body):
    """The post's paragraphs as plain text, boilerplate dropped."""
    out = []
    for p in re.findall(r'<p[^>]*>(.*?)</p>', body, re.S):
        text = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', p))).strip()
        if text and not any(s in text.lower() for s in SKIP):
            out.append(text)
    return out


def excerpt(paras):
    """The opening, up to EXCERPT characters, ending on a full sentence."""
    text = ''
    for p in paras:
        text = (text + ' ' + p).strip()
        if len(text) >= EXCERPT:
            break
    if len(text) <= EXCERPT:
        return text
    cut = text[:EXCERPT]
    ends = [m.end() for m in re.finditer(r'[.!?][”"’\')]*(?=\s)', cut + ' ')]
    ends = [e for e in ends if e >= EXCERPT * 0.45]
    if ends:
        return cut[:ends[-1]].strip()
    return cut[:cut.rfind(' ')].rstrip(',;:') + '…'


def cover_url(item, body):
    """The first picture in the post at full size; failing that, the feed's own cover."""
    m = re.search(r'<a[^>]+class="[^"]*image-link[^"]*"[^>]+href="([^"]+)"', body) or re.search(r'<img[^>]+src="([^"]+)"', body)
    if m:
        url = html.unescape(m.group(1))
        inner = re.search(r'(https%3A%2F%2F[^\s"]+)$', url)       # substackcdn wraps the original
        return urllib.parse.unquote(inner.group(1)) if inner else url
    enc = item.find('enclosure')
    return enc.get('url') if enc is not None and (enc.get('type') or '').startswith('image') else None


def save_cover(url, slug):
    """Download, shrink to WIDTH and save as jpg. Returns (path, w, h), or None."""
    path = f'{OUT_DIR}/{slug}.jpg'
    if not os.path.exists(path):
        im = ImageOps.exif_transpose(Image.open(io.BytesIO(get(url)))).convert('RGB')
        if im.width > WIDTH:
            im = im.resize((WIDTH, round(im.height * WIDTH / im.width)), Image.LANCZOS)
        im.save(path, quality=82, optimize=True, progressive=True)
    with Image.open(path) as im:
        return path, im.width, im.height


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    root = ET.fromstring(get(FEED))
    essays = []
    for item in root.iter('item'):
        when = parsedate_to_datetime(item.findtext('pubDate'))
        link = item.findtext('link').strip()
        slug = re.sub(r'[^a-z0-9-]', '', link.rstrip('/').rsplit('/', 1)[-1].lower()) or f'post-{when:%Y%m%d}'
        body = item.findtext(CONTENT) or ''
        paras = paragraphs(body)
        words = sum(len(p.split()) for p in paras)
        post = dict(
            slug=slug,
            title=item.findtext('title').strip(),
            subtitle=(item.findtext('description') or '').strip(),
            link=link,
            iso=when.strftime('%Y-%m-%d'),
            date=when.strftime('%B %Y'),
            excerpt=excerpt(paras),
            minutes=max(1, round(words / WPM)) if words else None,
            image=None,
        )
        url = cover_url(item, body)
        if url:
            try:
                path, w, h = save_cover(url, slug)
                post['image'] = dict(src=path[len('assets/'):], w=w, h=h)
            except Exception as e:                      # a missing picture never blocks the list
                print(f'  no picture for {slug}: {e}')
        essays.append(post)
        print(f'{post["iso"]}  {post["title"]}  ({post["minutes"]} min, {"picture" if post["image"] else "no picture"})')
    essays.sort(key=lambda p: p['iso'], reverse=True)
    with open(OUT_JSON, 'w') as f:
        json.dump(essays, f, ensure_ascii=False, indent=1)
    print(f'wrote {OUT_JSON}: {len(essays)} posts')


if __name__ == '__main__':
    main()
