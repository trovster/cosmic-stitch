import { clamp } from './Noise.ts'
import { LONG, PACE, WIDE, World } from './World.ts'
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
  soft: 0.6, bump: 1.1, target: 1.6, reach: 1.9, stitch: 2.7,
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
export interface Thing extends Coming { id: number; along: number }
export interface Shot { id: number; along: number; across: number }
export type End = 'fuel' | 'hit' | 'buttons'
export type Event =
  | { type: 'zap' } | { type: 'dry' } | { type: 'miss'; along: number; across: number } | { type: 'stitch' }
  | { type: 'unpick'; saucer: Thing; row: number } | { type: 'hit' } | { type: 'catch'; loot: Thing } | { type: 'empty' } | { type: 'end' }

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
      const thing = { ...coming, id: ++this.ids, along: LONG + (coming.at - this.distance) * coming.speed / PACE }
      ;(coming.sort === 'saucer' ? this.saucers : this.loot).push(thing)
    }
    this.fire(c.zap)
    for (const s of this.shots) s.along += TUNE.shot * STEP
    for (const t of [...this.saucers, ...this.loot]) t.along -= t.speed * STEP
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
  /** Everything ahead on the strip, near enough to the line, comes undone. */
  private stitch() {
    this.wanted = false; this.row = 0; this.wait = TUNE.every; this.tally.stitches++
    this.tell({ type: 'stitch' })
    for (const s of [...this.saucers]) if (s.along > this.along && s.along <= LONG && Math.abs(s.across - this.across) <= TUNE.stitch) this.unpick(s)
  }
  private unpick(saucer: Thing) {
    this.saucers.splice(this.saucers.indexOf(saucer), 1); this.tally.unpicked++
    if (saucer.cargo !== 'none') this.loot.push({ ...saucer, id: ++this.ids, sort: 'loot', speed: PACE - 1 })
    this.tell({ type: 'unpick', saucer, row: this.row })
  }

  private meet() {
    const near = (a: { along: number; across: number }, b: { along: number; across: number }, d: number) => Math.hypot(a.along - b.along, a.across - b.across) < d
    this.shots = this.shots.filter(shot => {
      const saucer = this.saucers.find(s => s.along <= LONG && near(s, shot, TUNE.target))
      if (saucer) { this.tally.hits++; this.row = Math.min(TUNE.row, this.row + 1); this.unpick(saucer); return false }
      if (shot.along < LONG) return true
      // Once the row is finished, a button that was already on its way can't spoil it.
      if (this.row < TUNE.row) this.row = 0
      this.tell({ type: 'miss', along: shot.along, across: shot.across }); return false
    })
    this.loot = this.loot.filter(l => {
      if (l.along < -12) return false
      if (l.along > LONG || !near(l, this, TUNE.reach)) return true
      if (l.cargo === 'reel') { this.fuel = Math.min(TUNE.tank, this.fuel + TUNE.reel); this.dry = 0; this.ripped = false } else this.buttons = Math.min(TUNE.most, this.buttons + TUNE.tin)
      this.tell({ type: 'catch', loot: l }); return false
    })
    this.saucers = this.saucers.filter(s => s.along > -12)
    if (!this.safe && this.saucers.some(s => near(s, this, TUNE.soft + TUNE.bump))) {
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
