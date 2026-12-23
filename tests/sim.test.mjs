import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { BOTS, dodger, gunner, play } from './gunner.mjs'
import { modules } from './harness.mjs'

const { server, result: [{ Run, STEP, TUNE, ROOM }, { mulberry32 }, { LONG, NEW, World }] } = await modules(['sim/Run', 'sim/Noise', 'sim/World'])
after(() => server.close())
const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1), still = { along: 0, across: 0, zap: false }, zap = { ...still, zap: true }
/** A run with nobody else in it, and the events it sends. */
const alone = () => { const events = [], run = new Run(1, e => events.push(e)); run.world.take = () => []; return { run, events, count: type => events.filter(e => e.type === type).length } }
const thing = (sort, along, across = 0, cargo = 'none', id = Math.random(), more = {}) => ({ sort, at: 0, id, along, across, line: across, sway: 0, phase: 0, speed: sort === 'loot' ? 7 : 9, cargo, hover: false, size: 1.5, open: false, waited: 0, aim: 0, ...more })
const put = (run, along, across = 0, cargo = 'none', id = Math.random()) => { const s = thing('saucer', along, across, cargo, id); run.saucers.push(s); return s }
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
  run.loot.push(thing('loot', run.along + 1, 0, 'reel')); steps(run, 1)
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
  const go = () => { const r = play(new Run(7), gunner(1.5, mulberry32(3)), 4000); return [r.distance, r.tally, r.fuel, r.buttons] }
  assert.deepEqual(go(), go())
})
test('there is always a way through without firing', () => {
  for (const seed of SEEDS) for (const from of [0, 1200, 3000]) { let hits = 0; const run = new Run(seed, e => { if (e.type === 'hit') hits++ }, from); play(run, dodger, from + 400, r => { r.fuel = TUNE.tank }); assert.ok(run.distance >= from + 400); assert.equal(hits, 0, `seed ${seed} from ${from}`) }
})
test('with no buttons, a free tin can always be reached before the tank is empty', () => {
  for (const seed of SEEDS) for (const from of [0, 130, 1200, 3010]) { const run = new Run(seed, undefined, from); run.buttons = 0; let got = false; play(run, r => dodger(r, true), Infinity, r => { if (r.buttons) { got = true; r.end = 'buttons' } }); assert.ok(got, `seed ${seed} from ${from}`) }
})
test('a hovering saucer waits, warns, fires three pins, and takes two hits', () => {
  const { run, count } = alone(), s = put(run, 18, 0, 'reel'); s.hover = true
  steps(run, 60); assert.equal(count('warn'), 1); assert.ok(s.along > 14, 'it has stopped')
  steps(run, 10); assert.equal(count('pins'), 1); assert.equal(run.pins.length, 3)
  run.pins = []; run.safe = 9
  steps(run, 1, zap); steps(run, 40); assert.equal(count('open'), 1); assert.equal(count('unpick'), 0); assert.equal(run.row, 1)
  steps(run, 1, zap); steps(run, 40); assert.equal(count('unpick'), 1); assert.equal(run.row, 2)
})
test('a pin hurts once', () => {
  const { run, count } = alone()
  run.pins.push({ id: 1, along: run.along + 3, across: 0, aside: 0 }); steps(run, 60)
  assert.equal(count('hit'), 1); assert.equal(run.pins.length, 0)
})
test('a big button stops a shot, starts the row again, and cannot be unpicked', () => {
  const { run, count } = alone(), disc = thing('button', 14, 0, 'none', 5, { size: 1.6, speed: 0 }); run.discs.push(disc); run.row = 3
  steps(run, 1, zap); steps(run, 40); assert.equal(count('stop'), 1); assert.equal(run.row, 0)
  run.row = TUNE.row; steps(run, 1, zap); assert.equal(count('stitch'), 1); assert.deepEqual(run.discs, [disc])
})
test('each new thing turns up where the plan says, in order', () => {
  for (const seed of SEEDS) {
    const all = new World(seed).take(3000), first = pick => all.find(pick).at
    for (const [name, pick] of [['swing', t => t.sway && all.filter(o => o.phase === t.phase).length === 1], ['buttons', t => t.sort === 'button'], ['convoy', t => all.filter(o => o.phase === t.phase && o.sway).length === 5], ['hover', t => t.hover]]) {
      const at = first(pick); assert.ok(at >= NEW[name] && at < NEW[name] + 60, `${name} at ${at}, seed ${seed}`)
    }
  }
})
test('typical runs are as long as they should be, and even good ones end', t => {
  const RANGE = { clumsy: [600, 1500], average: [1300, 3000], good: [2500, 9000] }
  for (const [name, [wobble, care]] of Object.entries(BOTS)) {
    const all = SEEDS.slice(0, 31).map(s => play(new Run(s), gunner(wobble, mulberry32(s), care), 30000)).sort((a, b) => a.distance - b.distance), { distance, tally } = all[15]
    t.diagnostic(`${name}: ${Math.round(distance)} m, ${tally.hits} of ${tally.shots} hit, ${tally.stitches} Cosmic Stitches`)
    assert.ok(distance > RANGE[name][0] && distance < RANGE[name][1], `${name} ${distance}`); assert.ok(all.every(r => r.end), `${name} never ends`)
  }
})
