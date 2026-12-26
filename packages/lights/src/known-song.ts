// A song that somebody has taken apart beforehand, such as rekordbox: where its beats are, and which parts it has. From that comes the plan of the show: which chapter begins when, where the light gathers for a drop, and when new colours come.
// So nothing needs to be guessed while the song plays, and the light can prepare what comes next. The numbers are our choice, made with one real song.
import type { Chapter } from './chapters.ts'

/** A part of a song. at, until, fill: seconds. fill: where it begins to lead into the next one. loud: 0 to 1, against the loudest part. */
export interface SongPart { at: number; until: number; name: string; fill?: number; loud?: number }
/** What tools/rekordbox knows about a song. bar: for each beat its place in the bar, 1 to 4. mood: a low one is a calm song. */
export interface SongParts { name: string; mood?: 'high' | 'mid' | 'low'; beats: number[]; bar: number[]; bpm: number; parts: SongPart[] }

/** A chapter of the show, in seconds of the song. drop: it begins with one. build: from there on the light gathers for the next one. look: how often this chapter was there before. fresh: new colours come with it. of: what the song calls it. */
export interface PlannedChapter { at: number; until: number; chapter: Chapter; drop: boolean; build?: number; look: number; fresh: boolean; of: string }

/** quiet: up to this loudness a part is a rest or a break. rises: up to this one an "up" between a break and a drop is still the break, and the light gathers in it. strong: from here on it is a lift. Beats: short: less is no chapter of its own. gathers: how long the light gathers before a drop at most, and hints: without a rise. colours: how long the colours hold at least. */
export const PLAN = { quiet: .4, rises: .6, strong: .8, short: 16, gathers: 16, hints: 8, colours: 192 }
/** How loud a part is if nobody has measured it. */
const USUAL: Record<string, number> = { intro: .3, up: .7, down: .3, verse: .6, bridge: .3, chorus: 1, outro: .5 }

/** The plan for a song, or nothing if its parts are not known. */
export function planSong({ parts, bpm, mood }: SongParts): PlannedChapter[] {
  const beats = (seconds: number) => seconds * bpm / 60, loudOf = (p: SongPart) => p.loud ?? USUAL[p.name] ?? .5, joined: (SongPart & { loud: number })[] = []
  for (const p of parts) { // one part often comes as several of the same name
    const last = joined.length ? joined[joined.length - 1] : null, loud = loudOf(p)
    if (last && last.name === p.name && last.loud < PLAN.quiet === loud < PLAN.quiet) { const a = last.until - last.at, b = p.until - p.at; last.loud = (last.loud * a + loud * b) / (a + b || 1); last.until = p.until; last.fill = p.fill } else joined.push({ ...p, loud })
  }
  const plan: PlannedChapter[] = [], rises: number[] = [] /* for each chapter where a quiet rise begins, or -1 */, fills: (number | undefined)[] = []
  joined.forEach((p, i) => {
    const before = plan.length ? plan[plan.length - 1] : null, was = before?.chapter, climbs = p.name === 'up' && was === 'Break' && p.loud < PLAN.rises && i + 1 < joined.length && joined[i + 1].name === 'chorus'
    const chapter: Chapter = p.name === 'chorus' ? mood === 'low' ? 'Lift' : 'Peak' : climbs ? 'Break' : p.loud < PLAN.quiet ? !was || was === 'Rest' || p.name === 'outro' ? 'Rest' : 'Break' : p.loud >= PLAN.strong || (was === 'Peak' && p.name === 'up') ? 'Lift' : 'Groove' // after the peak the light comes down in steps
    const rise = climbs || (p.name === 'up' && p.loud < PLAN.quiet) ? p.at : -1
    if (before && (was === chapter || (beats(p.until - p.at) < PLAN.short && chapter !== 'Peak'))) { before.until = p.until; fills[fills.length - 1] = p.fill; if (rises[rises.length - 1] < 0) rises[rises.length - 1] = rise; return }
    plan.push({ at: p.at, until: p.until, chapter, drop: chapter === 'Peak' && !!before, look: plan.filter(c => c.chapter === chapter).length, fresh: false, of: p.name }); rises.push(rise); fills.push(p.fill)
  })
  let since = plan.length ? plan[0].at : 0
  plan.forEach((c, i) => {
    if (c.chapter === 'Break' && beats(c.at - since) >= PLAN.colours) { c.fresh = true; since = c.at }
    if (i + 1 < plan.length && plan[i + 1].drop) { const calm = c.chapter === 'Break' || c.chapter === 'Rest', from = calm ? Math.max(rises[i] < 0 ? c.until - PLAN.hints * 60 / bpm : rises[i], c.until - PLAN.gathers * 60 / bpm) : fills[i]; if (from !== undefined) c.build = Math.max(c.at, from) }
  })
  return plan
}

/** Which beat it is at a second of the song: its number from 0, and how many beats of the bar have passed. */
export function beatAt({ beats, bar, bpm }: SongParts, second: number) {
  let low = 0, high = beats.length - 1; while (low < high) { const mid = (low + high + 1) >> 1; if (beats[mid] <= second) low = mid; else high = mid - 1 }
  const step = low + 1 < beats.length && second >= beats[0] ? beats[low + 1] - beats[low] : 60 / bpm, passed = (second - beats[low]) / step
  // rekordbox writes thousandths of a second, so the speed comes from many beats
  const a = Math.max(0, low - 8), b = Math.min(beats.length - 1, low + 8), here = b > a ? (b - a) * 60 / (beats[b] - beats[a]) : bpm
  return { number: low + passed, beat: (bar[low] - 1 + passed + 400) % 4, bpm: Math.abs(here - bpm) < bpm * .003 ? bpm : here }
}
