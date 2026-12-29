import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createLivePlay, LASER_COLORS, lightPoints, paintWeb, pixelMap, plainLook, run } from '@stage/lights'
import { lightList } from '../../../../tools/bridge/light-list.ts'
import { EACH, WEARS } from '../../extras/animal-shapes.ts'
import { show } from './show.ts'

const [usual, thai] = show.themes!, { built } = await lightList('afrikaburn-2027', 'why-not'), px = pixelMap(built); lightPoints(px, built)
/** Red, white, blue, or a mix of them: then there is hardly more green than what comes with the white. off: how far the numbers are rounded. */
const isOfFlag = ([r, g, b]: ArrayLike<number> & Iterable<number>, off = 1e-9) => g <= Math.min(r, b) * 1.1 + Math.max(r, b) * .13 + off
const painted = (hex: string) => { const o = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255); thai.paint!(o); return o }

test('the first theme is the stage as it is', () => { assert.equal(usual.paint, undefined); assert.equal(usual.moods, undefined); assert.equal(paintWeb('#12ab34', usual), '#12ab34'); assert.equal(paintWeb('rainbow', usual), 'rainbow') })

test('every colour becomes one of the flag, as bright as before', () => {
  for (const [hex, want] of [['#ff0000', 'red'], ['#ff5500', 'red'], ['#ff2090', 'red'], ['#ffb020', 'white'], ['#ffee20', 'white'], ['#ffffff', 'white'], ['#20ff40', 'blue'], ['#20e0ff', 'blue'], ['#7030ff', 'blue']]) {
    const [r, g, b] = painted(hex), is = Math.min(r, g, b) > .7 ? 'white' : r > .9 && b < .2 ? 'red' : b > .9 && r < .2 ? 'blue' : 'something else'; assert.equal(is, want, hex)
  }
  for (let i = 0; i < 4000; i++) { const o = [i % 16, (i >> 4) % 16, (i >> 8) % 16].map(v => v / 15), top = Math.max(...o); thai.paint!(o); assert.ok(o.every(v => v >= 0 && v <= top + 1e-9)); assert.ok(Math.max(...o) >= top * .5, 'red and blue share the light on the way from one to the other'); assert.ok(isOfFlag(o), String(o)) }
  for (const [web] of LASER_COLORS) assert.match(paintWeb(web, thai), /^#[0-9a-f]{6}$/)
})

test('all light programs wear the flag, but for those that say what a light does', () => {
  const plain = new Uint8Array(px.length * 4), worn = new Uint8Array(px.length * 4), spill = new Float32Array(24)
  for (const p of show.programs) for (const t of [3, 47.5]) {
    run(px, p, p, 1, t, 1, plain, spill, plainLook(t)); run(px, p, p, 1, t, 1, worn, spill, plainLook(t, thai.paint)); if (p.plain) { assert.deepEqual(worn, plain, p.name); continue }
    let lit = 0, wrong = 0; for (let i = 0; i < px.length; i++) { const o = worn.subarray(i * 4, i * 4 + 3); if (Math.max(...o) < 40) continue; lit++; if (!isOfFlag(o, 3)) wrong++ } assert.equal(wrong, 0, `${p.name}: ${wrong} of ${lit} pixels have another colour`)
  }
})

test('playing live wears the flag, and the buttons keep their names', () => {
  assert.deepEqual(thai.moods!.map(m => m.name), show.live!.moods.map(m => m.name)); const live = createLivePlay(show.live!, show.programs), buf = new Uint8Array(px.length * 4), spill = new Float32Array(24); let t = 0
  const go = () => { for (let i = 0; i < 400; i++) live.step(t += .025); live.draw(px, 1, buf, spill) }, right = () => { let wrong = 0; for (let i = 0; i < px.length; i++) { const o = buf.subarray(i * 4, i * 4 + 3); if (Math.max(...o) >= 40 && !isOfFlag(o, 3)) wrong++ } return wrong === 0 }
  live.begin(show.programs[0].name); live.press('auto', 0, t); live.press('mood', 1, t); live.press('level', 2, t); go(); const before = live.now, was = JSON.stringify(before.colours); live.wear(thai); go(); assert.equal(live.now.level, before.level); assert.equal(live.now.look, before.look, 'the look stays'); assert.notEqual(JSON.stringify(live.now.colours), was)
  for (let level = 0; level < show.live!.levels.length; level++) for (let mood = 0; mood < 4; mood++) { live.press('level', level, t); live.press('mood', mood, t); go(); assert.ok(right(), `level ${level}, ${thai.moods![mood].name}`) } for (let i = 0; i < show.live!.moments.length; i++) { live.press('moment', i, t); go(); assert.ok(right(), show.live!.moments[i].name) }
  live.press('level', 2, t); live.press('mood', 1, t); go(); live.wear(usual); go(); assert.equal(live.now.colours.flat().length, 9); assert.ok(show.live!.moods.some(m => [m.play, m.peak, m.rest].some(c => c.every(v => live.now.colours.some(o => String(o) === String(v))))), 'the old colours are back')
})

test('every theme has its animals', () => {
  assert.deepEqual(Object.keys(WEARS), show.themes!.map(t => t.name)); for (const kinds of Object.values(WEARS)) { assert.equal(kinds.length, EACH); kinds.forEach((k, i) => assert.equal(k.step, WEARS['Why Not'][i].step)) }
})
