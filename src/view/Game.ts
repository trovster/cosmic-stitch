import { Color, CylinderGeometry, LoadingManager } from 'three'
import type { Group } from 'three'
import { Haptics } from '../Haptics.ts'
import { Input } from '../Input.ts'
import { Sound } from '../Sound.ts'
import { readBest, readMuted, saveBest, saveMuted } from '../Storage.ts'
import { lerp, smooth } from '../sim/Noise.ts'
import { NOSE, Run, START, STEP, TUNE } from '../sim/Run.ts'
import type { End, Event } from '../sim/Run.ts'
import { LONG, PACE, WIDE, track } from '../sim/World.ts'
import { Effects } from './Effects.ts'
import { loadFabrics } from './Fabric.ts'
import { Maker, cloth, cut, hard, lathe, seam } from './Props.ts'
import { Rocket } from './Rocket.ts'
import type { Mood } from './Rocket.ts'
import { DROP, Wrecks, cargo, coat, pin, saucer, shot } from './Saucer.ts'
import type { Ship } from './Saucer.ts'
import { GROUND, Space } from './Space.ts'
import { Stage } from './Stage.ts'
import { tilt, toScreen, wayFor } from './Turn.ts'
import type { Way } from './Turn.ts'
import { Zip } from './Zip.ts'

type State = 'title' | 'playing' | 'ended' | 'results' | 'paused'
const ENDS: Record<End, [title: string, advice: string]> = {
  fuel: ['Out of fuel!', 'Orange reels are fuel. Go for the saucers carrying one.'],
  hit: ['Ripped!', 'Every bump costs fuel. Unpick them, or get out of the way.'],
  buttons: ['Out of buttons!', 'Every miss is a button gone. Wait until you\'re lined up.'],
}
/** Vibration: milliseconds on, off, on… */
const FEEL = { hit: [18], stitch: [240, 30, 120], bump: [90, 40, 60], end: [160, 60, 90, 70, 50] }
/** Seconds for the view to ease out after take-off, for the cloth to cover the picture, and to count in after turning the device. */
const RISE = 1.9, WIPE = 0.42, COUNT = 1
/** The part of a phone's extra length that goes behind Thimble, where the thumbs are. Held upright, the clock and the zip need more of it at the other end. */
const BEHIND = { up: 0.5, right: 0.65 }
const LOW = new Color()
const HALF = 13 * Math.PI / 180
const SKY = { near: '#24596c', low: '#123b4d', high: '#0a1f2c' }

export class Game {
  static async create(app: HTMLElement, progress: (part: number) => void, ready: () => void) {
    const manager = new LoadingManager()
    const loaded = new Promise<void>((done, fail) => {
      manager.onProgress = (_, now, all) => progress(now / all * 0.9)
      manager.onLoad = done; manager.onError = url => fail(new Error(`Couldn't load ${url}`))
    })
    loadFabrics(manager)
    const space = new Space(manager)
    await loaded
    space.furnish()
    const game = new Game(app, space)
    await game.stage.renderer.compileAsync(game.stage.scene, game.stage.camera)
    progress(1)
    game.start(ready)
    return game
  }

  readonly stage: Stage
  readonly input: Input
  run?: Run
  private app: HTMLElement
  private space: Space
  private rocket = new Rocket()
  private effects = new Effects()
  private wrecks = new Wrecks()
  private zip: Zip
  private sound?: Sound
  private haptics = new Haptics(document.getElementById('thumbs')!)
  private state: State = 'title'
  private way: Way = 'right'
  private best = readBest()
  private muted = readMuted()
  private calm = matchMedia('(prefers-reduced-motion: reduce)')
  private options = new URLSearchParams(location.search)
  private things = { saucers: new Map<number, Group>(), loot: new Map<number, Group>(), shots: new Map<number, Group>(), discs: new Map<number, Group>(), pins: new Map<number, Group>() }
  private flag = marker()

  /** The best when this run began. */
  private goal = 0
  private passed = false
  private was = { along: START, across: 0 }
  /** Time that hasn't been stepped yet, time since the run began or ended, and time left to count in. */
  private owed = 0
  private flown = 0
  private later = 0
  private hold = 0
  /** For where the planets are. */
  private seed = 0
  private time = 0
  private since = 0
  private last = 0
  private lean = 0
  private jolt = 0
  private face: { mood: Mood; until: number } = { mood: 'open', until: 0 }
  private mood: Mood = 'open'
  private leaving?: { at: number; then: () => void }
  private toastEnds = 0
  private controller = new AbortController()
  private watch: ResizeObserver
  private frame = 0
  private stats?: HTMLElement
  private pace = { time: 0, frames: 0 }
  private ui: Record<(typeof IDS)[number], HTMLElement>

  private constructor(app: HTMLElement, space: Space) {
    this.app = app; this.space = space
    this.ui = Object.fromEntries(IDS.map(id => [id, document.getElementById(id)!])) as typeof this.ui
    const canvas = app.querySelector('canvas')!
    this.stage = new Stage(canvas)
    this.zip = new Zip(document.getElementById('zip') as HTMLCanvasElement)
    this.stage.scene.add(space.root, this.effects.root, this.wrecks.root, this.rocket.root, this.flag)
    this.stage.key.color.set('#ffe2b8'); this.stage.key.intensity = 3.4
    this.stage.fill.color.set('#8fc4d6'); this.stage.fill.groundColor.set('#2b3a55'); this.stage.fill.intensity = 1

    this.input = new Input(document.getElementById('thumbs')!, {
      press: () => { this.wake(); if (this.state === 'title' || this.state === 'results') this.go() },
      pause: () => (this.state === 'paused' ? this.resume() : this.pause()),
      mute: () => this.mute(),
      touched: () => app.classList.add('touch'),
    })
    if (matchMedia('(pointer: coarse)').matches || this.options.has('touch')) app.classList.add('touch')

    const { signal } = this.controller, on = (id: string, act: () => void) => document.getElementById(id)!.addEventListener('click', act, { signal })
    on('go', () => this.go()); on('again', () => this.go()); on('restart', () => this.go()); on('home', () => this.home()); on('leave', () => this.home()); on('resume', () => this.resume()); on('pause', () => this.pause()); on('mute', () => this.mute())
    for (const type of ['keydown', 'click', 'pointerup'] as const) addEventListener(type, () => this.wake(), { signal })
    addEventListener('blur', () => this.pause(), { signal })
    addEventListener('pagehide', () => this.keep(), { signal })
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.pause(); else this.sound?.setActive(this.state !== 'paused') }, { signal })

    this.watch = new ResizeObserver(() => this.fit()); this.watch.observe(canvas)
    if (this.options.has('stats')) { this.stats = document.createElement('div'); this.stats.className = 'stats'; app.append(this.stats) }
    this.showMute(); this.haptics.button(this.ui.go); this.haptics.button(this.ui.again)
    this.showBest(); this.fit()
    if (['seed', 'at', 'row'].some(k => this.options.has(k))) this.launch()
  }
  private start(ready: () => void) {
    this.last = performance.now()
    let first = true
    const loop = (now: number) => {
      this.frame = requestAnimationFrame(loop)
      const ms = now - this.last; this.last = now
      this.tick(Math.min(0.1, Math.max(0, ms / 1000)))
      if (first) { first = false; ready() } else this.stage.pace(ms)
      if (this.stats) this.count(ms)
    }
    this.frame = requestAnimationFrame(loop)
  }
  private count(ms: number) {
    const p = this.pace, { info } = this.stage.renderer
    p.time += ms; p.frames++
    if (p.time > 500) { this.stats!.textContent = `${Math.round(p.frames / p.time * 1000)} fps  ${info.render.calls} calls  ${Math.round(info.render.triangles / 1000)}k triangles`; p.time = p.frames = 0 }
  }
  private fit() {
    const { clientWidth: w, clientHeight: h } = this.stage.renderer.domElement, turn = this.options.get('turn')
    if (!w || !h) return
    const way = turn === 'up' || turn === 'right' ? turn : wayFor(w, h)
    this.stage.resize(w, h)
    // Turning the device turns the strip. It waits a moment, for you to find your thumbs again.
    if (way !== this.way && this.state === 'playing') { this.hold = COUNT; this.toast('Ready?', COUNT); this.haptics.stop() }
    if (way !== this.way) this.input.clear()
    this.way = way; this.input.way = way; this.app.dataset.way = way
    this.stage.sky.up = way === 'up' ? 1 : 0
  }

  // Screens

  private set(state: State) { this.state = state; this.since = 0; this.app.dataset.state = state }
  /** Sound can only start inside a press. */
  private wake() {
    try { this.sound ??= new Sound(this.muted) } catch { return }
    if (this.state !== 'paused') this.sound.setActive(true)
  }
  private mute() { this.muted = !this.muted; saveMuted(this.muted); this.wake(); this.sound?.setMuted(this.muted); this.showMute() }
  private showBest() { this.ui.best.textContent = this.best ? `Best ${metres(this.best)}` : '' }
  private showMute() { this.ui.mute.setAttribute('aria-pressed', String(this.muted)) }

  private go() {
    if (this.leaving || (this.state === 'results' && this.since < 0.4)) return
    this.wake()
    // From the title it simply takes off. Any other time, a cloth covers the change.
    if (this.state === 'title') { this.launch(); return }
    this.cover(() => this.launch())
  }
  private cover(then: () => void) { this.leaving = { at: this.time + WIPE, then }; this.ui.wipe.dataset.on = 'in' }
  /** Back to Earth, for the opening screen. Everything that was out there goes with the run. */
  private home() {
    if (this.leaving) return
    this.haptics.stop()
    this.cover(() => {
      this.run = undefined; this.later = this.hold = this.jolt = this.lean = 0; this.face = { mood: 'open', until: 0 }
      this.effects.clear(); this.wrecks.clear(); this.rocket.fly(false); this.toast(''); this.input.clear(); this.showBest()
      this.sound?.hum(0, false); this.sound?.setActive(true); this.set('title')
    })
  }
  private launch() {
    const { options } = this, number = (key: string) => Math.max(0, Number(options.get(key)) || 0), at = number('at')
    this.seed = number('seed') || Math.floor(Math.random() * 1e6)
    const run = this.run = new Run(this.seed, e => this.hear(e), at)
    run.row = Math.min(TUNE.row, Math.trunc(number('row')))
    this.goal = this.best; this.passed = false; this.owed = this.later = this.hold = this.jolt = this.lean = 0
    this.flown = at ? RISE : 0
    this.was = { along: run.along, across: run.across }; this.face = { mood: 'open', until: 0 }
    this.effects.clear(); this.wrecks.clear(); this.rocket.fly(false); this.rocket.root.visible = true; this.toast('')
    this.set('playing'); this.input.clear(); this.sound?.setActive(true); this.sound?.launch()
    ;(document.activeElement as HTMLElement | null)?.blur()
    if (!at) this.effects.burst(toScreen(this.way, GROUND, 0), ['#ff9a2e', '#ffc531', '#fff6e4'])
  }
  private pause() {
    this.input.clear()
    if (this.state !== 'playing' || this.leaving) return
    this.keep(); this.set('paused')
    this.haptics.stop(); this.sound?.hum(0, false); this.sound?.setActive(false)
    this.ui.resume.focus({ preventScroll: true })
  }
  private resume() { if (this.state !== 'paused' || this.leaving) return; this.set('playing'); this.input.clear(); this.sound?.setActive(true); (document.activeElement as HTMLElement | null)?.blur() }

  /** Saves the best so far. A run that started part of the way along doesn't count. */
  private keep() { if (this.run && this.run.distance > this.best && !this.options.has('at')) { this.best = this.run.distance; saveBest(this.best) } }
  private results() {
    const { ui } = this, run = this.run!, { tally } = run, [title, advice] = ENDS[run.end!]
    ui.end.textContent = title; ui.advice.textContent = advice
    ui.far.textContent = metres(run.distance); ui.farBest.textContent = metres(this.best); ui.medal.hidden = this.best !== run.distance
    ui.unpicked.textContent = String(tally.unpicked); ui.hits.textContent = `${tally.hits} of ${tally.shots}`; ui.stitches.textContent = String(tally.stitches)
    this.set('results')
    if (!this.app.classList.contains('touch')) ui.again.focus({ preventScroll: true })
  }
  private toast(text: string, length = 1.5) { const { toast } = this.ui; toast.textContent = text; toast.toggleAttribute('data-show', !!text); this.toastEnds = this.time + length }

  // Playing

  private hear(event: Event) {
    const { effects, sound, haptics, way } = this, run = this.run!, spot = (t: { along: number; across: number }, on = 0) => toScreen(way, t.along + on, t.across), feel = (mood: Mood, length: number) => { this.face = { mood, until: this.time + length } }
    if (event.type === 'zap') sound?.zap()
    else if (event.type === 'dry') sound?.dry()
    else if (event.type === 'miss') { if (!run.row) sound?.miss() }
    else if (event.type === 'stop') { sound?.clack(); effects.bounce(spot(event), toScreen(way, 1, 0)) }
    else if (event.type === 'warn') sound?.warn()
    else if (event.type === 'pins') sound?.pins()
    else if (event.type === 'unpick' || event.type === 'open') {
      const { saucer: s } = event, { x, y } = toScreen(way, -s.speed, 0)
      effects.burst(spot(s), ['#cfd4da', '#fdf3dd', '#c33d52', '#fdf3dd'], event.type === 'open' ? 0.5 : 0.8)
      if (event.type === 'unpick') this.wrecks.add(spot(s), x, y)
      sound?.unpick(event.row); feel('happy', 0.5)
      if (event.row) haptics.play(FEEL.hit) // not for a Cosmic Stitch, which has its own
      if (event.row === TUNE.row && run.tally.stitches === 0) this.toast('Five in a row!')
    } else if (event.type === 'stitch') { effects.stitch(spot(run, NOSE), toScreen(way, 1, 0)); sound?.stitch(); haptics.play(FEEL.stitch); this.toast('Cosmic Stitch!', 0.9); feel('happy', 1); if (!this.calm.matches) this.jolt = 0.6 }
    else if (event.type === 'catch') { if (event.loot.cargo === 'reel') { sound?.reel(); effects.sparkle(spot(event.loot), '#ff8a2a') } else { sound?.tin(); effects.spill(spot(event.loot), 9) } feel('happy', 0.5); if (!this.calm.matches) this.rocket.bump(0.35) }
    else if (event.type === 'hit') { effects.burst(spot(run), ['#fdf3dd', '#ffc531', '#fff8e8'], 0.8); sound?.rip(); haptics.play(FEEL.bump); feel('dizzy', 0.8); if (!this.calm.matches) { this.jolt = 1; this.rocket.bump(1) } }
    else if (event.type === 'empty') { sound?.cough(); feel('wide', TUNE.drift) }
    else { sound?.end(); haptics.play(FEEL.end); this.face = { mood: 'dizzy', until: Infinity }; this.keep(); this.set('ended') }
  }
  private play(dt: number) {
    const run = this.run!
    if (this.hold > 0) { this.hold -= dt; return }
    this.flown += dt; this.owed += dt
    while (this.owed >= STEP && !run.end) { this.owed -= STEP; this.was = { along: run.along, across: run.across }; run.step(this.input.read()) }
    if (this.goal > 20 && !this.passed && run.distance > this.goal && !run.end) {
      this.passed = true; this.rocket.fly(true); this.toast('New best!'); this.sound?.record(); this.effects.sparkle(toScreen(this.way, run.along, run.across), '#ffc531', 18)
    }
  }

  private tick(dt: number) {
    const calm = this.calm.matches
    if (this.leaving && this.time >= this.leaving.at) { const { then } = this.leaving; this.leaving = undefined; then(); this.ui.wipe.dataset.on = 'out' }
    if (this.state !== 'paused' || this.leaving) { this.time += dt; this.since += dt }
    if (this.toastEnds && this.time > this.toastEnds) { this.toastEnds = 0; this.ui.toast.removeAttribute('data-show') }
    if (this.state === 'playing') this.play(dt)
    else if (this.state === 'ended' || this.state === 'results') { this.later += dt; if (this.state === 'ended' && this.since > 0.85) this.results() }
    this.draw(this.state === 'paused' ? 0 : dt, calm)
    this.stage.render(calm ? 0.8 : 1)
  }

  private draw(dt: number, calm: boolean) {
    const { run, stage, rocket, effects, way, time } = this, { camera, width, height } = stage, title = !run
    // Seconds since the last step. It's drawn just behind the rules, so everything moves smoothly, and goes on drifting after the end.
    const late = !run ? 0 : run.end ? this.later : this.owed - STEP, t = run && !run.end ? this.owed / STEP : 1
    const along = run ? lerp(this.was.along, run.along, t) - this.later * 0.9 : START, across = run ? lerp(this.was.across, run.across, t) : 0, distance = run ? run.distance + PACE * late : 0

    // The picture: the title is close in, with Earth at the edge. Taking off, it eases out to the whole strip.
    const up = way === 'up', ratio = up ? height / width : width / height, out = title ? 0 : smooth(0, RISE, this.flown), edge = up ? 0.31 : 0.09
    const nearShort = Math.max(7.6, 10.5 / ratio), farShort = Math.max(WIDE, LONG / ratio), short = lerp(nearShort, farShort, out), long = short * ratio
    const middle = lerp(GROUND + nearShort * ratio * (0.5 - edge), LONG / 2 - (farShort * ratio - LONG) * (BEHIND[way] - 0.5), out)
    const jolt = this.jolt * this.jolt, shake = (n: number) => jolt * 0.5 * Math.sin(time * n), eye = toScreen(way, middle, 0), away = short / 2 / Math.tan(HALF)
    this.jolt = Math.max(0, this.jolt - dt * 2.4)
    camera.fov = 2 * Math.atan((up ? long : short) / 2 / away) * 180 / Math.PI; camera.far = away + 160; camera.updateProjectionMatrix()
    camera.position.set(eye.x + shake(61), eye.y + shake(73), away); camera.lookAt(eye.x + shake(61), eye.y + shake(73), 0)
    stage.shine(eye.x, eye.y, Math.max(short, long) * 1.08)
    stage.sky.high.set(SKY.high); stage.sky.low.set(SKY.near).lerp(LOW.set(SKY.low), smooth(20, 260, distance))
    this.input.scale = short / (up ? width : height)
    this.space.update({ way, seed: this.seed, distance, time, calm, middle, long, wide: short, away })

    // Thimble.
    const ahead = toScreen(way, 1, 0), at = toScreen(way, along - 1.74, across), lit = !!run && !run.end && !run.dry, low = !!run && !run.end && run.fuel < TUNE.tank * 0.25
    this.lean += ((run && !run.end ? -run.sway * 0.017 : 0) - this.lean) * (1 - Math.exp(-dt * 14))
    const spin = run?.end ? this.later * 0.45 : 0
    rocket.root.position.set(at.x, at.y, 0); rocket.root.rotation.z = -tilt(way)
    const mood = time < this.face.until ? this.face.mood : low ? 'wide' : 'open'
    if (mood !== this.mood) { this.mood = mood; rocket.feel(mood) }
    rocket.update({ turn: tilt(way), lean: this.lean + spin, burning: lit, legs: title, power: lit ? 0.8 : 0, time, dt, calm })
    rocket.sew(run?.row ?? 0, time, calm)
    // It flickers while nothing can hit it.
    rocket.root.visible = calm || !run?.safe || run.safe * 9 % 1 < 0.7
    if (lit && dt) effects.exhaust(toScreen(way, along - 1.5, across), ahead, dt)
    else if (run && !run.end && run.dry && Math.random() < dt * 7) effects.cough(toScreen(way, along - 1.5, across), ahead)
    effects.update(dt); this.wrecks.update(dt)

    // Everyone else.
    this.show('saucers', run?.saucers ?? [], s => saucer(s.cargo, s.hover), (g, s) => {
      const on = s.along - s.speed * late, { x, y } = toScreen(way, on, track(s, on)), bob = calm ? 0 : Math.sin(time * 3 + s.id), aim = Math.max(0, s.aim) / TUNE.warn, ship = g.userData as Ship
      // It tips into its turns, and shakes when it's about to fire.
      const turn = s.sway ? toScreen(way, 0, track(s, on - 1) - track(s, on)).x : 0, shake = aim && !calm ? 0.09 * Math.sin(time * 70) : 0
      g.position.set(x + shake, y + bob * 0.08, 0); g.rotation.set(0.24, 0, bob * 0.07 - turn * 0.35)
      ship.whole.visible = !s.open; ship.half.visible = s.open; ship.pins.visible = aim > 0
      // Pins slide out of the front, whichever side that is.
      if (aim) { const out = 1.9 - aim * 1.2; ship.pins.rotation.z = -tilt(way); ship.pins.position.set(way === 'up' ? 0 : -out, way === 'up' ? -out : 0, 0.2) }
    })
    this.show('discs', run?.discs ?? [], d => coat(d.id, d.size), (g, d) => {
      const { x, y } = toScreen(way, d.along - d.speed * late, d.across), t = calm ? d.phase : time * 0.8 + d.phase
      g.position.set(x, y, 0); g.rotation.set(0.42 * Math.sin(t * 1.3), 0.42 * Math.cos(t), 0); g.children[0]!.rotation.z = t * (d.id % 2 ? 0.9 : -0.9)
    })
    this.show('pins', run?.pins ?? [], pin, (g, p) => {
      const { x, y } = toScreen(way, p.along - TUNE.pin * late, p.across + p.aside * late), go = toScreen(way, -TUNE.pin, p.aside)
      g.position.set(x, y, 0.2); g.rotation.z = Math.atan2(go.y, go.x) + Math.PI / 2
    })
    this.show('loot', run?.loot ?? [], l => { const g = cargo(l.cargo); g.userData = { born: time, drop: l.along < LONG ? DROP : 0 }; g.scale.setScalar(1.2); return g }, (g, l) => {
      const { x, y } = toScreen(way, l.along - l.speed * late, l.across), { born, drop } = g.userData as { born: number; drop: number }
      g.position.set(x, y - drop * (1 - smooth(0, 0.45, time - born)), 0.3); g.rotation.set(0.3, 0, calm ? 0.2 : 0.35 * Math.sin(time * 2.4 + l.id))
    })
    this.show('shots', run?.shots ?? [], s => shot(s.id), (g, s) => { const { x, y } = toScreen(way, s.along + TUNE.shot * late, s.across); g.position.set(x, y, 0); g.rotation.z = calm ? 0 : time * 14 })
    const flag = START + this.goal - distance
    this.flag.visible = !!run && this.goal > 20 && flag > -20 && flag < LONG + 20
    if (this.flag.visible) { const { x, y } = toScreen(way, flag, 6.2); this.flag.position.set(x, y + (calm ? 0 : 0.15 * Math.sin(time * 1.7)), -1.6) }

    if (run) this.hud(run, low, lit, calm)
  }
  private hud(run: Run, low: boolean, lit: boolean, calm: boolean) {
    this.write('distance', metres(run.distance)); this.write('count', String(run.buttons)); this.ui.tin.toggleAttribute('data-empty', !run.buttons)
    this.zip.draw(run.fuel / TUNE.tank, this.time, calm)
    const touch = this.app.classList.contains('touch'), learn = !this.goal && this.state === 'playing' && !run.tally.hits && run.distance < 160
    this.write('hint', learn ? (touch ? 'Drag the left side to steer. Tap the right to zap.' : 'Arrows to steer, Space to zap') : ''); this.ui.hint.toggleAttribute('data-show', learn)
    if (this.state === 'playing') this.sound?.hum(lit ? 1 : 0, low && !run.dry); else this.sound?.hum(0, false)
  }
  private write(id: 'distance' | 'count' | 'hint', text: string) { const e = this.ui[id]; if (e.textContent !== text) e.textContent = text }
  /** Keeps one model for each thing in the run. */
  private show<T extends { id: number }>(kind: keyof Game['things'], list: T[], make: (thing: T) => Group, place: (model: Group, thing: T) => void) {
    const models = this.things[kind], ids = new Set(list.map(t => t.id))
    for (const [id, model] of models) if (!ids.has(id)) { this.stage.scene.remove(model); models.delete(id) }
    for (const thing of list) {
      let model = models.get(thing.id)
      if (!model) { model = make(thing); models.set(thing.id, model); this.stage.scene.add(model) }
      place(model, thing)
    }
  }

  dispose() {
    cancelAnimationFrame(this.frame); this.controller.abort(); this.input.dispose(); this.watch.disconnect(); this.stats?.remove()
    this.stage.dispose(); this.haptics.stop(); this.sound?.setActive(false)
  }
}
const IDS = ['best', 'go', 'distance', 'tin', 'count', 'toast', 'hint', 'end', 'advice', 'far', 'farBest', 'medal', 'unpicked', 'hits', 'stitches', 'again', 'mute', 'resume', 'wipe'] as const
const metres = (m: number) => `${Math.floor(m).toLocaleString('en-GB')} m`

/** A flag on a floating button, where your best run ended. */
function marker() {
  return new Maker().add(hard('#3f8fd0', 0.3), lathe([[0, -0.12], [0.9, -0.12], [1, 0], [0.98, 0.16], [0.8, 0.2], [0.7, 0.1], [0, 0.1]], 34).rotateX(0.35)).add(cloth('wood', '#e2b678', 1), new CylinderGeometry(0.05, 0.05, 2.6, 8).translate(0, 1.3, 0))
    .add(cloth('felt', '#ffc531', 1, 0.2), cut([[0.03, 2.55], [1.7, 2.1], [0.03, 1.55]], 0.1, 0.03)).add(cloth('felt', '#fff3dc', 2), seam([[0.18, 2.38, 0.07], [1.35, 2.09, 0.07], [0.18, 1.74, 0.07]], 0.2, 0.024)).build()
}
