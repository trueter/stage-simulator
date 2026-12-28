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

/** Beats. least: how long a chapter lasts, unless the bass goes away or comes back. sure: how long something new must go on to count. sooner: the same after a rest or a break. weak: the same for music that only gets weaker. gone: so long without bass is a break. fill: a shorter break was only a turn in the music, and no drop ends it. stops: so long a silence is a rest. peak: how long the highest level lasts at most. */
export const CHAPTERS = { least: 32, sure: 8, sooner: 4, weak: 16, gone: 10, fill: 16, stops: 6, peak: 128 }
/** How another part of the song is heard while it stays as strong: dB by which the bands differ on average between the last beats (near) and a longer time before (far), and for how many beats they must. settles: beats after which a chapter counts as before. A new bass line or a voice does that. waits: seconds that this waits where the memory for parts will soon know better. */
export const PART = { near: 8, far: 32, differs: 1.5, sure: 6, deep: 45, settles: 16, waits: 7 }

export interface Turn { chapter: Chapter; why: string; /** It begins with a drop. */ drop: boolean; /** The chapter from before a short break goes on. */ again?: boolean; /** Another part of the song, also when the chapter is called the same. */ part?: boolean; /** This part has been there before. */ known?: boolean }
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

export function createChapters() {
  let now: Chapter = 'Rest', beat = 0, since = -Infinity, wants: Chapter = 'Rest', wantsAt = 0, before: Chapter = 'Groove', gone = -1, quiet = -1, last = -1, near: number[] = [], far: number[] = [], other = 0, loudest = -90, dropped = false /* in this song */, comes: Part | null = null, asked = -1
  const parts = createParts()
  const begin = (chapter: Chapter, why: string, drop = false): Turn => { far = near.slice(); other = 0; comes = null; asked = -1; if (chapter === 'Break') before = now; now = wants = chapter; since = wantsAt = beat; return { chapter, why, drop } }
  /** Whether the music has sounded different from before for some beats. by: beats since the last look at it. */
  function differs(h: Heard, by: number) {
    if (h.gap > 0 || h.silent) return false // a break is heard in another way
    loudest = Math.max(loudest - by * .05, ...h.db); const now = Array.from(h.db, v => Math.max(v, loudest - PART.deep)); if (!near.length) { near = now; far = now.slice() }
    const a = 1 - Math.exp(-by / PART.near), b = 1 - Math.exp(-by / PART.far); let sum = 0; for (let i = 0; i < now.length; i++) { near[i] += (now[i] - near[i]) * a; far[i] += (now[i] - far[i]) * b; sum += Math.abs(near[i] - far[i]) }
    if (beat - since < PART.settles) far = near.slice()
    other = sum / now.length > PART.differs ? other + by : 0; return other >= PART.sure
  }
  return {
    /** Goes on with what the ear has heard. dropped: it has just heard a drop. bpm: how fast the beats go. Gives back the new chapter, if one begins. */
    hear(h: Heard, drops: boolean, bpm: number): Turn | null {
      const by = last >= 0 ? Math.max(0, h.at - last) * bpm / 60 : 0; beat += by; last = h.at; const long = beat - since, missed = gone >= 0 ? beat - gone : 0
      if (h.silent) { if (quiet < 0) quiet = beat } else quiet = -1
      if (quiet >= 0) return now !== 'Rest' && beat - quiet >= CHAPTERS.stops ? (parts.forget(), dropped = false, begin('Rest', 'the music has stopped')) : null
      const part = parts.hear(h); if (part) comes = part
      const another = differs(h, by), back = gone >= 0 && h.gap === 0 && now === 'Break' && missed < CHAPTERS.fill; if (h.gap > 0) { if (gone < 0) gone = beat - h.gap * bpm / 60 } else gone = -1
      if (back) return { ...begin(before, `the bass is back after only ${Math.round(missed)} beats`), again: true }
      if (drops && (now === 'Break' || missed >= CHAPTERS.fill)) { dropped = true; return begin('Peak', `the bass is back after ${Math.round(missed)} beats`, true) }
      if (gone >= 0) return now !== 'Rest' && now !== 'Break' && beat - gone >= CHAPTERS.gone ? begin('Break', 'the bass has gone') : null
      const heard: Chapter = LEVELS[Math.min(h.level, 2)]
      if (comes && now !== 'Rest' && now !== 'Break' && long >= CHAPTERS.sure) {
        const { known, first, loudest: most } = comes, strongest = known && most && !dropped && h.level >= 2; comes = null // where a song has drops, they are its peaks
        if ((now !== 'Peak' || !dropped) && (known || long >= CHAPTERS.least)) return { ...begin(strongest ? 'Peak' : now === 'Peak' ? 'Lift' : heard === wants && heard !== 'Rest' && beat - wantsAt >= CHAPTERS.sooner ? heard : now, !known ? 'a new part of the song' : `the ${strongest ? 'strongest ' : ''}part from ${clock(first)} is back`), part: true, known }
      }
      const next: Chapter = now === 'Peak' ? long >= CHAPTERS.peak ? 'Lift' : h.level < 2 ? heard : now : (now === 'Rest' || now === 'Break') && heard === 'Lift' ? 'Groove' : heard // only a drop leads to the peak, or the strongest part of a song without any, and nothing jumps from rest to the full light
      if (next !== wants) { wants = next; wantsAt = beat } if (next === now) {
        if (!another || parts.same || long < CHAPTERS.least || now === 'Rest' || now === 'Break') { asked = -1; return null }
        if (asked < 0) asked = h.at
        return (parts.settled || parts.maybe) && h.at - asked < PART.waits ? null : { ...begin(now === 'Peak' && !dropped ? 'Lift' : now, 'another part of the song'), part: true }
      }
      const waited = beat - wantsAt; if (now === 'Rest' || now === 'Break') return next !== 'Rest' && waited >= CHAPTERS.sooner ? begin(next, now === 'Rest' ? 'the music plays' : 'the bass is back') : null
      if (now === 'Peak' && long >= CHAPTERS.peak) return begin('Lift', `the peak has lasted ${CHAPTERS.peak / 4} bars`)
      if (long < CHAPTERS.least || waited < (next === 'Rest' ? CHAPTERS.weak : CHAPTERS.sure)) return null
      const more = LEVELS.indexOf(next) > LEVELS.indexOf(now); return begin(next, `the music is ${more ? 'stronger' : 'weaker'} now, ${Math.round(h.strength * 100)} %`)
    },
    get now() { return now },
    /** Which part of the song plays, as far as it knows. See parts.ts. */
    get part() { return parts.now },
    /** For how many bars it has lasted. */
    get bars() { return Math.floor((beat - Math.max(0, since)) / 4) },
  }
}
export type Chapters = ReturnType<typeof createChapters>
