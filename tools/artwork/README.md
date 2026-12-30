# Artwork

Cuts every file in `frontend/public/images/` out of the four design images in `design/`.

```
cd tools && npm install            # sharp
cd artwork && npm install          # background-removal model, Noto Sans, opentype.js (large)
node matte.cjs                     # neural mattes, about 8 s per image
node build.mjs                     # crops + mattes -> WebP, writes manifest.json
node brand.mjs                     # logos, favicons, placeholder, social image (uses hero/student.webp)
node build.mjs none                # refresh manifest.json after brand.mjs
node sheet.mjs out.png 250 ../../frontend/public/images categories/   # contact sheet for checking edges
```

`matte.cjs` and `build.mjs` accept names, for example `node build.mjs hero/student`.

- `jobs.mjs` holds every crop box and hand-drawn outline, in design pixels. Change a `box` and run `matte.cjs` for it again before `build.mjs`.
- `ARTWORK_WORK` sets the folder for mattes (default: `gimt-artwork` in the system temp folder). `ARTWORK_DEPS` points to a folder whose `node_modules` has the dependencies, if they are not installed here.
- `matte.cjs` must use the copy of sharp that comes with the model: two copies in one process crash it.
