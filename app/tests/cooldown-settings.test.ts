import assert from 'node:assert/strict'
import test from 'node:test'
import { normalise } from '../src/shared/settings.ts'

const raw = (item: Record<string, unknown>, extra: Record<string, unknown> = {}): unknown => ({
  characters: { '1121:Name': { items: [{ skill: 11_100_000, charges: 2, size: 56, ...item }], seen: [] } },
  ...extra,
})
const first = (v: unknown) => normalise('cooldowns', v).characters['1121:Name']!.items[0]!

test('a tracked skill keeps its keep-up prompt and sounds, bounded', () => {
  const it = first(raw({ keepUp: { warn: 99, after: -4 }, sounds: { ready: { id: 'bell', volume: 3, customName: null }, keep: { id: 'custom', volume: 0.4, customName: 'a.mp3' } } }))
  assert.deepEqual(it.keepUp, { warn: 20, after: 0 })
  assert.deepEqual(it.sounds?.ready, { id: 'bell', volume: 1, customName: null })
  assert.deepEqual(it.sounds?.keep, { id: 'custom', volume: 0.4, customName: 'a.mp3' })
})

test('no sound and no prompt unless chosen; junk is dropped', () => {
  const it = first(raw({ sounds: { ready: { id: 'nope' }, keep: 5 } }))
  assert.equal(it.keepUp, null)
  assert.deepEqual(it.sounds, { ready: null, keep: null })
})

test('a skill with nothing to keep up takes no keep-up prompt or sound', () => {
  const v = raw({ skill: 11_110_000, keepUp: { warn: 5, after: 5 }, sounds: { keep: { id: 'bell', volume: 1, customName: null } } })
  const it = first(v)
  assert.equal(it.keepUp, null)
  assert.equal(it.sounds?.keep, null)
})

test('colours are #rrggbb or the default', () => {
  const c = normalise('cooldowns', { readyColor: '#ABCDEF', keepColor: 'red', keepStyle: 'bogus' })
  assert.equal(c.readyColor, '#abcdef')
  assert.equal(c.keepColor, '#ff8a1f')
  assert.equal(c.keepStyle, 'pulse')
})
