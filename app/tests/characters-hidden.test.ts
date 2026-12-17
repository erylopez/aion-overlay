import assert from 'node:assert/strict'
import test from 'node:test'
import { unlisted } from '../src/shared/characters.ts'

const tracked = {
  '1406:Ksix': { server: 1406 },
  '1406:Assassin': { server: 1406 },
  '1406:Gone': { server: 1406, hiddenAt: 5 },
  '2101:Elsewhere': { server: 2101 },
}

test('a character the list no longer names is unlisted; ones of other servers are not judged', () => {
  assert.deepEqual(unlisted(tracked, [{ server: 1406, name: 'Ksix' }]), ['1406:Assassin'])
})

test('already hidden ones are not told again, and an empty list judges nothing', () => {
  assert.deepEqual(unlisted(tracked, [{ server: 1406, name: 'Ksix' }, { server: 1406, name: 'Assassin' }]), [])
  assert.deepEqual(unlisted(tracked, []), [])
})
