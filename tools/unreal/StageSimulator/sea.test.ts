import fs from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { growthOf, ISLES, landAt } from '@stage/core'
import { themes } from '../../../events/afrikaburn-2027/stages/why-not/themes.ts'
import { textilesData, growthData, plainData } from './plain.ts'
import { skyPictures } from './sky.ts'
import { clang, numbers, program } from './Tests/processor.ts'

const { isles } = themes.find(t => t.place)!.place!

test('the shader draws the beach where the page thinks that it is', { skip: !clang && 'needs clang++', timeout: 60_000 }, t => {
  const { write, run } = program(t, 'sea'), [isle] = isles, spots: [number, number][] = Array.from({ length: 400 }, (_, i) => [Math.cos(i) * i * .15, 6 + Math.sin(i) * i * .15]); write('noise', skyPictures().Noise.pixels)
  const out = numbers(run([...isle, ...spots.flat()])); assert.equal(out.length, spots.length * 9); let dry = 0, wet = 0
  spots.forEach(([x, z], i) => {
    const [land, r, g, b, water, mirrors, ...light] = out.subarray(i * 9, i * 9 + 9); assert.ok(Math.abs(land - landAt([isle], x, z)) < 1e-3, `${land} at ${x}, ${z}`)
    assert.ok([r, g, b, ...light].every(v => Number.isFinite(v) && v >= 0) && Math.max(r, g, b) < 1); assert.ok(mirrors >= 0 && mirrors <= .72 && mirrors <= water)
    if (land > 1.5) { dry++; assert.equal(water, 0); assert.ok(r > b, 'sand') } if (land < -7) { wet++; assert.ok(water > .9 && water <= 1); assert.ok(b > r, 'sea') }
  })
  assert.ok(dry > 50 && wet > 50)
})

test('the app gets the palms of the page, and the lamps that the sea mirrors', async () => {
  const all = growthData(), read = (s: string) => new Float32Array(new Uint8Array(Buffer.from(s, 'base64')).buffer); assert.ok(isles.length <= ISLES); assert.ok(Object.keys(all).length)
  for (const [name, { at, facing, paint }] of Object.entries(all)) { const its = growthOf(themes.find(t => t.name === name)!), n = its.sway.length; assert.equal(n % 3, 0); assert.equal(read(at).length, n * 3); assert.equal(read(facing).length, n * 3); assert.equal(read(paint).length, n * 4); assert.equal(read(paint)[7], Math.fround(its.sway[1])); assert.ok(read(at).every(v => Math.abs(v) < 100)) }
  const { lamps } = await plainData(); assert.equal(lamps.length % 5, 0); assert.ok(lamps.length > 0 && lamps.length <= 35)
})

test('the app gets the carpets of the page', async () => {
  const { list, pictures } = await textilesData(), power = (n: number) => Number.isInteger(Math.log2(n)); let i = 0
  for (const t of themes) for (const [material, carpet] of Object.entries(t.textiles ?? {})) {
    const { theme, picture, meshes } = list[i++], { wide, high, pixels } = pictures[picture], page = carpet.pixels(), row = wide * 3; assert.equal(theme, t.name); assert.ok(meshes.length > 0, `nothing on the stage is made of ${material}`)
    assert.ok(power(wide) && power(high), 'Unreal makes no smaller copies of other sizes'); assert.equal(page.length, row * high); assert.ok(Buffer.from(page.subarray(0, row)).equals(pixels.subarray(row * (high - 1))), 'the first row of the app is the front')
  }
  assert.ok(i > 0); assert.equal(list.length, i)
  for (const t of themes) { const all = list.filter(l => l.theme === t.name).flatMap(l => l.meshes); assert.equal(new Set(all).size, all.length, 'the app knows a mesh by its name, so a name must not stand for two patterns') }
  const glb = fs.readFileSync(new URL('./StageBuilder/Scene/stage.glb', import.meta.url)), nodes: { name: string }[] = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12))).nodes, there = new Set(nodes.map(n => n.name.replace(/_\d+$/, '')))
  for (const { meshes } of list) for (const m of meshes) assert.ok(there.has(m), `${m} is not in StageBuilder/Scene. Run prepare.ts again.`)
})
