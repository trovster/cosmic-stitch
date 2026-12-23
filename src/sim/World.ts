import { clamp, lerp, mulberry32 } from './Noise.ts'

/** The strip, in metres. `along` goes from 0 at the back to LONG at the front, and `across` from -WIDE / 2 to WIDE / 2. */
export const LONG = 22
export const WIDE = 16
/** Metres a second. It never changes, so fuel is simply time. */
export const PACE = 8
/** Loot is slower than anything else, so that you have time to go and get it. */
export const FLOAT = PACE - 2.5
/** Free loot comes this often, a reel and a tin in turn. */
export const FREE = 120
/** No saucers before this, and nothing gets any harder after that. */
const FIRST = 25, HARD = 2400
/** The share of saucers with fuel, and with buttons, at the start and at the hardest. This decides how long a good run lasts: see the bots in tests/. */
export const SHARE: { reels: [number, number]; tins: [number, number] } = { reels: [0.5, 0.34], tins: [0.27, 0.24] }

/** Where each new thing first turns up. */
export const NEW = { swing: 300, buttons: 700, convoy: 1200, hover: 2000 }

export type Cargo = 'reel' | 'tin' | 'none'
/** Something on its way. `at` is how far you have come when it reaches the front of the strip. */
export interface Coming {
  sort: 'saucer' | 'loot' | 'button'; at: number; speed: number; cargo: Cargo
  /** It weaves by `sway` metres to each side of `line`, in step with how far along it is, so a convoy follows its leader. */
  line: number; sway: number; phase: number
  /** Stops ahead of you, and has pins. */
  hover: boolean
  /** From the middle to the edge. Only big buttons need it. */
  size: number
}
const BEND = 0.3
/** How far across something is, when it's this far along. */
export const track = (t: { line: number; sway: number; phase: number }, along: number) => t.line + t.sway * Math.sin(along * BEND + t.phase)

/** What comes along. The same seed always sends the same things. */
export class World {
  private saucers: () => number
  private loot: () => number
  private discs: () => number
  private next = { saucer: FIRST, loot: FREE, button: NEW.buttons }
  private last = 0
  /** Where the latest convoy ends. */
  private tail = 0
  /** No more hovering ones before this, so there's only ever one to watch. */
  private quiet = 0
  private ready: Coming[] = []

  constructor(seed: number, from = 0) {
    this.saucers = mulberry32(seed); this.loot = mulberry32(seed ^ 0x5eed); this.discs = mulberry32(seed ^ 0xb077)
    if (from) { this.take(from); this.ready = [] }
  }
  private saucer() {
    const r = this.saucers, { saucer: at } = this.next, { last } = this, hard = clamp(at / HARD, 0, 1), speed = PACE + lerp(1, 4, hard), gap = lerp(15, 9, hard) * (0.7 + 0.6 * r())
    const luck = r(), reels = lerp(...SHARE.reels, hard), cargo: Cargo = luck < reels ? 'reel' : luck < reels + lerp(...SHARE.tins, hard) ? 'tin' : 'none'
    // Whatever is new always comes first, on its own. After that it's a mixture.
    const fresh = (place: number) => last < place && at >= place, pick = r()
    const kind = fresh(NEW.hover) || (at > NEW.hover && at > this.quiet && pick < 0.2) ? 'hover' : fresh(NEW.convoy) || (at > NEW.convoy && pick > 0.9) ? 'convoy' : fresh(NEW.swing) || (at > NEW.swing && pick < 0.55) ? 'swing' : 'drift'
    const sway = kind === 'convoy' ? 2.2 + r() : kind === 'swing' ? 1.6 + 1.6 * r() : 0, room = WIDE / 2 - 1.7 - sway, line = (r() * 2 - 1) * room, phase = r() * 6.28
    const one = { sort: 'saucer' as const, at, speed, cargo, line, sway, phase, hover: kind === 'hover', size: 1.5 }
    this.last = at; this.next.saucer = at + gap
    if (one.hover) this.quiet = at + 80
    if (kind !== 'convoy') { this.ready.push(one); return }
    // Five, nose to tail. One has fuel and one has buttons.
    for (let i = 0; i < 5; i++) this.ready.push({ ...one, at: at + i * 3.7 * PACE / speed, cargo: i === 1 ? 'reel' : i === 3 ? 'tin' : 'none' })
    this.tail = at + 5 * 3.7 * PACE / speed
    this.next.saucer = this.tail + gap * 2
  }
  private free() {
    const r = this.loot, { loot: at } = this.next
    this.ready.push({ sort: 'loot', at, speed: FLOAT, cargo: at / FREE % 2 ? 'reel' : 'tin', line: (r() < 0.5 ? -1 : 1) * (3.5 + r() * 3), sway: 0, phase: 0, hover: false, size: 0.6 })
    this.next.loot += FREE
  }
  private button() {
    // Nothing gets in the way of a convoy: there would be nowhere left to go.
    const planned = this.next.button
    this.next.button = Math.max(this.next.button, this.tail + 12)
    // Nor of loose loot, which could float along beside it, out of reach.
    const loose = Math.round(this.next.button / FREE) * FREE
    if (Math.abs(this.next.button - loose) < 14) this.next.button = loose + 14
    if (this.next.button > planned) return // its turn will come again
    const r = this.discs, { button: at } = this.next, size = 1.3 + r() * 0.7
    this.ready.push({ sort: 'button', at, speed: PACE - 1 + r() * 2, cargo: 'none', line: (r() * 2 - 1) * (WIDE / 2 - size), sway: 0, phase: r() * 6.28, hover: false, size })
    this.next.button += lerp(48, 30, clamp((at - NEW.buttons) / (HARD - NEW.buttons), 0, 1)) * (0.7 + 0.6 * r())
  }
  /** Everything that reaches the strip before `distance`, once each. */
  take(distance: number) {
    const { next } = this
    // Strictly in order, because each looks at what came before it.
    for (;;) {
      const at = Math.min(next.saucer, next.loot, next.button)
      if (at >= distance) break
      if (at === next.saucer) this.saucer(); else if (at === next.loot) this.free(); else this.button()
    }
    const { ready } = this
    this.ready = []
    return ready
  }
}
