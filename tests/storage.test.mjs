import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { modules } from './harness.mjs'

const { server, result: [{ readBest, saveBest, readMuted, saveMuted }] } = await modules(['Storage'])
after(() => server.close())
const store = new Map()
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }

test('the best run and the sound setting are kept', () => { saveBest(812.5); saveMuted(true); assert.equal(readBest(), 812.5); assert.equal(readMuted(), true) })
test('bad saved data starts fresh', () => { for (const bad of ['', 'far', 'NaN', '-4', 'Infinity', '{}']) { store.set('cosmic-stitch:best', bad); assert.equal(readBest(), 0, bad) } })
test('storage that is switched off is not an error', () => { globalThis.localStorage = { getItem() { throw new Error('off') }, setItem() { throw new Error('off') } }; saveBest(1); assert.equal(readBest(), 0) })
