import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { modules } from './harness.mjs'

const { server, result: [{ toScreen, toStrip, wayFor }] } = await modules(['view/Turn'])
after(() => server.close())

test('along and across survive the trip to the screen and back', () => {
  for (const way of ['up', 'right']) for (const [a, c] of [[3, 5], [-2, 7], [0, -4]]) {
    const { x, y } = toScreen(way, a, c), back = toStrip(way, x, y)
    assert.deepEqual([back.along, back.across], [a, c])
  }
})
test('a tall screen flies up and a wide one flies right', () => {
  assert.equal(wayFor(393, 852), 'up'); assert.equal(wayFor(852, 393), 'right')
  assert.deepEqual(toScreen('up', 1, 0), { x: -0, y: 1 }); assert.deepEqual(toScreen('right', 1, 0), { x: 1, y: 0 })
})
