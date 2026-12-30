# Product art

Draws the catalogue's 800 x 800 WebP product images. Prints (covers, labels, screens) are SVG, rasterised with sharp and laid on small 3D models, which `lib/render.mjs` lights on a white studio floor. No dependency besides `sharp` from `tools/node_modules`.

```
node tools/product-art/generate.mjs products.json [--only sku,sku] [--out dir] [--concurrency 3] [--size 800] [--force]
node tools/product-art/sheet.mjs <dir> [--out sheet.webp] [--cols 8] [--tile 220] [--only text,text] [--page 1] [--per 48]
node tools/product-art/sample-products.mjs > samples.json
```

`products.json` is `[{ "sku", "name", "art": { "kind", "c1", "c2", ... } }]`. The default output is `backend/public/media/products/{sku-lowercase}.webp`. An image is redrawn when its name, art, size or this tool's code changes; `.cache.json` holds the hashes. The exit code is 1 when an image failed or an entry was unusable.

## Art fields

| Kinds | Extra fields |
|---|---|
| `book`, `ebook` | `title` (up to 3 lines), `sub`, `author`, `badge`, `style` 1-8, `motif`; `book` also takes `thick` in cm |
| `course` | `title`, `sub`, `author`, `badge`, `motif` |
| `combo-books` | `titles` (2-5 spines, first on top), `label` for the card |
| everything else | `label` (about 14 characters), `count` |

Styles: 1 bands, 2 waves, 3 scene panel, 4 geometric, 5 diagonal, 6 badge and ribbon (hardcover), 7 academic (hardcover), 8 bold type. Titles are fitted automatically and re-wrapped when that allows clearly larger type. A badge that repeats a word of the title is left out. Bright mid-tone covers are deepened slightly so that white titles stay legible.

Motifs: globe atom flask pillars parliament chart gear heart-pulse train bank shield leaf pen abc calculator code tree rocket music none.

`count` changes how many items are drawn, each within a sensible range: notebook, pen, pen-set, pencil-set, marker-set, highlighter-set, eraser, folder, sketch-pens, colour-pencils, watercolour, poster-paint, acrylic-tubes, brush-set, tape, ink-bottle (4 draws cyan, magenta, yellow and black), lever-arch, paper-ream, duster, id-card. For `lunch-box`, 2 or more adds a container and spoon. Pack sizes are never printed on the product, because the picture may show fewer items than the pack holds; put them in `label` if they should appear.

## Variants

Some kinds read the label and product name to show the right product:

| Kind | Words | Drawing |
|---|---|---|
| `calculator` | desk, basic, GST | desktop calculator with GST keys |
| `headphones` | mic, headset | boom microphone |
| `sharpener` | rotary, table-top | crank sharpener |
| `study-lamp` | clip | clamp instead of a base |
| `lunch-box` | bag / steel | insulated bag with containers / steel body |
| `bottle` | steel, unless insulated | bare metal |
| `math-blocks` | fraction / counting, linking, interlocking / solids, 3D shapes | tiles / cube staircase / solids |
| `loose-sheets` | graph | graph grid |
| `notice-board` | felt, fabric | felt in `c1`, metal frame |
| `chalk` | white | white sticks only |
| `duster` | whiteboard | without chalk |
| `pen-set` | colours, assorted, multi | mixed colours; otherwise every pen is `c1` |

Unknown kinds become a box with the label or product name, with a warning. The kinds are the keys of the default exports in `lib/scenes/*.mjs`.
