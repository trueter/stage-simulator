// The stages under Fun: what the app loads for them, against the page.
import { spawnSync } from 'node:child_process'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { channelMap, lightPoints, pixelMap, PRESSES, run } from '@stage/lights'
import type { Show } from '@stage/core'
import { lightList } from '../../bridge/light-list.ts'
import { dataFiles, placeFiles, placeList } from './app.ts'
import { levels, PLACES } from './places.ts'
import { demoPlayer, OLD } from './Tests/demo-frame.ts'

const here = import.meta.dirname, code = (name: string) => fs.readFileSync(path.join(here, 'Source/StageSimulator', name), 'utf8')
const python = spawnSync('python3', ['--version']).status === 0

test('every level that the app can go to is packed with it', () => {
  const config = fs.readFileSync(path.join(here, 'Config/DefaultGame.ini'), 'utf8')
  for (const level of levels().split('+')) assert.ok(config.includes(`"${level}"`), `${level} is missing in DefaultGame.ini`)
  assert.deepEqual(placeList().map(p => p.name), ['Playground', 'Prayer grove']); for (const p of placeList()) assert.ok(p.wide > 0, `${p.name} has its own letters`)
})

test('the data of another stage has the same parts as that of Why Not', { skip: !python && 'python3 is not installed', timeout: 60_000 }, async () => {
  const { files: home } = await dataFiles() as { files: Record<string, object> }
  for (const place of PLACES) {
    const { exposure: _, trees, ...files } = await placeFiles(place); assert.ok(trees.many.length > 0)
    for (const [name, its] of Object.entries(files)) assert.deepEqual(Object.keys(its).toSorted(), Object.keys(home[name]).toSorted(), `${place.name}: ${name}.json`)
    assert.deepEqual(files.looks.has, [false, place.drums, false, false], 'only the trees of the prayer grove have patterns along the wire')
    const { views, pads, digits, size, lights } = files.stage
    assert.ok(views.length > 0 && lights.length > 0); assert.equal(pads.length, place.drums ? 6 : 0); assert.ok(!(digits && pads.length), 'the digits do one thing only')
    for (const l of lights) for (const [a, b] of l.parts) assert.ok(a >= 0 && b <= size && (b - a) % 3 === 0 && b > a, l.name)
  }
})

for (const place of PLACES) test(`${place.name}: the app plays the light programs of its page, also on Windows' old engine`, { timeout: 60_000 }, async () => {
  const { show } = await import(`../../../events/${place.event}/stages/${place.stage}/show.ts`) as { show: Show }, { built } = await lightList(place.event, place.stage)
  const px = pixelMap(built), { at, size } = channelMap(built, px); lightPoints(px, built)
  const draw = await demoPlayer(size, true, OLD, place), buf = new Uint8Array(px.length * 4), spill = new Float32Array(24)
  show.programs.forEach((p, i) => {
    const t = 10 + i * 20; draw(i + 1, t); const got = draw(i + 1, t + 5); assert.equal(got.shows, i + 1); run(px, p, p, 1, t + 5, 1, buf, spill)
    let other = 0; for (let k = 0; k < px.length; k++) if (at[k] >= 0 && [0, 1, 2].some(c => Math.abs(got.lights[at[k] + c] - buf[k * 4 + c]) > 2)) other++
    assert.ok(other < px.length * .02, `${p.name}: ${other} of ${px.length} pixels have another colour`)
  })
  const HIT = PRESSES.length + 1, words = code('DemoScript.h').match(/enum class Press[^{]*\{([^}]*)\}/)![1].split(',').map(w => w.trim()); assert.equal(words.indexOf('Hit'), HIT)
  const quiet = show.programs.findIndex(p => p.name === 'Warm-up') + 1
  const still = await demoPlayer(size, true, '', place); for (const player of [draw, still]) { player(quiet, 1000); player(quiet, 1005) }
  draw(quiet, 1005.02, { pressed: HIT, value: 2 }); still(quiet, 1005.02); const without = still(quiet, 1006.5).lights, other = draw(quiet, 1006.5).lights.filter((v, i) => Math.abs(v - without[i]) > 20).length
  if (place.drums) assert.ok(other > 500, `a beat brings light: ${other} channels`); else assert.equal(other, 0)
})

test('each stage has one ground, and what grows on it is not taken for it', () => {
  const one = /if re\.fullmatch\(r'(.*?)', name\)/.exec(fs.readFileSync(path.join(here, 'Scripts/level.py'), 'utf8'))![1]
  for (const place of PLACES) {
    const model = fs.readFileSync(path.join(here, 'StageBuilder/Places', place.id, 'stage.glb')), { nodes } = JSON.parse(model.subarray(20, 20 + model.readUInt32LE(12)).toString()) as { nodes: { name?: string }[] }
    assert.equal(nodes.filter(n => new RegExp(`^${one}$`).test(n.name ?? '')).length, 1, place.name)
  }
})
