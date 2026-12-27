// The ear, tried with made-up music whose beats are known. How it does with real songs is not tested here.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createEar, createSpectrum, testBeat, TEST_SONG } from '@stage/lights'
import type { Heard, Signal } from '@stage/lights'

const RATE = 48_000
interface Said { at: number; what: string; words: string }
/** Lets the ear hear this, in lots as the page gets them. */
function hear(song: Float32Array, each: (heard: Heard, signal: Signal) => void = () => {}, rate = RATE, before?: (ear: ReturnType<typeof createEar>) => void) {
  const spectrum = createSpectrum(rate), said: Said[] = [], ear = createEar(spectrum.pace, (what, words, at) => { said.push({ at, what, words }) }); let last: Heard | undefined; before?.(ear)
  for (let i = 0; i + 1024 <= song.length; i += 1024) spectrum.feed(song.subarray(i, i + 1024), (i + 1023) / rate, look => { const { heard, signal } = ear.hear(look); last = heard; each(heard, signal) })
  return { said, last: last!, ear }
}
/** Noise that is the same every time, from -1 to 1. */
const noiseFrom = (seed: number) => () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed / 2_147_483_648 }
const nearest = (v: number) => v - Math.round(v)
/** Drums that don't fall on every beat: places of kick, snare and hat in a bar of four beats, with noise and a held bass under them. */
function drums(bpm: number, seconds: number, { kick, snare, hats, noise = 0, bass = .2 }: { kick: number[]; snare: number[]; hats: number; noise?: number; bass?: number }) {
  const out = new Float32Array(seconds * RATE), beat = 60 / bpm; const random = noiseFrom(3)
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE, b = t / beat, n = random(), since = (at: number) => ((b - at) % 4 + 4) % 4 * beat; let v = noise * n + bass * Math.sin(2 * Math.PI * 55 * t)
    for (const k of kick) { const a = since(k); v += .8 * Math.sin(2 * Math.PI * (48 * a + 9 * (1 - Math.exp(-a * 22)))) * Math.exp(-a * 9) } for (const s of snare) { const a = since(s); v += .4 * (n + Math.sin(2 * Math.PI * 190 * t)) * Math.exp(-a * 18) }
    v += .15 * n * Math.exp(-(b * hats % 1) / hats * beat * 60); out[i] = Math.tanh(v) * .7
  }
  return out
}

for (const bpm of [92, 124, 140, 174]) test(`it finds ${bpm} beats a minute, where they fall, and the drop`, () => {
  const song = testBeat(RATE, bpm), beat = 60 / bpm, drop = 16 * 4 * beat, off: number[] = [], levels: number[] = []
  const { last, said } = hear(song, (heard, signal) => { if (signal.phase !== undefined && heard.at > 24 * beat + 6) off.push(Math.abs(nearest(heard.at / beat - signal.phase)) * beat); if (heard.at > drop - 1 && heard.at < drop) levels.push(heard.level) })
  assert.ok(Math.abs(last.follows / bpm - 1) < .01, `${last.follows}`); off.sort((a, b) => a - b); assert.ok(off.length > 20 && off[Math.floor(off.length * .95)] < .02, `off by ${off[Math.floor(off.length * .95)]} s`)
  const drops = said.filter(s => s.what === 'drop'); assert.equal(drops.length, 1, JSON.stringify(drops)); assert.ok(drops[0].at - drop > -.05 && drops[0].at - drop < .5, `the drop is at ${drop}, heard at ${drops[0].at}`)
  assert.equal(last.level, 3); assert.ok(levels.every(l => l < 3), 'the break is weaker than the drop'); assert.ok(said.some(s => s.what === 'build' && s.at < drop - 2 * beat))
  const quiet = TEST_SONG[0].bars * 4 * beat; assert.ok(!said.some(s => s.what === 'level' && s.at < quiet), 'the quiet start stays at rest')
})

test('it finds the beat of drums that leave beats out, also through noise', () => {
  const said: string[] = []
  for (const [name, bpm, sound] of [
    ['hip hop', 90, { kick: [0, 1.5, 2.5], snare: [1, 3], hats: 2 }], ['house with noise', 126, { kick: [0, 1, 2, 3], snare: [1, 3], hats: 2, noise: .08 }], ['breakbeat', 132, { kick: [0, 2.5], snare: [1, 3], hats: 2 }], ['straight techno', 135, { kick: [0, 1, 2, 3], snare: [], hats: 4, bass: .35 }],
  ] as const) { const { last } = hear(drums(bpm, 25, { ...sound, kick: [...sound.kick], snare: [...sound.snare] })); const times = last.follows / bpm; if (Math.min(Math.abs(times - 1), Math.abs(times - .5), Math.abs(times - 2)) > .015) said.push(`${name}: ${last.follows.toFixed(1)} instead of ${bpm}`) } // twice or half as fast is still on the beat
  assert.deepEqual(said, [])
})

test('twice as fast, pressed by hand, stays', () => {
  const song = testBeat(RATE, 124); let done = false; const { last } = hear(song, h => { if (!done && h.follows && h.at > 14) { done = true; ear!.expect(h.follows / 2) } }, RATE, e => { ear = e }); assert.ok(Math.abs(last.follows - 62) < 1, `${last.follows}`)
})
let ear: ReturnType<typeof createEar> | undefined

test('silence is silence, and noise has no beat', () => {
  const none = hear(new Float32Array(RATE * 6)); assert.deepEqual([none.last.silent, none.last.follows, none.last.level, none.last.sound.bass], [true, 0, 0, 0])
  const random = noiseFrom(5), noise = Float32Array.from({ length: RATE * 15 }, () => random() * .1), { last, said } = hear(noise); assert.equal(last.silent, false); assert.equal(last.follows, 0, `${last.follows}, ${last.sure}`); assert.ok(!said.some(s => s.what === 'drop'))
})

test('when the music stops the level goes to rest, and the next song begins anew', () => {
  const song = testBeat(RATE).subarray(0, RATE * 20), both = new Float32Array(RATE * 28); both.set(song); const { last, said } = hear(both); assert.equal(last.level, 0); assert.equal(last.follows, 0); assert.ok(said.some(s => s.what === 'quiet' && s.at < 22))
})

test('the same music does the same at any volume', () => {
  const song = testBeat(RATE, 124).subarray(0, RATE * 45), steady = drums(126, 30, { kick: [0, 1, 2, 3], snare: [1, 3], hats: 2 })
  for (const gain of [1, .1, .03, .01]) {
    const levels: number[] = [], { last, said } = hear(song.map(v => v * gain), h => { if (h.at > 14 && h.at < 22) levels.push(h.level) }); assert.equal(said.filter(s => s.what === 'drop').length, 1, `one drop at ${gain}`); assert.equal(last.level, 3, `the highest level after it at ${gain}`); assert.ok(levels.every(l => l >= 1), `the groove is no rest at ${gain}`)
    const even = hear(steady.map(v => v * gain)); assert.ok(!even.said.some(s => s.what === 'build' || s.what === 'drop'), `steady drums don't build up at ${gain}`); assert.ok(even.last.level >= 2); assert.ok(even.said.find(s => s.what === 'level')!.at < 7, `not long at rest at ${gain}`)
  }
})

test('quiet noise, as from a microphone in a still room, stays at rest', () => {
  for (const much of [.003, .0008] /* -55 and -67 dB */) { const random = noiseFrom(7), { last, said } = hear(Float32Array.from({ length: RATE * 40 }, () => random() * much)); assert.equal(last.follows, 0); assert.ok(!said.some(s => s.what === 'level' || s.what === 'build' || s.what === 'drop'), `${much}: ${said.map(s => s.words).join(', ')}`) }
})
