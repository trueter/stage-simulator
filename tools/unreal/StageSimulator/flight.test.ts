import { test } from 'node:test'
import assert from 'node:assert/strict'
import { channelMap, LASER_PATTERNS, pixelMap } from '@stage/lights'
import { createPlayback } from '@stage/viewer/playback'
import { lightList } from '../../bridge/light-list.ts'
import { names } from './demos.ts'
import { show } from '../../../events/afrikaburn-2027/stages/why-not/show.ts'
import { flightData, theFlight } from './flight.ts'
import { demoPlayer } from './Tests/demo-frame.ts'
import { clang, program } from './Tests/processor.ts'

/** Presses the same buttons in the app and on the page. Each line of the app in numbers, see Tests/flight.cpp. */
async function press(t: { after(f: () => void): void }, buttons: string[]) {
  const { seconds, pace, curves: c, parts } = await flightData(), { write, run } = program(t, 'flight')
  write('way', Buffer.from(new Float64Array([seconds.length, ...seconds, pace, ...[c.hour, c.x, c.y, c.z, c.pan, c.tilt, c.lens].flatMap(k => [...k.at, ...k.slope]), parts.length, ...parts.map(p => p.from)]).buffer))
  return run([], buttons.join('\n')).toString().trim().split('\n').map(line => line.split(' ').map(Number))
}
const same = (got: number[], want: number[], about: string) => want.forEach((v, i) => assert.ok(Math.abs(got[i] - v) < 1e-6, `${about}, number ${i}: ${got[i]} instead of ${v}`))

test('the demo flight of the app is the one of the stage page', { skip: !clang && 'needs clang++', timeout: 60_000 }, async t => {
  const flight = await theFlight(), at = Array.from({ length: 2000 }, (_, i) => i / 1990 * flight.long), got = await press(t, at.map(s => `seek ${s}`)) // the last ones are past the end
  at.forEach((s, i) => { const f = flight.at(s); same(got[i].slice(4, 13), [...f.p, f.a, f.e, f.fov, f.hour, f.part, f.laserLevel], `second ${s}`) })
})

test('every part of the flight has its light demo and its laser', async () => {
  const flight = await theFlight(), { parts } = await flightData(); assert.equal(parts.length, flight.parts.length)
  const { themes } = show; for (const { laser } of parts) if (laser) { assert.equal(laser.lights.length, themes!.length); const [r, g, b] = laser.lights[1]; assert.ok(g < Math.max(r, b), 'the laser has a colour of the flag') }
  flight.parts.forEach((p, i) => { assert.equal(names[parts[i].program], p.program); assert.equal(parts[i].laser && LASER_PATTERNS[parts[i].laser.pattern], p.cue.laser?.pattern) })
})

test('the buttons of the flight do what those of the page do', { skip: !clang && 'needs clang++', timeout: 60_000 }, async t => {
  const flight = await theFlight(), page = createPlayback(flight), presses: [string, () => void][] = []; let seed = 7
  const chance = () => (seed = seed * 16807 % 2147483647) / 2147483647, does: (() => [string, () => void])[] = [
    () => ['start', () => { if (!page.on) page.start(true) }], () => ['stop', () => page.stop()], () => ['next', () => page.next()], () => ['previous', () => page.previous()],
    () => { const v = chance() < .5; return [`pause ${+v}`, () => page.pause(v)] }, () => { const v = chance() < .5; return [`follow ${+v}`, () => page.follow(v)] }, () => { const v = chance() * 230 - 10; return [`seek ${v}`, () => page.seek(v)] },
  ]
  for (let i = 0; i < 3000; i++) { const v = chance() * 3; presses.push(chance() < .5 ? [`step ${v}`, () => page.step(v)] : does[Math.floor(chance() * does.length)]()) }
  const got = await press(t, presses.map(p => p[0])); let on = 0
  presses.forEach(([words, go], i) => { go(); if (page.on) on++; same(got[i], [page.t, +page.on, +page.paused, +page.following], `press ${i}, ${words}`) }); assert.ok(on > 500)
})

test('the camera never jumps into the flight', { skip: !clang && 'needs clang++', timeout: 60_000 }, async t => {
  const step = 1 / 60, wait = (seconds: number) => Array(Math.round(seconds / step)).fill(`step ${step}`) as string[], here = '-20 6 -15 3.1 -.4 35'
  const got = await press(t, ['start', `join 4 ${here}`, ...wait(2), 'pause 1', ...wait(1), 'pause 0', ...wait(4), 'pause 1', `join 1.6 ${here}`, ...wait(2)]), joined = got.map(line => line.slice(13)), flight = got.map(line => line.slice(4, 10)), first = here.split(' ').map(Number)
  same(joined[1], first, 'it begins where the camera was'); same(joined[1 + 120 + 30], joined[1 + 120], 'it waits with the flight'); same(joined[1 + 120 + 61 + 1 + 200], flight[1 + 120 + 61 + 1 + 200], 'it has arrived'); same(joined.at(-1)!, flight.at(-1)!, 'and it arrives while the flight stands still')
  const second = got.length - 121 /* the second join */; for (let i = 2; i < joined.length; i++) if (i !== second) for (let k = 0; k < 6; k++) { const by = joined[i][k] - joined[i - 1][k]; assert.ok(Math.abs(k === 3 ? Math.atan2(Math.sin(by), Math.cos(by)) : by) < [.6, .6, .6, .1, .1, 1][k], `number ${k} jumps at ${i}: ${joined[i - 1][k]} to ${joined[i][k]}`) }
})

test('a light demo that is picked while time stands still shows at once', async () => {
  const { built } = await lightList('afrikaburn-2027', 'why-not'), draw = await demoPlayer(channelMap(built, pixelMap(built)).size), dark = (choice: number, t: number) => draw(choice, t).lights.every(v => !v)
  const off = names.indexOf('Lights off'), other = names.indexOf('Rainbow'); draw(other, 10); assert.ok(!dark(other, 15))
  assert.ok(dark(off, 15)); draw(other, 16); assert.ok(!dark(off, 17), 'otherwise it fades'); assert.ok(dark(off, 20))
  const shown = new Set(Array.from({ length: 60 }, (_, i) => draw(0, 100 + i * 24).shows)); assert.equal(shown.size, names.length - 3); assert.ok(!shown.has(off), 'not among those that come in turn')
})
