import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createListener, createLivePlay, createTestBeat } from '@stage/lights'
import type { Note } from '@stage/lights'
import { show } from './show.ts'

function setUp() { const live = createLivePlay(show.live!, show.programs), notes: Note[] = []; live.begin(show.programs[0].name); return { live, notes, listener: createListener(show.live!, live, n => { notes.push(n) }, () => {}) } }
const off = (a: number, b: number) => Math.abs(((a - b) % 4 + 6) % 4 - 2)

test('Link sets tempo and beat, a tap moves the bar, and the rest of the tempo buttons wait', () => {
  const { live, notes, listener } = setUp(), beat = (t: number) => t * 2.1 + .7; let t = 0; const go = (seconds: number) => { for (const end = t + seconds; t < end; t += .1) { listener.link({ programs: 2, bpm: 126, beat: beat(t) % 4 }, t); live.step(t) } }
  listener.link({ programs: 1, bpm: 126, beat: 0 }, 0); assert.equal(listener.linked, false, 'only when somebody wants it'); listener.takeLink(true, 0); assert.match(listener.linkSays(1), /^Looking/); assert.match(listener.linkSays(9), /rekordbox/)
  go(8); assert.equal(listener.linked, true); assert.equal(live.now.bpm, 126); assert.ok(off(live.now.beat, beat(t - .1)) < .01); assert.match(listener.linkSays(t), /^126 beats a minute from 2 programs/); assert.deepEqual(notes.map(n => n.what), ['Link: 126 beats a minute from 2 programs'], 'once')
  listener.press('bpm', 90, t); listener.press('times', 2, t); assert.equal(live.now.bpm, 126)
  const tap = (Math.floor(beat(t)) + 3 - .7) / 2.1; go(tap - t); listener.press('tap', 1, tap); go(8); const at = t - .1; assert.ok(off(live.now.beat, (at - tap) * 2.1) < .01, 'the bar begins where somebody tapped')
  listener.link({ programs: 0, bpm: 0, beat: null }, t); assert.equal(listener.linked, false); assert.match(notes.at(-1)!.what, /gone/); listener.press('bpm', 90, t); assert.equal(live.now.bpm, 90)
})

test('silence is silence, also when Windows fills it with tiny numbers', () => {
  for (const tiny of [0, 1.4e-9]) {
    const { listener } = setUp(); listener.begin('this computer', 0); for (let i = 1; i <= 250; i++) listener.feed(new Float32Array(1024).fill(tiny), 48_000, i * 1024 / 48_000)
    assert.equal(listener.deaf(5.3), true); assert.match(listener.says(5.3)[0], /^Only silence arrives/)
  }
  const { listener } = setUp(), quiet = createTestBeat(48_000).next(48_000 * 6).map(v => v * 1e-4); listener.begin('this computer', 0); for (let i = 1; i <= 250; i++) listener.feed(quiet.subarray(i * 1024 - 1024, i * 1024), 48_000, i * 1024 / 48_000); assert.equal(listener.deaf(5.3), false)
})

test('whoever begins to listen sees the rest at once, not the light program from before', () => {
  const { live, listener } = setUp(); listener.begin('the test beat', 0); live.step(.1); assert.equal(live.now.program, show.live!.levels[0].looks[0].name); assert.deepEqual(live.now.colours, show.live!.moods[0].rest)
})
