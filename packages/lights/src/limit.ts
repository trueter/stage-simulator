// The flash limiter: whatever a program does, no part of the stage, no zone and not the stage as a whole flashes more often in a second than is allowed.
// Fast flashes can cause seizures. Three in a second is the limit that the web's guidelines draw (WCAG 2.3.1). They measure a screen, not a stage, so this makes our lights safer and does not prove that they are safe.
import type { Pixel } from './pixels.ts'

/** How many flashes in a second people can choose, and what counts as one: light that rises by this share of the full light of its part. The guidelines draw the line at a tenth as well. */
export const FLASHES = { min: 1, max: 3, opens: 3 }, RISE = .1
/** It counts from a little below that line, holds the light lower still, and waits a little longer than a second, so that rounding can't add a flash. */
const COUNTS = RISE * .85, HOLD = COUNTS * .85, SECOND = 1.02

/** Counts the flashes of one colour of one part, and says how bright it may be next. */
class Counter {
  low = 0; high = 0; up = true
  /** When each of the last flashes was at its brightest, the latest first. */
  at = [-Infinity, -Infinity, -Infinity]
  most(now: number, flashes: number) { return !this.up && now - this.at[flashes - 1] < SECOND ? this.low + HOLD : Infinity }
  saw(v: number, now: number) {
    if (this.up) { if (v > this.high) { this.high = v; this.at[0] = now } else if (this.high - v >= COUNTS) { this.up = false; this.low = v } }
    else if (v < this.low) this.low = v
    else if (v - this.low >= COUNTS) { this.up = true; this.high = v; this.at.unshift(now); this.at.length = 3 }
  }
  start(v: number) { this.up = false; this.low = v; this.high = v }
}

/** Which pixels belong together: those of one kind in one zone, left and right of the middle apart. Lights that take turns inside such a part, as in a chase, do not count as flashes. */
function parts(px: Pixel[]) {
  const names = new Map<string, number>(), of = new Uint8Array(px.length), total: number[] = [], zone: number[] = [], zones = new Float64Array(8)
  px.forEach((p, i) => {
    if (p.role === 'laser') return; const name = `${p.z8} ${p.role} ${p.x < 0}`; let n = names.get(name); if (n === undefined) { n = names.size; names.set(name, n); total.push(0); zone.push(p.z8) }
    of[i] = n; total[n] += p.weight || 0; zones[p.z8] += p.weight || 0
  })
  return { of, total, zone, count: names.size, zones, lit: new Set(zone).size }
}
const counters = (n: number) => Array.from({ length: n * 3 }, () => new Counter())

export function createLimiter() {
  let known: Pixel[] | null = null, its = parts([]), small: Counter[] = [], zone: Counter[] = [], stage: Counter[] = [], sums = new Float64Array(0), gain = new Float64Array(0), last = -Infinity, fresh = true, held = 0, lost = 0
  const inZone = new Float64Array(24), all = [0, 0, 0]
  /** What is left of the light in v if none of its three colours may be more than its counter allows. */
  const left = (list: Counter[], n: number, v: ArrayLike<number>, total: number, now: number, flashes: number) => { let g = 1; for (let c = 0; c < 3; c++) { const x = v[n * 3 + c] / total, most = list[n * 3 + c].most(now, flashes); if (x > most) g = Math.min(g, most / x) } return g }
  /** Adds up the parts with their gains: every zone, and the stage, in which every zone counts the same, however many lights it has. */
  function add() { inZone.fill(0); for (let n = 0; n < its.count; n++) for (let c = 0; c < 3; c++) inZone[its.zone[n] * 3 + c] += sums[n * 3 + c] * gain[n]; for (let c = 0; c < 3; c++) { all[c] = 0; for (let z = 0; z < 8; z++) all[c] += inZone[z * 3 + c] / (its.zones[z] || 1) / (its.lit || 1) } }
  /** Tells every counter what shows. */
  function tell(what: (counter: Counter, v: number) => void) { for (let c = 0; c < 3; c++) { for (let n = 0; n < its.count; n++) what(small[n * 3 + c], sums[n * 3 + c] * gain[n] / (its.total[n] || 1)); for (let z = 0; z < 8; z++) what(zone[z * 3 + c], inZone[z * 3 + c] / (its.zones[z] || 1)); what(stage[c], all[c]) } }
  return {
    /** 0 while it lets everything through, up to 1 while it takes all light away. */
    get held() { return held },
    /** The share of all light that it takes away, 0 to 1. held is that of the part that loses the most. */
    get lost() { return lost },
    /**
     * Holds back what is too much in a frame that run() or a live show has filled. now: real seconds, however fast the programs run. Gives back what is left of the whole stage's light, for the video on the tent.
     * While the clock stands still somebody picks single pictures: they show as they are.
     */
    apply(px: Pixel[], buf: Uint8Array, spill: Float32Array, now: number, flashes: number): number {
      if (px !== known) { known = px; its = parts(px); small = counters(its.count); zone = counters(8); stage = counters(1); sums = new Float64Array(its.count * 3); gain = new Float64Array(its.count); fresh = true }
      const { of, total, count } = its; sums.fill(0); gain.fill(1); held = lost = 0
      for (let i = 0; i < px.length; i++) { const p = px[i]; if (p.role === 'laser') continue; const w = p.weight || 0, n = of[i] * 3; for (let c = 0; c < 3; c++) { const v = buf[i * 4 + c] / 255; sums[n + c] += v * v * w } }
      const still = now === last; last = now
      if (fresh || still) { fresh = false; add(); tell((counter, v) => counter.start(v)); return 1 } // a first picture is not a flash
      // from the small to the large: each step can only take light away, so what the one before allows still holds
      for (let n = 0; n < count; n++) gain[n] = left(small, n, sums, total[n] || 1, now, flashes)
      add(); const rest = its.zones.map((w, z) => left(zone, z, inZone, w || 1, now, flashes)); for (let n = 0; n < count; n++) gain[n] *= rest[its.zone[n]]
      add(); const one = left(stage, 0, all, 1, now, flashes); let least = 1; for (let n = 0; n < count; n++) { gain[n] *= one; least = Math.min(least, gain[n]) }
      if (one < 1) add(); tell((counter, v) => counter.saw(v, now))
      if (least < 1) {
        const root = gain.map(g => Math.sqrt(g)) // light grows with the square of the value
        for (let i = 0; i < px.length; i++) { const k = root[of[i]]; if (k < 1 && px[i].role !== 'laser') for (let c = 0; c < 3; c++) buf[i * 4 + c] = buf[i * 4 + c] * k }
        spill.set(inZone); held = 1 - least; let before = 0, after = 0; for (let n = 0; n < count * 3; n++) { before += sums[n]; after += sums[n] * gain[n / 3 | 0] } lost = before > 0 ? 1 - after / before : 0
      }
      return one
    },
  }
}
export type Limiter = ReturnType<typeof createLimiter>
