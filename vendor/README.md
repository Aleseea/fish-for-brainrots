# Vendored libraries

Copied unchanged from npm (only the trailing `sourceMappingURL` comment removed,
since the `.map` files aren't shipped). Loaded through the import map that
`build.py` writes into `index.html`; nothing is fetched from a CDN.

| File | Package | License |
|---|---|---|
| `preact.js` | [preact](https://preactjs.com) 11.3.0, `dist/preact.mjs` | MIT (`LICENSE-preact`) |
| `hooks.js` | preact 11.3.0, `hooks/dist/hooks.mjs` | MIT (`LICENSE-preact`) |
| `htm.js` | [htm](https://github.com/developit/htm) 3.1.1, `dist/htm.mjs` | Apache-2.0 (`LICENSE-htm`) |

To update: `npm pack preact@<v> htm@<v> --ignore-scripts`, unpack, copy the same
files here, then run `python3 build.py`.
