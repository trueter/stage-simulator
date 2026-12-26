// The chapters of a song: rest, groove, lift, break and peak. The ear says from moment to moment what it hears; this waits until that is certain and tells the lights when a new chapter begins.
// So the picture and its colours hold for a long time, as in a show that somebody has planned, and only change where the music does. The numbers are our choice and were tried with made-up songs.
import type { Heard } from './ear.ts'
import type { Signal } from './live-play.ts'

/** As the levels of a LivePlan, and a break, which is its first moment. */
export type Chapter = 'Rest' | 'Groove' | 'Lift' | 'Peak' | 'Break'
const LEVELS: Chapter[] = ['Rest', 'Groove', 'Lift', 'Peak']
/** What tells the lights to be in a chapter. */
export const signalOf = (c: Chapter): Signal => c === 'Break' ? { moment: 0 } : { level: LEVELS.indexOf(c) }

/** Beats. least: how long a chapter lasts, unless the bass goes away or comes back. sure: how long something new must go on to count. sooner: the same after a rest or a break. weak: the same for music that only gets weaker. gone: so long without bass is a break. fill: a shorter break was only a turn in the music. peak: how long the highest level lasts at most. */
export const CHAPTERS = { least: 32, sure: 8, sooner: 4, weak: 16, gone: 6, fill: 12, peak: 128 }

export interface Turn { chapter: Chapter; why: string; /** It begins with a drop. */ drop: boolean }

export function createChapters() {
  let now: Chapter = 'Rest', beat = 0, since = -Infinity, wants: Chapter = 'Rest', wantsAt = 0, before: Chapter = 'Groove', gone = -1, quiet = -1, last = -1
  const begin = (chapter: Chapter, why: string, drop = false): Turn => { if (chapter === 'Break') before = now; now = wants = chapter; since = wantsAt = beat; return { chapter, why, drop } }
  return {
    /** Goes on with what the ear has heard. dropped: it has just heard a drop. bpm: how fast the beats go. Gives back the new chapter, if one begins. */
    hear(h: Heard, dropped: boolean, bpm: number): Turn | null {
      if (last >= 0) beat += Math.max(0, h.at - last) * bpm / 60; last = h.at; const long = beat - since, missed = gone >= 0 ? beat - gone : 0
      if (h.silent) { if (quiet < 0) quiet = beat } else quiet = -1
      if (quiet >= 0) return now !== 'Rest' && beat - quiet >= CHAPTERS.gone ? begin('Rest', 'the music has stopped') : null
      const back = gone >= 0 && h.gap === 0 && now === 'Break' && missed < CHAPTERS.fill; if (h.gap > 0) { if (gone < 0) gone = beat - h.gap * bpm / 60 } else gone = -1
      if (back) return begin(before, `the bass is back after only ${Math.round(missed)} beats`)
      if (dropped) return begin('Peak', `the bass is back after ${Math.round(missed)} beats`, true)
      if (gone >= 0) return now !== 'Rest' && now !== 'Break' && beat - gone >= CHAPTERS.gone ? begin('Break', 'the bass has gone') : null
      const heard: Chapter = LEVELS[Math.min(h.level, 2)], next: Chapter = now === 'Peak' ? long >= CHAPTERS.peak ? 'Lift' : h.level < 2 ? heard : now : (now === 'Rest' || now === 'Break') && heard === 'Lift' ? 'Groove' : heard // only a drop leads to the peak, and nothing jumps from rest to the full light
      if (next !== wants) { wants = next; wantsAt = beat } if (next === now) return null
      const waited = beat - wantsAt; if (now === 'Rest' || now === 'Break') return next !== 'Rest' && waited >= CHAPTERS.sooner ? begin(next, now === 'Rest' ? 'the music plays' : 'the bass is back') : null
      if (now === 'Peak' && long >= CHAPTERS.peak) return begin('Lift', `the peak has lasted ${CHAPTERS.peak / 4} bars`)
      if (long < CHAPTERS.least || waited < (next === 'Rest' ? CHAPTERS.weak : CHAPTERS.sure)) return null
      const more = LEVELS.indexOf(next) > LEVELS.indexOf(now); return begin(next, `the music is ${more ? 'stronger' : 'weaker'} now, ${Math.round(h.strength * 100)} %`)
    },
    get now() { return now },
    /** For how many bars it has lasted. */
    get bars() { return since === -Infinity ? 0 : Math.floor((beat - since) / 4) },
  }
}
export type Chapters = ReturnType<typeof createChapters>
