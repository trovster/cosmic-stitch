# Cosmic Stitch artwork

## Fabrics and Earth

These are copies, in `public/assets/textures/`. To change one, change it where it's made and copy it here.

- **Fabrics** come from [Bobble Up](https://github.com/trovster/bobble-up/blob/main/docs/artwork.md): felt, corduroy, knitting and wood. Each has a pale colour map, which the game tints, and a normal map (`_n`).
- **Earth** (`globe_earth.webp`) comes from [Rocket Hop](https://github.com/trovster/rocket-hop/blob/main/docs/artwork.md): colour, normals (`_n`) and height (`_h`).

## Logo and icons

**These are stand-ins.** The logo is plain lettering, and there is no social card yet, so `index.html` has no `og:image`.

## Launch images

`npm run startup` makes `public/assets/startup/`, and needs Pillow. They aren't committed: the workflow makes them before each build. The matching `<link>` tags are in `index.html`, so add new devices to both.

The page background, `#splash`, the launch images, the manifest and `theme-color` all use `#0f2a3a`, and the logo is the same size in each. If you change one, change them all.
