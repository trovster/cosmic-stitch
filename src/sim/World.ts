import { clamp, lerp, mulberry32 } from './Noise.ts'

/** The strip, in metres. `along` goes from 0 at the back to LONG at the front, and `across` from -WIDE / 2 to WIDE / 2. */
export const LONG = 22
export const WIDE = 16
/** Metres a second. It never changes, so fuel is simply time. */
export const PACE = 8
/** Free loot comes this often, a reel and a tin in turn. */
export const FREE = 120
/** No saucers before this, and nothing gets any harder after that. */
const FIRST = 25, HARD = 2400

export type Cargo = 'reel' | 'tin' | 'none'
/** Something on its way. `at` is how far you have come when it reaches the front of the strip. */
export interface Coming { sort: 'saucer' | 'loot'; at: number; across: number; speed: number; cargo: Cargo }

/** What comes along. The same seed always sends the same things. */
export class World {
  private saucers: () => number
  private loot: () => number
  private saucer: Coming
  private free: Coming
  private count = 0

  constructor(seed: number, from = 0) {
    this.saucers = mulberry32(seed); this.loot = mulberry32(seed ^ 0x5eed)
    this.saucer = this.nextSaucer(FIRST); this.free = this.nextFree()
    if (from) this.take(from)
  }
  private nextSaucer(at: number): Coming {
    const r = this.saucers, hard = clamp(at / HARD, 0, 1), luck = r(), reels = lerp(0.5, 0.24, hard)
    return { sort: 'saucer', at, across: (r() - 0.5) * (WIDE - 3.4), speed: PACE + lerp(1, 4, hard), cargo: luck < reels ? 'reel' : luck < reels + lerp(0.27, 0.22, hard) ? 'tin' : 'none' }
  }
  private nextFree(): Coming {
    const r = this.loot, side = r() < 0.5 ? -1 : 1
    return { sort: 'loot', at: ++this.count * FREE, across: side * (3.5 + r() * 3), speed: PACE - 1, cargo: this.count % 2 ? 'reel' : 'tin' }
  }
  /** Everything that reaches the strip before `distance`, once each. */
  take(distance: number) {
    const things: Coming[] = []
    while (this.saucer.at < distance) { const { at } = this.saucer; things.push(this.saucer); this.saucer = this.nextSaucer(at + lerp(15, 9, clamp(at / HARD, 0, 1)) * (0.7 + 0.6 * this.saucers())) }
    while (this.free.at < distance) { things.push(this.free); this.free = this.nextFree() }
    return things
  }
}
