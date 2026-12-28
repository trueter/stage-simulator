// The chapters of made-up songs whose parts are known. How it does with real songs was measured outside of this repo, where songs can't be: see the pull request that brought parts.ts its melody.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createChapters, createEar, createParts, createSpectrum, testBeat } from '@stage/lights'
import type { TestPart } from '@stage/lights'
import { popSong } from './pop-song.ts'

const RATE = 24_000, BPM = 126
const PARTS = { intro: [.7, .1, 0, .1, 0], groove: [.75, .25, .35, .25, 0], break: [0, .05, 0, .3, 0], build: [0, .1, 0, .3, 1], drop: [1, .5, .7, .4, 0], fill: [0, .25, 0, .25, 0], quiet: [.25, .05, .08, .1, 0], still: [0, 0, 0, 0, 0] } as const
/** What begins at which bar of a song. gain: how loud it is. */
function chapters(song: [keyof typeof PARTS, number][], gain = 1) {
  const parts = song.map(([name, bars]): TestPart => { const [kick, hat, bass, pad, rise] = PARTS[name]; return { name, bars, kick, hat, bass, pad, rise } }), sound = testBeat(RATE, BPM, parts), spectrum = createSpectrum(RATE), ear = createEar(spectrum.pace), all = createChapters(), said: [string, number][] = []; let builds = false
  for (let i = 0; i + 1200 <= sound.length; i += 1200) spectrum.feed(sound.subarray(i, i + 1200).map(v => v * gain), (i + 1199) / RATE, look => { const { heard, signal } = ear.hear(look), bar = look.at * BPM / 240, next = all.hear(heard, !!signal.drop, signal.bpm ?? BPM); if (next) said.push([next.chapter, bar]); const now = heard.building && all.now === 'Break'; if (now && !builds) said.push(['Build', bar]); builds = now })
  return said
}
/** Whether these chapters began, in this order, each within so many bars after where it should. */
function inOrder(said: [string, number][], wanted: [string, number, number][]) { assert.deepEqual(said.map(([c]) => c), wanted.map(([c]) => c), JSON.stringify(said)); said.forEach(([c, at], i) => { const [, from, late] = wanted[i]; assert.ok(at > from - .2 && at < from + late, `${c} at bar ${at.toFixed(1)}, not ${from}`) }) }

test('it follows the chapters of a song, loud and quiet', () => {
  for (const gain of [1, .05]) inOrder(chapters([['groove', 32], ['break', 12], ['build', 8], ['drop', 40], ['still', 4]], gain).filter(([c]) => c !== 'Build'), [['Groove', 0, 5], ['Break', 32, 3], ['Peak', 52, .5], ['Lift', 84, .5], ['Rest', 92, 2]])
})
test('something builds up only where it rises', () => { const builds = chapters([['groove', 24], ['break', 16], ['build', 8], ['drop', 8]], .1).filter(([c]) => c === 'Build'); assert.equal(builds.length, 1); assert.ok(builds[0][1] > 40 && builds[0][1] < 45, String(builds)) })
test('two bars without bass are no chapter, and after three of them the one before goes on', () => { inOrder(chapters([['groove', 15], ['fill', 2], ['groove', 13], ['fill', 3], ['groove', 16]]).filter(([c]) => c !== 'Build'), [['Groove', 0, 5], ['Break', 30, 3], ['Groove', 33, .6]]) })
test('music that is always the same has only one chapter', () => { inOrder(chapters([['groove', 64]]), [['Groove', 0, 5]]) })
test('it gets stronger and weaker without a break', () => { inOrder(chapters([['quiet', 24], ['groove', 24], ['quiet', 16]]), [['Groove', 0, 5], ['Lift', 24, 5], ['Groove', 48, 5]]) })

/** What the memory for parts says of a song, and the second at which it does. known: a part has come back. */
function partsOf(sound: Float32Array, bpm: number) { const spectrum = createSpectrum(RATE), parts = createParts(), said: { at: number; id: number; known: boolean; first: number }[] = []; for (let i = 0; i + 1200 <= sound.length; i += 1200) spectrum.feed(sound.subarray(i, i + 1200), (i + 1199) / RATE, look => { const part = parts.hear(look, bpm); if (part) said.push({ ...part, at: look.at }) }); return said }
test('a refrain that comes back is known again, also with noise from a room', () => {
  for (const hiss of [0, .06]) { const said = partsOf(popSong(RATE, 90, [['verse', 16], ['refrain', 8], ['verse', 8], ['refrain', 8]], hiss), 90), back = said.filter(p => p.known), words = JSON.stringify(said); assert.equal(back.length, 1, words); assert.ok(back[0].at > 85 && back[0].at < 95, words); assert.ok(Math.abs(back[0].first - 42.7) < 6, words) }
})
test('a song with only one part has nothing that comes back', () => { assert.deepEqual(partsOf(popSong(RATE, 100, [['refrain', 32]]), 100), []); assert.deepEqual(partsOf(testBeat(RATE, BPM, [{ name: 'groove', bars: 48, kick: .75, hat: .25, bass: .35, pad: .25, rise: 0 }]), BPM), []) })
/** The chapters of a made-up pop song. heard: how many times too fast the ear takes it. */
function popChapters(parts: Parameters<typeof popSong>[2], bpm: number, heard: number) { const spectrum = createSpectrum(RATE), ear = createEar(spectrum.pace), all = createChapters(), said: { at: number; chapter: string }[] = [], sound = popSong(RATE, bpm, parts); for (let i = 0; i + 1200 <= sound.length; i += 1200) spectrum.feed(sound.subarray(i, i + 1200), (i + 1199) / RATE, look => { const { heard: h, signal } = ear.hear(look), next = all.hear(h, !!signal.drop, bpm * heard); if (next) said.push({ at: look.at, chapter: next.chapter }) }); return said }
test('a slow song that is heard twice as fast has no more chapters', () => {
  const song: Parameters<typeof popSong>[2] = [['verse', 8], ['refrain', 8], ['verse', 8], ['refrain', 8]], right = popChapters(song, 79, 1), words = JSON.stringify(right); assert.ok(right.length >= 3, words); assert.deepEqual(popChapters(song, 79, 2), right); assert.ok(right.slice(1).every((c, i) => c.at - right[i].at > 9), words)
})
