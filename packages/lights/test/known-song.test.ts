import assert from 'node:assert/strict'
import { test } from 'node:test'
import { beatAt, planSong } from '@stage/lights'
import type { SongParts } from '@stage/lights'

/** A made-up song with 120 beats a minute. Each part: name, beats, how loud. */
const song = (parts: [string, number, number?, number?][], mood: SongParts['mood'] = 'high'): SongParts => {
  let at = .1; const all = parts.map(([name, beats, loud, fill]) => { const from = at; at += beats / 2; return { at: from, until: at, name, loud, ...(fill === undefined ? {} : { fill: at - fill / 2 }) } }), count = parts.reduce((s, p) => s + p[1], 0)
  return { name: 'Made up.wav', mood, bpm: 120, beats: Array.from({ length: count }, (_, i) => .1 + i / 2), bar: Array.from({ length: count }, (_, i) => i % 4 + 1), parts: all }
}
const short = (s: SongParts) => planSong(s).map(c => `${c.chapter}${c.drop ? ' drop' : ''}${c.fresh ? ' fresh' : ''} ${c.look}`)

test('the parts of a dance track become its chapters', () => {
  const dance = song([['intro', 64, .1], ['up', 64, .7, 4], ['chorus', 32, .9], ['chorus', 96, 1], ['down', 64, .1], ['up', 64, .5], ['chorus', 128, 1], ['up', 64, .7], ['down', 32, .7], ['outro', 32, .6]]), plan = planSong(dance)
  assert.deepEqual(short(dance), ['Rest 0', 'Groove 0', 'Peak drop 0', 'Break fresh 0', 'Peak drop 1', 'Lift 0', 'Groove 1'], 'neighbours of one kind are one chapter, and after the peak the light comes down in steps')
  const beats = (s: number) => (s - .1) * 2; assert.deepEqual(plan.map(c => c.build === undefined ? null : Math.round(beats(c.until) - beats(c.build))), [null, 4, null, 16, null, null, null], 'the light gathers before both drops, longer after a break')
  for (let i = 1; i < plan.length; i++) assert.equal(plan[i].at, plan[i - 1].until)
})
test('a calm song has no peak, and short parts change nothing', () => {
  assert.deepEqual(short(song([['intro', 32], ['verse', 64], ['chorus', 32], ['verse', 64], ['bridge', 32], ['chorus', 32], ['outro', 16]], 'low')), ['Rest 0', 'Groove 0', 'Lift 0', 'Groove 1', 'Break fresh 0', 'Lift 1', 'Groove 2'])
  assert.deepEqual(short(song([['up', 64, .6], ['down', 8, .1], ['up', 64, .6]])), ['Groove 0']); assert.deepEqual(planSong(song([])), [])
})
test('the beat of a known song is right at every second, also before its first beat', () => {
  const s = song([['up', 64]]); for (const [at, beat] of [[.1, 0], [.6, 1], [1.85, 3.5], [2.1, 0], [40.1, 0], [0, 3.8]]) assert.ok(Math.abs(beatAt(s, at).beat - beat) < 1e-6, `${at}: ${beatAt(s, at).beat}`); assert.equal(beatAt(s, 10).bpm, 120)
  const faster = { ...s, beats: s.beats.map((_, i) => .1 + (i < 32 ? i * .5 : 16 + (i - 32) * .4)) }; assert.ok(Math.abs(beatAt(faster, 24).bpm - 150) < .01, 'a song may change its speed')
})
