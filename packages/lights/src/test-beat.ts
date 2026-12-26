// A made-up song: a kick, hats, a bass and chords, with a quiet start, a groove, a break with a rise and a drop. For trying out the lights without any music, and for the tests, which know where its beats are.

/** What the parts of it are, with their length in bars. */
export const TEST_SONG = [
  { name: 'quiet', bars: 4, kick: 0, hat: 0, bass: 0, pad: .3, rise: 0 },
  { name: 'groove', bars: 8, kick: .75, hat: .25, bass: .35, pad: .25, rise: 0 },
  { name: 'break', bars: 4, kick: 0, hat: .1, bass: 0, pad: .3, rise: 1 },
  { name: 'drop', bars: 8, kick: 1, hat: .5, bass: .7, pad: .4, rise: 0 },
]
export const TEST_BARS = TEST_SONG.reduce((s, p) => s + p.bars, 0)

/** The whole song once, one channel. The first beat is at the very beginning. */
export function testBeat(rate: number, bpm = 124): Float32Array<ArrayBuffer> {
  const beat = 60 / bpm, out = new Float32Array(Math.round(TEST_BARS * 4 * beat * rate)); let seed = 7, from = 0, soft = 0
  const noise = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed / 2_147_483_648 }
  for (const part of TEST_SONG) {
    const end = from + part.bars * 4
    for (let i = Math.round(from * beat * rate); i < Math.min(out.length, Math.round(end * beat * rate)); i++) {
      const t = i / rate, b = t / beat, age = (b - Math.floor(b)) * beat, bar = Math.floor(b / 4), hat = (b * 2 + 1) % 2 < 1 ? (b * 2 % 1) * beat / 2 : 9, n = noise(), done = (b - from) / (end - from), root = 55 * 2 ** ([0, 0, -4, -2][bar % 4] / 12); soft += (n - soft) * .1
      let v = part.kick * Math.sin(2 * Math.PI * (48 * age + 9 * (1 - Math.exp(-age * 22)))) * Math.exp(-age * 9)
      v += part.hat * (n - soft) * Math.exp(-hat * 60) * .6
      v += part.bass * Math.sin(2 * Math.PI * root * t) * Math.min(1, age * 8) * .5
      for (const k of [4, 4.76, 6]) v += part.pad * .16 * Math.sin(2 * Math.PI * root * k * t) * (1 + .3 * Math.sin(t * 2))
      if (part.rise) v += done * done * .3 * (n - soft) + done * .12 * Math.sin(2 * Math.PI * (300 * t + 300 * done * t))
      out[i] = Math.tanh(v * .8) * .7
    }
    from = end
  }
  return out
}
