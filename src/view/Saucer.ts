import { CanvasTexture, CapsuleGeometry, CylinderGeometry, EquirectangularReflectionMapping, Group, IcosahedronGeometry, SRGBColorSpace, SphereGeometry, TorusGeometry } from 'three'
import type { Cargo } from '../sim/World.ts'
import { Maker, ball, cloth, cord, hard, hem, lathe, stuff } from './Props.ts'
import { plain } from './Fabric.ts'

/** How far what it's carrying hangs below it. */
export const DROP = 1.55
const CREAM = '#fdf3dd', TAU = Math.PI * 2
const once = <T>(make: () => T) => { let made: T | undefined; return () => (made ??= make()) }
/** Four holes, with thread crossed through them. */
const holes = (r: number, at: number, thick: number, z: number) => [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, y]) => new CylinderGeometry(r, r, thick, 10).rotateX(Math.PI / 2).translate(x! * at, y! * at, z))
const button = (color: string) => new Maker()
  .add(hard(color, 0.25), lathe([[0, -0.04], [0.3, -0.04], [0.34, 0], [0.33, 0.06], [0.27, 0.07], [0.24, 0.04], [0, 0.04]], 26).rotateX(Math.PI / 2))
  .add(hard('#3a2440', 0.8), ...holes(0.04, 0.085, 0.11, 0)).build()

/** A wooden spool of orange thread, the colour of the fuel zip. */
const reel = once(() => new Maker()
  .add(cloth('wood', '#e2b678', 1), new CylinderGeometry(0.62, 0.62, 0.16, 28).translate(0, 0.52, 0), new CylinderGeometry(0.62, 0.62, 0.16, 28).translate(0, -0.52, 0), new CylinderGeometry(0.2, 0.2, 1.2, 12))
  .add(cloth('cord', '#ff8a2a', 2, 0.25), new CylinderGeometry(0.5, 0.5, 0.88, 28), cord([[0.3, -0.3, 0.42], [0.62, -0.5, 0.42], [0.66, -0.85, 0.3], [0.88, -1.05, 0.2]], 0.035)).build())
/** A round blue tin, with a button on the front. */
const tin = once(() => new Maker()
  .add(hard('#3f8fd0', 0.3, 0.35, 0.15), new CylinderGeometry(0.62, 0.62, 0.8, 30).translate(0, -0.1, 0))
  .add(hard('#cfe9fb', 0.3, 0.4), new CylinderGeometry(0.67, 0.67, 0.22, 30).translate(0, 0.38, 0))
  .add(hard('#ffc531', 0.3), new CylinderGeometry(0.27, 0.27, 0.1, 22).rotateX(Math.PI / 2).translate(0, -0.12, 0.62))
  .add(hard('#3a2440', 0.8), ...holes(0.035, 0.08, 0.12, 0.63).map(g => g.translate(0, -0.12, 0))).build())
export const cargo = (kind: Cargo) => (kind === 'reel' ? reel : tin)().clone()

const COLORS = ['#ffc531', CREAM, '#6cc5f0'], shots = COLORS.map(c => once(() => button(c)))
export const shot = (id: number) => { const b = shots[id % shots.length]!().clone(); b.scale.setScalar(1.35); return b }

/** A giant coat button, 1 m from the middle to the edge. The colours are ones that nothing worth having comes in. */
const COATS = [['#7d4a35', '#e8c79a'], ['#6f76b8', '#e4e6fa'], ['#7c6f5c', '#f3e6cc']] as const
const coats = COATS.map(([color, thread]) => once(() => new Maker()
  .add(hard(color, 0.28, 0, 0.12), lathe([[0, -0.14], [0.86, -0.14], [0.97, -0.06], [1, 0.05], [0.95, 0.17], [0.86, 0.2], [0.76, 0.17], [0.7, 0.07], [0, 0.05]], 44).rotateX(Math.PI / 2))
  .add(hard('#170d12', 0.9), ...holes(0.115, 0.215, 0.04, 0.045))
  .add(cloth('cord', thread, 3, 0.1), ...[1, -1].map(s => cord([[-0.215, -0.215 * s, 0], [-0.12, -0.12 * s, 0.13], [0.12, 0.12 * s, 0.13 + s * 0.03], [0.215, 0.215 * s, 0]], 0.055)), cord([[0.215, 0.215, 0.05], [0.42, 0.3, 0.2], [0.62, 0.62, 0.27], [1.02, 0.7, 0.22], [1.28, 0.98, 0.1]], 0.035)).build()))
export const coat = (id: number, size: number) => { const b = coats[id % coats.length]!().clone(); b.scale.setScalar(size); return new Group().add(b) }

/** A dressmaker's pin. It points down. */
const needle = once(() => new Maker().add(polished(), new CylinderGeometry(0.05, 0.012, 1.15, 8)).add(hard('#ff5a4a', 0.2, 0, 0.45), ball(0.17, 16).translate(0, 0.6, 0)).build())
export const pin = () => needle().clone()

/** Polished tin needs something to reflect: a workbench at night, with a lamp and a window. */
const polished = once(() => {
  const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 128
  const c = canvas.getContext('2d')!, sky = c.createLinearGradient(0, 0, 0, 128)
  for (const [at, color] of [[0, '#8fa3ae'], [0.22, '#6d8794'], [0.44, '#c8dbe3'], [0.5, '#3d5a68'], [0.56, '#1c303c'], [0.8, '#35505e'], [1, '#7e9dab']] as const) sky.addColorStop(at, color)
  c.fillStyle = sky; c.fillRect(0, 0, 256, 128); c.filter = 'blur(5px)'; c.fillStyle = '#fff'
  for (const [x, y, w, h] of [[30, 26, 34, 22], [150, 34, 14, 26], [215, 20, 22, 16]] as const) c.fillRect(x, y, w, h)
  const envMap = new CanvasTexture(canvas); envMap.mapping = EquirectangularReflectionMapping; envMap.colorSpace = SRGBColorSpace
  return plain('#dfe6ec', { roughness: 0.22, metalness: 0.95, envMap, envMapIntensity: 1.1 })
})
const LID: [number, number][] = [[0, 0.02], [1.5, 0.02], [1.53, 0.05], [1.49, 0.09], [1.18, 0.18], [1.13, 0.235], [1.06, 0.23], [0.84, 0.3], [0, 0.32]]
const BASE: [number, number][] = [[0, -0.46], [0.4, -0.44], [0.47, -0.37], [0.55, -0.385], [1.05, -0.24], [1.1, -0.18], [1.16, -0.185], [1.49, -0.07], [1.53, -0.03], [1.5, 0], [0, 0]]
const STITCHES = 24
const thread = () => cloth('cord', CREAM, 4, 0.12)
/** Thick stitches over the edge, all round or only as far as the half on the left. */
const rim = (from = 0) => [hem(1.5, 0, STITCHES, 0.21, 0.052, false, 0, from)]

/** The alien under its glass. It's having a nice time, until it isn't. The glass is a dome on the saucer, and a `sealed` ball once it's off. */
function rider(maker: Maker, shocked = false, sealed = false) {
  const green = cloth('felt', '#6fce4a', 2, 0.18), dark = hard('#0a0f22', 0.15), eye = shocked ? 1.22 : 1
  maker.add(green, stuff(ball(0.42, 26).scale(1, 1.1, 0.95), 0.015, 6).translate(0, 0.64, 0), ...[-1, 1].flatMap(s => [
    cord([[s * 0.13, 0.98, 0], [s * 0.2, 1.14, 0], [s * (shocked ? 0.24 : 0.33), shocked ? 1.27 : 1.22, 0.03]], 0.028), ball(0.068, 12).translate(s * (shocked ? 0.24 : 0.33), shocked ? 1.29 : 1.23, 0.03),
    ball(0.1, 12).scale(1, 1.25, 0.7).translate(s * (shocked ? 0.47 : 0.36), shocked ? 0.86 : 0.41, shocked ? 0.28 : 0.42),
  ]))
  maker.add(dark, ...[-1, 1].map(s => ball(0.14, 18).scale(0.86 * eye, 1.22 * eye, 0.5).rotateZ(s * 0.3).translate(s * 0.175, 0.7, 0.355)))
  maker.add(hard('#ffffff', 0.3, 0, 0.7), ...[-1, 1].flatMap(s => [ball(0.036, 8).translate(s * 0.175 - 0.035, 0.775, 0.425), ball(0.018, 6).translate(s * 0.175 + 0.04, 0.64, 0.425)]))
  maker.add(dark, shocked ? new TorusGeometry(0.05, 0.022, 8, 16).translate(0, 0.44, 0.385) : cord([[-0.08, 0.47, 0.385], [0, 0.435, 0.4], [0.08, 0.47, 0.385]], 0.016))
  // A see-through shell with a highlight. Real refraction would mean drawing everything twice.
  maker.add(plain('#dff8ff', { roughness: 0.06, transparent: true, opacity: 0.2, depthWrite: false, emissive: '#9fe4ff', emissiveIntensity: 0.12 }), sealed ? ball(0.86, 40).translate(0, 0.62, 0) : new SphereGeometry(0.78, 34, 16, 0, TAU, 0, Math.PI / 2).scale(1, 1.36, 1).translate(0, 0.29, 0))
  const shine = (from: number, long: number, thick: number) => cord(Array.from({ length: 7 }, (_, i) => { const a = from + long * i / 6; return (sealed ? [-0.76 * Math.cos(a - 0.3), 0.62 + 0.76 * Math.sin(a - 0.3), 0.36] : [-0.66 * Math.cos(a), 0.31 + 0.95 * Math.sin(a), 0.36]) as [number, number, number] }), thick)
  maker.add(plain('#ffffff', { transparent: true, opacity: 0.75, depthWrite: false, emissive: '#ffffff', emissiveIntensity: 0.6 }), shine(0.5, 0.55, 0.034), shine(1.2, 0.1, 0.03))
  return sealed ? maker : maker.add(thread(), new TorusGeometry(0.79, 0.06, 9, 40).rotateX(Math.PI / 2).translate(0, 0.31, 0))
}
const whole = once(() => rider(new Maker().add(polished(), lathe(LID, 48), lathe(BASE, 48)).add(cloth('felt', '#c33d52', 1.5), new TorusGeometry(1.5, 0.045, 8, 52).rotateX(Math.PI / 2)).add(thread(), ...rim())).build())
/** Half the seam has gone, the lid is up on one side, and the stuffing is coming out. */
const half = once(() => {
  const lid = rider(new Maker().add(polished(), lathe(LID, 48)), true).build(), root = new Maker().add(polished(), lathe(BASE, 48)).add(thread(), ...rim(STITCHES / 2))
    .add(cloth('felt', '#fff6e4', 1.5, 0.1), ...Array.from({ length: 9 }, (_, i) => { const a = 0.15 + i * 0.3; return stuff(new IcosahedronGeometry(0.2 + (i % 3) * 0.05, 3), 0.05, 7).translate(Math.sin(a) * 1.28, 0.12 + (i % 2) * 0.09, Math.cos(a) * 1.28) })).build()
  lid.position.set(-0.12, 0.1, 0); lid.rotation.z = 0.24
  return root.add(lid)
})
/** The three pins it's about to fire, along the way it's facing. */
export interface Ship { whole: Group; half: Group; pins: Group }
/** A saucer with what it's carrying on a thread. It's always level, whichever way you fly. */
export function saucer(kind: Cargo, hover: boolean): Group {
  const root = new Group(), ship: Ship = { whole: whole().clone(), half: hover ? half().clone() : new Group(), pins: new Group() }
  if (hover) for (const side of [-1, 0, 1]) { const p = pin(); p.position.x = side * 0.8; p.rotation.z = side * 0.33; ship.pins.add(p) }
  root.add(ship.whole, ship.half, ship.pins); root.userData = ship
  if (kind !== 'none') {
    const load = cargo(kind); load.position.y = -DROP; load.scale.setScalar(0.86)
    root.add(load, new Maker().add(hard('#e9dfc8', 0.9), new CylinderGeometry(0.03, 0.03, DROP - 0.8, 6).translate(0, -DROP / 2 - 0.02, 0)).build(false))
  }
  return root
}

const lid = once(() => new Maker().add(polished(), lathe(LID, 40)).add(thread(), hem(1.46, 0.02, 9, 0.15, 0.05, false, 0.5)).build())
const base = once(() => new Maker().add(polished(), lathe(BASE, 40)).add(cloth('felt', '#c33d52', 1.5), new TorusGeometry(1.49, 0.045, 8, 44).rotateX(Math.PI / 2)).build())
const bubble = once(() => rider(new Maker().add(cloth('felt', '#6fce4a', 2, 0.18), new CapsuleGeometry(0.2, 0.2, 4, 12).translate(0, 0.2, 0)), true, true).build())
/** How many can be coming apart at once, and how long each takes. */
const WRECKS = 8, LAST = 1.9
/** Nothing is blown up: the seam goes, two plates fall apart, and the glass floats off as a whole bubble with a surprised alien sealed inside. */
export class Wrecks {
  readonly root = new Group()
  private list = Array.from({ length: WRECKS }, (_, i) => { const parts = [lid().clone(), base().clone(), bubble().clone()]; this.root.add(...parts); return { parts, x: 0, y: 0, vx: 0, vy: 0, age: LAST, phase: i } })
  private next = 0
  constructor() { this.update(0) }
  clear() { for (const w of this.list) w.age = LAST; this.update(0) }
  /** `vx` and `vy` are how the saucer was moving. */
  add(at: { x: number; y: number }, vx: number, vy: number) { Object.assign(this.list[this.next]!, { ...at, vx, vy, age: 0 }); this.next = (this.next + 1) % WRECKS }
  update(dt: number) {
    for (const w of this.list) {
      w.age += dt
      const t = w.age, left = t < LAST, size = Math.min(1, (LAST - t) * 3), [top, bottom, glass] = w.parts as [Group, Group, Group]
      for (const p of w.parts) { p.visible = left; if (left) p.scale.setScalar(Math.max(0.001, size)) }
      if (!left) continue
      const x = w.x + w.vx * t * 0.6, y = w.y + w.vy * t * 0.6
      top.position.set(x - 2.6 * t, y + 3.4 * t - 4 * t * t, 0.8 * t); top.rotation.set(1.6 * t, 0, 2.6 * t)
      bottom.position.set(x + 2.2 * t, y - 1.8 * t - 4 * t * t, 0.6 * t); bottom.rotation.set(-1.2 * t, 0, -2.2 * t)
      glass.position.set(x + 0.3 * Math.sin(t * 4 + w.phase), y + 0.1 + 2.9 * t, 0.9); glass.rotation.set(0.15, 0, 0.25 * Math.sin(t * 5 + w.phase))
    }
  }
}
