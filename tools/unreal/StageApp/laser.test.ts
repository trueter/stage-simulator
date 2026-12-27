import fs from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { LASER_PATTERNS, LASER_RANGES, LASER_TURNS } from '@stage/lights'
import type { Stage } from '@stage/core'
import { HAZE } from '@stage/renderer/haze'
import { beamsNow, laserDefaults, laserLight, laserRoom, turnOf, turnFurther } from '@stage/renderer/laser-beams'
import type { LaserSettings } from '@stage/renderer/laser-beams'
import { lightList } from '../../bridge/light-list.ts'
import { laserData, roomData } from './laser.ts'
import { readPng } from './png.ts'
import { clang, compare, numbers, program } from './Tests/processor.ts'
import { HIGH, LASER_BOX, LASER_FILE, LASER_FINER, LASER_FROM, LASERS, laserShaders, WIDE } from './Tests/sky-pictures.ts'

/** For room.h. */
function room(write: (part: string, data: Uint8Array) => void, built: Stage) {
  const { from, grid, roof, blocks, heights } = roomData(built); write('room', Buffer.from(new Float64Array([...from, grid, ...roof, blocks.length, ...blocks.flat()]).buffer)); write('heights', Buffer.from(heights, 'base64'))
}
const words = (time: number, L: LaserSettings, turned: number) => [time, LASER_PATTERNS.indexOf(L.pattern), L.beams, L.spread, L.tilt, L.speed, L.color === 'rainbow' ? 1 : 0, ...(L.color === 'rainbow' ? [0, 0, 0] : new T.Color(L.color).toArray()), turned]

test('the beams of the laser end where those of the stage page do', { skip: !clang && 'needs clang++', timeout: 60_000 }, async t => {
  const { built } = await lightList('afrikaburn-2027', 'why-not'), its = laserRoom(built)!, { write, run } = program(t, 'beams'); room(write, built); let landed = 0, free = 0
  for (const pattern of LASER_PATTERNS) for (const [time, turned, more, turn = 0, since = 0] of [[0, 0, {}], [12.34, 2.1, { color: 'rainbow', beams: 23, spread: 140, tilt: -20, speed: 1.7 }], [987.6, 5, { beams: 1 }, 0, .2], [55.5, -.8, { beams: 40, spread: 95, tilt: 30, speed: 3 }, -140, 7]] as [number, number, Partial<LaserSettings>, number?, number?][]) {
    const L = { ...laserDefaults(), pattern, ...more }, want = beamsNow(L, time, its, turnFurther(turned, turn, since)), out = run([...words(time, L, turned), turn, since]), got = new Float64Array(out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength)); assert.equal(got.length, want.length * 7)
    want.forEach((b, i) => { [...b.end.toArray(), b.stops ? 1 : 0, b.color.r, b.color.g, b.color.b].forEach((v, k) => assert.ok(Math.abs(got[i * 7 + k] - v) < 1e-4, `${pattern} at ${time} s, beam ${i}, number ${k}: ${got[i * 7 + k]} instead of ${v}`)); if (b.stops) landed++; else free++ })
  }
  assert.ok(landed > 100 && free > 10, `${landed} beams land on something, ${free} do not`)
})

test('a pattern turns clockwise for the audience, as fast as it should, and stands still when that is off', () => {
  const free = { from: new T.Vector3(0, 50, 0), blocks: [], box: null, heights: new Float32Array() }, ways = (pattern: string, turned: number, time = 0) => beamsNow({ ...laserDefaults(), pattern, tilt: 0, beams: 8 }, time, free, turned).map(b => b.end.sub(free.from).normalize())
  const right = ways('Fan', 0).at(-1)!, low = ways('Fan', Math.PI / 2).at(-1)!; assert.ok(right.x > .3 && Math.abs(right.y) < 1e-9); assert.ok(low.y < -.3 && Math.abs(low.x) < 1e-9, 'what is on the right goes down')
  const apart = (a: T.Vector3[], b: T.Vector3[]) => Math.max(...a.map((v, i) => v.distanceTo(b[i]))); for (const pattern of LASER_PATTERNS) { assert.ok(apart(ways(pattern, 0), ways(pattern, 1)) > .1, pattern); assert.ok(apart(ways(pattern, .4), ways(pattern, .4 + 2 * Math.PI)) < 1e-9, pattern) }
  for (const pattern of Object.keys(LASER_TURNS)) { assert.ok(LASER_PATTERNS.includes(pattern)); assert.ok(apart(ways(pattern, 0, 3), ways(pattern, 0, 8)) < 1e-9, `${pattern} stands still without a rotation`) }
  const L = laserDefaults(); assert.equal(turnOf(L), 0); assert.ok(turnOf({ ...L, pattern: 'Cross' }) < 0); assert.equal(turnOf({ ...L, pattern: 'Cross', turn: 0 }), 0); assert.equal(turnOf({ ...L, turn: 40 }), 40)
  assert.ok(Math.abs(turnFurther(1, 90, 1) - 1 - Math.PI / 2) < 1e-9); assert.ok(Math.abs(turnFurther(1, -90, 1) - 1 + Math.PI / 2) < 1e-9); for (const from of [3, -3, 6, 100]) { const soon = turnFurther(from, 0, .1), later = turnFurther(from, 0, 3); assert.ok(Math.abs(soon) < Math.PI && Math.abs(later) < 1e-4, `off: from ${from} back to level`) } assert.ok(turnFurther(6, 0, .1) < 0, 'the shorter way')
})

test('the laser of the app looks like the one of the stage page', { skip: !clang && 'needs clang++', timeout: 60_000 }, t => {
  const page = readPng(fs.readFileSync(LASER_FILE)); assert.equal(page.note, laserShaders(), 'The laser of the stage page has changed. Change Shaders/Laser.ush too, and then run Tests/sky-pictures.ts')
  const { m, x, y, z } = LASER_BOX, { write, run } = program(t, 'laser'); room(write, { laser: new T.Vector3(...LASER_FROM), meshes: [], blocks: [{ m: new T.Matrix4().makeTranslation(m[0], m[1], m[2]), x0: x[0], x1: x[1], y0: y[0], y1: y[1], z0: z[0], z1: z[1] }] } as unknown as Stage)
  t.diagnostic(compare(LASERS, numbers(run(LASERS.flatMap(p => [...p.at, ...p.look, p.fov, WIDE * LASER_FINER, HIGH * LASER_FINER, ...words(p.time, p.laser, turnOf(p.laser) * Math.PI / 180 * p.time), 1]))), LASER_FINER, page, .06))
})

test('the haze round the laser glows as on the stage page', { skip: !clang && 'needs clang++', timeout: 60_000 }, t => {
  const looks = [[.6, 1.7, 9, 0, 3, -1], [0, 1.7, 4, 0, 6, -30], [-9, 2.4, 3, 0, 2.6, 5], [0, 3.7, -1.2, 0, 3.7, -1.3], [3, 2, 8, 3, 2, 400], [20, 9, 30, -4, 0, 2]].flatMap(l => [0, 77.7, 4000].map(time => [...l, ...LASER_FROM, time]))
  const { run } = program(t, 'haze', { 'page.h': HAZE.replace(/(?<![\w.])(\d+\.\d*|\.\d+|\d+(?=e))(e-?\d+)?/g, '$&f') }), both = numbers(run(looks.flat())); assert.equal(both.length, looks.length * 2)
  looks.forEach((l, i) => { const [app, page] = both.subarray(i * 2); assert.ok(page > .001 && Math.abs(app - page) < page * 1e-3, `from ${l}: ${app} instead of ${page}`) })
  const scene = fs.readFileSync(new URL('../../../packages/renderer/src/scene.ts', import.meta.url), 'utf8'), code = fs.readFileSync(new URL('Source/StageLight/LaserBeams.h', import.meta.url), 'utf8'), strong = /uHz\.value = high \? 0 : (\S+) \*/.exec(scene)![1], bright = /uHc\.value\[7\].*?multiplyScalar\((\S+) \*/.exec(scene)![1]
  assert.ok(code.includes(`*= ${bright}f * float(L.Bright) * ${strong}f * Haze * Night * Night`), 'the strength of the haze')
})

test('the app knows the patterns, colours and limits of the laser', async () => {
  const { patterns, colors, ranges, opens, heights, grid, blocks } = await laserData(), code = fs.readFileSync(new URL('Source/StageLight/LaserBeams.h', import.meta.url), 'utf8')
  assert.deepEqual(code.match(/enum class LaserPattern \{ (.*) \}/)![1].split(', '), patterns.map(p => p.name.replace(/ (.)/g, (_, c: string) => c.toUpperCase()))); assert.ok(blocks.length); assert.equal(Buffer.from(heights, 'base64').length, grid * grid * 4)
  assert.ok(colors[opens.color]); assert.equal(colors.filter(c => !c.light.length).length, 1); for (const p of patterns) assert.ok(Math.abs(p.turn) <= ranges.turn.max && p.turn % ranges.turn.step === 0); for (const k of ['beams', 'spread', 'tilt', 'turn', 'speed', 'bright'] as const) assert.ok(opens[k] >= ranges[k].min && opens[k] <= LASER_RANGES[k].max)
  const dust = /DustLight.*?\((\S+)f \+ (\S+)f \* Night \* Night\)/.exec(code)!.slice(1).map(Number), L = laserDefaults(); assert.ok(Math.abs(laserLight(L, .5).dust - L.bright * (dust[0] + dust[1] * .25)) < 1e-9)
})
