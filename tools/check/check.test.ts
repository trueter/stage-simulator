import assert from 'node:assert/strict'
import { test } from 'node:test'
import { box, buildStage, defineStage, V } from '@stage/core'
import { addressMistakes, factMistakes, sameModel, zoneMistakes } from './check.ts'

const sample = () => buildStage(defineStage({
  id: 'test', title: 'Test', sizes: [], zones: [{ id: 'a' }],
  build({ prop, line }) { prop('box', { group: 'g', material: 'm', shape: box(1, 1, 1) }); for (const id of ['one', 'two']) line(id, { group: 'g', role: 'edge', zone: 'a', path: [V(0, 0, 0), V(1, 0, 0)], pixels: 60 }) },
}))

test('a correct stage has no mistakes', () => { const st = sample(); assert.deepEqual([...zoneMistakes(st), ...addressMistakes(st)], []) })
test('finds a light without a known zone', () => { const st = sample(); st.fixtures[0].zone = 'nowhere'; assert.match(zoneMistakes(st).join(), /"one" is in the zone "nowhere"/) })
test('finds overlapping addresses', () => { const st = sample(); st.fixtures[1].address = 100; assert.match(addressMistakes(st).join(), /"one" and "two" share addresses in universe 1/) })

test('finds a size that counts as known while its source says that it is not', () => {
  assert.deepEqual(factMistakes([['A', 'A part'], ['A1', 'Width', 'given', 'Written on the plan.'], ['A2', 'Depth', 'given', 'Worked out from A1.'], ['A3', 'Height', 'est', 'Our guess, no source.'], ['A4', 'Length', 'given', 'Measured with a tape, 12 January 2027. Before, 6 m was assumed.']]), [])
  const wrong = (why: string) => factMistakes([['A1', 'Height', 'est', 'Our guess.'], ['A2', 'Width', 'given', why]]).join()
  assert.match(wrong('Assumes standard containers.'), /"Width".*says "Assumes"/); assert.match(wrong('Read off the SketchUp picture.'), /says "Read off the SketchUp picture"/); assert.match(wrong('Placed by eye.'), /says "by eye"/)
  assert.match(wrong('Worked out from A1.'), /worked out from A1, which is not/); assert.match(wrong(''), /has no source/)
})

test('a model stays the same with a rounding error, but not with a moved point or another order', () => {
  const model = (x: number, corner = 1) => {
    const json = Buffer.from(JSON.stringify({ accessors: [{ bufferView: 0, componentType: 5126 }, { bufferView: 1, componentType: 5125 }], bufferViews: [{ byteLength: 4 }, { byteOffset: 4, byteLength: 4 }] }).padEnd(200)), glb = Buffer.alloc(20 + json.length + 16)
    glb.writeUInt32LE(json.length, 12); json.copy(glb, 20); glb.writeFloatLE(x, 28 + json.length); glb.writeUInt32LE(corner, 32 + json.length); return glb
  }
  assert.ok(sameModel(model(.5), model(.5 + 6e-8)))
  assert.ok(!sameModel(model(.5), model(.501)))
  assert.ok(!sameModel(model(.5), model(.5, 2)))
})
