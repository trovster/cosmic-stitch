import { clamp, smooth } from '../sim/Noise.ts'

const W = 260, H = 46, MID = 19

/** The fuel gauge: a zip that comes undone from the right as the tank empties. */
export class Zip {
  private c: CanvasRenderingContext2D
  private canvas: HTMLCanvasElement
  private shown = -1

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    canvas.width = W * 3; canvas.height = H * 3
    this.c = canvas.getContext('2d')!; this.c.scale(3, 3)
  }
  /** `level` is 1 for a full tank. */
  draw(level: number, time: number, calm: boolean) {
    const low = level < 0.25, shake = low && level > 0 && !calm ? Math.sin(time * 50) * 1.1 : 0, now = level + shake * 1e-3 + (low ? 10 : 0)
    if (Math.abs(now - this.shown) < 0.0008) return
    this.shown = now
    const { c } = this, s = 17 + clamp(level, 0, 1) * (W - 36), tape = low ? '#e8343f' : '#ff8a2a'
    const open = (x: number) => 12 * smooth(0, 62, x - s)
    this.canvas.setAttribute('aria-valuenow', String(Math.round(level * 100)))
    c.clearRect(0, 0, W, H); c.save(); c.translate(0, shake)
    c.shadowColor = 'rgb(0 0 0 / 0.4)'; c.shadowBlur = 5; c.shadowOffsetY = 2
    for (const way of [-1, 1]) {
      c.fillStyle = tape; c.beginPath(); c.moveTo(3, MID)
      for (let x = 3; x <= W - 3; x += 4) c.lineTo(x, MID + way * open(x))
      for (let x = W - 3; x >= 3; x -= 4) c.lineTo(x, MID + way * (open(x) * 0.55 + 12))
      c.closePath(); c.fill()
    }
    c.shadowColor = 'transparent'
    c.strokeStyle = 'rgb(255 240 215 / 0.85)'; c.lineWidth = 1.2; c.setLineDash([5, 4])
    for (const way of [-1, 1]) { c.beginPath(); for (let x = 7; x <= W - 6; x += 4) c.lineTo(x, MID + way * (open(x) * 0.6 + 9.2)); c.stroke() }
    c.setLineDash([])
    // The teeth meet in the middle where it is done up.
    for (let i = 0; i < 62; i++) {
      const x = 7 + i * 4, way = i % 2 ? 1 : -1, y = MID + way * open(x), g = c.createLinearGradient(0, y - 3, 0, y + 3)
      g.addColorStop(0, '#fff1bd'); g.addColorStop(0.5, '#f0b63a'); g.addColorStop(1, '#a86d14')
      c.fillStyle = g; c.beginPath(); c.roundRect(x - 1.5, y + (way > 0 ? -2.4 : -3.6), 3, 6, 1.2); c.fill()
    }
    // The slider and its pull.
    const metal = c.createLinearGradient(0, MID - 9, 0, MID + 9)
    metal.addColorStop(0, '#fff6d2'); metal.addColorStop(0.45, '#f5c044'); metal.addColorStop(1, '#a4660f')
    c.shadowColor = 'rgb(0 0 0 / 0.45)'; c.shadowBlur = 4; c.shadowOffsetY = 2
    c.fillStyle = metal; c.beginPath(); c.moveTo(s - 9, MID - 5); c.quadraticCurveTo(s, MID - 11, s + 9, MID - 9); c.lineTo(s + 9, MID + 9); c.quadraticCurveTo(s, MID + 11, s - 9, MID + 5); c.closePath(); c.fill()
    c.beginPath(); c.roundRect(s - 4.5, MID + 3, 9, 20, 4.5); c.roundRect(s - 1.8, MID + 14, 3.6, 5.5, 1.8); c.fill('evenodd')
    c.restore()
  }
}
