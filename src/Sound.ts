import { lerp, mulberry32 } from './sim/Noise.ts'

const LOUD = 0.9
interface Layer { filter: BiquadFilterNode; gain: GainNode }

/** Every sound is synthesised, so there are no recordings to download. */
export class Sound {
  readonly ctx: BaseAudioContext
  private master: GainNode
  /** Single sounds go through here, to stand out over the engine. */
  private shots: GainNode
  private pink: AudioBuffer
  private roar: Layer
  private crackle: Layer
  private nextRattle = 0

  /** Create this inside the first press: iOS only lets sound start from a touch. */
  constructor(muted = false, ctx: BaseAudioContext = new AudioContext()) {
    this.ctx = ctx
    this.master = ctx.createGain(); this.master.gain.value = muted ? 0 : LOUD
    const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -12; limit.ratio.value = 7
    this.master.connect(limit).connect(ctx.destination)
    this.shots = ctx.createGain(); this.shots.gain.value = 2.3; this.shots.connect(this.master)
    this.pink = this.noise()
    this.roar = this.layer('lowpass', 240, 0.7)
    this.crackle = this.layer('bandpass', 1100, 0.6, 1.37)
  }
  /** Paul Kellet's pink noise filter, with the end blended into the start so the loop has no click. */
  private noise() {
    const { ctx } = this, buffer = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate), data = buffer.getChannelData(0), random = mulberry32(5)
    let a = 0, b = 0, c = 0
    for (let i = 0; i < data.length; i++) { const w = random() * 2 - 1; a = 0.99765 * a + w * 0.099046; b = 0.963 * b + w * 0.2965164; c = 0.57 * c + w * 1.0526913; data[i] = (a + b + c + w * 0.1848) * 0.16 }
    const fade = Math.floor(ctx.sampleRate / 5)
    for (let i = 0; i < fade; i++) data[data.length - fade + i] = lerp(data[data.length - fade + i]!, data[i]!, i / fade)
    return buffer
  }
  private layer(type: BiquadFilterType, frequency: number, q: number, rate = 1): Layer {
    const { ctx } = this, source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain()
    source.buffer = this.pink; source.loop = true; source.playbackRate.value = rate
    filter.type = type; filter.frequency.value = frequency; filter.Q.value = q; gain.gain.value = 0
    source.connect(filter).connect(gain).connect(this.master)
    source.start(0, Math.random() * 3)
    return { filter, gain }
  }
  setMuted(muted: boolean) { this.master.gain.setTargetAtTime(muted ? 0 : LOUD, this.ctx.currentTime, 0.04) }
  setActive(active: boolean) { if (this.ctx instanceof AudioContext) void (active ? this.ctx.resume() : this.ctx.suspend()).catch(() => {}) }

  /** The engine. Call it every frame. A low tank rattles. */
  hum(burn: number, low: boolean) {
    const t = this.ctx.currentTime
    this.roar.gain.gain.setTargetAtTime(burn * 0.3, t, 0.05); this.crackle.gain.gain.setTargetAtTime(burn * 0.09, t, 0.05)
    if (low && t > this.nextRattle) { this.nextRattle = t + 0.55; this.tick(1900, 0.07); this.tick(1500, 0.06, 0.08) }
  }

  /** One note that slides. */
  private hit(from: number, length: number, loud: number, type: OscillatorType = 'sine', to = from, wait = 0) {
    const { ctx } = this, t = ctx.currentTime + wait, o = ctx.createOscillator(), g = ctx.createGain()
    o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + length)
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + length)
    o.connect(g).connect(this.shots); o.start(t); o.stop(t + length + 0.02)
  }
  /** A burst of filtered noise that slides. */
  private swish(from: number, to: number, length: number, loud: number, q = 1, wait = 0, type: BiquadFilterType = 'bandpass') {
    const { ctx } = this, t = ctx.currentTime + wait, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain()
    s.buffer = this.pink; f.type = type; f.Q.value = q
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + length)
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + Math.min(0.02, length / 4)); g.gain.exponentialRampToValueAtTime(0.0001, t + length)
    s.connect(f).connect(g).connect(this.shots); s.start(t, Math.random() * 3); s.stop(t + length + 0.02)
  }
  private tick(pitch: number, loud: number, wait = 0) { this.hit(pitch, 0.03, loud, 'triangle', pitch * 0.7, wait) }

  /** A button leaves: a soft thup. */
  zap() { this.hit(420, 0.09, 0.26, 'triangle', 150); this.swish(1500, 500, 0.07, 0.3) }
  /** Click. Nothing in the tin. */
  dry() { this.tick(700, 0.16); this.tick(520, 0.14, 0.07) }
  /** A seam goes, on a note that climbs with the row. */
  unpick(row: number) {
    this.swish(900, 3200, 0.13, 0.7, 0.9); this.hit(150, 0.13, 0.4, 'sine', 60)
    if (row) { const f = [523, 587, 659, 784, 1047][row - 1]!; this.hit(f, 0.28, 0.2, 'triangle', f, 0.03) }
    if (row === 5) [1319, 1568, 2093].forEach((f, i) => this.hit(f, 0.4, 0.1, 'triangle', f, 0.12 + i * 0.06))
  }
  /** A button bounces off a bigger one. */
  clack() { this.tick(1200, 0.2); this.tick(860, 0.16, 0.05); this.tick(980, 0.08, 0.11) }
  /** A hovering saucer has seen you. */
  warn() { for (const wait of [0, 0.16, 0.32]) this.hit(740, 0.1, 0.13, 'square', 880, wait) }
  pins() { this.swish(3400, 1500, 0.16, 0.6, 2); for (let i = 0; i < 3; i++) this.hit(2100 - i * 200, 0.16, 0.08, 'sine', 1200, i * 0.03) }
  miss() { this.hit(210, 0.12, 0.1, 'triangle', 150) }
  /** A sewing machine, flat out. */
  stitch() {
    this.swish(500, 5200, 0.5, 1.2, 1.4); this.hit(90, 0.5, 0.6, 'sine', 45)
    for (let i = 0; i < 26; i++) { this.tick(1500 + (i % 2) * 700, 0.22, i * 0.021); this.hit(180 + i * 14, 0.03, 0.16, 'square', 120 + i * 14, i * 0.021) }
  }
  reel() { for (let i = 0; i < 14; i++) this.tick(900 + i * 110, 0.1, i * 0.018); this.hit(660, 0.3, 0.14, 'triangle', 990, 0.1) }
  tin() { for (let i = 0; i < 8; i++) this.tick(1300 + Math.random() * 1100, 0.14, i * 0.026 + Math.random() * 0.02) }
  record() { [523, 659, 784, 1047, 1319].forEach((f, i) => { this.hit(f, 0.45, 0.15, 'triangle', f, i * 0.085); this.hit(f * 2, 0.3, 0.05, 'sine', f * 2, i * 0.085) }) }
  /** Cloth rips. */
  rip() { this.swish(2400, 400, 0.3, 1.5, 0.8); this.hit(190, 0.22, 0.6, 'square', 45); for (let i = 0; i < 7; i++) this.tick(600 + Math.random() * 1200, 0.09, 0.05 + i * 0.03) }
  cough() { for (let i = 0; i < 3; i++) { this.hit(150 - i * 20, 0.12, 0.45, 'square', 60, i * 0.22); this.swish(500, 200, 0.12, 0.6, 0.8, i * 0.22) } }
  /** The boots leave the ground. */
  launch() { this.swish(240, 1500, 0.9, 1.3, 0.7); this.hit(70, 0.8, 0.6, 'sine', 150) }
  end() { for (let i = 0; i < 6; i++) this.hit(330 - i * 24, 0.13, 0.2 * (1 - i / 7), 'triangle', 520 - i * 50, 0.1 + i * 0.12) }
}
