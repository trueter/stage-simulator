import fs from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { awayFrom as awayFromStreet, streetPoints, streetsOf } from '@stage/core'
import type { Point3 } from '@stage/core'
import { findStage } from '@tools/events'
import { awayFrom, beams, HEART, SHAPES, SYMBOLS } from '../../../events/afrikaburn-2027/extras/fire-shapes.ts'
import { fireData, shapesPicture } from './fire.ts'
import { glslFiles } from './glsl.ts'
import { skyPictures } from './sky.ts'
import { clang, numbers, program } from './Tests/processor.ts'

const WIDE = 320, HIGH = 180, read = (file: string) => fs.readFileSync(new URL(file, import.meta.url), 'utf8')

/** Where the heart has to lie: the middle of the widest street. */
async function playa() {
  const { event, placement } = await findStage('afrikaburn-2027', 'why-not'), streets = streetsOf(event.site, placement)!
  const ring = streets.lines.reduce((a, b) => b.width > a.width ? b : a), points = streetPoints(ring.curves), middle = (i: number) => { const v = points.map(p => p[i]); return Math.round((Math.min(...v) + Math.max(...v)) / 2) }
  return { at: [middle(0), middle(1)], streets, points }
}
async function fireViews() { const { views } = (await findStage('afrikaburn-2027', 'why-not')).placement.stage; return ['Burning sky', 'Burning heart'].map(name => ({ name, ...views![name], home: views![name].home ?? [0, 0, 0] as Point3 })) }

test('the shaders that the page takes from the app are up to date', () => { for (const [file, text] of glslFiles()) assert.equal(fs.readFileSync(file, 'utf8'), text, 'run node tools/unreal/StageSimulator/glsl.ts') })

test('the heart is 3 metres high, lies in the middle of the playa and stands on no street', async () => {
  const { at: [x, z], streets, points } = await playa(), all = beams(), up = all.flatMap(b => { const reach = b.half[0] * Math.abs(b.along[1]) + b.half[1] * Math.hypot(b.along[0], b.along[2]); return [b.at[1] - reach, b.at[1] + reach] })
  assert.equal(HEART.high, 3); assert.deepEqual(HEART.at, [x, z]); assert.ok(Math.max(...up) >= 3 && Math.max(...up) < 3.1, `${Math.max(...up)} metres high`); assert.ok(Math.min(...up) > -.15)
  const far = points.map(p => Math.hypot(p[0] - x, p[1] - z)); assert.ok(Math.min(...far) > 300, `${Math.min(...far)} metres to the ring`)
  const street = Math.min(...streets.lines.flatMap(l => streetPoints(l.curves).map(p => awayFromStreet(p, x, z) - l.width / 2))); assert.ok(street > HEART.long, `a street ${street} metres away`)
  for (const b of all) { assert.ok(Math.abs(Math.hypot(...b.along) - 1) < 1e-9 && Math.abs(Math.hypot(...b.across) - 1) < 1e-9); assert.ok(Math.abs(b.along.reduce((n, v, i) => n + v * b.across[i], 0)) < 1e-9); assert.ok(Math.hypot(b.at[0], b.at[2]) < HEART.long * .7) }
})

test('the app and its shaders count the fire alike', async () => {
  const d = fireData(), shader = read('Shaders/Fire.usf'), pass = read('Source/StageLight/FirePass.cpp'), header = read('Source/StageLight/FirePass.h')
  assert.equal(SYMBOLS.length, 4); assert.equal(d.symbols.length, 20); assert.match(header, /Symbols = 4;/); assert.match(shader, /FireFirstWall = 36, FireFirstSpark = 72;/); assert.match(header, /Lines = 2;/); assert.match(pass, /2 \* \(FFireStock::Symbols \+ FFireNow::Lines\) \+ 12 \+ 2 \* Sparks/)
  assert.equal(Buffer.from(d.beams, 'base64').length, beams().length * 13 * 4); assert.match(read('Source/StageSimulator/StageFire.cpp'), /BeamNumbers = 13;/)
  for (const v of await fireViews()) { const [x, y, z] = v.look.map((n, i) => n - v.home[i]); assert.ok(Math.abs(x) <= 60 && Math.abs(z) <= 60 && y <= 20 && Math.hypot(...v.at.map((n, i) => n - v.look[i])) <= 60, `${v.name}: the camera cannot go there`) }
  // Fire.ush begins again after 600 seconds, so whatever moves the noise has to move it by a whole number of times until then
  const speeds = [...read('Shaders/Fire.ush').matchAll(/Time \* (\d*\.\d+)f/g)].map(m => +m[1]).filter(v => v !== .6283185); assert.ok(speeds.length > 10); for (const v of speeds) assert.ok(Math.abs(v * 600 - Math.round(v * 600)) < 1e-6, `${v}`)
})

test('the symbols burn in the sky, and the heart on the playa', { skip: !clang && 'needs clang++', timeout: 120_000 }, async t => {
  const { write, run } = program(t, 'fire'), d = fireData(), [x, z] = d.at, views = await fireViews(), floats = (v: number[]) => Buffer.from(new Float32Array(v).buffer)
  write('noise', skyPictures().Noise.pixels); write('shapes', shapesPicture().pixels); write('beams', Buffer.from(d.beams, 'base64')); write('about', floats([...d.shapes, ...d.symbols, x, z, d.high, d.size]))
  const PAPER = [3072, 512], ink = new Uint8Array(PAPER[0] * PAPER[1]), quiet = [0, 1, 0, 0, 0, 0, 0, 1]; write('ink', ink); write('say', floats(quiet)) // nobody says anything yet
  const draw = (at: number[], look: number[], fov: number, time: number) => numbers(run([...at, ...look, fov, WIDE, HIGH, time])), bright = (p: Float32Array, i: number) => p[i * 4] + p[i * 4 + 1] + p[i * 4 + 2]

  SYMBOLS.forEach(({ name, lines, half }, n) => { // each one alone, from bottom to top of the picture
    const [a, u, c] = d.symbols.slice(n * 5), away = awayFrom(lines), at = [0, 1.7, 40], p = draw(at, at.map((v, i) => v + [a, u, c][i]), half * 2 * 1.1, 12.3), reach = Math.tan(half * 1.1 * Math.PI / 180) / Math.tan(half * Math.PI / 180); let on = 0, off = 0, ons = 0, offs = 0, blue = 0
    for (let i = 0; i < WIDE * HIGH; i++) {
      const across = (i % WIDE + .5 - WIDE / 2) / HIGH * 2 * reach, up = (HIGH / 2 - (i / WIDE | 0) - .5) / HIGH * 2 * reach, far = away(across, up); if (Math.abs(across) > 1.1) continue
      if (far < -.005) { on += bright(p, i); ons++ } else if (far > .06) { off += bright(p, i); offs++ }
      if (p[i * 4 + 2] > p[i * 4] && far < .1) blue++
    }
    assert.ok(ons > 100 && on / ons > 4 * off / offs, `${name}: lines ${on / ons}, between them ${off / offs}`); assert.ok(on / ons > 1.5, `${name} is dark`); assert.equal(blue, 0, `${name} is not the colour of fire`)
    t.diagnostic(`${name}: ${(on / ons).toFixed(2)} on its lines, ${(off / offs).toFixed(2)} beside them`)
  })

  const above = (time: number) => draw([x, 40, z + .1], [x, 0, z], 40, time), first = above(0), hides = (p: Float32Array, across: number, deep: number) => { const k = HIGH / (2 * 40 * Math.tan(20 * Math.PI / 180)); return p[(Math.round(HIGH / 2 + deep * k) * WIDE + Math.round(WIDE / 2 + across * k)) * 4 + 3] }
  assert.equal(hides(first, 0, 0), 0, 'nothing burns inside of the heart'); assert.equal(hides(first, 12, 0), 0); assert.ok([-1, 1].every(side => [8, 8.6, 9.2].some(across => hides(first, side * across, -3) > .1)), 'both lobes burn'); assert.ok([5, 6, 7, 8].some(deep => hides(first, 0, deep) > .1), 'its tip burns')
  const again = above(600), later = above(3), apart = (p: Float32Array) => { let n = 0; for (let i = 3; i < p.length; i += 4) n = Math.max(n, Math.abs(p[i] - first[i])); return n }; assert.ok(apart(again) < .02, `it jumps by ${apart(again)}`); assert.ok(apart(later) > .2, 'it stands still')
  const sky = views[0], still = draw(sky.at, sky.look, sky.fov, 0); assert.ok(still.every(Number.isFinite)); for (let i = 0; i < WIDE; i++) assert.ok(still[i * 4 + 3] < .01, 'a symbol is cut off at the top of its view')

  // words: five upright bars stand for letters, as wide as the picture allows. The first one is sung at once, the last one after five seconds. Each catches fire in its turn, burns, and goes out, and the symbols make room for them
  const unit = PAPER[1] / 2.8, bars = [-6, -3, 0, 3, 6], up = 35 * Math.PI / 180, way = [0, Math.sin(up), -Math.cos(up)], eye = [0, 1.7, 40]
  for (const b of bars) for (let py = -unit | 0; py < unit; py++) for (let px = -unit / 4 | 0; px < unit / 4; px++) ink[(PAPER[1] / 2 + py) * PAPER[0] + Math.round(PAPER[0] / 2 + b * unit) + px] = 255
  write('ink', ink)
  const words = (sung: number, out: number, symbols: number) => { write('say', floats([...way, Math.tan(5 * Math.PI / 180), .15, sung, out, symbols])); return draw(eye, eye.map((v, i) => v + way[i]), 45, 12.3) }, k = HIGH / 2 / Math.tan(22.5 * Math.PI / 180) * Math.tan(5 * Math.PI / 180), glows = (p: Float32Array, b: number) => bright(p, Math.round(HIGH / 2) * WIDE + Math.round(WIDE / 2 + b * k))
  const burn = words(8, 0, 2), half = words(2.6, 0, 2), gone = words(8, 1, 2), early = words(-.5, 0, 2)
  for (const b of bars) assert.ok(glows(burn, b) > 1.5, `the letter at ${b} is dark`); for (const b of [-4.5, 4.5]) assert.ok(glows(burn, b) < .3, 'it burns between the letters')
  for (const b of [-6, -3]) assert.ok(glows(half, b) > 1.5, `the letter at ${b} is late`); for (const b of [3, 6]) assert.ok(glows(half, b) < .1, `the letter at ${b} is early`)
  for (const p of [gone, early]) for (let i = 3; i < p.length; i += 4) assert.equal(p[i], 0, 'something still burns')
  assert.ok(words(8, 1, 1).some((v, i) => i % 4 === 3 && v > .5), 'the symbols are back')

  assert.ok(SHAPES.REACH > 1.38, 'the glow ends within its square')
})
