# Building the Spanish-capable Star4000 fonts

The WeatherStar fonts already in `server/fonts/` include cmap entries for Á É Í Ó Ú Ñ Ü á é í ó ú ñ ü ¡ ¿, but those glyphs are empty. `build_v2.py` fills only those 16 glyphs from shapes already in each font (the grave accent, the ASCII tilde, the i dot, and a 180° turn of ! and ?). Every other glyph stays as it is.

Do not commit the `-v2` files. The TWCClassics download page says the fonts may not be used in anything released to the public, and a modified font is still their font. Upstream already ships the originals. Each checkout generates v2 locally if Spanish accents should use the Star4000 shapes.

## What a coding agent should run

From the repository root, with the fonts that are already in `server/fonts/`:

```bash
pip install fonttools brotli
python3 font-build/build_v2.py
python3 font-build/verify_v2.py
```

`build_v2.py` reads `server/fonts/<name>.ttf` and writes next to them:

- `Star4000-v2.ttf` and `Star4000-v2.woff2`
- `Star4000 Extended-v2.ttf` and `.woff2`
- `Star4000 Small-v2.ttf` and `.woff2`
- `Star4000 Large Compressed-v2.ttf` and `.woff2`
- `Star4000 Large-v2.ttf` and `.woff2`

Paths are relative to the repo root (the parent of `font-build/`). Override them if the checkout is elsewhere:

```bash
FONT_SRC=/path/to/server/fonts FONT_OUT=/path/to/server/fonts python3 font-build/build_v2.py
```

`verify_v2.py` checks that only the 16 target glyphs changed: same glyph order, same cmap, same advances and outlines for every other glyph, same vertical metrics. It prints `differing=[]` and `empty_targets=[]` when the build is good. If `differing` is not empty, do not use that build.

The originals can also be taken from https://twccfiles.com/downloads/Star4000.zip if `server/fonts/` is missing the `.ttf` sources. Point `FONT_SRC` at the unzipped folder. Still do not commit the result.

## How the app picks them up

No code change is required after the files exist. `server/scripts/fonts.mjs` requests each `-v2` file and, only when the response is OK, installs it with `FontFace` for the accent codepoints. The original `@font-face` rules keep every other character. If the v2 files are absent, those requests fail quietly and Spanish accents fall back to the browser's default face for just those letters. English is unchanged either way.

Restart the page after generating the fonts. A hard refresh avoids a cached 404.
