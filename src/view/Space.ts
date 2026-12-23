import { BoxGeometry, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion, SRGBColorSpace, SphereGeometry, TextureLoader, Vector3 } from 'three'
import type { LoadingManager, Texture } from 'three'
import { hash, smooth } from '../sim/Noise.ts'
import { START } from '../sim/Run.ts'
import { craft } from './Fabric.ts'
import { Maker, ball, cloth, hard, hem, lathe, star, stuff } from './Props.ts'
import { FAR } from './Stage.ts'
import { toScreen } from './Turn.ts'
import type { Way } from './Turn.ts'

/** Where Thimble's boots are when it's standing on Earth. The window is 1.74 m up. */
export const GROUND = START - 1.74
const RADIUS = 5, STARS = 70, THREAD = 140
/** Metres between the things that go by behind, and where the first one is. */
const APART = 44, FIRST = 95
const m = new Matrix4(), q = new Quaternion(), p = new Vector3(), s = new Vector3(), up = new Vector3(0, 1, 0)

/** Earth to take off from, then stars. Everything hangs straight down on its thread, whichever way you fly. */
export class Space {
  readonly root = new Group()
  private earth = new Group()
  private globe: Mesh
  private line: Mesh
  private stars = new InstancedMesh(star(1), hard('#8fa3b0', 0.4, 0.6, 0.06), STARS)
  private threads = new InstancedMesh(new CylinderGeometry(0.03, 0.03, THREAD, 5).translate(0, THREAD / 2, 0), hard('#6f7a7c', 0.9), STARS)

  /** One of each. They take turns, far enough apart that nothing is ever in sight twice. */
  private passing: Group[] = []

  constructor(manager: LoadingManager) {
    const loader = new TextureLoader(manager), load = (name: string) => loader.load(`${import.meta.env.BASE_URL}assets/textures/globe_${name}.webp`)
    const color = (name: string) => { const map = load(name); map.colorSpace = SRGBColorSpace; return map }
    const map = color('earth'), normalMap = load('earth_n'), displacementMap = load('earth_h')
    this.planets = { mars: color('mars'), jupiter: color('jupiter') }
    map.anisotropy = normalMap.anisotropy = 8
    this.globe = new Mesh(new SphereGeometry(RADIUS, 192, 96), craft(new MeshStandardMaterial({ map, normalMap, displacementMap, displacementScale: 0.34, roughness: 0.96, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.16 }), 0.35))
    this.globe.castShadow = this.globe.receiveShadow = true
    this.line = new Mesh(new CylinderGeometry(0.035, 0.035, 60, 6).translate(0, 30, -1), hard('#e9dfc8', 0.9))
    this.line.frustumCulled = false
    this.earth.add(this.globe, this.line)
    for (const mesh of [this.stars, this.threads]) { mesh.frustumCulled = false; mesh.layers.set(FAR) }
    this.root.add(this.earth, this.stars, this.threads)
  }
  private planets: Record<'mars' | 'jupiter', Texture>
  /** Call it when the fabrics have loaded. */
  furnish() {
    const globe = (map: Texture, r: number) => new Group().add(new Mesh(new SphereGeometry(r, 48, 32), craft(new MeshStandardMaterial({ map, color: '#a9b4bd', roughness: 1 }), 0.3)))
    this.passing = [moon(3.2, '#a7adb8', '#878d9a'), globe(this.planets.mars, 4.6), satellite(), ringed(), moon(2.3, '#b39a86', '#93796a'), globe(this.planets.jupiter, 7.5), satellite()]
    for (const thing of this.passing) {
      const line = new Mesh(new CylinderGeometry(0.05, 0.05, THREAD, 5).translate(0, THREAD / 2, 0), hard('#6f7a7c', 0.9)); line.frustumCulled = false
      const root = new Group().add(thing, line); root.traverse(o => o.layers.set(FAR)); this.root.add(root)
    }
    this.passing = this.passing.map(t => t.parent as Group)
  }

  /** `middle` is the part of the strip in the middle of the picture, `long` and `wide` how much of it shows, and `away` how far off the camera is. */
  update(o: { way: Way; seed: number; distance: number; time: number; calm: boolean; middle: number; long: number; wide: number; away: number }) {
    const { way, distance, time } = o, still = o.calm ? 0 : 1
    this.earth.visible = distance < 70
    if (this.earth.visible) {
      const { x, y } = toScreen(way, GROUND - RADIUS + 0.04 - distance, 0)
      this.earth.position.set(x, y, 0)
      // Whichever way you fly, there is land beside the boots.
      this.globe.rotation.y = (way === 'up' ? 1.9 : 0.85) + still * time * 0.03
      this.line.scale.x = this.line.scale.z = 1 - smooth(8, 40, distance)
    }
    this.passing.forEach((root, i) => {
      // The one nearest the middle of the picture, going round every `n` places.
      const n = this.passing.length, k = i + n * Math.max(0, Math.round(((distance + o.middle - FIRST) / APART - i) / n)), r = (what: number) => hash(k, what, o.seed)
      const z = -30 - r(1) * 26, deep = (o.away - z) / o.away, along = FIRST + (k + (r(2) - 0.5) * 0.5) * APART - distance, { x, y } = toScreen(way, along, (r(3) - 0.5) * (o.wide - 3) * deep)
      root.visible = Math.abs(along - o.middle) < o.long * deep / 2 + 10
      root.position.set(x, y, z); root.children[0]!.rotation.set(0.25, r(4) * 6 + still * time * 0.05, 0.2 * (r(5) - 0.5))
    })
    for (let i = 0; i < STARS; i++) {
      const r = (n: number) => hash(i, n, 42), z = -20 - r(1) * 62, deep = (o.away - z) / o.away, span = (o.long + 8) * deep, size = 0.5 + r(2) * 0.9
      // Each goes round and round, coming back at the front when it has gone off the back.
      const gone = (((r(3) * span - distance) % span) + span) % span, { x, y } = toScreen(way, o.middle + gone - span / 2, (r(4) - 0.5) * (o.wide + 4) * deep)
      // The thread would still be in sight when a star goes off the bottom, so it thins out first.
      const thin = way === 'up' ? smooth(0.08, 0.3, gone / span) : 1, swing = still * 0.4 * Math.sin(time * 0.5 + r(5) * 6)
      this.stars.setMatrixAt(i, m.compose(p.set(x + swing, y, z), q.setFromAxisAngle(up, (r(6) - 0.5) * 1.5 + swing), s.setScalar(size)))
      this.threads.setMatrixAt(i, m.compose(p.set(x + swing, y + size * 0.7, z), q.identity(), s.set(thin, 1, thin)))
    }
    this.stars.instanceMatrix.needsUpdate = this.threads.instanceMatrix.needsUpdate = true
  }
}

/** Felt, with craters sewn on. */
function moon(r: number, color: string, dark: string) {
  const maker = new Maker().add(cloth('felt', color, 3), stuff(ball(r, 40), r * 0.03, 2 / r))
  for (let i = 0; i < 16; i++) {
    // Spread evenly over the ball.
    const y = 1 - 2 * (i + 0.5) / 16, a = i * 2.4, size = r * (0.14 + hash(i, 1, 9) * 0.14), out = (g: ReturnType<typeof hem>) => g.translate(0, r * 0.99, 0).rotateZ(-Math.acos(y)).rotateY(a)
    maker.add(cloth('felt', dark, 1), out(new CylinderGeometry(size, size, r * 0.04, 20))).add(cloth('felt', '#e4ddcf', 2), out(hem(size, 0.02, 10, r * 0.03, r * 0.009)))
  }
  return maker.build(false)
}
/** A ball of wool with a felt ring. */
function ringed() {
  const ring = (a: number, b: number) => lathe([[a, -0.06], [b, -0.06], [b, 0.06], [a, 0.06], [a, -0.06]], 60)
  return new Group().add(new Maker().add(cloth('knit', '#a98a5f', 5), ball(4, 40)).add(cloth('felt', '#7f9aa3', 6), ring(5, 6.3)).add(cloth('felt', '#b59f82', 6), ring(6.45, 7.4)).add(cloth('felt', '#e4ddcf', 2), hem(6.38, 0.08, 60, 0.2, 0.05, true)).build(false).rotateX(0.32).rotateZ(0.3))
}
/** A tin can with card and foil wings, from Rocket Hop. */
function satellite() {
  const maker = new Maker().add(hard('#9aa3ab', 0.35, 0.6, 0.05), lathe([[0, -1.1], [0.72, -1.1], [0.76, -1], [0.72, -0.9], [0.72, 0.9], [0.76, 1], [0.72, 1.1], [0, 1.1]], 28).rotateZ(Math.PI / 2))
    .add(cloth('felt', '#b0713a', 2), new CylinderGeometry(0.74, 0.74, 0.5, 28, 1, true).rotateZ(Math.PI / 2))
  for (const side of [-1, 1]) {
    maker.add(cloth('wood', '#a98256', 1), new CylinderGeometry(0.07, 0.07, 1.1, 8).rotateZ(Math.PI / 2).translate(side * 1.6, 0, 0))
    maker.add(cloth('cord', '#3a5f9e', 1.5), new BoxGeometry(2.1, 1.5, 0.1).translate(side * 3, 0, 0))
    maker.add(cloth('felt', '#c9c0ac', 2), ...[-0.35, 0.35].map(x => new BoxGeometry(0.06, 1.5, 0.13).translate(side * 3 + x, 0, 0)))
  }
  return maker.add(hard('#b9c0c7', 0.4, 0.4), lathe([[0, 0], [0.4, 0.06], [0.75, 0.3], [0.7, 0.34], [0.38, 0.14], [0, 0.08]], 24).rotateX(0.5).translate(0, 1.15, 0.2)).build(false)
}
