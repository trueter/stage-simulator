import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createPrefs } from '../src/prefs.ts'

const NAMES = { views: ['Crowd', 'Logo', 'Sunset'], programs: ['Rainbow', 'Heartbeat', 'Lights off'] }
const memory = (start: Record<string, string> = {}) => { const all = { ...start }; return { all, getItem: (k: string) => all[k] ?? null, setItem: (k: string, v: string) => { all[k] = v } } }

test('the last choice and the favourites come back, for each stage on its own', () => {
  const store = memory(), a = createPrefs(store, 'grove/tree', NAMES); a.picked('views', 'Logo'); a.picked('programs', 'Heartbeat'); assert.equal(a.star('views', 'Sunset'), true); a.star('programs', 'Rainbow'); assert.equal(a.star('programs', 'Rainbow'), false)
  const b = createPrefs(store, 'grove/tree', NAMES); assert.equal(b.last('views'), 'Logo'); assert.equal(b.last('programs'), 'Heartbeat'); assert.ok(b.starred('views', 'Sunset')); assert.ok(!b.starred('programs', 'Rainbow')); assert.deepEqual(b.order('views'), ['Sunset', 'Crowd', 'Logo'])
  assert.equal(createPrefs(store, 'grove/other', NAMES).last('views'), undefined)
})
test('names that have gone are left out', () => {
  const p = createPrefs(memory({ k: JSON.stringify({ last: { views: 'Attic', programs: 'Rainbow' }, stars: { views: ['Attic', 'Logo'], programs: 'Rainbow' } }) }), 'k', NAMES)
  assert.equal(p.last('views'), undefined); assert.equal(p.last('programs'), 'Rainbow'); assert.deepEqual(p.order('views'), ['Logo', 'Crowd', 'Sunset']); assert.deepEqual(p.order('programs'), NAMES.programs)
})
test('the theme comes back, and hiding a part does not lose it', () => {
  const store = memory(), a = createPrefs(store, 'k', NAMES); assert.equal(a.theme(), undefined); a.wear('Thai'); a.hide('Tent', true); assert.equal(createPrefs(store, 'k', NAMES).theme(), 'Thai'); assert.equal(createPrefs(memory({ k: '{"theme":3}' }), 'k', NAMES).theme(), undefined)
})
test('broken or missing storage does no harm', () => {
  for (const text of ['', 'x', 'null', '[]', '3', '{"last":3,"stars":[1]}']) assert.deepEqual(createPrefs(memory({ k: text }), 'k', NAMES).order('views'), NAMES.views)
  const no = () => { throw new Error('denied') }; for (const store of [undefined, { getItem: no, setItem: no }]) { const p = createPrefs(store, 'k', NAMES); p.picked('views', 'Logo'); p.star('views', 'Logo'); assert.equal(p.last('views'), 'Logo'); assert.ok(p.starred('views', 'Logo')) }
})
test('hidden parts of the stage stay hidden until somebody shows them again', () => {
  const store = memory(), a = createPrefs(store, 'k', NAMES); a.hide('Tent', true); a.hide('Trees', true); a.hide('Tent', false)
  const b = createPrefs(store, 'k', NAMES); assert.deepEqual(b.hidden(), ['Trees']); assert.ok(b.hides('Trees')); b.picked('views', 'Logo'); assert.deepEqual(createPrefs(store, 'k', NAMES).hidden(), ['Trees'])
  assert.deepEqual(createPrefs(memory({ k: '{"hidden":[1,"Tent"]}' }), 'k', NAMES).hidden(), ['Tent']); assert.deepEqual(createPrefs(memory({ k: '{"hidden":"Tent"}' }), 'k', NAMES).hidden(), [])
})
