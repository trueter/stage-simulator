// The parts of a song, such as verse and refrain: where the next one begins, and whether it was there before.
// A part begins where the music after a moment differs from the music before it. It does so most often 8, 16, 32 or 64 beats after the last one, so it listens for smaller differences there, and wants bigger ones in between. Then it compares the first seconds of the new part with the beginnings of all the others, mostly by their notes: a refrain that comes back is often louder and fuller than before, but has the same tune.
// It does not know what a refrain is, only that this part was there before. The numbers are our choice. They were set with 16 real songs with free licenses, whose parts another program had marked.
import { BANDS } from './spectrum.ts'
import type { Look } from './spectrum.ts'

const N = 12
/** Moments a second, and how many are remembered at most: ten minutes. */
const PACE = 4, MOST = 2400
/** In moments. least, most: so much after the beginning of a part is compared with up to `before` in front of it. The longer, the surer. first: a song begins with a part of at least this length. waits: after so long it decides whether the part is known. slip: the beginnings may lie so far beside each other. usual: how long it takes to learn how much this song changes all the time, and soon: the same at its beginning. */
const COUNTS = { least: 10, most: 24, before: 56, first: 24, waits: 20, slip: 6, usual: 400, soon: 40 }
/** How much must change. notes: a full change of the notes counts as so many dB. floor: 2dB that count in any song. times: as many times the usual change of this song, and `early` more after only a short time. starts: the usual change of a song that has just begun. */
const CHANGE = { notes: 12, floor: 2, times: 1.5, early: .75, starts: 3.5 }
/** Beats, and how much easier a part begins there. near: so far beside it still counts. before: how much it counts when that is so for the part before the last one. expected: where the same part had ended the last time. late: so much easier still, little by little, from 32 to 96 beats after the last part began. */
const EASIER = { every: 8, near: 1.2, on8: .8, on16: 1.25, on32: 1.5, beside: .7, before: .9, expected: 1.25, late: .3 }
/** How alike two beginnings are: 1 is the same tune, 0 has nothing in common. sure: known at once. known: known after all of the time. other: this is another one, there is no need to wait. perDb: what one dB of difference in the sound takes away. changed: from so many dB on, a part that goes on with the same notes counts as another one. */
const ALIKE = { sure: .85, known: .62, other: .2, perDb: .04, changed: 4, close: 1, less: .1, still: .002, alone: .8, apart: 16, than: .15, little: .45, much: .45 }
/** dB below the loudest that still count, and by how many dB the loudest part must stand out. */
const DEEP = 45, LOUDEST = .3

/** Another part of the song. id: which one. at: the second at which it began. known: it has been there before. first: the second at which it was heard first, counted from the beginning of the song. loudest: it is clearly louder than all the others. fuller: by so many dB it is louder than the part before, as a mean of all bands, so that a voice or cymbals count as much as the bass. */
export interface Part { id: number; at: number; known: boolean; first: number; loudest: boolean; fuller: number }

export function createParts() {
  /** All that has sounded up to each moment, so that the mean of any stretch is one subtraction. tune: the notes of each moment. */
  const sound = new Float64Array((MOST + 1) * BANDS), notes = new Float64Array((MOST + 1) * N), tune = new Float32Array(MOST * N)
  const sumBands = new Float64Array(BANDS), lastNotes = new Float32Array(N), usualNotes = new Float32Array(N); let many = 0, next = -1, top = -90
  let count = 0, begun = 0 /* second of the first moment that is remembered */, dropped = 0, marks: { at: number; id: number }[] = [{ at: 0, id: 0 }], firsts = [0], now = 0, last = 0, usual: number = CHANGE.starts, lag = 0 /* so far back the same part is remembered, or 0 */, pending = -1, clear = false /* what is pending is much more like an earlier part than like the one that plays */
  function forget() { count = begun = dropped = now = last = lag = many = 0; marks = [{ at: 0, id: 0 }]; firsts = [0]; usual = CHANGE.starts; pending = next = -1; top = -90; sumBands.fill(0); lastNotes.fill(0) }
  /** Room for more: the oldest quarter goes. */
  function shorten() {
    const by = MOST / 4; for (const [of, n] of [[sound, BANDS], [notes, N], [tune, N]] as const) of.copyWithin(0, by * n)
    count -= by; dropped += by; last -= by; if (pending >= 0) pending -= by; marks = marks.map(m => ({ at: m.at - by, id: m.id })).filter(m => m.at >= 0 || m.id === now); if (!marks.length) marks = [{ at: 0, id: now }]
  }
  /** How much the music from p to now differs from that before p. from: where that begins. */
  function changeAt(p: number, from: number) {
    let a = 0, b = 0; const after = count - p, before = p - from
    for (let k = 0; k < BANDS; k++) { const here = sound[p * BANDS + k]; a += Math.abs((sound[count * BANDS + k] - here) / after - (here - sound[from * BANDS + k]) / before) }
    for (let k = 0; k < N; k++) { const here = notes[p * N + k]; b += ((notes[count * N + k] - here) / after - (here - notes[from * N + k]) / before) ** 2 }
    return a / BANDS + CHANGE.notes * Math.sqrt(b)
  }
  /** How much easier a part begins so many beats after another one. */
  function onBeats(since: number) { const eights = since / EASIER.every, n = Math.round(eights); return Math.abs(eights - n) * EASIER.every > EASIER.near ? EASIER.beside : n % 4 === 0 ? EASIER.on32 : n % 2 === 0 ? EASIER.on16 : EASIER.on8 }
  /** How much easier a part begins at p. beats: how many of them pass in a moment. */
  function easier(p: number, beats: number) {
    if (!last) return 1
    const eights = (p - last) * beats / EASIER.every, before = marks.length > 1 ? EASIER.before * onBeats((p - marks[marks.length - 2].at) * beats) : 0 // the last part may have been a false one, and then the one before it still tells where the next comes
    let is = Math.max(onBeats((p - last) * beats), before)
    if (lag) for (const m of marks) if (m.at > last - lag + 4 * PACE && Math.abs(m.at + lag - p) <= 3) is = Math.max(is, EASIER.expected)
    return is * (1 + EASIER.late * Math.min(1, Math.max(0, eights - 4) / 8))
  }
  /** Where another part has begun in the last seconds, or -1. */
  function begins(bpm: number) {
    const beats = bpm / 60 / PACE
    let best = 1, where = -1
    for (let d = COUNTS.least; d <= COUNTS.most; d++) {
      const p = count - d, from = Math.max(0, p - COUNTS.before, last); if (p - from < 4 * PACE || (last ? (p - last) * beats < 2 * EASIER.every - 1 : p < COUNTS.first)) continue
      const change = changeAt(p, from), needs = Math.max(CHANGE.floor, usual) * (CHANGE.times + CHANGE.early * COUNTS.least / d) / easier(p, beats); if (change > best * needs) { best = change / needs; where = p }
      if (d === COUNTS.most) usual += (change - usual) / Math.min(COUNTS.usual, COUNTS.soon + count)
    }
    return where
  }
  /** The part whose beginning is the most like that of the one at p. */
  function likest(p: number, slip = COUNTS.slip, may = (_id: number) => true) {
    const found = { like: -1, id: -1, at: 0, apart: 0 }, long = count - p; for (let k = 0; k < N; k++) usualNotes[k] = (notes[count * N + k] - notes[k]) / count // or a song in one key would be all the same
    for (const m of marks) {
      if (m.at + 6 * PACE > p || !may(m.id)) continue
      for (let q = Math.max(0, m.at - slip); q <= m.at + slip; q++) {
        let like = 0, apart = 0
        for (let i = 2; i < long; i++) { let a = 0, b = 0, c = 0; for (let k = 0, x = (p + i) * N, y = (q + i) * N; k < N; k++) { const v = tune[x + k] - usualNotes[k], w = tune[y + k] - usualNotes[k]; a += v * w; b += v * v; c += w * w } like += (a + ALIKE.still) / (Math.sqrt(b * c) + ALIKE.still) }
        for (let k = 0; k < BANDS; k++) apart += Math.abs(sound[count * BANDS + k] - sound[p * BANDS + k] - sound[(q + long) * BANDS + k] + sound[q * BANDS + k]); apart /= BANDS * long
        like = like / (long - 2) - ALIKE.perDb * apart; if (like > found.like) { found.like = like; found.id = m.id; found.at = q; found.apart = apart }
      }
    }
    return found
  }
  /** Whether this part is louder than all the others, over all bands. */
  function loudest(id: number) {
    const sum = firsts.map(() => 0), n = firsts.map(() => 0), upTo = (i: number) => { let s = 0; for (let k = 0; k < BANDS; k++) s += sound[i * BANDS + k]; return s / BANDS }
    marks.forEach((m, x) => { const from = Math.max(0, m.at), to = x + 1 < marks.length ? marks[x + 1].at : count; sum[m.id] += upTo(to) - upTo(from); n[m.id] += to - from })
    return firsts.length > 2 && firsts.every((_, k) => k === id || !n[k] || sum[id] / n[id] > sum[k] / n[k] + LOUDEST)
  }
  /** How much louder the music is since p than between p and `from`, over all bands. */
  function fuller(p: number, from: number) { let s = 0; for (let k = 0; k < BANDS; k++) { const here = sound[p * BANDS + k]; s += (sound[count * BANDS + k] - here) / (count - p) - (here - sound[from * BANDS + k]) / (p - from) } return s / BANDS }
  function step(bpm: number): Part | null {
    if (count === MOST) shorten()
    const i = count++; top -= .01; for (const v of sumBands) top = Math.max(top, v / many); for (let k = 0; k < BANDS; k++) sound[count * BANDS + k] = sound[i * BANDS + k] + Math.max(top - DEEP, sumBands[k] / many)
    for (let k = 0; k < N; k++) { notes[count * N + k] = notes[i * N + k] + lastNotes[k]; tune[i * N + k] = i ? (notes[count * N + k] - notes[(i - 1) * N + k]) / 2 : lastNotes[k] }
    if (pending < 0) pending = begins(bpm); if (pending < 0) {
      const p = count - COUNTS.waits; if (last && (p - last) * bpm / 60 / PACE < ALIKE.apart) return null
      if (p < COUNTS.first) return null; const mine = likest(p, COUNTS.slip, id => id === now).like, other = likest(p, 1, id => id !== now).like
      clear = other > ALIKE.little && other > mine + ALIKE.much; if (!clear && (other < ALIKE.alone || other < mine + ALIKE.than)) return null; pending = p // no change was heard, but this is how another part began
    }
    const p = pending, best = likest(p); if (!clear && best.like < ALIKE.sure && best.like > ALIKE.other && count - p < COUNTS.waits) return null
    const more = fuller(p, Math.max(0, p - COUNTS.before, last)), known = best.like > (clear ? ALIKE.little : ALIKE.known) - (best.apart < ALIKE.close ? ALIKE.less : 0), same = known && best.id === now; pending = -1; clear = false; last = p; lag = known ? p - best.at : 0
    if (same && best.apart < ALIKE.changed) { marks.push({ at: p, id: now }); return null } // it only begins once more
    if (known && !same) now = best.id; else { now = firsts.length; firsts.push((p + dropped) / PACE) }
    marks.push({ at: p, id: now }); return { id: now, at: begun + (p + dropped) / PACE, known: known && !same, first: firsts[now], loudest: known && !same && loudest(now), fuller: more }
  }
  return {
    /** The next look at the sound. bpm: how fast the beats go. chapters.ts makes sure that this is not twice the real tempo. Says so when another part has begun, as soon as it is sure, which takes two to six seconds. */
    hear(look: Look, bpm: number): Part | null {
      if (next < 0) { begun = look.at; next = look.at + 1 / PACE } many++; for (let b = 0; b < BANDS; b++) sumBands[b] += Math.max(-90, look.db[b])
      if (look.notes) { let s = 0; for (const v of look.notes) s += v * v; s = Math.sqrt(s); if (s > 0) for (let k = 0; k < N; k++) lastNotes[k] = look.notes[k] / s }
      if (look.at < next) return null
      next = Math.max(next + 1 / PACE, look.at - 1); const part = step(bpm); many = 0; sumBands.fill(0); return part
    },
    /** The next song begins. */
    forget,
    /** Which part plays, as far as it knows. */
    get now() { return now },
    /** Another part seems to begin, and it compares it with the others. */
    get compares() { return pending >= 0 },
  }
}
export type Parts = ReturnType<typeof createParts>
