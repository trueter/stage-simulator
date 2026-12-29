// The chapters of a song: rest, groove, lift, break and peak. The ear says from moment to moment what it hears; this waits until that is certain and tells the lights when a new chapter begins.
// So the picture and its colours hold for a long time, as in a show that somebody has planned, and only change where the music does. The numbers are our choice and were tried with made-up songs.
import type { Heard } from './ear.ts'
import type { Signal } from './live-play.ts'
import { createParts } from './parts.ts'
import type { Part } from './parts.ts'

/** As the levels of a LivePlan, and a break, which is its first moment. */
export type Chapter = 'Rest' | 'Groove' | 'Lift' | 'Peak' | 'Break'
const LEVELS: Chapter[] = ['Rest', 'Groove', 'Lift', 'Peak']
/** What tells the lights to be in a chapter. */
export const signalOf = (c: Chapter): Signal => c === 'Break' ? { moment: 0 } : { level: LEVELS.indexOf(c) }

/** Beats, counted within the limits of COUNTED. least: how long a chapter lasts before the music alone, by getting stronger or weaker, begins another. sure: how long something new must go on to count. sooner: the same after a rest or a break. weak: the same for music that only gets weaker. gone: so long without bass is a break. fill: a shorter break was only a turn in the music, and no drop ends it. turn: so long without bass sounds like another part, but is none. stops: so long a silence is a rest. peak: how long the highest level lasts at most. apart: no chapter begins so soon after another one only because the song has got to its next part. */
export const CHAPTERS = { least: 32, sure: 8, sooner: 4, weak: 16, gone: 10, fill: 16, turn: 4, stops: 6, peak: 128, apart: 12 }
/** dB by which a part must be louder than the one before it, over all bands, to be stronger, and quieter to be weaker. Songs are mostly loud all the time, so the difference counts and not the loudness. */
export const FULLER = 1

/** Beats a minute. The ear often takes a slow song for one twice as fast, and then everything here that waits for some beats would come twice as early. So chapters count with a tempo inside these limits. They are a little more than an octave apart, so that a tempo near one of them does not jump to and fro. */
const COUNTED = { from: 68, to: 142 }

export interface Turn { chapter: Chapter; why: string; /** It begins with a drop. */ drop: boolean; /** The chapter from before a short break goes on. */ again?: boolean; /** Another part of the song, also when the chapter is called the same. */ part?: boolean; /** This part has been there before. */ known?: boolean }
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

export function createChapters() {
  let now: Chapter = 'Rest', beat = 0, since = -Infinity, wants: Chapter = 'Rest', wantsAt = 0, before: Chapter = 'Groove', gone = -1, quiet = -1, last = -1, dropped = false /* in this song */, comes: Part | null = null, came = 0, filled = -Infinity /* second at which the bass came back the last time */, took = 0 /* the level of the ear when this chapter began */, heard = 0, times = 1 /* so many of the ear's beats are one here */
  /** The chapter of each part that was there, so that a refrain is the same again. */
  let was = new Map<number, Chapter>()
  const parts = createParts(), begin = (chapter: Chapter, why: string, drop = false): Turn => { comes = null; took = heard; if (chapter === 'Break') before = now; else if (chapter !== 'Rest' && !drop) was.set(parts.now, chapter); now = wants = chapter; since = wantsAt = beat; return { chapter, why, drop } }
  return {
    /** Goes on with what the ear has heard. dropped: it has just heard a drop. bpm: how fast the beats go. Gives back the new chapter, if one begins. */
    hear(h: Heard, drops: boolean, bpm: number): Turn | null {
      if (bpm > 0) { while (bpm / times > COUNTED.to) times *= 2; while (bpm / times < COUNTED.from) times /= 2; bpm /= times }
      const by = last >= 0 ? Math.max(0, h.at - last) * bpm / 60 : 0; beat += by; last = h.at; const long = beat - since; heard = Math.min(h.level, 2); const missed = gone >= 0 ? beat - gone : 0
      if (h.silent) { if (quiet < 0) quiet = beat } else quiet = -1
      if (quiet >= 0) return now !== 'Rest' && beat - quiet >= CHAPTERS.stops ? (parts.forget(), was = new Map(), dropped = false, begin('Rest', 'the music has stopped')) : null
      const part = parts.hear(h, bpm); if (part && part.at > filled + 2) { comes = part; came = beat } else if (comes && beat - came > CHAPTERS.sure) comes = null
      const back = gone >= 0 && h.gap === 0 && now === 'Break' && missed < CHAPTERS.fill; if (h.gap > 0) { if (gone < 0) gone = beat - h.gap * bpm / 60 } else { if (missed > CHAPTERS.turn) { comes = null; filled = h.at /* what goes on now is no new part */ } gone = -1 }
      if (back) return { ...begin(before, `the bass is back after only ${Math.round(missed * times)} beats`), again: true }
      if (drops && (now === 'Break' || missed >= CHAPTERS.fill)) { dropped = true; return begin('Peak', `the bass is back after ${Math.round(missed * times)} beats`, true) }
      if (gone >= 0) return now !== 'Rest' && now !== 'Break' && beat - gone >= CHAPTERS.gone ? begin('Break', 'the bass has gone') : null
      if (comes && now !== 'Rest' && now !== 'Break') {
        const { id, known, first, loudest, fuller } = comes, strongest = known && loudest && !dropped && heard >= 2, had = was.get(id); comes = null // where a song has drops, they are its peaks
        if (long >= CHAPTERS.apart && (now !== 'Peak' || !dropped || long >= CHAPTERS.least)) {
          const here = LEVELS.indexOf(now), chapter = strongest ? 'Peak' : known && had ? had : LEVELS[Math.max(1, Math.min(2, here + (fuller > FULLER ? 1 : fuller < -FULLER ? -1 : 0)))]
          return { ...begin(chapter, known ? `the ${strongest ? 'strongest ' : ''}part from ${clock(first)} is back` : `a ${fuller > FULLER ? 'fuller' : fuller < -FULLER ? 'calmer' : 'new'} part of the song`), part: true, known }
        }
      }
      const next: Chapter = now === 'Peak' ? long >= CHAPTERS.peak ? 'Lift' : heard < 2 ? LEVELS[heard] : now : now === 'Rest' || now === 'Break' ? LEVELS[Math.min(heard, 1)] : heard === took ? now : LEVELS[heard > took ? Math.max(heard, LEVELS.indexOf(now)) : Math.min(heard, LEVELS.indexOf(now))] // only a drop leads to the peak, or the strongest part of a song without any, and nothing jumps from rest to the full light
      if (next !== wants) { wants = next; wantsAt = beat } if (next === now) return null
      const waited = beat - wantsAt; if (now === 'Rest' || now === 'Break') return next !== 'Rest' && waited >= CHAPTERS.sooner ? begin(next, now === 'Rest' ? 'the music plays' : 'the bass is back') : null
      if (now === 'Peak' && long >= CHAPTERS.peak) return begin('Lift', `the peak has lasted ${CHAPTERS.peak * times / 4} bars`)
      if (long < CHAPTERS.least || waited < (next === 'Rest' ? CHAPTERS.weak : CHAPTERS.sure)) return null
      const more = LEVELS.indexOf(next) > LEVELS.indexOf(now); return begin(next, `the music is ${more ? 'stronger' : 'weaker'} now, ${Math.round(h.strength * 100)} %`)
    },
    get now() { return now },
    /** Which part of the song plays, as far as it knows. See parts.ts. */
    get part() { return parts.now },
    /** Another part seems to begin, and it compares it with the ones before. */
    get compares() { return parts.compares },
    /** For how many bars it has lasted. */
    get bars() { return Math.floor((beat - Math.max(0, since)) * times / 4) },
  }
}
export type Chapters = ReturnType<typeof createChapters>
