import { BoxGeometry, BufferGeometry, Color, CylinderGeometry, ExtrudeGeometry, Group, Mesh, MeshStandardMaterial, Shape, SphereGeometry, TorusGeometry } from 'three'
import type { Object3D } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { fabric } from './Fabric.ts'
import { Maker, ball, cloth, cut, hard, hem, lathe, seam, stuff } from './Props.ts'

const TAU = Math.PI * 2
const PINK = '#f0397a', CREAM = '#fdf3dd', NAVY = '#17203f'
export type Mood = 'open' | 'wide' | 'happy' | 'blink' | 'dizzy'
/** Where the window sits on the body. */
const FACE = { y: 1.74, z: 0.87, tip: -0.1 }

/** A stuffed fin, cut from thick felt with a line of stitches. */
function fin(side: 1 | -1) {
  const shape = new Shape()
  shape.moveTo(0.5, 1.5); shape.bezierCurveTo(0.95, 1.35, 1.32, 1, 1.36, 0.52); shape.bezierCurveTo(1.37, 0.36, 1.2, 0.34, 1.12, 0.46); shape.bezierCurveTo(0.98, 0.68, 0.8, 0.74, 0.5, 0.74)
  const felt = cut(shape, 0.3, 0.1), thread = seam([[0.72, 1.3, 0.16], [1, 1.1, 0.16], [1.2, 0.78, 0.16], [1.26, 0.52, 0.16]], 0.17, 0.028)
  return side > 0 ? [felt, thread] : [felt.rotateY(Math.PI), seam([[-0.72, 1.3, 0.16], [-1, 1.1, 0.16], [-1.2, 0.78, 0.16], [-1.26, 0.52, 0.16]], 0.17, 0.028)]
}

/** The rocket: a knitted body with felt nose, fins and boots, and somebody looking out. It stands on y = 0. */
export class Rocket {
  readonly root = new Group()
  /** Everything that leans, squashes and shakes. */
  private body = new Group()
  private legs: Group[] = []
  private eyes = new Map<Mood, Object3D>()
  private flames: Mesh[] = []
  private pennant: Object3D
  private row: Mesh[] = []
  private out = 1
  private squash = 0
  private spring = 0
  private mood: Mood = 'open'
  private blink = 2

  constructor() {
    const knit = fabric('knit', '#fff8e8', { emissive: new Color('#ffeecb'), emissiveIntensity: 0.13 }), pink = cloth('felt', PINK, 1.2), cream = cloth('felt', CREAM, 2), yellow = cloth('felt', '#ffc531', 2)
    const shell = lathe([[0.02, 0.62], [0.42, 0.62], [0.62, 0.78], [0.8, 1.1], [0.88, 1.5], [0.86, 1.9], [0.76, 2.25], [0.6, 2.55], [0.4, 2.8]], 48)
    const uv = shell.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2.4, uv.getY(i) * 1.05)
    const nose = stuff(lathe([[0.7, 2.36], [0.745, 2.38], [0.74, 2.46], [0.62, 2.72], [0.42, 3], [0.2, 3.22], [0, 3.3]], 40), 0.02, 4)
    knit.normalScale.setScalar(0.75)
    const maker = new Maker().add(knit, shell).add(pink, nose)
    maker.add(cream, hem(0.735, 2.5, 26, 0.13, 0.026, false, -0.42), new TorusGeometry(0.11, 0.03, 8, 18).translate(0, 3.4, 0))
    for (const side of [1, -1] as const) { const [felt, thread] = fin(side); maker.add(pink, felt!).add(cream, thread!) }
    // A knitted cuff, and a tin thimble for an engine.
    const cuff = new TorusGeometry(0.44, 0.13, 12, 40).rotateX(Math.PI / 2).scale(1, 1.1, 1).translate(0, 0.68, 0)
    maker.add(cloth('cord', PINK, 3), cuff)
    maker.add(hard('#c6cbd2', 0.28, 0.9), lathe([[0, 0.6], [0.34, 0.6], [0.4, 0.34], [0.44, 0.32], [0.44, 0.27], [0.38, 0.27], [0.3, 0.5]], 30))
    // The window.
    const ring = new TorusGeometry(0.47, 0.1, 14, 44), glass = new SphereGeometry(0.5, 30, 12, 0, TAU, 0, 0.62).rotateX(Math.PI / 2).scale(0.93, 0.93, 0.35).translate(0, 0, -0.1)
    const place = <T extends BufferGeometry>(g: T) => g.rotateX(FACE.tip).translate(0, FACE.y, FACE.z)
    maker.add(yellow, place(ring)).add(cloth('felt', NAVY, 2), place(new CylinderGeometry(0.46, 0.46, 0.16, 36).rotateX(Math.PI / 2).translate(0, 0, 0)), place(glass))
    maker.add(cream, place(mergeGeometries(Array.from({ length: 16 }, (_, i) => new BoxGeometry(0.035, 0.13, 0.035).translate(0, 0.47, 0.095).rotateZ((i / 16) * TAU)))!))
    this.body.add(maker.build())

    // Eyes, embroidered in white. One set shows at a time.
    const white = cloth('cord', '#ffffff', 6, 0.35), dark = hard('#0a0f22', 0.25)
    const face = (mood: Mood, make: (maker: Maker, side: number) => void) => {
      const m = new Maker()
      for (const side of [-1, 1]) make(m, side)
      const set = m.build(false)
      set.position.set(0, FACE.y, FACE.z + 0.115); set.rotation.x = FACE.tip; set.visible = false
      this.eyes.set(mood, set); this.body.add(set)
    }
    face('open', (m, s) => m.add(white, ball(0.125, 20).scale(0.82, 1.3, 0.35).translate(s * 0.165, 0.01, 0)).add(dark, ball(0.058, 14).scale(1, 1.25, 0.4).translate(s * 0.15, 0, 0.045)))
    face('wide', (m, s) => m.add(white, ball(0.17, 20).scale(0.95, 1.12, 0.35).translate(s * 0.18, 0.02, 0)).add(dark, ball(0.04, 12).scale(1, 1, 0.4).translate(s * 0.17, 0.01, 0.06)))
    face('happy', (m, s) => m.add(white, new TorusGeometry(0.11, 0.036, 8, 18, Math.PI).translate(s * 0.175, -0.03, 0.02)))
    face('blink', (m, s) => m.add(white, new BoxGeometry(0.2, 0.04, 0.04).translate(s * 0.165, -0.01, 0.02)))
    face('dizzy', (m, s) => m.add(white, ...[-1, 1].map(d => new BoxGeometry(0.27, 0.045, 0.04).rotateZ(d * Math.PI / 4).translate(s * 0.175, 0, 0.02))))

    for (const side of [-1, 1]) {
      const leg = new Group()
      leg.position.set(side * 0.46, 0.86, 0.12)
      const m = new Maker().add(cloth('wood', '#d9a66a', 1), new CylinderGeometry(0.075, 0.095, 0.82, 12).rotateZ(side * 0.62).translate(side * 0.22, -0.33, 0))
      m.add(pink, stuff(new SphereGeometry(0.3, 24, 14, 0, TAU, 0, Math.PI / 2).scale(0.98, 0.8, 1.15), 0.01, 6).translate(side * 0.45, -0.86, 0.04))
      m.add(cream, new CylinderGeometry(0.31, 0.31, 0.07, 24).scale(0.98, 1, 1.15).translate(side * 0.45, -0.825, 0.04))
      leg.add(m.build())
      this.legs.push(leg); this.body.add(leg)
    }

    // Felt flames, one inside another.
    const flame = (w: number, h: number) => { const s = new Shape(); s.moveTo(-w, 0); s.bezierCurveTo(-w * 1.25, -h * 0.45, -w * 0.2, -h * 0.6, 0, -h); s.bezierCurveTo(w * 0.2, -h * 0.6, w * 1.25, -h * 0.45, w, 0); return new ExtrudeGeometry(s, { depth: 0.05, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 }) }
    for (const [w, h, color, z] of [[0.36, 1.7, '#ff4f6e', -0.06], [0.26, 1.2, '#ff9a2e', 0.03], [0.15, 0.7, '#ffe27a', 0.12]] as const) {
      const mesh = new Mesh(flame(w, h), cloth('felt', color, 2, 0.9)); mesh.position.set(0, 0.36, z); mesh.visible = false; mesh.frustumCulled = false
      this.flames.push(mesh); this.body.add(mesh)
    }
    // Tied on when you pass your best.
    const flag = new Maker().add(cloth('felt', '#ffc531', 2), cut([[0, 0], [-1.05, -0.2], [0, -0.46]], 0.07, 0.02)).add(cream, seam([[-0.12, -0.08, 0.05], [-0.8, -0.2, 0.05], [-0.12, -0.36, 0.05]], 0.14, 0.018)).build()
    flag.position.set(-0.05, 3.42, 0); flag.visible = false
    this.pennant = flag; this.body.add(flag)

    // The row of five: thick stitches round the window, sewn on one at a time.
    for (let i = 0; i < 5; i++) {
      const arc = 0.98, mesh = new Mesh(new TorusGeometry(0.69, 0.085, 8, 14, arc).rotateZ(Math.PI / 2 - arc / 2 - i / 5 * TAU), new MeshStandardMaterial({ color: '#c9fbff', emissive: '#54e6ff', roughness: 0.6 }))
      mesh.position.set(0, FACE.y, FACE.z + 0.05); mesh.rotation.x = FACE.tip; mesh.visible = false
      this.row.push(mesh); this.body.add(mesh)
    }
    this.body.position.y = 0
    this.root.add(this.body)
    this.feel('open')
  }

  private show(mood: Mood) { for (const [name, set] of this.eyes) set.visible = name === mood }
  feel(mood: Mood) { this.mood = mood; this.show(mood) }
  /** How many of the five stitches are on. All five glow. */
  sew(count: number, time: number, calm: boolean) {
    const full = count >= 5
    this.row.forEach((mesh, i) => {
      mesh.visible = i < count
      ;(mesh.material as MeshStandardMaterial).emissiveIntensity = full ? (calm ? 1.6 : 1.5 + 0.9 * Math.sin(time * 38 + i * 2.4)) : 0.35
      mesh.scale.setScalar(full && !calm ? 1.06 + 0.05 * Math.sin(time * 21 + i) : 1)
    })
  }
  fly(record: boolean) { this.pennant.visible = record }
  /** A bounce, for landings: 1 is a hard one. */
  bump(strength: number) { this.spring = -strength * 2.4 }

  /** `turn` is how far the whole rocket has been turned to the right. The eyes turn back, to stay level. */
  update(o: { turn: number; lean: number; burning: boolean; legs: boolean; power: number; time: number; dt: number; calm: boolean }) {
    const { time, dt } = o, k = 1 - Math.exp(-dt * 14)
    this.out += ((o.legs ? 1 : 0) - this.out) * k
    this.legs.forEach((leg, i) => {
      const side = i ? 1 : -1, fold = 1 - this.out
      leg.rotation.z = side * fold * 0.95; leg.position.set(side * (0.46 - fold * 0.1), 0.86 + fold * 0.34, 0.12 - fold * 0.34)
    })
    this.spring += (-this.squash * 260 - this.spring * 15) * dt
    this.squash += this.spring * dt
    const puffed = o.burning && !o.calm ? 0.012 * Math.sin(time * 47) : 0
    this.body.scale.set(1 - this.squash * 0.6 + puffed, 1 + this.squash - puffed, 1 - this.squash * 0.6)
    // It leans about its middle, so the boots swing. Upright, they are exactly on the ground.
    this.body.rotation.z = -o.lean
    this.body.position.set(Math.sin(-o.lean) * 1.4, 1.4 - Math.cos(o.lean) * 1.4, 0)
    this.flames.forEach((f, i) => {
      f.visible = o.burning && o.power > 0.02
      const flick = o.calm ? 1 : 0.86 + 0.2 * Math.sin(time * (31 + i * 9) + i * 2) + 0.1 * Math.sin(time * 71 + i)
      f.scale.set(0.75 + 0.35 * flick * o.power, Math.max(0.01, flick * (0.25 + 0.75 * o.power)), 1)
    })
    for (const set of this.eyes.values()) set.rotation.z = o.turn + o.lean
    this.pennant.rotation.set(0, 0.35 * Math.sin(time * 6), 0.85)
    this.blink -= dt
    if (this.mood === 'open') { this.show(this.blink < 0.12 ? 'blink' : 'open'); if (this.blink < 0) this.blink = 1.8 + Math.random() * 3.5 }
  }
}
