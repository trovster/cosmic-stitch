import { STEP } from './sim/Run.ts'
import type { Controls } from './sim/Run.ts'
import { toStrip } from './view/Turn.ts'
import type { Way } from './view/Turn.ts'

const KEYS: Record<string, [x: number, y: number]> = { ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] }
/** Metres a second for the keys, and how much further than the thumb Thimble goes. */
const SPEED = 15, GAIN = 1.5
interface Actions { /** Space or Enter, for starting. */ press(): void; pause(): void; mute(): void; /** The first touch. */ touched(): void }

/** Keys and thumbs. Each is its own source, so letting go of one never lets go of another. */
export class Input {
  way: Way = 'right'
  /** Metres for each pixel, so that Thimble keeps up with the thumb. */
  scale = 0.04
  private keys = new Map<string, [number, number]>()
  private zaps = new Set<string>()
  /** A tap that was too quick for a step to see is remembered until one does. */
  private tapped = false
  private thumb?: { id: number; x: number; y: number }
  private pull = { x: 0, y: 0 }
  private zapper: HTMLElement
  private controller = new AbortController()

  /** `zone` is the area that thumbs can use: a drag that starts on the left half steers, and the right half zaps. */
  constructor(zone: HTMLElement, act: Actions) {
    this.zapper = zone.querySelector('.zap')!
    const options = { signal: this.controller.signal }
    addEventListener('keydown', e => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const start = e.code === 'Space' || e.code === 'Enter', key = KEYS[e.code]
      if (key) { e.preventDefault(); this.keys.set(e.code, key) }
      // Both press whichever button has the focus.
      else if (start && !(e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible'))) { e.preventDefault(); if (e.repeat) return; if (e.code === 'Space') this.zap('Space'); act.press() }
      else if (e.repeat) return
      else if (e.code === 'KeyP' || e.code === 'Escape') act.pause()
      else if (e.code === 'KeyM') act.mute()
    }, options)
    addEventListener('keyup', e => { this.keys.delete(e.code); this.rest(e.code) }, options)
    addEventListener('blur', () => this.clear(), options)
    addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') act.touched() }, options)

    zone.addEventListener('pointerdown', e => {
      if (e.button) return
      e.preventDefault()
      zone.setPointerCapture(e.pointerId)
      const box = zone.getBoundingClientRect()
      if (e.clientX - box.left > box.width / 2) this.zap(`p${e.pointerId}`)
      else this.thumb = { id: e.pointerId, x: e.clientX, y: e.clientY }
    }, options)
    zone.addEventListener('pointermove', e => {
      const { thumb } = this
      if (thumb?.id !== e.pointerId) return
      this.pull.x += e.clientX - thumb.x; this.pull.y -= e.clientY - thumb.y
      thumb.x = e.clientX; thumb.y = e.clientY
    }, options)
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) zone.addEventListener(type, e => { this.rest(`p${e.pointerId}`); if (this.thumb?.id === e.pointerId) this.thumb = undefined }, options)
    zone.addEventListener('contextmenu', e => e.preventDefault(), options)
  }
  private zap(source: string) { this.zaps.add(source); this.tapped = true; this.zapper.classList.add('held') }
  private rest(source: string) { this.zaps.delete(source); this.zapper.classList.toggle('held', this.zaps.size > 0) }
  /** What Thimble does in the next step. A thumb's movement is only given once. */
  read(): Controls {
    let x = 0, y = 0
    for (const [kx, ky] of this.keys.values()) { x += kx; y += ky }
    const k = SPEED * STEP / (Math.hypot(x, y) || 1), drag = this.scale * GAIN, zap = this.zaps.size > 0 || this.tapped
    const steer = toStrip(this.way, x * k + this.pull.x * drag, y * k + this.pull.y * drag)
    this.pull = { x: 0, y: 0 }; this.tapped = false
    return { ...steer, zap }
  }
  clear() { this.keys.clear(); this.zaps.clear(); this.tapped = false; this.thumb = undefined; this.pull = { x: 0, y: 0 }; this.zapper.classList.remove('held') }
  dispose() { this.controller.abort() }
}
