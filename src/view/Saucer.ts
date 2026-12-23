import { CylinderGeometry, SphereGeometry, TorusGeometry } from 'three'
import type { Group } from 'three'
import type { Cargo } from '../sim/World.ts'
import { Maker, ball, cloth, cord, hard, hem, lathe } from './Props.ts'
import { plain } from './Fabric.ts'

// Plain shapes, for now: milestone 4 sews them properly.

/** How far what it's carrying hangs below it. */
export const DROP = 1.55
const once = <T>(make: () => T) => { let made: T | undefined; return () => (made ??= make()) }
const button = (color: string) => new Maker()
  .add(hard(color, 0.25), lathe([[0, -0.04], [0.3, -0.04], [0.34, 0], [0.33, 0.06], [0.27, 0.07], [0.24, 0.04], [0, 0.04]], 26).rotateX(Math.PI / 2))
  .add(hard('#3a2440', 0.8), ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, y]) => new CylinderGeometry(0.04, 0.04, 0.11, 10).rotateX(Math.PI / 2).translate(x! * 0.085, y! * 0.085, 0))).build()

/** A wooden spool of orange thread, the colour of the fuel zip. */
const reel = once(() => new Maker()
  .add(cloth('wood', '#e2b678', 1), new CylinderGeometry(0.62, 0.62, 0.16, 28).translate(0, 0.52, 0), new CylinderGeometry(0.62, 0.62, 0.16, 28).translate(0, -0.52, 0), new CylinderGeometry(0.2, 0.2, 1.2, 12))
  .add(cloth('cord', '#ff8a2a', 2, 0.25), new CylinderGeometry(0.5, 0.5, 0.88, 28)).build())
/** A round blue tin, with a button on the front. */
const tin = once(() => new Maker()
  .add(hard('#3f8fd0', 0.3, 0.35, 0.15), new CylinderGeometry(0.62, 0.62, 0.8, 30).translate(0, -0.1, 0))
  .add(hard('#cfe9fb', 0.3, 0.4), new CylinderGeometry(0.67, 0.67, 0.22, 30).translate(0, 0.38, 0))
  .add(hard('#ffc531', 0.3), new CylinderGeometry(0.27, 0.27, 0.1, 22).rotateX(Math.PI / 2).translate(0, -0.12, 0.62))
  .add(hard('#3a2440', 0.8), ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, y]) => new CylinderGeometry(0.035, 0.035, 0.12, 8).rotateX(Math.PI / 2).translate(x! * 0.08, y! * 0.08 - 0.12, 0.63))).build())
export const cargo = (kind: Cargo) => (kind === 'reel' ? reel : tin)().clone()

const COLORS = ['#ffc531', '#fdf3dd', '#6cc5f0'], shots = COLORS.map(c => once(() => button(c)))
export const shot = (id: number) => { const b = shots[id % shots.length]!().clone(); b.scale.setScalar(1.35); return b }

/** Two silver plates, a glass dome, and a green alien who has come for a look. */
const plates = once(() => {
  const glass = plain('#dff8ff', { roughness: 0.08, transparent: true, opacity: 0.26, depthWrite: false })
  return new Maker()
    .add(hard('#dfe5ec', 0.3, 0.35, 0.1), lathe([[0, -0.42], [0.5, -0.4], [1.1, -0.2], [1.5, 0], [1.5, 0.05], [1.1, 0.2], [0.72, 0.3], [0, 0.3]], 44))
    .add(cloth('felt', '#fdf3dd', 2), hem(1.5, 0.02, 26, 0.13, 0.045))
    .add(cloth('felt', '#6fce4a', 2, 0.18), ball(0.42, 22).scale(1, 1.1, 0.95).translate(0, 0.62, 0), ...[-1, 1].flatMap(s => [cord([[s * 0.13, 0.95, 0], [s * 0.2, 1.15, 0], [s * 0.3, 1.24, 0.03]], 0.03), ball(0.07, 10).translate(s * 0.3, 1.25, 0.03)]))
    .add(hard('#0a0f22', 0.2), ...[-1, 1].map(s => ball(0.135, 16).scale(0.85, 1.25, 0.5).rotateZ(s * 0.3).translate(s * 0.17, 0.68, 0.36)))
    .add(glass, new SphereGeometry(0.76, 30, 14, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.38, 1).translate(0, 0.28, 0))
    .add(cloth('felt', '#fdf3dd', 2), new TorusGeometry(0.76, 0.05, 8, 36).rotateX(Math.PI / 2).translate(0, 0.3, 0)).build()
})
/** A saucer with what it's carrying on a thread. It's always level, whichever way you fly. */
export function saucer(kind: Cargo): Group {
  const root = plates().clone()
  if (kind !== 'none') {
    const load = cargo(kind); load.position.y = -DROP; load.scale.setScalar(0.86)
    root.add(load, new Maker().add(hard('#e9dfc8', 0.9), new CylinderGeometry(0.03, 0.03, DROP - 0.8, 6).translate(0, -DROP / 2 - 0.02, 0)).build(false))
  }
  return root
}
