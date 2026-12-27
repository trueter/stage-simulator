import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BODY_GLSL, bodyShapes, PEOPLE, ROW, WEAR } from '@stage/renderer/crowd'
import type { BufferGeometry } from 'three'
import { crowdData, thePeople } from './crowd.ts'
import { clang, numbers, program } from './Tests/processor.ts'

const CELLS = 14 // the page has one more, for the light, which Unreal gives
const WORN = 11 * 4 + 1 // what somebody wears. The app has it one number earlier, where the page has light

test('the people of the app are those of the stage page, and walk and dance like them', { skip: !clang && 'needs clang++', timeout: 120_000 }, async t => {
  const people = await thePeople(), d = await crowdData(), { write, run } = program(t, 'crowd'), long = (v: number[]) => [v.length, ...v]
  write('solid', people.map().solid); write('plan', Buffer.from(new Float64Array([...d.focus, d.most, d.seed, ...[d.busy, d.spots, d.skins, d.hairs, d.tops, d.trousers, d.coats, d.leds].flatMap(long)]).buffer))
  const steps: [dt: number, beat: number, hour: number, amount: number, eye: [number, number, number], shown: boolean][] = []; let time = 0
  for (let i = 0; i < 9000; i++) { const dt = i % 700 < 20 ? 0 : 1 / 30 + (i % 7) * .002; time += dt; steps.push([dt, time * 2.03, (22 + time / 40) % 24, i < 6500 ? 1 : .3, [Math.sin(time * .1) * 4, 1.7, 5 + Math.cos(time * .07) * 3], i % 100 === 0 || i < 3]) }
  const out = numbers(run([], steps.map(([dt, beat, hour, amount, eye, shown]) => [dt, beat, hour, amount, ...eye, +shown].join(' ')).join('\n'))), size = 1 + PEOPLE * CELLS * 4
  const page = people.tex.image.data as Float32Array, spots = { array: new Float32Array(PEOPLE * 4), needsUpdate: false }; let n = 0, most = 0, least = Infinity, off = 0
  for (const [dt, beat, hour, amount, [x, y, z], shown] of steps) {
    const there = people.update(dt, beat, hour, amount, { x, y, z } as never, [], spots); if (!shown) continue
    const at = n++ * size; assert.equal(out[at], there, `picture ${n}`); most = Math.max(most, there); least = Math.min(least, there)
    for (let i = 0; i < PEOPLE; i++) if (page[(i * ROW + 13) * 4 + 3]) for (let k = 0; k < CELLS * 4; k++) { if (k >= 27 && k < 48 && [27, 31, 35, 39, 43, 44].includes(k)) continue; const by = Math.abs(out[at + 1 + i * CELLS * 4 + (k === WORN ? k - 1 : k)] - page[i * ROW * 4 + k]); off = Math.max(off, by); assert.ok(by < 1e-3, `picture ${n}, person ${i}, number ${k}: ${out[at + 1 + i * CELLS * 4 + k]} instead of ${page[i * ROW * 4 + k]}`) }
  }
  assert.equal(out.length, n * size); assert.ok(most > 90 && least < 60, `${least} to ${most} people`); t.diagnostic(`${least} to ${most} people over ${Math.round(time)} seconds, at most ${off.toExponential(1)} apart`)
})

test('the shader of the app bends, paints and lights the people like that of the page', { skip: !clang && 'needs clang++', timeout: 60_000 }, async t => {
  const page = BODY_GLSL.slice(BODY_GLSL.indexOf('void rx')).replace(/\b(?:inout|out) vec3 (\w+)/g, 'float3& $1').replace(/\bvec([234]) (?=\w)/g, 'float$1 ').replace(/(?<![\w.])(\d*\.\d+|\d+\.)(?![\w.])/g, '$1f'), { write, run } = program(t, 'people', { 'page.inc': page })
  const people = await thePeople(), spots = { array: new Float32Array(PEOPLE * 4), needsUpdate: false }; for (let i = 0; i < 400; i++) people.update(1 / 20, i / 10, 23, 1, { x: 0, y: 1.7, z: 9 } as never, [], spots)
  write('table', Buffer.from((people.tex.image.data as Float32Array).buffer))
  write('corners', Buffer.from(new Float32Array((bodyShapes() as [number, BufferGeometry][]).flatMap(([, { attributes: { position: p, normal: n, part: q } }]) => Array.from({ length: p.count }, (_, i) => [...p.array.slice(i * 3, i * 3 + 3), ...n.array.slice(i * 3, i * 3 + 3), ...q.array.slice(i * 4, i * 4 + 4)]).flat())).buffer))
  const [[place, way, paint, light, corners], ...shining] = run([]).toString().trim().split(/\r?\n/).map(line => line.split(' ').map(Number)); assert.ok(corners > 3000); for (const v of [place, way, paint, light]) assert.ok(v < 1e-4, `${place} m, ${way}, ${paint}, ${light}`)
  // What somebody wears lights them, strongest where it is
  assert.equal(shining.length, 14); for (const [wear, next, most] of shining) if (wear === WEAR.staff) assert.equal(most, 0, 'a staff is too far away'); else assert.ok(next > most * .6 && most > .001 && most < .3, `thing ${wear}: ${next} next to it, ${most} at most`)
})
