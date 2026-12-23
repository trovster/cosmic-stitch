import { clamp } from './Noise.ts'
import { FLOAT, LONG, PACE, WIDE, World, track } from './World.ts'
import type { Coming } from './World.ts'

export const STEP = 1 / 60
/** Metres and seconds. */
export const TUNE = {
  tank: 30, reel: 6, hit: 6, safe: 1.5, drift: 2,
  buttons: 20, most: 30, tin: 8, row: 5,
  /** A button's speed, and the wait between two. */
  shot: 30, every: 0.2,
  /** The fastest Thimble steers, and how closely it follows a thumb. */
  top: 22, settle: 0.035,
  /** Sizes, from the middle out: Thimble's soft spot, a saucer to bump into, a saucer to aim at, loot to catch, and how far a Cosmic Stitch reaches to each side. */
  soft: 0.6, bump: 1.1, target: 1.6, reach: 1.9, stitch: 2.7, button: 0.25,
  /** Hovering saucers: where they stop, how slowly they then come on, for how long, how near your line sets them off, how far off they have to be, and the warning before the pins. */
  stop: 17, creep: 0.8, stay: 6, near: 3.2, far: 7, warn: 0.6, again: 2.6, pin: 13, spread: 4.5, prick: 0.3,
}
/** Where the middle of Thimble's window can go. */
export const ROOM = { back: 1.8, front: LONG * 0.6, side: WIDE / 2 - 1.2 }
/** Where it stands on Earth, and how far its nose is in front of the window. */
export const START = 4
export const NOSE = 1.7
/** How far ahead of the strip things can be seen coming. */
const AHEAD = 14

/** Metres to steer in this step, and whether the zap thumb is down. */
export interface Controls { along: number; across: number; zap: boolean }
export interface Thing extends Coming { id: number; along: number; across: number; /** Half its seam has gone. */ open: boolean; /** Seconds it has been waiting. */ waited: number; /** Seconds until the pins, once it has seen you. */ aim: number }
export interface Pin { id: number; along: number; across: number; aside: number }
export interface Shot { id: number; along: number; across: number }
export type End = 'fuel' | 'hit' | 'buttons'
export type Event =
  | { type: 'zap' } | { type: 'dry' } | { type: 'miss'; along: number; across: number } | { type: 'stitch' }
  | { type: 'unpick'; saucer: Thing; row: number } | { type: 'open'; saucer: Thing; row: number } | { type: 'stop'; along: number; across: number } | { type: 'warn' } | { type: 'pins'; saucer: Thing } | { type: 'hit' } | { type: 'catch'; loot: Thing } | { type: 'empty' } | { type: 'end' }

/** One run, from the moment the boots leave the ground. It has no idea which way is up. */
export class Run {
  readonly world: World
  distance: number
  along = START
  across = 0
  /** How fast it's moving across, for the tilt. */
  sway = 0
  /** Where the thumb has asked it to be. */
  readonly goal = { along: START, across: 0 }
  fuel = TUNE.tank
  buttons = TUNE.buttons
  row = 0
  /** Seconds left when nothing can hit it. */
  safe = 0
  /** Seconds since the tank ran dry. */
  dry = 0
  end?: End
  saucers: Thing[] = []
  loot: Thing[] = []
  /** The big buttons, which nothing can unpick. */
  discs: Thing[] = []
  pins: Pin[] = []
  shots: Shot[] = []
  /** For the results. */
  readonly tally = { shots: 0, hits: 0, unpicked: 0, stitches: 0 }
  private tell: (event: Event) => void
  private ids = 0
  private wait = 0
  private held = false
  private wanted = false
  private ripped = false

  constructor(seed: number, tell: (event: Event) => void = () => {}, from = 0) {
    this.world = new World(seed, from); this.distance = from; this.tell = tell
  }

  step(c: Controls) {
    if (this.end) return
    this.distance += PACE * STEP; this.safe = Math.max(0, this.safe - STEP); this.wait -= STEP
    this.steer(c)
    for (const coming of this.world.take(this.distance + AHEAD)) {
      const along = LONG + (coming.at - this.distance) * coming.speed / PACE
      ;(coming.sort === 'saucer' ? this.saucers : coming.sort === 'loot' ? this.loot : this.discs).push({ ...coming, id: ++this.ids, along, across: track(coming, along), open: false, waited: 0, aim: 0 })
    }
    this.fire(c.zap)
    for (const s of this.shots) s.along += TUNE.shot * STEP
    for (const s of this.saucers) if (s.hover) this.hover(s)
    for (const t of [...this.saucers, ...this.loot, ...this.discs]) { t.along -= t.speed * STEP; t.across = track(t, t.along) }
    for (const p of this.pins) { p.along -= TUNE.pin * STEP; p.across += p.aside * STEP }
    this.meet()
    this.burn()
  }

  private steer(c: Controls) {
    const { goal } = this, was = this.across
    goal.along = clamp(goal.along + c.along, ROOM.back, ROOM.front); goal.across = clamp(goal.across + c.across, -ROOM.side, ROOM.side)
    const da = goal.along - this.along, dc = goal.across - this.across, far = Math.hypot(da, dc)
    // With no engine it still drifts where you point it, but slowly.
    const go = Math.min(1 - Math.exp(-STEP / TUNE.settle), TUNE.top * (this.dry ? 0.4 : 1) * STEP / (far || 1))
    this.along += da * go; this.across += dc * go
    this.sway = (this.across - was) / STEP
  }

  private fire(zap: boolean) {
    // A new press is remembered until it can fire, so a quick tap is never lost.
    if (zap && !this.held) this.wanted = true
    this.held = zap
    if (this.row >= TUNE.row) { if (this.wanted) this.stitch(); return } // holding on never wastes one: it takes a new press
    if (this.wait > 0 || !(zap || this.wanted)) return
    const fresh = this.wanted
    this.wanted = false
    if (!this.buttons) { if (fresh) this.tell({ type: 'dry' }); return }
    this.wait = TUNE.every; this.buttons--; this.tally.shots++
    this.shots.push({ id: ++this.ids, along: this.along + NOSE, across: this.across })
    this.tell({ type: 'zap' })
  }
  /** Slows down and waits for you, then loses patience. */
  private hover(s: Thing) {
    if (s.along > TUNE.stop) return
    s.waited += STEP; s.speed = s.waited < TUNE.stay ? TUNE.creep : PACE + 2
    if (s.aim > 0) {
      s.aim -= STEP
      if (s.aim > 0) return
      s.aim = -TUNE.again // a wait before the next lot
      for (const side of [-1, 0, 1]) this.pins.push({ id: ++this.ids, along: s.along - 1, across: s.across, aside: side * TUNE.spread })
      this.tell({ type: 'pins', saucer: s })
    } else if (s.aim < 0) s.aim = Math.min(0, s.aim + STEP)
    else if (s.along > this.along + TUNE.far && Math.abs(s.across - this.across) < TUNE.near) { s.aim = TUNE.warn; this.tell({ type: 'warn' }) }
  }
  /** Everything ahead on the strip, near enough to the line, comes undone. */
  private stitch() {
    this.wanted = false; this.row = 0; this.wait = TUNE.every; this.tally.stitches++
    this.tell({ type: 'stitch' })
    for (const s of [...this.saucers]) if (s.along > this.along && s.along <= LONG && Math.abs(s.across - this.across) <= TUNE.stitch) this.unpick(s)
  }
  private unpick(saucer: Thing) {
    this.saucers.splice(this.saucers.indexOf(saucer), 1); this.tally.unpicked++
    if (saucer.cargo !== 'none') this.loot.push({ ...saucer, id: ++this.ids, sort: 'loot', speed: FLOAT, line: saucer.across, sway: 0 })
    this.tell({ type: 'unpick', saucer, row: this.row })
  }

  private meet() {
    const near = (a: { along: number; across: number }, b: { along: number; across: number }, d: number) => Math.hypot(a.along - b.along, a.across - b.across) < d
    this.shots = this.shots.filter(shot => {
      const saucer = this.saucers.find(s => s.along <= LONG && near(s, shot, TUNE.target))
      if (saucer) {
        this.tally.hits++; this.row = Math.min(TUNE.row, this.row + 1)
        // A hovering one takes two.
        if (saucer.hover && !saucer.open) { saucer.open = true; this.tell({ type: 'open', saucer, row: this.row }) } else this.unpick(saucer)
        return false
      }
      const stopped = this.discs.some(d => d.along <= LONG + 2 && near(d, shot, d.size + TUNE.button))
      if (shot.along < LONG && !stopped) return true
      // Once the row is finished, a button that was already on its way can't spoil it.
      if (this.row < TUNE.row) this.row = 0
      this.tell({ type: stopped ? 'stop' : 'miss', along: shot.along, across: shot.across }); return false
    })
    this.loot = this.loot.filter(l => {
      if (l.along < -12) return false
      if (l.along > LONG || !near(l, this, TUNE.reach)) return true
      if (l.cargo === 'reel') { this.fuel = Math.min(TUNE.tank, this.fuel + TUNE.reel); this.dry = 0; this.ripped = false } else this.buttons = Math.min(TUNE.most, this.buttons + TUNE.tin)
      this.tell({ type: 'catch', loot: l }); return false
    })
    this.saucers = this.saucers.filter(s => s.along > -12); this.discs = this.discs.filter(d => d.along > -12)
    const pinned = this.pins.find(p => near(p, this, TUNE.soft + TUNE.prick))
    this.pins = this.pins.filter(p => p.along > -12 && p !== pinned)
    if (!this.safe && (pinned || this.saucers.some(s => near(s, this, TUNE.soft + TUNE.bump)) || this.discs.some(d => near(d, this, TUNE.soft + d.size)))) {
      this.fuel -= TUNE.hit; this.safe = TUNE.safe; this.row = 0; this.ripped = this.fuel <= 0
      this.tell({ type: 'hit' })
    }
  }
  private burn() {
    this.fuel = Math.max(0, this.fuel - STEP)
    if (this.fuel) return
    if (!this.dry) this.tell({ type: 'empty' })
    this.dry += STEP
    if (this.dry < TUNE.drift) return
    this.end = this.ripped ? 'hit' : this.buttons ? 'fuel' : 'buttons'
    this.tell({ type: 'end' })
  }
}
