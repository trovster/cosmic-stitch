// Bots that play the rules, with no picture. Each is given a run, and says how to steer for the next step.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const to = (run, along, across, zap = false) => ({ along: along - run.goal.along, across: across - run.goal.across, zap })

const track = (t, along) => t.line + t.sway * Math.sin(along * 0.3 + t.phase)
/** Whether it can steer to a place without meeting anything, on the way or for a while after. */
function clear(run, along, across, look = 1.2) {
  const da = along - run.along, dc = across - run.across, far = Math.hypot(da, dc) || 1
  const safe = (gap, reach, where) => { for (let t = 0; t < look; t += 0.05) { const k = Math.min(1, t * 18 / far), [a, c] = where(t); if (Math.abs(a - run.along - da * k) < gap && Math.hypot(a - run.along - da * k, c - run.across - dc * k) < reach) return false } return true }
  return [...run.saucers, ...run.discs].every(s => {
    if (s.along < run.along - 4 || s.along > run.along + 18) return true
    const reach = s.sort === 'button' ? s.size + 0.85 : 1.95, off = Math.abs(s.line - run.across - dc / 2) - Math.abs(dc / 2)
    if (off > reach + s.sway) return true // nowhere near the way there
    return safe(reach, reach, t => { const a = s.along - s.speed * t; return [a, track(s, a)] })
  // Pins it can see, and the ones it has been warned about.
  }) && run.saucers.every(s => s.aim <= 0 || [-1, 0, 1].every(side => safe(1.3, 1.3, t => [s.along - 1 - 13 * Math.max(0, t - s.aim), s.across + side * 4.5 * Math.max(0, t - s.aim)]))) && run.pins.every(p => p.along < run.along - 3 || p.along > run.along + 18 || safe(1.3, 1.3, t => [p.along - 13 * t, p.across + p.aside * t]))
}
const PLACES = Array.from({ length: 35 }, (_, i) => -6.8 + i * 0.4)
/** Never fires. It goes to the nearest place that is safe to reach, and flies forward to meet loot if `greedy`. */
export function dodger(run, greedy = false) {
  const loot = greedy && run.loot.filter(l => l.along > 0 && l.along < 22).sort((a, b) => a.along - b.along)[0]
  const wish = loot ? clamp(loot.across, -6.8, 6.8) : run.across
  if (loot && loot.along < 15 && clear(run, clamp(loot.along - 1, 1.8, 13), wish, 0.5)) return to(run, loot.along - 1, wish)
  if (clear(run, 4, wish)) return to(run, 4, wish)
  const places = [...PLACES].sort((a, b) => Math.abs(a - wish) - Math.abs(b - wish))
  // If nowhere is safe for long, back off, edge forward, or at least put it off.
  for (const look of [1.2, 0.7, 0.35]) for (const along of [4, 1.8, 8]) { const place = places.find(p => clear(run, along, p, look)); if (place !== undefined) return to(run, along, place) }
  return to(run, run.along, run.across)
}
/** Lines up with whoever is worth a button, and fires. `wobble` is how badly it aims, in metres, and `care` is how often it looks where it's going. */
export function gunner(wobble, random, care = 1) {
  let mark, off = 0, rest = 0, careful = true, n = 0
  const go = (run, along, across, zap) => { along = clamp(along, 1.8, 13); across = clamp(across, -6.8, 6.8); return !careful || clear(run, along, across, 0.45) ? to(run, along, across, zap) : { ...dodger(run, true), zap } }
  return run => {
    rest--; if (n++ % 10 === 0) careful = random() < care
    const ready = run.row >= 5, loot = run.loot.filter(l => l.along > 1 && l.along < 16).sort((a, b) => a.along - b.along)[0]
    const worth = run.saucers.filter(s => s.along > run.along + 3.5 && s.along < 21 && (ready || s.cargo === 'reel' || (s.cargo === 'tin' && run.buttons < 26) || run.buttons > 18)).sort((a, b) => a.along - b.along)[0]
    if (loot && (!worth || loot.along < run.along + 7)) return go(run, 4, loot.across, false)
    if (!worth || (!run.buttons && !ready)) return careful ? dodger(run, true) : to(run, 4, loot?.across ?? run.across)
    if (worth.id !== mark) { mark = worth.id; off = (random() + random() - 1) * wobble }
    // Where it will be when a button gets there.
    const across = track(worth, worth.along - worth.speed * (worth.along - run.along - 1.7) / (30 + worth.speed)) + off
    const lined = Math.abs(run.across - clamp(across, -6.8, 6.8)) < 0.3, blocked = run.discs.some(d => d.along > run.along && d.along < worth.along && Math.abs(d.across - run.across) < d.size + 0.3)
    const zap = lined && rest <= 0 && (ready || !blocked)
    if (zap) { rest = 12; off = (random() + random() - 1) * wobble }
    return go(run, 4, across, zap)
  }
}
/** How the three of them play. */
export const BOTS = { clumsy: [5, 0.45], average: [3.6, 0.8], good: [2.2, 0.97] }
/** Plays to the end, or to a distance. The bots think 20 times a second, which is quick for a person. `each` runs before every step. */
export function play(run, think, until = 20000, each = () => {}) {
  for (let n = 0; !run.end && run.distance < until; n++) { each(run); run.step(n % 3 ? { along: 0, across: 0, zap: false } : think(run)) }
  return run
}
