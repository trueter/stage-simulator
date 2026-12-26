import fs from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { channelMap, createLivePlay, lightPoints, pixelMap, PRESSES } from '@stage/lights'
import type { Press } from '@stage/lights'
import { lightList } from '../../bridge/light-list.ts'
import { mostFlashes } from '../../../packages/lights/test/flashes.ts'
import { show } from '../../../events/afrikaburn-2027/stages/why-not/show.ts'
import { looksData } from './looks.ts'
import { names } from './demos.ts'
import { demoPlayer, OLD } from './Tests/demo-frame.ts'
import { clang, program } from './Tests/processor.ts'

const { built } = await lightList('afrikaburn-2027', 'why-not'), px = pixelMap(built), { at, size } = channelMap(built, px); lightPoints(px, built)
const press = (what: Press, value = 1, ago = 0) => ({ pressed: PRESSES.indexOf(what) + 1, value, ago })

test('playing live in the app shows what it shows on the page, also in the old engine of Windows', async () => {
  for (const windows of [false, true]) {
    const draw = await demoPlayer(size, windows, windows ? OLD : ''), page = createLivePlay(show.live!, show.programs), buf = new Uint8Array(px.length * 4), spill = new Float32Array(24); let t = 10
    draw(1, t); page.begin(show.programs[0].name); const presses: [Press, number, number][] = [['level', 1, 0], ['bpm', 128, 0], ['look', 2, 0], ['level', 2, 0], ['accent', 1, 0], ['build', 1, 0], ['drop', 1, 0], ['tap', 1, .01], ['tap', 1, .01], ['tap', 1, .01], ['moment', 0, 0], ['safe', 1, 0], ['safe', 0, 0]]
    presses.forEach(([what, value, ago], i) => {
      t += .025; const first = draw(1, t, { live: 1, ...press(what, value, ago) }); page.press(what, value, t - ago); page.step(t); page.draw(px, 1, buf, spill); assert.equal(first.live.on, 1)
      for (let k = 0; k < 18 + i; k++) { t += .025; page.step(t); if (k < 17 + i) { draw(1, t, { live: 1 }); page.draw(px, 1, buf, spill) } }
      const got = draw(1, t, { live: 1 }), n = page.now; page.draw(px, 1, buf, spill); let other = 0; for (let p = 0; p < px.length; p++) if (at[p] >= 0 && [0, 1, 2].some(c => Math.abs(got.lights[at[p] + c] - buf[p * 4 + c]) > 3)) other++
      assert.ok(other < px.length * .015, `${what}: ${other} pixels have another colour`); assert.deepEqual([got.live.level, got.live.look, got.live.moment, !!got.live.safe, !!got.live.building], [n.level, n.look, n.moment, n.safe, n.building]); assert.ok(Math.abs(got.live.bpm - n.bpm) < .01 && Math.abs(got.live.build - n.build) < 1e-5)
    })
    assert.equal(draw(1, t + .025).live.on, 0); t += 4; draw(1, t); assert.equal(names[draw(1, t).shows], show.programs[0].name, 'afterwards the demo from before comes back')
  }
})

test('the app limits flashes too, in every light demo', async () => {
  const draw = await demoPlayer(size), wild = names.indexOf('Full power'), sum = (lights: Uint8Array) => { let s = 0; for (let i = 0; i < px.length; i++) if (at[i] >= 0) s += (lights[at[i]] / 255) ** 2; return s / px.length }
  const most = (flashes: number) => { const seen: { t: number; v: number }[] = []; let held = 0; for (let i = 0; i < 160; i++) { const t = 100 + i / 40, f = draw(wild, t, { flashes, level: i % 8 < 4 ? 1 : .1 }); if (i > 60) { seen.push({ t, v: sum(f.lights) }); held = Math.max(held, f.live.held) } } assert.ok(held > .3); return mostFlashes(seen, .05) }
  assert.ok(most(3) <= 3); assert.ok(most(1) <= 1)
})

test('the app has the buttons of the page for playing live', async () => {
  const { live, flashes } = await looksData(), code = fs.readFileSync(new URL('Source/StageApp/DemoScript.h', import.meta.url), 'utf8')
  const words = /enum class Press : uint8_t \{ (.*) \}/.exec(code)![1].split(', ').map(w => w.toLowerCase()); assert.deepEqual(words, ['nothing', ...PRESSES])
  assert.deepEqual(live.levels.map(l => l.looks), show.live!.levels.map(l => l.looks)); assert.equal(Number(/Flashes = (\d)/.exec(code)![1]), flashes.opens); assert.equal(Number(/Bpm = (\d+)/.exec(code)![1]), live.tempo.opens)
})

test('nothing that is pressed gets lost, and the light knows when it was', { skip: !clang && 'needs clang++', timeout: 60_000 }, t => {
  const lines = program(t, 'live').run([]).toString().trim().split(/\r?\n/).map(l => l.split(' ').map(Number)); assert.equal(lines.length, 7)
  assert.deepEqual(lines.slice(0, 6).map(l => l.slice(0, 3)), [[1, 1, 2], [1, 8, 1], [1, 8, 1], [1, 8, 1], [1, 9, 126.5], [1, 6, 1]], 'in this order'); for (let i = 1; i < 6; i++) assert.ok(lines[i][3] > lines[i - 1][3] - .002 && lines[i][3] < 1, 'one a frame, and each says how long it has waited')
  assert.deepEqual(lines[6], [0, 0, 0, 0], 'what was pressed during a rest is forgotten')
})
