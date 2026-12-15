# guillermo basterra — personal site

A static page. No build step.

    python3 -m http.server 4173
    open http://localhost:4173

- `index.html`: the page and all its copy.
- `css/base.css`: tokens (paper, ink, one red), type. `css/page.css`: layout. One css file per module.
- `js/hero.js`: the dune (WebGL, three.js) and the runner. Lit by the sun's real position over New York.
- `js/head.js`: the halftone head, from `assets/data/bricks.json`.
- `js/figures.js`: the three live figures beside the projects.
- `js/sheets.js`: the desk of drawings, the contact sheet, the viewer.
- `js/machine.js`, `js/beat.js`: the drum machine and the page-wide clock it drives.
- `js/plants.js`: the plants. Seeded by the date, so they differ each day.
- `assets/data/work.json`: the pictures. `select: true` gets more room on the desk and a red circle on the contact sheet.
- `test/`: one harness page per module.
