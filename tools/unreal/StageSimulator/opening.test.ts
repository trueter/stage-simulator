import { test } from 'node:test'
import assert from 'node:assert/strict'
import { channelMap, pixelMap } from '@stage/lights'
import { lightsAt, openingEye, opensFor, risen } from '@stage/core'
import type { Point3 } from '@stage/core'
import { lightList } from '../../bridge/light-list.ts'
import { show } from '../../../events/afrikaburn-2027/stages/why-not/show.ts'
import { names } from './demos.ts'
import { openingData } from './opening.ts'
import { demoPlayer, OLD } from './Tests/demo-frame.ts'
import { clang, program } from './Tests/processor.ts'

const { built } = await lightList('afrikaburn-2027', 'why-not'), px = pixelMap(built), plan = show.opening!

test('the camera of the app opens the stage as that of the page does', { skip: !clang && 'needs clang++', timeout: 60_000 }, t => {
  const { long, laser, quick, arrives: { seconds, dark, from, by } } = openingData(), to = { at: [1, 2, 9] as Point3, look: [-3, 2.5, -2] as Point3, fov: 60 }
  const moments = [true, false].flatMap(first => Array.from({ length: 200 }, (_, i) => ({ first, t: i / 180 * opensFor(plan, first) }))) // the last ones are past the end
  const says = [long, ...laser, seconds, dark, quick, ...from.at, ...from.look, from.fov, ...by.at, ...by.look, 0, ...to.at, ...to.look, to.fov].join(' ')
  const got = program(t, 'opening').run([], `${says}\n${moments.map(m => `${+m.first} ${m.t}`).join('\n')}`).toString().trim().split('\n').map(line => line.split(' ').map(Number)); assert.equal(got.length, moments.length)
  moments.forEach(({ first, t: at }, i) => { const second = lightsAt(plan, first, at), eye = openingEye(plan, first, at, to), want = [opensFor(plan, first), second, risen(plan.laser, second), ...eye.at, ...eye.look, eye.fov]; want.forEach((v, k) => assert.ok(Math.abs(got[i][k] - v) < 1e-6, `${first ? 'first' : 'later'}, second ${at}, number ${k}`)) })
})

test('both ways of opening end in the view itself, and never go below the ground', () => {
  const { at, look, fov } = built.def.views!.Crowd
  for (const first of [true, false]) {
    const long = opensFor(plan, first), end = openingEye(plan, first, long, { at, look, fov }); [...at, ...look, fov].forEach((v, i) => assert.ok(Math.abs([...end.at, ...end.look, end.fov][i] - v) < 1e-9)); assert.ok(lightsAt(plan, first, long) >= plan.long)
    for (let t = 0; t < long; t += .05) assert.ok(openingEye(plan, first, t, { at, look, fov }).at[1] > 1)
  }
})

test('every light starts dark, only gets brighter, and is on at the end', () => {
  for (const p of px) { assert.equal(plan.light(p, 0), 0); assert.equal(plan.light(p, plan.long), 1, `${p.zone} ${p.role}, ${p.r} m from the middle`); let was = 0; for (let t = 0; t <= plan.long; t += .1) { const v = plan.light(p, t); assert.ok(v >= was); was = v } }
  assert.equal(risen(plan.tent, plan.long), 1); assert.equal(risen(plan.laser, plan.long), 1)
})

test('the light programs of the app open the stage, also in the old engine of Windows, and leave it alone afterwards', { timeout: 120_000 }, async () => {
  const { size, at } = channelMap(built, px), one = names.indexOf('Like the picture'); assert.ok(one > 0)
  const opened = await demoPlayer(size, true, OLD), usual = await demoPlayer(size), sum = (a: Iterable<number>) => [...a].reduce((s, v) => s + v, 0)
  let was = -1; const full = usual(one, 0)
  for (const t of [0, .5, 1, 1.8, 2.6, 3.2]) {
    const got = opened(one, 0, { opens: t, clock: t }); const now = sum(got.lights); if (t === 0) { assert.equal(now, 0); assert.equal(got.tent[9], 0) } assert.ok(now >= was, `second ${t}`); was = now
    for (const p of px.filter(q => q.i === 0)) { const a = at[p.id]; if (p.role === 'laser' || a < 0) continue; const want = full.lights[a] * plan.light(p, t); assert.ok(Math.abs(got.lights[a] - want) <= 1, `${p.zone}, second ${t}: ${got.lights[a]} instead of ${want}`) }
  }
  assert.ok(was > 0); assert.deepEqual(opened(one, 0, { opens: plan.long, clock: 4 }).lights, full.lights); assert.deepEqual(opened(one, 0, { clock: 5 }).lights, full.lights)
})
