# guillermo basterra — personal site

A static page. No build step.

    python3 -m http.server 4173
    open http://localhost:4173

- `index.html`: the page and all its copy.
- `css/base.css`: tokens (paper, ink, one red), type. `css/page.css`: layout. One css file per module.
- `js/land.js`, `js/hero.js`: the hills and grass (WebGL, three.js) at the top and bottom of the page. Colours follow the sun's real height over New York.
- `js/hand.js`: the paint-pen lettering for the title and section headings. No font: each letter is pen strokes in a table at the top of the file. Only the letters those words need exist; add a glyph there before using a new letter in an `<h2 data-hand>`.
- `js/head.js`: the halftone head, from `assets/data/bricks.json`.
- `js/figures.js`: the three live figures beside the projects.
- `js/sheets.js`: the desk of drawings, the contact sheet, the viewer.
- `js/essays.js`: the newsletter preview. Refresh with `python3 tools/essays.py` after publishing.
- `js/sound.js`, `js/machine.js`, `js/beat.js`: the sound section, the drum machine and the page-wide clock it drives. Pictures: drop into `assets/sound/`, run `python3 tools/sound.py`.
- `assets/data/work.json`: the pictures. `select: true` gets more room on the desk.
- `test/`: one harness page per module.

## Adding pictures

1. Drop the file into `assets/art/` (drawings, paintings) or `assets/photography/`. Any filename; jpg, png or webp.
2. Run `python3 tools/catalog.py` from the repo root.
3. Commit and push.

The script turns pictures upright, shrinks anything over 2000px, makes the small sizes in `assets/thumbs/` and `assets/mid/`, rewrites `assets/data/work.json` and redraws the taste map. New pictures go after the existing ones, so sheets already on the desk keep their places.

- To remove a picture, delete the file and run the script again.
- Captions are optional. Edit `"caption"` in `assets/data/work.json` by hand; the script never overwrites it.
- `"select": true` gives a drawing more room on the desk.
- To reorder, move lines within `work.json`; the script keeps your order.
