import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { dodger, gunner, play } from './gunner.mjs'
import { modules } from './harness.mjs'

const { server, result: [{ Run, STEP, TUNE, ROOM }, { mulberry32 }, { LONG }] } = await modules(['sim/Run', 'sim/Noise', 'sim/World'])
after(() => server.close())
const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1), still = { along: 0, across: 0, zap: false }, zap = { ...still, zap: true }
/** A run with nobody else in it, and the events it sends. */
const alone = () => { const events = [], run = new Run(1, e => events.push(e)); run.world.take = () => []; return { run, events, count: type => events.filter(e => e.type === type).length } }
const put = (run, along, across = 0, cargo = 'none', id = Math.random()) => { const s = { sort: 'saucer', at: 0, id, along, across, speed: 9, cargo }; run.saucers.push(s); return s }
const steps = (run, n, c = still) => { for (let i = 0; i < n; i++) run.step(c) }

test('a full tank lasts 30 seconds, then 2 more of drifting', () => {
  const { run } = alone()
  let n = 0
  while (!run.end) { run.step(still); n++ }
  assert.ok(Math.abs(n * STEP - 32) < 0.1); assert.equal(run.end, 'fuel')
})
test('touching a reel while drifting saves it', () => {
  const { run } = alone()
  run.fuel = 0.01; steps(run, 60); assert.ok(run.dry > 0)
  run.loot.push({ sort: 'loot', at: 0, id: 9, along: run.along + 1, across: 0, speed: 7, cargo: 'reel' }); steps(run, 1)
  assert.equal(run.dry, 0); assert.ok(run.fuel > 5); steps(run, 120); assert.equal(run.end, undefined)
})
test('one press is one button, holding fires five a second, and an empty tin fires nothing', () => {
  const { run, count } = alone()
  steps(run, 1, zap); steps(run, 30); assert.equal(count('zap'), 1)
  steps(run, 60, zap); assert.ok(Math.abs(count('zap') - 6) <= 1)
  run.buttons = 0; const before = count('zap'); steps(run, 30); steps(run, 30, zap)
  assert.equal(count('zap'), before); assert.equal(count('dry'), 1)
})
test('a hit adds to the row, and a miss starts it again', () => {
  const { run, count } = alone()
  for (let i = 1; i <= 3; i++) { put(run, 14); steps(run, 1, zap); steps(run, 40); assert.equal(run.row, i) }
  steps(run, 1, zap); steps(run, 60)
  assert.equal(count('miss'), 1); assert.equal(run.row, 0)
})
test('being hit costs fuel and the row, and then nothing can hit you for a while', () => {
  const { run, count } = alone()
  run.row = 3; const { fuel } = run
  put(run, run.along + 1); put(run, run.along + 3); steps(run, 40)
  assert.equal(count('hit'), 1); assert.equal(run.row, 0); assert.ok(Math.abs(fuel - run.fuel - TUNE.hit - 40 * STEP) < 0.01)
})
test('a Cosmic Stitch costs nothing, takes a new press, and unpicks only what is in its way', () => {
  const { run, count } = alone()
  steps(run, 1, zap); run.row = TUNE.row; const { buttons } = run
  const near = [put(run, 12, 0, 'reel', 1), put(run, 18, 2, 'none', 2)], far = [put(run, 15, 5, 'none', 3), put(run, LONG + 4, 0, 'none', 4)]
  run.shots = []; steps(run, 5, zap); assert.equal(count('stitch'), 0, 'still the same press')
  steps(run, 1); steps(run, 1, zap)
  assert.equal(count('stitch'), 1); assert.equal(run.buttons, buttons); assert.equal(run.row, 0)
  assert.deepEqual(run.saucers.map(s => s.id), far.map(s => s.id)); assert.equal(count('unpick'), near.length); assert.equal(run.loot.length, 1)
})
test('a button already on its way cannot spoil a finished row', () => {
  const { run } = alone()
  steps(run, 1, zap); run.row = TUNE.row; steps(run, 60); assert.equal(run.row, TUNE.row)
})
test('Thimble follows the thumb and stays on the strip', () => {
  const { run } = alone()
  run.step({ along: 3, across: -2, zap: false }); steps(run, 20)
  assert.ok(Math.abs(run.along - 7) < 0.05 && Math.abs(run.across + 2) < 0.05)
  run.step({ along: 99, across: 99, zap: false }); steps(run, 60); assert.ok(run.along <= ROOM.front && run.across <= ROOM.side)
  // Past the edge, it answers as soon as the thumb comes back.
  run.step({ along: 0, across: -1, zap: false }); steps(run, 20); assert.ok(Math.abs(run.across - (ROOM.side - 1)) < 0.05)
})
test('the same seed and the same steering give the same run', () => {
  const go = () => { const r = play(new Run(7), gunner(1.5, mulberry32(3))); return [r.distance, r.tally, r.fuel, r.buttons] }
  assert.deepEqual(go(), go())
})
test('there is always a way through without firing', () => {
  for (const seed of SEEDS) for (const from of [0, 1200, 3000]) { let hits = 0; const run = new Run(seed, e => { if (e.type === 'hit') hits++ }, from); run.fuel = 1e9; play(run, dodger, from + 400); assert.equal(hits, 0, `seed ${seed} from ${from}`) }
})
test('with no buttons, a free tin can always be reached before the tank is empty', () => {
  for (const seed of SEEDS) for (const from of [0, 130, 1200, 3010]) { const run = new Run(seed, undefined, from); run.buttons = 0; while (!run.buttons && !run.end) run.step(dodger(run, true)); assert.ok(run.buttons, `seed ${seed} from ${from}`) }
})
test('aiming better takes you further', t => {
  const typical = wobble => { const all = SEEDS.slice(0, 21).map(s => play(new Run(s), gunner(wobble, mulberry32(s)))).sort((a, b) => a.distance - b.distance)[10]; return all }
  const [clumsy, average, good] = [6, 4, 1.5].map(typical)
  for (const [name, r] of Object.entries({ clumsy, average, good })) t.diagnostic(`${name}: ${Math.round(r.distance)} m, ${r.tally.hits} of ${r.tally.shots} hit, ${r.tally.stitches} Cosmic Stitches`)
  assert.ok(clumsy.distance > 250 && clumsy.distance < average.distance && average.distance < good.distance)
})
