// Listens to music and says what the lights need to know: the beat and its speed, how strong the music is, and when it builds up and drops.
// It only knows what it has heard so far, so it guesses, and says how sure it is. All limits here were set with made-up music and are to be tried with real songs.
import { TEMPO } from './tempo.ts'
import { BANDS, EDGES } from './spectrum.ts'
import type { Look } from './spectrum.ts'
import type { Sound } from '@stage/core'
import type { Signal } from './live-play.ts'

/** Seconds: how far back the beat is searched, and how often. */
const BACK = 9, SEARCH = .25
/** How regular the attacks must be before the lights take the tempo over, and seconds for which another tempo must stay ahead. */
export const SURE = .3
const STAYS = 1.5
/** Seconds for which a tempo must stay ahead that has a simple relation to the one before, such as twice, half or three quarters. Those fit the same music, so the lights should not go back and forth between them. One that is younger than that may still have been a wrong guess. */
const STAYS_RELATED = 12, RELATED = [2, 3 / 2, 4 / 3]
const related = (a: number, b: number) => RELATED.some(k => Math.abs(Math.max(a, b) / Math.min(a, b) / k - 1) < .03)
/** From which strength on, 0 to 1, the music gets the second, third and fourth level. It must fall this far below to lose it again. */
export const STEPS = [.34, .6, .8]
const SLACK = .07
/** Seconds that a level stays at least; and the highest one at most, unless the music rises again. That keeps it something special in a song that is loud all the time. */
const HOLDS = 4, PEAKS = 40
/** How much stronger than in the last quarter of a minute the music has to get for the highest level. */
const RISES = .12
/** Quieter than this is silence, in dB. The microphone's own noise lies above it, which SILENT_BELOW takes care of: this far below the loudest. */
const SILENT = -70, SILENT_BELOW = 40
/** How loud a song gets, nobody knows at its beginning, so the ear starts with a guess for loud music. Once it has the beat and this many kicks, it takes what it has heard, and as many dB more for what may come. */
const KNOWS = 6, MORE = 6
/** dB that the bass must be missing, and seconds, before its return is a drop. */
const GAP = 11, GAP_LASTS = 2.5
/** Something builds up when, without bass, the treble or everything together has risen by this many dB since the quietest moment of the break. It is called off when both have fallen by half of that again. The first seconds of a break don't count, while the sound of before dies away, and what lies this many dB (FAINT) below the loudest is as good as nothing. */
const RISEN = { treble: 5, all: 3.5 }, SETTLES = 3, FAINT = 20
/** The attack shows in a look before its sound is in the middle of it. Seconds from the attack to the end of the look that shows it most, measured with clicks. */
const LATE = .018
/** Seconds from one hit of the bass to the next, or fewer (soon) if it is this many times as hard as the one before and nearly as hard as the hardest (full): a kick right after a bass note counts. */
const HIT = { apart: .16, soon: .09, harder: 1.25, full: .7 }

const between = (x: number, a: number, b: number) => Math.max(0, Math.min(1, (x - a) / (b - a)))
/** Which bands belong to bass, middle and treble. */
const PARTS = ([[30, 150], [250, 2500], [5000, 16_000]] as const).map(([from, to]) => Array.from({ length: BANDS }, (_, b) => b).filter(b => { const middle = Math.sqrt(EDGES[b] * EDGES[b + 1]); return middle >= from && middle <= to }))
const loud = (db: Float32Array, bands: number[]) => { let p = 0; for (const b of bands) p += 10 ** (db[b] / 10); return 10 * Math.log10(1e-10 + p) }

/** Follows how loud something is, between its quiet and its loud moments of the last seconds. */
class Range {
  low = 0; high = 0; started = false; dt: number; least: number
  /** dt: seconds from one value to the next. least: a smaller distance than this between quiet and loud doesn't count as full. */
  constructor(dt: number, least: number) { this.dt = dt; this.least = least }
  /** 0 at the quiet end, 1 at the loud end. */
  see(v: number) {
    if (!this.started) { this.started = true; this.low = v - this.least; this.high = v }
    const slow = 1 - Math.exp(-this.dt / 3); this.high = v > this.high ? v : this.high + (v - this.high) * slow; this.low = v < this.low ? v : this.low + (v - this.low) * slow
    const span = Math.max(this.least, this.high - this.low); return between(v, this.high - span, this.high)
  }
}

/** The quietest and the loudest in a break, in dB. */
interface Swing { least: number; most: number }

export type HeardWhat = 'kick' | 'tempo' | 'level' | 'build' | 'drop' | 'quiet' | 'music'
/** What the ear thinks, for a debug view. */
export interface Heard {
  at: number; rms: number; silent: boolean; db: Float32Array; notes?: Float32Array; sound: Sound
  /** dB by which the bass has just risen, and those it would take to count as a kick. */
  attack: number; needs: number; kick: boolean
  /** Beats a minute that it hears now, how sure it is, 0 to 1, and the one that the lights follow, 0 for none. */
  bpm: number; sure: number; follows: number; others: { bpm: number; score: number }[]
  /** 0 to 1, and what it is made of. */
  strength: number; parts: { loudness: number; bass: number; treble: number }; level: number
  /** Seconds for which the bass has been missing, and whether something builds up. */
  gap: number; building: boolean
}

/** pace: looks a second. told(): something happened, in words. */
export function createEar(pace: number, told: (what: HeardWhat, words: string, at: number) => void = () => {}) {
  const dt = 1 / pace, size = Math.round(BACK * pace), attacks = [new Float32Array(size), new Float32Array(size)] /* below and above 200 Hz: a kick and a hat that take turns are not two beats */; let count = 0
  const ranges = PARTS.map(() => new Range(dt, 7)), falls = [.16, .22, .1].map(s => Math.exp(-dt / s)), sound: Sound = { bass: 0, mid: 0, high: 0 }, names = ['bass', 'mid', 'high'] as const
  let was: Float32Array[] = [], hardest = 6, kicks = 0, lastKick = -Infinity, lastHard = 0, sinceSearch = 0, first = -Infinity
  let silent = true, quietFor = 0, loudest = SILENT, bpm = 0, sure = 0, follows = 0, others: Heard['others'] = [], rival = 0, rivalFor = 0, followsAt = 0, beatAt = 0, middle = 122, width = .7
  // how strong it is
  let level = 0, levelAt = -Infinity, strength = 0, slowAll = -90, slowBass = -90, slowHigh = -90, fastBass = -90, bestAll = -14, bestBass = -14, bestHigh = -42, knows = false, heardFor = 0, gap = 0, building = false, calmAll = -90, calmHigh = -90, dips: Swing = { least: 0, most: 0 }, dipsHigh: Swing = { least: 0, most: 0 }, usual = 0, risen = -Infinity, lastDrop = -Infinity
  let parts = { loudness: 0, bass: 0, treble: 0 }

  /** The tempo at which the attacks repeat best, from the sums of attacks that lie a beat, two and four beats apart. */
  function search(at: number) {
    const n = Math.min(count, size); if (n < 3.5 * pace) return
    const xs = attacks.map(of => { const x = new Float32Array(n); let sum = 0; for (let i = 0; i < n; i++) { x[i] = of[(count - n + i) % size]; sum += x[i] } for (let i = 0; i < n; i++) x[i] -= sum / n; return x })
    const longest = Math.min(Math.floor(n * .7), Math.ceil(60 / TEMPO.min * 4 * pace) + 1), like = new Float32Array(longest + 1)
    for (const x of xs) for (let lag = 0; lag <= longest; lag++) { if (lag > 0 && lag < .2 * pace) continue; let s = 0; for (let i = lag; i < n; i++) s += x[i] * x[i - lag]; like[lag] += s / (n - lag) }
    if (!(like[0] > 1e-9)) return
    const near = (lag: number) => { const i = Math.floor(lag), f = lag - i; return i + 1 > longest ? 0 : (like[i] * (1 - f) + like[i + 1] * f) / like[0] }
    /** Up to a peak's width beside it counts as well, for real drummers. */
    const regular = (v: number) => { const lag = 60 / v * pace; let s = 0, w = 0; for (const [k, much] of [[1, 1], [2, 1], [4, 1]] as const) if (lag * k < longest) { s += near(lag * k) * much; w += much } return w ? s / w : 0 }
    const score = (v: number) => regular(v) * Math.exp(-.5 * (Math.log2(v / middle) / width) ** 2)
    const all: { bpm: number; score: number }[] = []; let left = 0, here = score(TEMPO.min)
    for (let v = TEMPO.min + .25; v <= TEMPO.max; v += .25) { const next = score(v); if (here > left && here >= next && here > .02) all.push({ bpm: v - .25, score: here }); left = here; here = next }
    if (!all.length) { sure *= .8; return }
    all.sort((a, b) => b.score - a.score); others = all.slice(0, 4); let best = all[0].bpm
    { const a = score(best - .25), b = score(best), c = score(best + .25), bend = a - 2 * b + c; if (bend < 0) best += .125 * (a - c) / bend } // between two steps
    bpm = best; sure = Math.max(0, Math.min(1, regular(best)))
    if (sure >= SURE + (follows ? 0 : between(n * dt, BACK, 3.5) * .25)) { // a short stretch looks regular by chance
      if (!follows) { follows = best; followsAt = at; told('tempo', `${best.toFixed(1)} beats a minute, ${Math.round(sure * 100)} % sure`, at) }
      else if (Math.abs(best / follows - 1) < .03) { follows += (best - follows) * .3; rivalFor = 0 }
      else if (Math.abs(best / (rival || 1) - 1) < .03) { rivalFor += sinceSearch; if (rivalFor >= (related(best, follows) && at - followsAt > STAYS_RELATED ? STAYS_RELATED : STAYS)) { follows = best; followsAt = at; rivalFor = 0; told('tempo', `Now ${best.toFixed(1)} beats a minute, ${Math.round(sure * 100)} % sure`, at) } }
      else rivalFor = 0
      rival = best
    }
    if (!follows) return
    // where the beat falls: the place at which the attacks of the last beats add up to the most, the newest counting the most
    const lag = 60 / follows * pace; let most = -Infinity, place = 0; const adds = (p: number) => { let s = 0, w = 1; for (let i = n - 1 - p; i >= 1; i -= lag) { const j = Math.floor(i), f = i - j; for (const x of xs) s += w * (x[j] * (1 - f) + (x[j + 1] ?? 0) * f); w *= .9 } return s }
    for (let p = 0; p < lag; p += .5) { const s = adds(p); if (s > most) { most = s; place = p } }
    beatAt = at - place * dt - LATE
  }

  return {
    /** The next look at the sound. Gives back what to tell the lights, with only what it is sure of. */
    hear(look: Look): { heard: Heard; signal: Signal } {
      const { db, rms, at } = look, all = 20 * Math.log10(rms + 1e-6), signal: Signal = {}; if (first === -Infinity) first = at; let kick = false
      loudest = Math.max(all, loudest - dt * .5); const quiet = all < SILENT || all < loudest - SILENT_BELOW
      quietFor = quiet ? quietFor + dt : 0; if (silent && !quiet) { silent = false; told('music', 'Sound arrives', at) } else if (!silent && quietFor > .7) { silent = true; told('quiet', 'Silence', at) }

      // attacks: how much louder than two looks ago, the bass counting double
      let attack = 0, above = 0; const old = was[0] as Float32Array | undefined
      if (old && !quiet) for (let b = 0; b < BANDS; b++) { const floor = loudest - 45, rise = Math.max(floor, db[b]) - Math.max(floor, old[b]); if (rise > 0) { if (EDGES[b] < 200) attack += Math.min(rise, 20) / 4; else above += Math.min(rise, 20) / 16 } }
      was.push(db); if (was.length > 2) was = was.slice(1)
      let low = 0; if (old && !quiet) low = loud(db, PARTS[0]) - loud(old, PARTS[0])
      const needs = Math.max(3, hardest * .45); if (low > needs && at - lastKick > (low > Math.max(lastHard * HIT.harder, hardest * HIT.full) ? HIT.soon : HIT.apart) && loud(db, PARTS[0]) > loudest - 16) { kick = true; kicks++; lastKick = at; lastHard = low; told('kick', '', at) }
      hardest = Math.max(low, hardest * Math.exp(-dt / 4)); attacks[0][count % size] = attack; attacks[1][count++ % size] = above; attack = low

      // what moves the lights right now
      PARTS.forEach((bands, i) => { const v = quiet ? 0 : ranges[i].see(loud(db, bands)) ** 1.6, k = names[i]; sound[k] = Math.max(v, sound[k] * falls[i]) }); if (kick) sound.bass = Math.max(sound.bass, Math.min(1, low / hardest)) // as hard as it is, against the hardest of the last seconds
      signal.sound = { ...sound }

      if ((sinceSearch += dt) >= SEARCH) { if (!silent) search(at); else sure *= .7; sinceSearch = 0; if (follows && sure >= SURE && !silent) { signal.bpm = follows; signal.phase = (at - beatAt) * follows / 60 } }

      // how strong the music is, compared with the strongest of this song so far
      const ease = (v: number, to: number, s: number) => v + (to - v) * (1 - Math.exp(-dt / s)), bass = loud(db, PARTS[0]), high = loud(db, PARTS[2])
      if (!silent) {
        heardFor += dt; slowAll = slowAll < -80 ? all : ease(slowAll, all, 1.2); slowBass = slowBass < -80 ? bass : ease(slowBass, bass, 1.2); slowHigh = slowHigh < -80 ? high : ease(slowHigh, high, 1.2); fastBass = ease(fastBass, bass, .25)
        const forget = heardFor < 25 ? 1 : .04; bestAll = Math.max(slowAll, bestAll - forget * dt); bestBass = Math.max(slowBass, bestBass - forget * dt); bestHigh = Math.max(slowHigh, bestHigh - forget * dt)
        if (!knows && follows > 0 && kicks >= KNOWS) { knows = true; bestAll = Math.min(bestAll, slowAll + MORE); bestBass = Math.min(bestBass, slowBass + MORE); bestHigh = Math.min(bestHigh, slowHigh + MORE) } // or quiet music would stay weak, and its bass seem to be missing
        parts = { loudness: between(slowAll, bestAll - 16, bestAll - 1), bass: between(slowBass, bestBass - 20, bestBass - 2), treble: between(slowHigh, bestHigh - 20, bestHigh - 2) }
        strength = .45 * parts.loudness + .35 * parts.bass + .2 * parts.treble
      } else { strength = Math.max(0, strength - dt * .5); heardFor = 0; slowAll = slowBass = slowHigh = -90; if (quietFor > 4) { follows = bpm = 0; bestAll = bestBass = -14; bestHigh = -42; knows = false; others = []; kicks = 0 } } // the next song begins anew

      // the bass goes away, something builds up, and it comes back
      const missing = !silent && knows && kicks > 7 && fastBass < bestBass - GAP; if (missing) gap += dt; else if (!silent) {
        if (gap >= GAP_LASTS && at - lastDrop > 6 && slowAll > bestAll - 9) { signal.drop = true; lastDrop = risen = at; level = 3; levelAt = at; told('drop', `The bass is back after ${gap.toFixed(1)} s`, at) }
        gap = 0
      }
      const heardHigh = Math.max(slowHigh, bestHigh - FAINT), heardAll = Math.max(slowAll, bestAll - FAINT) /* what is hardly there may rise as it likes */, anew = () => { dips = { least: calmAll, most: calmAll }; dipsHigh = { least: calmHigh, most: calmHigh } }
      if (!missing || gap < SETTLES) { calmAll = heardAll; calmHigh = heardHigh; anew() } else { calmAll = ease(calmAll, heardAll, 1.5); calmHigh = ease(calmHigh, heardHigh, 1.5); for (const [s, v] of [[dips, calmAll], [dipsHigh, calmHigh]] as const) { s.least = Math.min(s.least, v); s.most = Math.max(s.most, v) } }
      let builds = missing && (building || calmHigh > dipsHigh.least + RISEN.treble || calmAll > dips.least + RISEN.all); if (building && builds && calmHigh < dipsHigh.most - RISEN.treble / 2 && calmAll < dips.most - RISEN.all / 2) { builds = false; anew() }
      if (builds !== building) { building = builds; if (!signal.drop) signal.build = building; told('build', building ? 'The bass is gone and the rest rises' : signal.drop ? 'Over with the drop' : 'Called off', at) }

      // the level, never two changes in a short time, except when the music stops
      usual = heardFor < 15 ? strength : ease(usual, strength, 15); if (strength > usual + RISES && strength > STEPS[2] - .1) risen = at
      const top = at - risen < PEAKS ? 3 : 2
      let next = Math.min(top, level); if (silent) next = 0; else { while (next < top && strength > STEPS[next] + (next === level ? SLACK : 0)) next++; while (next > 0 && strength < STEPS[next - 1] - SLACK) next-- }
      if (next !== level && (!building || next < level) && (at - levelAt >= HOLDS || silent) && heardFor > (silent ? -1 : 2)) { told('level', next === 2 && level === 3 && strength > STEPS[2] - SLACK ? 'Down: the highest level has lasted long enough' : `${next > level ? 'Up' : 'Down'}, strength ${Math.round(strength * 100)} %`, at); level = next; levelAt = at; signal.level = level }
      return { signal, heard: { at, rms, silent, db, ...look.notes && { notes: look.notes }, sound: { ...sound }, attack, needs, kick, bpm, sure, follows, others, strength, parts, level, gap, building } }
    },
    /** The music is twice or half as fast as it thinks, or somebody typed how fast it is. From now on it looks there first. */
    expect(v: number) { if (!(v > 0)) return; middle = v; width = .25; if (follows) follows = v; rivalFor = 0 },
    /** What to tell somebody who only starts to follow now. */
    get level() { return level },
  }
}
export type Ear = ReturnType<typeof createEar>
