// The model for Unreal has to fit the stage: every light needs a surface that shows it, at the place where the light is.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'

const here = import.meta.dirname, read = (file: string) => JSON.parse(fs.readFileSync(path.join(here, file), 'utf8'))
const fixtures: { id: string; kind: string; group: string; position: number[]; pixels?: number[][]; centre?: number[] }[] = read('../../events/afrikaburn-2027/stages/why-not/exports/pixel-positions.json').fixtures
const { picture: [wide, tall], places, shines } = read('StageSimulator/StageBuilder/Scene/scene.json').live as { picture: number[]; places: Record<string, number[]>; shines: Record<string, { light: string }> }
const file = fs.readFileSync(path.join(here, 'StageSimulator/StageBuilder/Scene/stage.glb')), size = file.readUInt32LE(12), model = JSON.parse(file.toString('utf8', 20, 20 + size))

const numbers = (accessor: number, width: number) => {
  const a = model.accessors[accessor], view = model.bufferViews[a.bufferView], start = 28 + size + (view.byteOffset ?? 0) + (a.byteOffset ?? 0), step = view.byteStride ?? width * 4
  return Array.from({ length: a.count }, (_, i) => Array.from({ length: width }, (_, k) => file.readFloatLE(start + i * step + k * 4)))
}

test('the LED picture has a place for every pixel of the stage, in the order of the light list', () => {
  assert.deepEqual(Object.keys(places), fixtures.map(f => f.id))
  const used = new Set<string>()
  for (const f of fixtures) { const [column, row, count] = places[f.id]; assert.equal(count, f.pixels?.length ?? 1, f.id); assert.ok(column + count <= wide && row < tall, f.id); for (let i = 0; i < count; i++) used.add(`${column + i} ${row}`) }
  assert.equal(used.size, fixtures.reduce((n, f) => n + (f.pixels?.length ?? 1), 0))
})

test('every light except the laser shows on a surface close to it', () => {
  const owner = new Map<string, [typeof fixtures[number], number]>(), shown = new Set<string>()
  for (const f of fixtures) { const [column, row, count] = places[f.id]; for (let i = 0; i < count; i++) owner.set(`${column + i} ${row}`, [f, i]) }
  for (const node of model.nodes) {
    if (node.mesh === undefined) continue
    const name = node.name.toLowerCase(), { POSITION, TEXCOORD_1 } = model.meshes[node.mesh].primitives[0].attributes, strips = name.startsWith('leds_')
    assert.equal(TEXCOORD_1 !== undefined, strips || name in shines, name)
    if (TEXCOORD_1 === undefined) continue
    const at = numbers(POSITION, 3)
    numbers(TEXCOORD_1, 2).forEach(([u, v], i) => {
      const [f, k] = owner.get(`${Math.floor(u * wide)} ${Math.floor(v * tall)}`)!
      if (!strips) assert.equal(f.id, shines[name].light)
      const near = [k - 1, k, k + 1].map(j => (f.pixels ?? [f.position])[j]).filter(Boolean), away = Math.min(...near.map(p => Math.hypot(...p.map((c, n) => c - at[i][n]))))
      assert.ok(away < (f.pixels ? .3 : 1.2), `${name} shows ${f.id} ${k} from ${away.toFixed(2)} m away`)
      if (strips || !f.pixels) shown.add(f.id)
    })
  }
  assert.deepEqual(fixtures.filter(f => f.kind !== 'laser' && !shown.has(f.id)).map(f => f.id), [])
})
