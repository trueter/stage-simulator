// The parts of a song, such as verse and refrain, and which of them comes back. It remembers the notes and the colour of the sound for every half second, and looks for the same stretch earlier in the song.
// It does not know what a refrain is, only that this part was there before. The numbers are our choice and were tried with made-up songs and one real recording.
import { BANDS } from './spectrum.ts'
import type { Look } from './spectrum.ts'

/** Seconds that are remembered as one, and how many of those at most: ten minutes. */
const STEP = .5, MOST = 1200
/** What follows counts these. side: so much before and after a moment is compared to find where a part begins. top: and it is the clearest place among so many on both sides. apart: parts are at least so long. long, short: how much of the last music must be found again, all of it and its end. lag: at least so far back. holds: for so long. rest: before the next one. lost: after so long without a match it is another part. */
const COUNTS = { side: 24, top: 12, apart: 20, long: 12, short: 6, lag: 16, holds: 3, rest: 14, lost: 10 }
/** begins: how much a part must differ from the one before it, in dB, a full change of the notes counting as `notes`. That is for sound whose bands lie `depth` below the loudest on average: noise from a room fills them up and makes everything more alike. alike: 1 is the same music, 0 has nothing in common. more: by so much another part must fit better than the one that plays. perDb: what one dB of difference in the sound takes away. */
const FITS = { begins: 2.6, depth: 22, notes: 8, alike: .33, more: .2, perDb: 1 / 7, deep: 45 }
/** So much of the moment before stays in each one. Without it, a part that begins between two half seconds would not look like itself. */
const KEEP = .75
const PAIRS = BANDS / 2, N = 12

/** Another part of the song. id: which one. known: it has been there before. Otherwise the music fits to nothing so far. first: the second at which it was heard first, counted from the beginning of the song. loudest: it is clearly louder than all the others. */
export interface Part { id: number; known: boolean; first: number; loudest: boolean }

export function createParts() {
  /** notes, sound: what is remembered, one row each half second. The notes are compared with those of the whole song, or a song in one key would be all the same. */
  const raw = new Float32Array(MOST * N), notes = new Float32Array(MOST * N), sound = new Float32Array(MOST * PAIRS), loud = new Float32Array(MOST), usual = new Float32Array(N), change = new Float32Array(MOST), found = new Int32Array(MOST) /* where each moment was found again, or -1 */, rows = Array.from({ length: COUNTS.long }, () => new Float32Array(MOST))
  const sumNotes = new Float32Array(N), sumSound = new Float32Array(BANDS), lastNotes = new Float32Array(N), lastSound = new Float32Array(PAIRS); let many = 0, power = 0, last = 0, started = false, top = -90, depth: number = FITS.depth
  let count = 0, dropped = 0, marks: { at: number; id: number }[] = [{ at: 0, id: 0 }], firsts = [0], fits: number[] = [], now = 0, since = 0, holds = 0, who = -1, lost = 0, settled = false
  const forget = () => { count = dropped = many = power = 0; marks = [{ at: 0, id: 0 }]; firsts = [0]; fits = []; now = since = holds = lost = 0; who = -1; started = settled = false; top = -90; depth = FITS.depth; usual.fill(0); sumNotes.fill(0); sumSound.fill(0) }
  /** Takes the usual notes of the song off this moment, and gives all moments the same weight. */
  function centre(i: number) { let s = 0; for (let k = 0; k < N; k++) { const v = raw[i * N + k] - usual[k]; notes[i * N + k] = v; s += v * v } s = Math.sqrt(s) || 1; for (let k = 0; k < N; k++) notes[i * N + k] /= s }
  /** Room for more: the oldest quarter goes. */
  function shorten() {
    const by = MOST / 4; for (const [of, n] of [[raw, N], [notes, N], [sound, PAIRS], [loud, 1], [change, 1], [found, 1]] as const) of.copyWithin(0, by * n); for (const row of rows) row.copyWithin(0, by); for (let i = 0; i < MOST; i++) found[i] = Math.max(-1, found[i] - by)
    count -= by; since -= by; dropped += by; marks = marks.map(m => ({ at: m.at - by, id: m.id })).filter((m, i, all) => i === all.length - 1 || all[i + 1].at > 0); marks[0].at = Math.max(0, marks[0].at)
  }
  /** How much the music after moment p differs from that before it. Both sides are longer than most rows of chords, so that a new chord alone does not count. */
  function changeAt(p: number) {
    let a = 0, b = 0; const n = COUNTS.side
    for (let k = 0; k < PAIRS; k++) { let d = 0; for (let i = 0; i < n; i++) d += sound[(p + i) * PAIRS + k] - sound[(p - 1 - i) * PAIRS + k]; a += Math.abs(d / n) }
    for (let k = 0; k < N; k++) { let d = 0; for (let i = 0; i < n; i++) d += raw[(p + i) * N + k] - raw[(p - 1 - i) * N + k]; b += (d / n) ** 2 }
    return a / PAIRS + FITS.notes * Math.sqrt(b)
  }
  /** Where parts began is only certain some time later. That is early enough to know them again. */
  function mark() {
    const p = count - COUNTS.side; if (p < COUNTS.side) return; change[p] = changeAt(p)
    const m = p - COUNTS.top, before = marks[marks.length - 1]; if (m < COUNTS.side || change[m] < FITS.begins * Math.min(1.15, (depth / FITS.depth) ** 1.5) || (before.at > 0 && m - before.at < COUNTS.apart)) return
    for (let k = Math.max(COUNTS.side, m - COUNTS.top); k <= p; k++) if (change[k] > change[m]) return
    let same = 0; for (let i = m + COUNTS.top; i < count; i++) if (found[i] >= before.at && found[i] < m) same++
    if (same > COUNTS.side / 3) return // the part from before goes on, after a turn in the music
    const known = since > m - 10 && now !== before.id; if (!known) { now = firsts.length; firsts.push((m + dropped) * STEP); settled = false } marks.push({ at: m, id: now })
  }
  /** How well the last seconds fit to each part so far. */
  function compare() {
    const i = count - 1, row = rows[i % COUNTS.long], end = i - COUNTS.lag
    for (let j = 0; j <= end; j++) { let a = 0, d = 0; for (let k = 0, p = i * N, q = j * N; k < N; k++) a += notes[p + k] * notes[q + k]; for (let k = 0, p = i * PAIRS, q = j * PAIRS; k < PAIRS; k++) { const v = sound[p + k] - sound[q + k]; d += v < 0 ? -v : v } row[j] = a - d / PAIRS * FITS.perDb }
    fits = firsts.map(() => -1); let best = FITS.alike; found[i] = -1
    for (let x = 0; x < marks.length; x++) for (let id = marks[x].id, j = Math.max(COUNTS.long - 1, marks[x].at + COUNTS.short), to = Math.min(end, x + 1 < marks.length ? marks[x + 1].at - 1 : end); j <= to; j++) {
      let s = 0; for (let k = 0; k < COUNTS.short; k++) s += rows[(i - k) % COUNTS.long][j - k]; if (s / COUNTS.short <= fits[id]) continue
      const its = s / COUNTS.short; for (let k = COUNTS.short; k < COUNTS.long; k++) s += rows[(i - k) % COUNTS.long][j - k]; const fit = Math.min(its, s / COUNTS.long); if (fit > fits[id]) fits[id] = fit; if (fit > best) { best = fit; found[i] = j }
    }
  }
  /** How loud each part is on average, and whether this one stands out by at least one dB. */
  function loudest(id: number) {
    const sum = firsts.map(() => 0), n = firsts.map(() => 0); marks.forEach((m, x) => { const to = x + 1 < marks.length ? marks[x + 1].at : count; for (let i = m.at; i < to; i++) { sum[m.id] += loud[i]; n[m.id]++ } })
    const of = (k: number) => 10 * Math.log10(sum[k] / n[k] + 1e-12); return firsts.length > 2 && firsts.every((_, k) => k === id || !n[k] || of(id) > of(k) + 1)
  }
  function step(): Part | null {
    if (count === MOST) shorten()
    const i = count++; let s = 0; for (const v of sumNotes) s += v * v; s = Math.sqrt(s) || 1; const weight = 1 / Math.min(i + dropped + 1, MOST); for (let k = 0; k < N; k++) { const v = sumNotes[k] / s; raw[i * N + k] = (v + lastNotes[k] * KEEP) / (1 + KEEP); lastNotes[k] = raw[i * N + k]; usual[k] += (v - usual[k]) * weight }
    centre(i); if (!dropped && (i === 30 || i === 60 || i === 120 || i === 240)) for (let k = 0; k < i; k++) centre(k) // by now it knows the song better
    top -= .02; for (const v of sumSound) top = Math.max(top, v / many); for (let k = 0; k < PAIRS; k++) { const v = (Math.max(top - FITS.deep, sumSound[2 * k] / many) + Math.max(top - FITS.deep, sumSound[2 * k + 1] / many)) / 2; sound[i * PAIRS + k] = i ? (v + lastSound[k] * KEEP) / (1 + KEEP) : v; lastSound[k] = sound[i * PAIRS + k] }
    let deep = 0; for (let k = 0; k < PAIRS; k++) deep += (top - sound[i * PAIRS + k]) / PAIRS; depth += (deep - depth) * weight
    loud[i] = power / many; compare(); mark(); while (fits.length < firsts.length) fits.push(-1)
    let best = -1; fits.forEach((v, id) => { if (id !== now && (best < 0 || v > fits[best])) best = id }); const mine = fits[now]
    if (settled) { lost = mine < 0 ? lost + 1 : 0; if (lost >= COUNTS.lost) { const at = i - lost - COUNTS.short; now = firsts.length; firsts.push((at + dropped) * STEP); fits.push(-1); marks.push({ at, id: now }); since = i; lost = holds = 0; settled = false; return { id: now, known: false, first: firsts[now], loudest: false } } }
    holds = best >= 0 && fits[best] > FITS.alike && fits[best] > mine + FITS.more ? best === who ? holds + 1 : 1 : 0; who = best; if (holds < COUNTS.holds || i - since < COUNTS.rest) return null
    const at = i - 8, before = marks[marks.length - 1]; now = best; since = i; holds = lost = 0; settled = true; if (at - before.at < COUNTS.apart) before.id = best; else marks.push({ at, id: best })
    return { id: best, known: true, first: firsts[best], loudest: loudest(best) }
  }
  return {
    /** The next look at the sound. Says so when a part has come back, or when one that it knew has ended, as soon as it is sure. New parts at the beginning of a song it only finds later on, and then `now` changes. */
    hear(look: Look): Part | null {
      if (!started) { started = true; last = look.at } many++; power += look.rms * look.rms; for (let b = 0; b < BANDS; b++) sumSound[b] += Math.max(-90, look.db[b]); if (look.notes) for (let k = 0; k < N; k++) sumNotes[k] += look.notes[k]
      if (look.at - last < STEP) return null
      last = Math.max(last + STEP, look.at - STEP); const part = step(); many = power = 0; sumSound.fill(0); sumNotes.fill(0); return part
    },
    /** The next song begins. */
    forget,
    /** Which part plays, as far as it knows. */
    get now() { return now },
    /** The part that plays has been heard before, and it still sounds like it. */
    get same() { return (fits[now] ?? -1) > FITS.alike },
    /** The part that plays has come back or goes on for the second time, so it will notice soon when it ends. */
    get settled() { return settled },
    /** Another part than this one may have come back, but it is too early to say. */
    get maybe() { return fits.some((v, id) => id !== now && v > 0) },
    /** For a look inside: how well the last seconds fit to each part, and the second at which each began first. */
    get inside() { return { fits, firsts } },
  }
}
export type Parts = ReturnType<typeof createParts>
