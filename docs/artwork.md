# Cosmic Stitch artwork

## Fabrics and planets

These are copies, in `public/assets/textures/`. To change one, change it where it's made and copy it here.

- **Fabrics** come from [Bobble Up](https://github.com/trovster/bobble-up/blob/main/docs/artwork.md): felt, corduroy, knitting and wood. Each has a pale colour map, which the game tints, and a normal map (`_n`).
- **Earth** (`globe_earth.webp`) comes from [Rocket Hop](https://github.com/trovster/rocket-hop/blob/main/docs/artwork.md): colour, normals (`_n`) and height (`_h`).

- **Mars and Jupiter** are the same script's colour maps, at 1024 × 512 because they're always out of focus.

## Logo

You need Blender 5.3 and `cwebp`. The letters are the game's own font, made from the npm package:

```sh
uv run --no-project --with fonttools --with brotli --with skia-pathops python -c "
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont, OverlapMode
f = TTFont('node_modules/@fontsource-variable/grandstander/files/grandstander-latin-wght-normal.woff2'); f.flavor = None
instantiateVariableFont(f, {'wght': 700}, overlap=OverlapMode.REMOVE).save('/tmp/grandstander-700.ttf')"
blender -b --factory-startup --python-exit-code 1 -P scripts/logo.py -- /tmp/grandstander-700.ttf
cwebp -q 88 -alpha_q 90 -m 6 brand/logo.png -o public/assets/ui/logo.webp
```

## Icons and social card

```sh
npm run dev        # in one terminal
npm run artwork    # in another (add a URL if the dev server isn't on port 5173: node scripts/artwork.mjs URL)
```

- **Icons** (`public/assets/ui/`) are just Thimble, flying at a slant. They are square and full-bleed, because iOS and Android cut their own corners. Rocket Hop's icon is the same rocket, so compare the two at 32 px after a change.
- **The social card** (`public/assets/img/og-image.jpg`) is the opening screen just after take-off, with the logo and tagline.

## Launch images

`npm run startup` makes `public/assets/startup/`, and needs Pillow. They aren't committed: the workflow makes them before each build. The matching `<link>` tags are in `index.html`, so add new devices to both.

The page background, `#splash`, the launch images, the manifest and `theme-color` all use `#0f2a3a`, and the logo is the same size in each. If you change one, change them all.
