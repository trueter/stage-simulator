// A made-up song: a kick, hats, a bass and chords, with a quiet start, a groove, a break with a rise and a drop. For trying out the lights without any music, and for the tests, which know where its beats are.

/** bars: how long it is. The others say how loud each instrument is, and whether noise rises. */
export interface TestPart { name: string; bars: number; kick: number; hat: number; bass: number; pad: number; rise: number }
export const TEST_SONG: TestPart[] = [
  { name: 'quiet', bars: 4, kick: 0, hat: 0, bass: 0, pad: .3, rise: 0 },
  { name: 'groove', bars: 8, kick: .75, hat: .25, bass: .35, pad: .25, rise: 0 },
  { name: 'break', bars: 4, kick: 0, hat: .1, bass: 0, pad: .3, rise: 1 },
  { name: 'drop', bars: 8, kick: 1, hat: .5, bass: .7, pad: .4, rise: 0 },
]
const barsOf = (song: TestPart[]) => song.reduce((s, p) => s + p.bars, 0)
export const TEST_BARS = barsOf(TEST_SONG)

/** Makes the song piece by piece, without end: next() gives this many more samples, one channel. The first beat is at the very beginning. */
export function createTestBeat(rate: number, bpm = 124, song: TestPart[] = TEST_SONG) {
  const beat = 60 / bpm, long = Math.round(barsOf(song) * 4 * beat * rate); let i = long, seed = 7, soft = 0, at = 0, from = 0
  const noise = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed / 2_147_483_648 }
  return {
    next(count: number): Float32Array<ArrayBuffer> {
      const out = new Float32Array(count)
      for (let k = 0; k < count; k++, i++) {
        if (i >= long) { i = 0; seed = 7; soft = at = from = 0 } while (at < song.length - 1 && i >= Math.round((from + song[at].bars * 4) * beat * rate)) from += song[at++].bars * 4
        const part = song[at], t = i / rate, b = t / beat, age = (b - Math.floor(b)) * beat, bar = Math.floor(b / 4), hat = (b * 2 + 1) % 2 < 1 ? (b * 2 % 1) * beat / 2 : 9, n = noise(), done = (b - from) / (part.bars * 4), root = 55 * 2 ** ([0, 0, -4, -2][bar % 4] / 12); soft += (n - soft) * .1
        let v = part.kick * Math.sin(2 * Math.PI * (48 * age + 9 * (1 - Math.exp(-age * 22)))) * Math.exp(-age * 9)
        v += part.hat * (n - soft) * Math.exp(-hat * 60) * .6
        v += part.bass * Math.sin(2 * Math.PI * root * t) * Math.min(1, age * 8) * .5
        for (const high of [4, 4.76, 6]) v += part.pad * .16 * Math.sin(2 * Math.PI * root * high * t) * (1 + .3 * Math.sin(t * 2))
        if (part.rise) v += done * done * .3 * (n - soft) + done * .12 * Math.sin(2 * Math.PI * (300 * t + 300 * done * t))
        out[k] = Math.tanh(v * .8) * .7
      }
      return out
    },
  }
}

/** The whole song once. */
export const testBeat = (rate: number, bpm = 124, song = TEST_SONG) => createTestBeat(rate, bpm, song).next(Math.round(barsOf(song) * 4 * 60 / bpm * rate))
