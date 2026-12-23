// Takes the icons and the social card from the running game: npm run artwork [-- URL]. See docs/artwork.md.
// Needs `npm run dev` running (default http://localhost:5173/), Playwright's headless Chromium or Chrome, and playwright-core (npx fetches it).
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..'), URL_ = process.argv[2] ?? 'http://localhost:5173/'
const cache = join(homedir(), 'Library/Caches/ms-playwright')
const BIN = [process.env.CHROME_BIN, ...(existsSync(cache) ? readdirSync(cache).filter(d => d.startsWith('chromium_headless_shell-')).map(d => join(cache, d, 'chrome-headless-shell-mac-arm64/chrome-headless-shell')) : []), '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => p && existsSync(p))
if (!BIN) throw new Error('No Chrome found: set CHROME_BIN')
const profile = mkdtempSync(join(tmpdir(), 'artwork-')), portFile = join(profile, 'DevToolsActivePort')
const chrome = spawn(BIN, ['--headless', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', 'about:blank'], { stdio: 'ignore' })
const sleep = ms => new Promise(r => setTimeout(r, ms))

try {
  for (let t = 0; !existsSync(portFile) || !readFileSync(portFile, 'utf8').includes('\n'); t++) { if (t > 100) throw new Error('Chrome did not start'); await sleep(100) }
  const port = readFileSync(portFile, 'utf8').split('\n')[0]
  const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page')
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
  let id = 0
  const pending = new Map()
  ws.onmessage = ({ data }) => { const m = JSON.parse(data), call = pending.get(m.id); if (!call) return; pending.delete(m.id); m.error ? call.rej(new Error(m.error.message)) : call.res(m.result) }
  const send = (method, params = {}) => new Promise((res, rej) => { const n = ++id; pending.set(n, { res, rej }); ws.send(JSON.stringify({ id: n, method, params })) })
  const run = async expression => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
    return r.result.value
  }
  const open = async (query, width, height, scale) => {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false })
    await send('Page.navigate', { url: URL_ + query })
    await sleep(500)
    for (let t = 0; !(await run(`!!window.game && !!document.querySelector('#splash.done')`)); t++) { if (t > 200) throw new Error(`The game did not load from ${URL_} (it must be the dev server)`); await sleep(100) }
    await sleep(600)
  }
  const shot = async (file, clip, options = {}) => { writeFileSync(join(ROOT, file), Buffer.from((await send('Page.captureScreenshot', { format: 'png', clip, ...options })).data, 'base64')); console.log(file) }
  await send('Page.enable')

  // The icon: just the ship, flying at a slant. iOS and Android cut their own corners.
  await open('?turn=up', 512, 512, 2)
  await run(`(() => {
    game.tick = () => {}
    document.querySelectorAll('#title, .top').forEach(e => e.style.display = 'none')
    const { stage, rocket, space } = game, { camera } = stage; space.root.visible = false
    stage.sky.low.set('#1d4c60'); stage.sky.high.set('#123648'); rocket.feel('open')
    for (let i = 0; i < 40; i++) rocket.update({ turn: 0.62, lean: 0, burning: true, legs: false, power: 0.75, time: 1.02, dt: 1 / 60, calm: true })
    rocket.root.rotation.z = -0.62; rocket.root.position.set(-0.95, -1.05, 0)
    camera.fov = 26; camera.position.set(0, 0, 10.2); camera.lookAt(0, 0, 0); camera.updateProjectionMatrix(); stage.shine(0, 0, 9); stage.render(1)
  })()`)
  await sleep(300)
  await shot('brand/icon.png', { x: 0, y: 0, width: 512, height: 512, scale: 1 })
  for (const [name, size] of [['favicon-32', 32], ['apple-touch-icon', 180], ['icon-192', 192], ['icon-512', 512]]) execFileSync('sips', ['-z', size, size, join(ROOT, 'brand/icon.png'), '--out', join(ROOT, `public/assets/ui/${name}.png`)])

  // The social card: the opening screen, just after take-off, with somebody in the way.
  await open('?turn=right', 1200, 630, 1)
  await run(`(() => {
    const tick = game.tick.bind(game); game.tick = () => {}; game.launch(); game.effects.clear()
    for (let i = 0; i < 24; i++) { if (i === 6) game.effects.clear(); tick(1 / 60) }
    // From pixels on the card to places on the strip.
    const { run } = game, { camera } = game.stage, k = game.input.scale, along = x => camera.position.x + (x - 600) * k, across = y => camera.position.y + (315 - y) * k
    run.saucers = [{ sort: 'saucer', at: 0, id: 1, along: along(872), across: across(556), line: across(556), sway: 0, phase: 0, speed: 0, cargo: 'none', hover: false, size: 1.5, open: false, waited: 0, aim: 0 }]
    run.shots = [{ id: 1, along: along(520), across: across(322) }]
    // Earth is held back a little, so that it's still at the edge of the card.
    const update = game.space.update.bind(game.space); game.space.update = o => update({ ...o, distance: 1.9 })
    game.hold = 9; tick(0); document.querySelectorAll('#hud, .top').forEach(e => e.style.visibility = 'hidden'); game.rocket.feel('happy'); game.stage.render(1)
    const logo = document.querySelector('.logo').cloneNode(); logo.className = ''
    logo.style.cssText = 'position:absolute;z-index:8;right:36px;top:22px;width:620px;height:auto;filter:drop-shadow(0 8px 14px rgb(4 14 22 / 0.55))'
    const line = document.createElement('p'); line.textContent = 'Sew long, aliens.'
    line.style.cssText = 'position:absolute;z-index:8;right:36px;top:398px;width:620px;margin:0;text-align:center;color:#fff;font-size:56px;font-weight:800;text-shadow:0 3px 0 rgb(8 26 38 / 0.8),0 0 18px rgb(4 14 22 / 0.8)'
    game.app.append(logo, line)
  })()`)
  await sleep(300)
  await shot('public/assets/img/og-image.jpg', { x: 0, y: 0, width: 1200, height: 630, scale: 1 }, { format: 'jpeg', quality: 88 })
  ws.close()
} finally {
  chrome.kill('SIGKILL')
  rmSync(profile, { recursive: true, force: true, maxRetries: 4 })
}
