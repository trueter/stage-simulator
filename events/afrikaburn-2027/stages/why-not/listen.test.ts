import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createListener, createLivePlay, createTestBeat } from '@stage/lights'
import type { Note } from '@stage/lights'
import { popSong } from '../../../../packages/lights/test/pop-song.ts'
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

test('a song that is known beforehand leads the lights: beat, chapters, drops, and what comes next', () => {
  const { live, notes, listener } = setUp(), names: string[] = [], colours = new Set<number>(), beats = Array.from({ length: 480 }, (_, i) => i / 2), part = (from: number, to: number, name: string, loud: number) => ({ at: from / 2, until: to / 2, name, loud })
  const song = { name: 'Made up.wav', mood: 'high' as const, bpm: 120, beats, bar: beats.map((_, i) => i % 4 + 1), parts: [part(0, 64, 'intro', .1), part(64, 128, 'up', .7), part(128, 224, 'chorus', 1), part(224, 288, 'down', .1), part(288, 384, 'chorus', 1), part(384, 480, 'outro', .6)] }
  assert.equal(listener.know(song, 'rekordbox'), false, 'nobody listens yet'); listener.begin('the file', 100); assert.equal(listener.know({ ...song, parts: [] }, 'rekordbox'), false); assert.equal(listener.know(song, 'rekordbox'), true)
  const go = (from: number, to: number) => { for (let t = from; t < to; t += .05) { listener.play(t, 100 + t); live.step(100 + t); if (names[names.length - 1] !== live.now.program) names.push(live.now.program); colours.add(live.now.mood); if (t - from > 6) assert.ok(off(live.now.beat, t * 2 % 4) < .05, `${t}: ${live.now.beat}`) } }
  go(0, 200); const { levels, moments } = show.live!; assert.deepEqual(names, [levels[0].looks[0].name, levels[1].looks[0].name, levels[3].looks[0].name, moments[0].look.name, levels[3].looks[1].name, levels[1].looks[1].name], 'the second drop has another picture'); assert.equal(colours.size, 2, 'new colours came once, in the break')
  assert.deepEqual(notes.map(n => n.sign).filter(Boolean), ['Rest', 'Groove', 'Drop', moments[0].name, 'Build', 'Drop', 'Groove']); assert.equal(listener.next, null)
  listener.press('bpm', 90, 300); assert.equal(live.now.bpm, 120); go(200.01, 200.05); listener.play(66, 301); assert.equal(notes.at(-1)!.sign, 'Peak', 'a jump into a chapter is no drop'); assert.deepEqual(listener.next, { name: moments[0].name, bars: 23, drop: false })
  listener.press('level', 0, 302); listener.play(113, 303); live.step(303); assert.equal(live.now.level, 0, 'what a hand picks stays'); listener.press('follow', 1, 304); assert.equal(live.now.moment, 0)
})

test('a verse and a refrain that come back begin a chapter and have their look and colours again', () => {
  const { live, notes, listener } = setUp(), rate = 24_000, sound = popSong(rate, 120, [['verse', 8], ['refrain', 8], ['verse', 8], ['refrain', 8], ['bridge', 4]]), shows: { at: number; what: string; look: string; colours: string }[] = []; listener.begin('a song', 0)
  for (let i = 0; i + 1200 <= sound.length; i += 1200) { const at = (i + 1200) / rate, before = notes.length; listener.feed(sound.subarray(i, i + 1200), rate, at); live.step(at); for (const n of notes.slice(before)) if (/part|plays/.test(n.what)) shows.push({ at, what: n.what, look: live.now.program, colours: String(live.now.colours) }) }
  const words = JSON.stringify(shows), back = shows.filter(s => /is back$/.test(s.what)); assert.equal(back.length, 2, words); for (const [i, its] of back.entries()) { assert.equal(its.look, shows[i].look, words); assert.equal(its.colours, shows[i].colours, words) } assert.notEqual(back[0].colours, back[1].colours, words)
  for (let i = 1; i < shows.length; i++) { assert.notEqual(shows[i].look, shows[i - 1].look, `another part looks different: ${words}`); assert.ok(shows[i].at - shows[i - 1].at > 4, `no two changes at once: ${words}`) }
})
