// Takes sound apart into bands, about ninety times a second. ear.ts makes sense of them.

/** Samples in one look at the sound, and how far it goes on from one look to the next. */
export const LOOK = 2048, HOP = 512
/** The bands go from the lowest to the highest frequency in equal steps for the ear. */
export const BANDS = 24
const LOW = 30, HIGH = 16_000
/** Where each band begins, in Hz, and where the last one ends. */
export const EDGES = Array.from({ length: BANDS + 1 }, (_, i) => LOW * (HIGH / LOW) ** (i / BANDS))

/** One look at the sound. db: the power of each band, 0 being a tone at full volume. rms: how loud all of it is, 0 to 1. */
export interface Look { db: Float32Array; rms: number; /** The second at which the last sample of it was heard. */ at: number; /** Four times a second: how much sounds of each of the twelve notes from C to B, over all octaves. */ notes?: Float32Array }

/** Takes so many samples apart into frequencies, a power of two. */
function createTransform(long: number) {
  const half = long / 2, re = new Float64Array(long), im = new Float64Array(long), bits = Math.log2(long), shape = Float64Array.from({ length: long }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / long))
  const cos = Float64Array.from({ length: half }, (_, i) => Math.cos(2 * Math.PI * i / long)), sin = Float64Array.from({ length: half }, (_, i) => -Math.sin(2 * Math.PI * i / long))
  const turned = Uint16Array.from({ length: long }, (_, i) => { let r = 0; for (let b = 0; b < bits; b++) r |= (i >> b & 1) << (bits - 1 - b); return r })
  return { re, im, /** ring: the samples, the oldest at place. */ run(ring: Float32Array, place: number) {
    for (let i = 0; i < long; i++) { const j = turned[i]; re[j] = ring[(place + i) % long] * shape[i]; im[j] = 0 }
    for (let size = 2; size <= long; size *= 2) {
      const h = size / 2, step = long / size
      for (let a = 0; a < long; a += size) for (let k = 0; k < h; k++) { const w = k * step, p = a + k, q = p + h, x = re[q] * cos[w] - im[q] * sin[w], y = re[q] * sin[w] + im[q] * cos[w]; re[q] = re[p] - x; im[q] = im[p] - y; re[p] += x; im[p] += y }
    }
  } }
}

/** Where notes are looked for, in Hz: lower ones lie too close together, and higher ones are mostly overtones and noise. long: samples in one look, about .7 seconds. wide: how far beside a note a tone still counts, in half notes. soft: so far below the loudest tone, as a factor, a tone still counts well, or the bass alone would be the tune. */
const NOTES = { from: 100, to: 1800, rate: 5500, every: 4, long: 4096, wide: .35, soft: 60 }
/** Hears which notes sound. That takes a longer look than the bands do, so it leaves out most samples first. Gives back the notes, or null while it waits for more. */
function createNotes(rate: number) {
  const by = Math.max(1, Math.floor(rate / NOTES.rate)), slow = rate / by, long = NOTES.long, ring = new Float32Array(long), t = createTransform(long), hop = Math.round(slow / NOTES.every), much = 1 - Math.exp(-2 * Math.PI * NOTES.to / rate), from = Math.ceil(NOTES.from * long / slow), to = Math.min(long / 2 - 1, Math.floor(NOTES.to * long / slow))
  /** How much each frequency counts for each note. */
  const counts = Float32Array.from({ length: (to + 1 - from) * 12 }, (_, i) => { const half = 12 * Math.log2((from + Math.floor(i / 12)) * slow / long / 440) + 9 - i % 12, away = half - Math.round(half / 12) * 12; return Math.exp(-.5 * (away / NOTES.wide) ** 2) })
  const tones = new Float32Array(to + 1); let a = 0, b = 0, skip = 0, place = 0, waits = hop, loudest = 0
  return (sample: number): Float32Array | null => {
    a += (sample - a) * much; b += (a - b) * much; if (++skip < by) return null
    skip = 0; ring[place] = b; place = (place + 1) % long; if (--waits > 0) return null
    waits = hop; t.run(ring, place); const notes = new Float32Array(12); loudest *= .995; for (let k = from; k <= to; k++) { tones[k] = Math.sqrt(t.re[k] * t.re[k] + t.im[k] * t.im[k]); if (tones[k] > loudest) loudest = tones[k] }
    for (let k = from, i = 0; k <= to; k++) { const v = Math.log(1 + NOTES.soft * tones[k] / (loudest + 1e-9)); for (let n = 0; n < 12; n++) notes[n] += v * counts[i++] }
    return notes
  }
}

/** rate: samples a second. */
export function createSpectrum(rate: number) {
  const half = LOOK / 2, ring = new Float32Array(LOOK), t = createTransform(LOOK), { re, im } = t, hears = createNotes(rate)
  /** The band of each frequency that comes out, or -1. A narrow band at the bottom gets the nearest one. */
  const of = Int8Array.from({ length: half }, (_, i) => { const hz = i * rate / LOOK; return hz < LOW / 2 || hz >= HIGH ? -1 : Math.max(0, Math.min(BANDS - 1, Math.floor(Math.log(hz / LOW) / Math.log(HIGH / LOW) * BANDS))) })
  const filled = new Set(of), nearest = EDGES.slice(0, BANDS).map((from, b) => filled.has(b) ? -1 : Math.max(1, Math.round(Math.sqrt(from * EDGES[b + 1]) * LOOK / rate)))
  let place = 0, waits = HOP, notes: Float32Array | null = null
  return {
    /** Looks a second. */
    pace: rate / HOP,
    /** Goes on with these samples and calls each for every look that is complete. at: the second at which the last one of them was heard. */
    feed(samples: ArrayLike<number>, at: number, each: (look: Look) => void) {
      for (let i = 0; i < samples.length; i++) {
        ring[place] = samples[i]; place = (place + 1) % LOOK; notes = hears(samples[i]) || notes; if (--waits > 0) continue
        waits = HOP; t.run(ring, place); const power = new Float64Array(BANDS), db = new Float32Array(BANDS); let sum = 0; for (const v of ring) sum += v * v
        for (let k = 1; k < half; k++) if (of[k] >= 0) power[of[k]] += re[k] * re[k] + im[k] * im[k]
        for (let b = 0; b < BANDS; b++) { const p = nearest[b] < 0 ? power[b] : re[nearest[b]] ** 2 + im[nearest[b]] ** 2; db[b] = 10 * Math.log10(1e-10 + p / (LOOK * LOOK * .094)) } // .094: what the window leaves of a tone at full volume
        const look: Look = { db, rms: Math.sqrt(sum / LOOK), at: at - (samples.length - 1 - i) / rate }; if (notes) { look.notes = notes; notes = null } each(look)
      }
    },
  }
}
