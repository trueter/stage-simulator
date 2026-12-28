// Playing without a screen and comparing. The pictures need a browser, so GitHub tries them in a workflow of its own (.github/workflows/compare.yml).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { StageDefinition } from '@stage/core'
import { findStage } from '@tools/events'
import { compareNumbers, comparePictures } from './compare.ts'
import { numbersOf } from './numbers.ts'
import { report } from './report.ts'
import { mistake, standard } from './setups.ts'

const { event, placement } = await findStage('afrikaburn-2027', 'why-not'), def = placement.stage, only = 'Heartbeat', plain = numbersOf(def, { only })

test('the same lights are the same, and another program is found where it differs', () => {
  assert.deepEqual(compareNumbers(plain, numbersOf(def, { only })), { lights: [], runs: [], same: 1 })
  const show = def.show!, other: StageDefinition = { ...def, show: { ...show, programs: show.programs.map(p => p.name === only ? { ...p, f(x, t, o) { p.f(x, t, o); if (t >= 3 && x.role === 'garland') o[0] = 1 } } : p) } }
  const { runs, same } = compareNumbers(plain, numbersOf(other, { only })); assert.equal(same, 0); assert.equal(runs.length, 1); assert.match(runs[0].what[0], /^other colours from second 3 on, by up to \d+ of 255: Star garland \d+ % of the time$/)
})
test('a run that is new or gone is said', () => { const none = numbersOf(def, { only: 'no such run' }); assert.deepEqual(compareNumbers(none, plain).runs, [{ name: only, what: ['is new'] }]); assert.deepEqual(compareNumbers(plain, none).runs, [{ name: only, what: ['is gone'] }]) })
test('a light with another number of pixels is said, and the others are still compared', () => {
  const more = structuredClone(plain); more.numbers.lights[0].count++; const found = compareNumbers(plain, more); assert.equal(found.lights.length, 1); assert.match(found.lights[0], /has \d+ pixels?, not \d+/); assert.equal(found.same, 1)
})
test('a single other point in a picture is found', () => {
  const grey = { wide: 2, high: 2, pixels: new Uint8Array(12).fill(40) }, one = { ...grey, pixels: grey.pixels.slice() }; one.pixels[7] = 41
  assert.equal(comparePictures(grey, grey)!.share, 0); const d = comparePictures(grey, one)!; assert.deepEqual([d.share, d.most], [.25, 1]); assert.deepEqual([...d.shown.subarray(0, 3)], [10, 10, 10]); assert.ok(d.shown[6] > 60); assert.equal(comparePictures(grey, { ...one, wide: 4, high: 1 }), null)
})
test('every picture to compare can be taken, and has a file of its own', () => {
  const all = standard(event, placement).flat(); for (const s of all) assert.equal(mistake(placement, s), ''); assert.equal(new Set(all.map(s => s.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'))).size, all.length)
  assert.match(mistake(placement, { name: '', view: 'Nowhere' }), /There is no view "Nowhere"/); assert.match(mistake(placement, { name: '', look: 'Full stage' }), /need --live/); assert.match(mistake(placement, { name: '', demo: 3, view: 'Crowd' }), /brings its own camera/)
})
test('names from a pull request can bring no code into the report', () => { const { page, summary } = report([{ stage: 'a/b', numbers: { lights: ['<img src=x>'], runs: [], same: 0 }, pictures: { changes: [{ name: '<b>', share: 1, most: 9, after: 'x.png' }], same: 0 } }]); assert.doesNotMatch(page + summary, /<img src=x>|<b>/); assert.match(summary, /\| new \|/) })
