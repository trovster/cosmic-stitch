import { BufferAttribute, BufferGeometry, CapsuleGeometry, CatmullRomCurve3, Color, ExtrudeGeometry, Group, LatheGeometry, Mesh, Shape, SphereGeometry, TubeGeometry, Vector2, Vector3 } from 'three'
import type { Material, MeshStandardMaterial } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { fabric, plain } from './Fabric.ts'
import type { Kind } from './Fabric.ts'

const TAU = Math.PI * 2
/** Repeatable wobble for a position: a few sines, so the same thing is always the same shape. */
const wobble = (x: number, y: number, z: number, f: number) => Math.sin(x * f + 1.3 * Math.sin(y * f * 0.7)) * Math.sin(y * f * 1.1 + 2) * Math.sin(z * f * 0.9 + 1.7 * Math.sin(x * f * 0.6))

/** Pushes a shape in and out, so it looks stuffed instead of machined. */
export function stuff(g: BufferGeometry, amount: number, f: number, shag = 0) {
  const p = g.getAttribute('position'), n = g.getAttribute('normal')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), d = amount * wobble(x, y, z, f) + shag * wobble(x + 9, y, z, f * 7.3)
    p.setXYZ(i, x + n.getX(i) * d, y + n.getY(i) * d, z + n.getZ(i) * d)
  }
  g.computeVertexNormals()
  return g
}
export const ball = (r: number, detail = 28) => new SphereGeometry(r, detail, Math.round(detail * 0.7))
/** A shape cut from thick felt. Its texture is in metres. */
export function cut(points: [number, number][] | Shape, thick: number, soft = 0.07) {
  const shape = points instanceof Shape ? points : new Shape(points.map(p => new Vector2(...p)))
  return new ExtrudeGeometry(shape, { depth: Math.max(0.01, thick - soft * 2), bevelThickness: soft, bevelSize: soft * 0.8, bevelSegments: 3, curveSegments: 14 }).translate(0, 0, soft - thick / 2)
}
export const lathe = (points: [number, number][], around = 28) => new LatheGeometry(points.map(p => new Vector2(...p)), around)
export function cord(points: [number, number, number][], r: number, closed = false, steps = points.length * 8) {
  return new TubeGeometry(new CatmullRomCurve3(points.map(p => new Vector3(...p)), closed), steps, r, 7, closed)
}
/** A ring of stitches round a circle that lies flat, each standing up like blanket stitch or lying along it. It starts at the front and goes round to the right, and `from` leaves the first ones out. */
export function hem(r: number, y: number, count: number, length: number, thick: number, lie = false, tilt = 0, from = 0) {
  return mergeGeometries(Array.from({ length: count - from }, (_, n) => {
    const g = new CapsuleGeometry(thick, length, 2, 5)
    if (lie) g.rotateZ(Math.PI / 2); else g.rotateX(tilt)
    return g.translate(0, y, r).rotateY(((n + from) / count) * TAU)
  }))!
}

const cache = new Map<string, MeshStandardMaterial>()
export function cloth(kind: Kind, color: string, tile = 1, glow = 0) {
  const key = `${kind}${color}${tile}${glow}`
  if (!cache.has(key)) cache.set(key, fabric(kind, color, { tile, ...(glow ? { emissive: new Color(color), emissiveIntensity: glow } : {}) }))
  return cache.get(key)!
}
export function hard(color: string, roughness = 0.35, metalness = 0, glow = 0) {
  const key = `${color}${roughness}${metalness}${glow}`
  if (!cache.has(key)) cache.set(key, plain(color, { roughness, metalness, ...(glow ? { emissive: new Color(color), emissiveIntensity: glow } : {}) }))
  return cache.get(key)!
}

/** Collects shapes by material, so a whole prop takes only a few draw calls. */
export class Maker {
  private parts = new Map<Material, BufferGeometry[]>()
  add(material: Material, ...shapes: BufferGeometry[]) {
    const list = this.parts.get(material) ?? []
    for (const s of shapes) {
      const g = s.index ? s.toNonIndexed() : s
      for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name)
      if (!g.getAttribute('uv')) g.setAttribute('uv', new BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2))
      list.push(g)
    }
    this.parts.set(material, list)
    return this
  }
  build(shadow = true) {
    const group = new Group()
    for (const [material, shapes] of this.parts) {
      const mesh = new Mesh(mergeGeometries(shapes)!, material)
      mesh.castShadow = mesh.receiveShadow = shadow && !material.transparent // glass has no shadow
      mesh.frustumCulled = false
      group.add(mesh)
    }
    return group
  }
}

/** Stitches along a wavy line, seen from the front. */
export function seam(points: [number, number, number][], every: number, thick: number) {
  const curve = new CatmullRomCurve3(points.map(p => new Vector3(...p))), count = Math.max(2, Math.floor(curve.getLength() / every))
  return mergeGeometries(Array.from({ length: count }, (_, i) => {
    const at = curve.getPointAt((i + 0.5) / count), way = curve.getTangentAt((i + 0.5) / count)
    return new CapsuleGeometry(thick, every * 0.5, 2, 5).rotateZ(Math.atan2(way.y, way.x) - Math.PI / 2).translate(at.x, at.y, at.z)
  }))!
}

/** A folded tin star. */
export function star(r: number) {
  const points: number[] = [], tip = (i: number, k: number) => { const a = (i / 10) * TAU + Math.PI / 2; return [Math.cos(a) * k, Math.sin(a) * k, 0] }
  for (let i = 0; i < 10; i++) for (const z of [0.28, -0.28]) {
    const a = tip(i, i % 2 ? r * 0.42 : r), b = tip(i + 1, i % 2 ? r : r * 0.42), c = [0, 0, z * r]
    points.push(...(z > 0 ? [...c, ...a, ...b] : [...c, ...b, ...a]))
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(points), 3))
  g.computeVertexNormals()
  return g
}
