import fs from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { channelMap, LIGHT_RANGES, lightPoints, PATTERN_MODES, pixelMap, run, SIGN_AUTO, SIGN_MODES } from '@stage/lights'
import { lightList } from '../../bridge/light-list.ts'
import { show } from '../../../events/afrikaburn-2027/stages/why-not/show.ts'
import { looksData } from './looks.ts'
import { demoPlayer } from './Tests/demo-frame.ts'
import type { Choices } from './Tests/demo-frame.ts'
import { clang, program } from './Tests/processor.ts'

test('what people choose for the light demos shows as on the page', async () => {
  const { built } = await lightList('afrikaburn-2027', 'why-not'), px = pixelMap(built), { at, size } = channelMap(built, px), draw = await demoPlayer(size); lightPoints(px, built)
  const { programs } = show, buf = new Uint8Array(px.length * 4), spill = new Float32Array(24), sets: Partial<Choices>[] = [
    {}, { level: .4 }, { spirals: 4, wireTime: 33.3 }, { poles: 9, turn: 0 }, { spirals: 13, poles: 13, turn: 1, wireTime: 71 }, { logo: 2, signTime: 5.5 }, { edge: 4, edgeWay: 1 }, { logo: 8, logoWay: -1, edge: 3, signTime: 44.4 }, { theme: 1 }, { theme: 1, spirals: 4, wireTime: 33.3 },
  ]
  const frames = programs.slice(0, 4).map((p, i) => sets.map((more, k) => {
    const t = 1000 * (i + 1) + k * 20, c = { level: 1, spirals: 0, poles: 0, wireTime: t + 5, turn: .5, logo: 0, logoWay: 1, edge: 0, edgeWay: -1, signTime: t + 5, ...more }; draw(i + 1, t); const got = draw(i + 1, t + 5, more).lights // the second frame shows it alone
    run(px, p, p, 1, t + 5, c.level, buf, spill, { spirals: PATTERN_MODES[c.spirals], poles: PATTERN_MODES[c.poles], t: c.wireTime, spread: c.turn, sign: [{ mode: SIGN_MODES[c.logo], dir: c.logoWay }, { mode: SIGN_MODES[c.edge], dir: c.edgeWay }], signT: c.signTime, paint: show.themes![c.theme ?? 0].paint })
    let other = 0; for (let n = 0; n < px.length; n++) if (at[n] >= 0 && [0, 1, 2].some(j => Math.abs(got[at[n] + j] - buf[n * 4 + j]) > 2)) other++ // the places are rounded for the app, which now and then turns a dot on or off
    assert.ok(other < px.length * .01, `${p.name}, ${JSON.stringify(more)}: ${other} of ${px.length} pixels have another colour`); return got
  }))
  const sum = (a: Uint8Array) => a.reduce((s, v) => s + v, 0); for (const [plain, dim] of frames) assert.ok(Math.abs(sum(dim) / sum(plain) - .4) < .08, 'less bright') // the moment is another one, so not exactly
})

test('the light demos run at the speed that people choose', { skip: !clang && 'needs clang++', timeout: 60_000 }, t => {
  const { run } = program(t, 'player'), [usual, fast, still, held, dimmed, rest, ...blackouts] = run([]).toString().trim().split('\n').map(line => line.split(' ').map(Number)), same = (a: number, b: number, about: string) => assert.ok(Math.abs(a - b) < 1e-5, `${about}: ${a} instead of ${b}`)
  assert.ok(usual[3] > .15, `${usual[3]} seconds have passed`); for (const k of [0, 1, 2]) same(usual[k], usual[3], 'all clocks alike')
  assert.ok(fast[3] > .15); same(fast[0], fast[3] * 2, 'the programs'); same(fast[1], fast[3] * .5, 'along the wire'); same(fast[2], fast[3] * 3, 'the sign')
  assert.ok(still[3] > .15, 'the next program still comes in turn'); assert.deepEqual(still.slice(0, 3), [0, 0, 0], 'speed 0 stops the patterns too'); assert.equal(still[5], .5)
  assert.deepEqual(held.slice(0, 5), [0, 0, 0, 0, 0], 'time stands still, and nothing is drawn'); assert.equal(dimmed[5], .25, 'but a new choice shows'); assert.equal(dimmed[3], 0); assert.equal(rest[4], 0, 'nothing is drawn during a rest')
  assert.deepEqual(blackouts, [[1, 1, 0], [1, 1, 0]], 'a blackout is dark while it is held, and over when it was let go of just before the stage was hidden, or meanwhile')
})

test('the app can wear what the page can', async () => {
  const { themes, live: { moods } } = await looksData(); assert.deepEqual(themes.map(t => t.name), show.themes!.map(t => t.name)); assert.deepEqual(themes[0].moods, moods.map(m => m.about), 'the first theme is the stage as it is')
  for (const t of themes) { assert.match(t.about, /\w\.$/); assert.equal(t.moods.length, moods.length); assert.ok(t.laser >= 0, 'its laser has one of the colours') } assert.notEqual(themes[1].laser, themes[0].laser)
})

test('the app opens with the light settings of the page', async () => {
  const { places, ways, wirePatterns, signPatterns, ranges } = await looksData(), code = fs.readFileSync(new URL('Source/StageSimulator/LightLook.h', import.meta.url), 'utf8'), script = fs.readFileSync(new URL('Source/StageSimulator/DemoScript.h', import.meta.url), 'utf8').split('struct Choices')[1]
  const inside = (name: string) => code.match(new RegExp(`enum class ${name} : uint8 \\{ (.*) \\}`))![1].split(', ').length; assert.equal(places.length, inside('ELightPlace')); assert.equal(Object.keys(ranges).length, inside('ELightPart')); assert.equal(new Set(places).size, places.length)
  assert.equal(wirePatterns[0], signPatterns[0]); for (const { min, max, opens } of Object.values(LIGHT_RANGES)) assert.ok(min <= opens && opens <= max)
  // During the demo flight the app sends what DemoScript.h begins with, and the page what it has here
  const plain = (name: string) => Number(new RegExp(`\\b${name} = ([-.\\d]+)`).exec(script)![1]); assert.deepEqual(['LogoWay', 'EdgeWay'].map(plain), SIGN_AUTO.map(p => p.dir)); assert.deepEqual(ways, SIGN_AUTO.map(p => p.dir)); assert.deepEqual([plain('Turn'), plain('Level')], [.5, 1]); assert.deepEqual(['Spirals', 'Poles', 'Logo', 'Edge'].map(plain), [0, 0, 0, 0])
})
