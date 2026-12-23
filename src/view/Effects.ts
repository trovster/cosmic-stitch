import { BoxGeometry, Color, CylinderGeometry, DynamicDrawUsage, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three'
import type { BufferGeometry, Material } from 'three'
import { fabric } from './Fabric.ts'
import { hard, stuff } from './Props.ts'

const m = new Matrix4(), q = new Quaternion(), p = new Vector3(), s = new Vector3(), axis = new Vector3(), tint = new Color()
interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; turn: number; spin: number; life: number; age: number; size: number; grow: number; fall: number; ax: number }

/** A pool of small things that fly about and shrink away. */
class Bits {
  readonly mesh: InstancedMesh
  private bits: (Bit | undefined)[]
  private next = 0
  constructor(shape: BufferGeometry, material: Material, count: number) {
    this.mesh = new InstancedMesh(shape, material, count)
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    this.mesh.castShadow = true; this.mesh.frustumCulled = false
    this.bits = Array.from({ length: count })
    m.makeScale(0, 0, 0)
    for (let i = 0; i < count; i++) { this.mesh.setMatrixAt(i, m); this.mesh.setColorAt(i, tint.set('#fff')) }
  }
  add(color: string, bit: Partial<Bit>) {
    const i = this.next; this.next = (this.next + 1) % this.bits.length
    this.bits[i] = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, turn: Math.random() * 6, spin: (Math.random() - 0.5) * 9, life: 0.8, age: 0, size: 1, grow: 0, fall: 0, ax: Math.random() * 6, ...bit }
    this.mesh.setColorAt(i, tint.set(color)); this.mesh.instanceColor!.needsUpdate = true
  }
  update(dt: number) {
    this.bits.forEach((b, i) => {
      if (!b) return
      b.age += dt
      const drag = Math.exp(-dt * 1.4)
      b.vx *= drag; b.vy = b.vy * drag - b.fall * dt; b.vz *= drag
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.turn += b.spin * dt
      const t = b.age / b.life, k = t >= 1 ? 0 : b.size * (1 + b.grow * t) * Math.min(1, (1 - t) * 3)
      this.mesh.setMatrixAt(i, m.compose(p.set(b.x, b.y, b.z), q.setFromAxisAngle(axis.set(Math.sin(b.ax), Math.cos(b.ax), 0.6).normalize(), b.turn), s.setScalar(k)))
      if (t >= 1) this.bits[i] = undefined
    })
    this.mesh.instanceMatrix.needsUpdate = true
  }
  clear() { m.makeScale(0, 0, 0); this.bits.fill(undefined); for (let i = 0; i < this.bits.length; i++) this.mesh.setMatrixAt(i, m); this.mesh.instanceMatrix.needsUpdate = true }
}

const EMBERS = ['#ff4f6e', '#ff7d92', '#ff9a2e', '#ffc531', '#ffe27a']
const any = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)]!
/** Zigzags in a Cosmic Stitch, and how long each one is. */
const ZIGS = 34, ZIG = 1.5
interface Spot { x: number; y: number }

/** Everything small that flies about. Places are on the screen, in metres, and `way` points where Thimble does. */
export class Effects {
  readonly root = new Group()
  private scraps = new Bits(new BoxGeometry(0.42, 0.42, 0.09), fabric('felt', '#ffffff', { tile: 1 }), 150)
  private fluff = new Bits(stuff(new IcosahedronGeometry(0.4, 3), 0.07, 6), fabric('felt', '#ffffff', { tile: 1 }), 130)
  private buttons = new Bits(new CylinderGeometry(0.24, 0.24, 0.08, 16), hard('#fffffe', 0.25), 26)
  private bolt = new InstancedMesh(new BoxGeometry(1, 0.34, 0.2), hard('#d9fdff', 0.4, 0, 1.4), ZIGS)
  private sewn = 9
  private owed = 0

  constructor() { this.bolt.frustumCulled = false; this.bolt.visible = false; this.root.add(this.scraps.mesh, this.fluff.mesh, this.buttons.mesh, this.bolt) }
  clear() { this.scraps.clear(); this.fluff.clear(); this.buttons.clear(); this.sewn = 9; this.bolt.visible = false }

  /** The engine, for one frame. `x` and `y` are the end of the nozzle. */
  exhaust({ x, y }: Spot, way: Spot, dt: number) {
    this.owed += dt * 46
    while (this.owed > 1) {
      this.owed--
      const v = 9 + Math.random() * 6, spread = (Math.random() - 0.5) * 2.6
      this.scraps.add(any(EMBERS), { x: x + (Math.random() - 0.5) * 0.4, y: y + (Math.random() - 0.5) * 0.4, z: (Math.random() - 0.5) * 0.4, vx: -way.x * v + way.y * spread, vy: -way.y * v - way.x * spread, vz: (Math.random() - 0.5) * 2, life: 0.45 + Math.random() * 0.4, size: 0.7 + Math.random() * 0.8, grow: 0.5 })
      if (Math.random() < 0.34) this.fluff.add('#fff6e4', { x: x - way.x * 0.5, y: y - way.y * 0.5, z: -0.2, vx: -way.x * 7 + way.y * spread, vy: -way.y * 7 - way.x * spread, life: 0.7 + Math.random() * 0.4, size: 0.45, grow: 1.5 })
    }
  }
  cough({ x, y }: Spot, way: Spot) { for (let i = 0; i < 3; i++) this.fluff.add('#8d8894', { x, y, vx: -way.x * 4 + (Math.random() - 0.5) * 3, vy: -way.y * 4 + (Math.random() - 0.5) * 3, life: 0.7, size: 0.5, grow: 1.5 }) }
  /** Something bursts: stuffing, then scraps of whatever it was made of. */
  burst({ x, y }: Spot, colors: string[], many = 1) {
    for (let i = 0; i < 16 * many; i++) { const a = Math.random() * 7, v = 2 + Math.random() * 7; this.fluff.add(any(['#fffaf0', '#fff2dc', '#ffffff']), { x, y, z: 0.4, vx: Math.cos(a) * v - 2, vy: Math.sin(a) * v, vz: Math.random() * 4, life: 0.7 + Math.random() * 0.7, size: 0.5 + Math.random() * 0.8, grow: 0.3 }) }
    for (let i = 0; i < 12 * many; i++) { const a = Math.random() * 7, v = 5 + Math.random() * 9; this.scraps.add(any(colors), { x, y, z: 0.6, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: Math.random() * 4, life: 0.6 + Math.random() * 0.6, size: 0.5 + Math.random() * 0.6 }) }
  }
  /** Buttons spill out. */
  spill({ x, y }: Spot, count: number) { for (let i = 0; i < count; i++) { const a = Math.random() * 7, v = 4 + Math.random() * 6; this.buttons.add(any(['#ffc531', '#fdf3dd', '#6cc5f0']), { x, y, z: 0.9, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 1 + Math.random() * 3, life: 0.7, size: 0.7 + Math.random() * 0.6 }) } }
  /** A button bounces off something solid. */
  bounce({ x, y }: Spot, way: Spot) { this.buttons.add(any(['#ffc531', '#fdf3dd', '#6cc5f0']), { x, y, z: 0.6, vx: -way.x * 9 + (Math.random() - 0.5) * 9, vy: -way.y * 9 + (Math.random() - 0.5) * 9, vz: 3, life: 0.7, size: 1.2 }) }
  sparkle({ x, y }: Spot, color: string, count = 10) { for (let i = 0; i < count; i++) { const a = i / count * 6.28, v = 6 + Math.random() * 3; this.scraps.add(color, { x, y, z: 1, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.4 + Math.random() * 0.2, size: 0.4 }) } }
  /** The Cosmic Stitch: a zigzag from Thimble's nose, off the end of the picture. */
  stitch({ x, y }: Spot, way: Spot) {
    for (let i = 0; i < ZIGS; i++) {
      const side = i % 2 ? 1 : -1, along = (i + 0.5) * ZIG, angle = Math.atan2(way.y, way.x) + side * -1.13
      this.bolt.setMatrixAt(i, m.compose(p.set(x + way.x * along, y + way.y * along, 0.5), q.setFromAxisAngle(axis.set(0, 0, 1), angle), s.set(ZIG / Math.cos(1.13) + 0.25, 1, 1)))
    }
    this.bolt.instanceMatrix.needsUpdate = true; this.sewn = 0
  }
  update(dt: number) {
    this.scraps.update(dt); this.fluff.update(dt); this.buttons.update(dt)
    this.sewn += dt
    this.bolt.visible = this.sewn < 0.5
    // It's sewn on in a tenth of a second, and pulled out from the back.
    this.bolt.count = Math.min(ZIGS, Math.ceil(this.sewn * 340))
    this.bolt.position.z = this.sewn > 0.3 ? -(this.sewn - 0.3) * 6 : 0
  }
}
