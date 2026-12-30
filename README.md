![Cosmic Stitch: The Little Lander Strikes Back. Sew long, aliens.](public/assets/img/og-image.jpg)

# Cosmic Stitch: The Little Lander Strikes Back

> **Sew long, aliens.**

[![Play Cosmic Stitch: The Little Lander Strikes Back](play-the-game.svg)](https://cosmic-stitch.games.trovster.com)
<br>
[Find out more](https://games.trovster.com/sewniverse/cosmic-stitch/)

An endless space shooter, built with three.js. Thimble, the small knitted rocket from [Rocket Hop](https://rocket-hop.games.trovster.com/), takes off from a felt Earth with one tank of fuel and a tin of buttons to fire. It flies up on a tall screen and right on a wide one.

**Every shot is a bet.** Buttons are your bullets, and you can only carry 30. Each flying saucer has something hanging underneath: a reel of thread, a tin of buttons or nothing. So choose who is worth a shot.

**Five hits in a row**, and your next press is a **Cosmic Stitch**: a zigzag as long as the screen that unpicks everything in its way, and costs no buttons.

## Controls

| | Touch | Keyboard |
| --- | --- | --- |
| Steer | Drag anywhere on the left half | Arrows or WASD |
| Zap | Tap or hold the right half | Space |
| Start, or go again | Button | Space or Enter |
| Pause / mute | Buttons, top right | P or Escape / M |

- **Fuel is time, and your only protection.** A full tank lasts 30 seconds, an orange reel adds 6, and a bump costs 6.
- **Loot floats back towards you**, so you have to catch it. A loose reel or tin also comes by every 120 m, in turn.
- **A miss starts the row again**, and so does being hit.
- **An empty tank isn't quite the end.** Touch a reel in the next 2 seconds and you're off again.

Your score is how far you get, in metres. A flag marks your best.

## Development

Use Node 24 (`.nvmrc`). Run `npm ci`, then `npm run dev`. `npm test` checks the rules, and has bots play many runs to prove that there is always a way through and a tin within reach. `npm run build` type-checks and builds `dist/`.

Add these to the URL to jump to a view:

- `?seed=7` starts straight away, with the same saucers every time.
- `?at=1200` starts that far along.
- `?row=5` starts with that many hits in a row.
- `?turn=up` or `?turn=right` flies that way, whatever the shape of the window.
- `?touch` shows the touch controls.
- `?stats` shows the frame rate and draw calls.

The rules are in `src/sim/`, which knows nothing about the picture, or which way is up. `src/view/Turn.ts` turns them to face the screen. A push to `main` publishes the game to GitHub Pages.

See [docs/artwork.md](docs/artwork.md) for the fabrics, Earth and the images.
