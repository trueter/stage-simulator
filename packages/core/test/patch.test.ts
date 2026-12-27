import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildStage, csv, defineStage, V } from '../src/index.ts'
import type { Kit } from '../src/index.ts'

const stage = (build: (kit: Kit) => void, zones = ['a']) => buildStage(defineStage({ id: 'test', title: 'Test', sizes: [], zones: zones.map(id => ({ id })), build: kit => { build(kit) } }))
const strip = (kit: Kit, id: string, pixels: number, extra = {}) => kit.line(id, { group: 'g', role: 'edge', zone: 'a', path: [V(0, 0, 0), V(1, 0, 0)], pixels, ...extra })

test('pixels follow from length and density', () => {
  const { fixtures: [f] } = stage(kit => kit.line('l', { group: 'g', role: 'edge', zone: 'a', path: [V(0, 0, 0), V(2, 0, 0)], pixelsPerMetre: 30 }))
  assert.deepEqual([f.len, f.px, f.channels, f.universe, f.address], [2, 60, 180, 1, 1])
})
test('a strip that does not fit in the rest of a universe starts a new one', () => {
  const { fixtures: [a, b], universes } = stage(kit => { strip(kit, 'a', 100); strip(kit, 'b', 100) })
  assert.deepEqual([a.universe, b.universe, b.address, universes], [1, 2, 1, 2])
})
test('the pieces of one strip stay in sequence, 170 pixels to a universe', () => {
  const { fixtures: [, b] } = stage(kit => { strip(kit, 'a', 100, { run: 'x' }); strip(kit, 'b', 100, { run: 'x' }) })
  assert.deepEqual([b.universe, b.address, b.lastUniverse], [1, 301, 2])
})
test('single lights come before pixel strips', () => {
  const { fixtures: [s, p] } = stage(kit => { strip(kit, 's', 10); kit.light('p', { group: 'g', role: 'uplight', zone: 'a', at: V(0, 0, 0) }) })
  assert.deepEqual([p.universe, s.universe], [1, 2])
})
test('two lights cannot have the same name', () => { assert.throws(() => stage(kit => { strip(kit, 'a', 1); strip(kit, 'a', 1) }), /Two lights/) })
test('nine zones are too many', () => { assert.throws(() => stage(() => {}, Array.from('abcdefghi')), /9 light zones; 8 is the limit/) })
test('the light list says what a wound strip is wound round', () => {
  const list = csv(stage(kit => { strip(kit, 'a', 1, { wrap: 3 }); strip(kit, 'b', 1, { wrap: 3, note: 'pixel strip, 3 turns round the trunk' }) })); assert.match(list, /3 turns round the leg/); assert.match(list, /3 turns round the trunk/)
})
test('a second path shows the same pixels and takes no channels', () => {
  const { fixtures: [a, b] } = stage(kit => { strip(kit, 'a', 10, { copy: [V(0, 0, -1), V(1, 0, -1)] }); strip(kit, 'b', 10) })
  assert.deepEqual([a.px, a.channels, a.len, b.address], [10, 30, 1, 31])
})
