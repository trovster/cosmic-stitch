// Bots that play the rules, with no picture. Each is given a run, and says how to steer for the next step.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const to = (run, along, across, zap = false) => ({ along: along - run.goal.along, across: across - run.goal.across, zap })

/** Whether it can steer to a place without meeting a saucer, on the way or for a while after. */
function clear(run, along, across, look = 1.2) {
  const da = along - run.along, dc = across - run.across, far = Math.hypot(da, dc) || 1
  return run.saucers.every(s => {
    if (s.along < run.along - 4 || s.along > run.along + 16) return true
    for (let t = 0; t < look; t += 0.04) { const k = Math.min(1, t * 18 / far); if (Math.hypot(s.along - s.speed * t - run.along - da * k, s.across - run.across - dc * k) < 1.95) return false }
    return true
  })
}
const PLACES = Array.from({ length: 35 }, (_, i) => -6.8 + i * 0.4)
/** Never fires. It goes to the nearest place that is safe to reach, and flies forward to meet loot if `greedy`. */
export function dodger(run, greedy = false) {
  const loot = greedy && run.loot.filter(l => l.along > 0 && l.along < 22).sort((a, b) => a.along - b.along)[0]
  const wish = loot ? clamp(loot.across, -6.8, 6.8) : run.across
  if (loot && loot.along < 15 && clear(run, clamp(loot.along - 1, 1.8, 13), wish, 0.5)) return to(run, loot.along - 1, wish)
  if (clear(run, 4, wish)) return to(run, 4, wish)
  return to(run, 4, [...PLACES].sort((a, b) => Math.abs(a - wish) - Math.abs(b - wish)).find(p => clear(run, 4, p)) ?? run.across)
}
/** Lines up with whoever is worth a button, and fires. `wobble` is how badly it aims, in metres. */
export function gunner(wobble, random) {
  let mark, off = 0, rest = 0
  return run => {
    rest--
    const ready = run.row >= 5, loot = run.loot.filter(l => l.along > 1 && l.along < 16).sort((a, b) => a.along - b.along)[0]
    const worth = run.saucers.filter(s => s.along > run.along + 3.5 && s.along < 21 && (ready || s.cargo === 'reel' || (s.cargo === 'tin' && run.buttons < 26) || run.buttons > 18)).sort((a, b) => a.along - b.along)[0]
    if (loot && (!worth || loot.along < run.along + 7)) return to(run, 4, loot.across)
    if (!worth || (!run.buttons && !ready)) return dodger(run, true)
    if (worth.id !== mark) { mark = worth.id; off = (random() + random() - 1) * wobble }
    const lined = Math.abs(run.across - clamp(worth.across + off, -6.8, 6.8)) < 0.25, zap = lined && rest <= 0
    if (zap) { rest = 36; off = (random() + random() - 1) * wobble }
    return to(run, 4, worth.across + off, zap)
  }
}
/** Plays to the end, or to a distance. */
export function play(run, think, until = 20000) { while (!run.end && run.distance < until) run.step(think(run)); return run }
