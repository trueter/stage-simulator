// Takes sound apart into bands, about ninety times a second. ear.ts makes sense of them.

/** Samples in one look at the sound, and how far it goes on from one look to the next. */
export const LOOK = 2048, HOP = 512
/** The bands go from the lowest to the highest frequency in equal steps for the ear. */
export const BANDS = 24
const LOW = 30, HIGH = 16_000
/** Where each band begins, in Hz, and where the last one ends. */
export const EDGES = Array.from({ length: BANDS + 1 }, (_, i) => LOW * (HIGH / LOW) ** (i / BANDS))

/** One look at the sound. db: the power of each band, 0 being a tone at full volume. rms: how loud all of it is, 0 to 1. */
export interface Look { db: Float32Array; rms: number; /** The second at which the last sample of it was heard. */ at: number }

/** rate: samples a second. */
export function createSpectrum(rate: number) {
  const half = LOOK / 2, re = new Float64Array(LOOK), im = new Float64Array(LOOK), ring = new Float32Array(LOOK), shape = Float64Array.from({ length: LOOK }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / LOOK))
  const cos = Float64Array.from({ length: half }, (_, i) => Math.cos(2 * Math.PI * i / LOOK)), sin = Float64Array.from({ length: half }, (_, i) => -Math.sin(2 * Math.PI * i / LOOK)), bits = Math.log2(LOOK)
  const turned = Uint16Array.from({ length: LOOK }, (_, i) => { let r = 0; for (let b = 0; b < bits; b++) r |= (i >> b & 1) << (bits - 1 - b); return r })
  /** The band of each frequency that comes out, or -1. A narrow band at the bottom gets the nearest one. */
  const of = Int8Array.from({ length: half }, (_, i) => { const hz = i * rate / LOOK; return hz < LOW / 2 || hz >= HIGH ? -1 : Math.max(0, Math.min(BANDS - 1, Math.floor(Math.log(hz / LOW) / Math.log(HIGH / LOW) * BANDS))) })
  const filled = new Set(of), nearest = EDGES.slice(0, BANDS).map((from, b) => filled.has(b) ? -1 : Math.max(1, Math.round(Math.sqrt(from * EDGES[b + 1]) * LOOK / rate)))
  let place = 0, waits = HOP
  function transform() {
    for (let i = 0; i < LOOK; i++) { const j = turned[i]; re[j] = ring[(place + i) % LOOK] * shape[i]; im[j] = 0 }
    for (let size = 2; size <= LOOK; size *= 2) {
      const h = size / 2, step = LOOK / size
      for (let a = 0; a < LOOK; a += size) for (let k = 0; k < h; k++) { const w = k * step, p = a + k, q = p + h, x = re[q] * cos[w] - im[q] * sin[w], y = re[q] * sin[w] + im[q] * cos[w]; re[q] = re[p] - x; im[q] = im[p] - y; re[p] += x; im[p] += y }
    }
  }
  return {
    /** Looks a second. */
    pace: rate / HOP,
    /** Goes on with these samples and calls each for every look that is complete. at: the second at which the last one of them was heard. */
    feed(samples: ArrayLike<number>, at: number, each: (look: Look) => void) {
      for (let i = 0; i < samples.length; i++) {
        ring[place] = samples[i]; place = (place + 1) % LOOK; if (--waits > 0) continue
        waits = HOP; transform(); const power = new Float64Array(BANDS), db = new Float32Array(BANDS); let sum = 0; for (const v of ring) sum += v * v
        for (let k = 1; k < half; k++) if (of[k] >= 0) power[of[k]] += re[k] * re[k] + im[k] * im[k]
        for (let b = 0; b < BANDS; b++) { const p = nearest[b] < 0 ? power[b] : re[nearest[b]] ** 2 + im[nearest[b]] ** 2; db[b] = 10 * Math.log10(1e-10 + p / (LOOK * LOOK * .094)) } // .094: what the window leaves of a tone at full volume
        each({ db, rms: Math.sqrt(sum / LOOK), at: at - (samples.length - 1 - i) / rate })
      }
    },
  }
}
