import { CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion, SRGBColorSpace, SphereGeometry, TextureLoader, Vector3 } from 'three'
import type { LoadingManager } from 'three'
import { hash, smooth } from '../sim/Noise.ts'
import { START } from '../sim/Run.ts'
import { craft } from './Fabric.ts'
import { hard, star } from './Props.ts'
import { FAR } from './Stage.ts'
import { toScreen } from './Turn.ts'
import type { Way } from './Turn.ts'

/** Where Thimble's boots are when it's standing on Earth. The window is 1.74 m up. */
export const GROUND = START - 1.74
const RADIUS = 5, STARS = 70, THREAD = 140
const m = new Matrix4(), q = new Quaternion(), p = new Vector3(), s = new Vector3(), up = new Vector3(0, 1, 0)

/** Earth to take off from, then stars. Everything hangs straight down on its thread, whichever way you fly. */
export class Space {
  readonly root = new Group()
  private earth = new Group()
  private globe: Mesh
  private line: Mesh
  private stars = new InstancedMesh(star(1), hard('#8fa3b0', 0.4, 0.6, 0.06), STARS)
  private threads = new InstancedMesh(new CylinderGeometry(0.03, 0.03, THREAD, 5).translate(0, THREAD / 2, 0), hard('#6f7a7c', 0.9), STARS)

  constructor(manager: LoadingManager) {
    const loader = new TextureLoader(manager), load = (name: string) => loader.load(`${import.meta.env.BASE_URL}assets/textures/globe_earth${name}.webp`)
    const map = load(''), normalMap = load('_n'), displacementMap = load('_h')
    map.colorSpace = SRGBColorSpace; map.anisotropy = normalMap.anisotropy = 8
    this.globe = new Mesh(new SphereGeometry(RADIUS, 192, 96), craft(new MeshStandardMaterial({ map, normalMap, displacementMap, displacementScale: 0.34, roughness: 0.96, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.16 }), 0.35))
    this.globe.castShadow = this.globe.receiveShadow = true
    this.line = new Mesh(new CylinderGeometry(0.035, 0.035, 60, 6).translate(0, 30, -1), hard('#e9dfc8', 0.9))
    this.line.frustumCulled = false
    this.earth.add(this.globe, this.line)
    for (const mesh of [this.stars, this.threads]) { mesh.frustumCulled = false; mesh.layers.set(FAR) }
    this.root.add(this.earth, this.stars, this.threads)
  }

  /** `middle` is the part of the strip in the middle of the picture, `long` and `wide` how much of it shows, and `away` how far off the camera is. */
  update(o: { way: Way; distance: number; time: number; calm: boolean; middle: number; long: number; wide: number; away: number }) {
    const { way, distance, time } = o, still = o.calm ? 0 : 1
    this.earth.visible = distance < 70
    if (this.earth.visible) {
      const { x, y } = toScreen(way, GROUND - RADIUS + 0.04 - distance, 0)
      this.earth.position.set(x, y, 0)
      // Whichever way you fly, there is land beside the boots.
      this.globe.rotation.y = (way === 'up' ? 1.9 : 0.85) + still * time * 0.03
      this.line.scale.x = this.line.scale.z = 1 - smooth(8, 40, distance)
    }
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
