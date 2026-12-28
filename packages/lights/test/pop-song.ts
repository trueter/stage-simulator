// A made-up song of verses and refrains for the tests. All of its parts are about equally loud and none has a break, so only chords, tune and sound tell them apart.
import type { TestPart } from '@stage/lights'

type Kind = Omit<TestPart, 'name' | 'bars' | 'rise'> & { /** Half notes above A, and those of the third. */ chords: [number, number][]; tune: number; voice: number; /** Overtones of the chords. */ bright: number }
const KINDS: Record<string, Kind> = {
  verse: { chords: [[0, 3], [-4, 4], [0, 3], [-2, 4]], kick: .7, hat: .2, bass: .45, pad: .25, voice: .45, tune: 1, bright: 3 },
  refrain: { chords: [[-4, 4], [-2, 4], [3, 4], [0, 3]], kick: .75, hat: .3, bass: .45, pad: .4, voice: .5, tune: 2, bright: 4 },
  bridge: { chords: [[5, 3], [0, 3], [5, 3], [-5, 4]], kick: .7, hat: .1, bass: .4, pad: .4, voice: .35, tune: 3, bright: 2 },
}
const SCALE = [0, 3, 5, 7, 10, 12, 15], VOICE = [1, .8, .6, .5, .3, .2, .15, .1]
/** The same number for the same two, from 0 to 1. */
const pick = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43_758.5453; return v - Math.floor(v) }

/** parts: which part for how many bars. hiss: noise as from a room, 0 to 1. The tune changes a little each time, as with a singer. */
export function popSong(rate: number, bpm: number, parts: [keyof typeof KINDS, number][], hiss = 0) {
  const beat = 60 / bpm, sound = new Float32Array(Math.round(parts.reduce((s, [, bars]) => s + bars, 0) * 4 * beat * rate)), turns = new Float64Array(5), { sin, exp, PI, floor } = Math; let seed = 5, soft = 0, from = 0, at = 0
  const noise = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed / 2_147_483_648 }, tone = (voice: number, hz: number) => 2 * PI * (turns[voice] += hz / rate)
  for (let i = 0; i < sound.length; i++) {
    const t = i / rate, b = t / beat; while (at < parts.length - 1 && b >= from + parts[at][1] * 4) from += parts[at++][1] * 4
    const k = KINDS[parts[at][0]], since = b - from, [root, third] = k.chords[floor(since / 4) % 4], age = b % 1 * beat, half = b * 2 % 1 * beat / 2, n = noise(); soft += (n - soft) * .1
    let v = floor(b) % 2 ? k.kick * .5 * (n * exp(-age * 18) + sin(2 * PI * 190 * age) * exp(-age * 20)) : k.kick * sin(2 * PI * (48 * age + 9 * (1 - exp(-age * 22)))) * exp(-age * 9)
    v += k.hat * (n - soft) * exp(-half * 50) * .6; const low = tone(0, 55 * 2 ** (root / 12)); v += k.bass * .5 * (sin(low) + .4 * sin(2 * low)) * exp(-half * 3)
    for (const [j, step] of [0, third, 7].entries()) { const a = tone(1 + j, 220 * 2 ** ((root + step) / 12)); for (let q = 1; q <= k.bright; q++) v += k.pad * .14 * sin(q * a) / q }
    const note = floor(since * 2) % 32, other = pick(note + 100 * at, 9) > .88 ? 1 : 0, a = tone(4, 330 * 2 ** (SCALE[floor(pick(note + .5, k.tune) * 5 + other)] / 12) * (1 + .004 * sin(t * 34)))
    if (pick(note, k.tune) > .25) for (const [q, much] of VOICE.entries()) v += k.voice * .3 * much * sin((q + 1) * a) * Math.min(1, half * 30)
    sound[i] = Math.tanh(v * 1.1) * .7 * (1 - hiss) + noise() * hiss
  }
  return sound
}
