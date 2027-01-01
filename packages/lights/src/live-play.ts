// Play live: somebody picks how strong the light is, and the looks move with the beat of the music. The page and the Unreal app share all of this, they only have the buttons.
// What keeps it calm: a look only says how much of three colours each pixel gets. The mood says which colours those are, and they hold for a whole chapter. So the beat moves brightness and never the colour, and the laser wears the same colours.
// What the lights follow is the show signal: beat, level, part of the song and accents. Buttons give it, and whatever hears or knows the music may give it too, all of it or a part.
import type { Accent, Colours, Feel, LiveLook, LiveMood, LivePlan, Program, Sound, Theme } from '@stage/core'
import { PI, exp, fract, max, min, smooth } from './colour.ts'
import type { Pixel } from './pixels.ts'
import { byName, painter, plainLook } from './run.ts'
import { createTempo, TEMPO } from './tempo.ts'
import { asLight, tentVideo } from './tent.ts'
import type { TentVideo } from './tent.ts'

/** What a button does, and the number that goes with it. The order counts: the Unreal app sends the place in this list, see Press in DemoScript.h. */
export const PRESSES = [
  'level', // from 0
  'look', // of this level, from 0
  'moment', 'accent', // from 0
  'build', // 1 begins, 0 calls it off
  'drop', 'safe', // 1 on, 0 off
  'tap', 'bpm', 'times', // beats a minute; 2 or .5
  'auto', // 1: changes the look by itself
  'follow', // 1: the music picks level, build and drop. 0: they stay until somebody picks others
  'mood', // from 0
  'blackout', // 1 while it is held: everything is dark, and the show goes on unseen. 0: the light is back
] as const
export type Press = typeof PRESSES[number]

/** What is known about the music. A source leaves out what it doesn't know, and several may take turns: the last one to say something counts. */
export interface Signal { bpm?: number; /** Beats since a bar began. */ beat?: number; /** For who knows the beat, but not the bar: beats since any of them. */ phase?: number; /** What sounds right now. Say it again and again. */ sound?: Sound; level?: number; moment?: number; accent?: number; build?: boolean; drop?: boolean; /** Which look of the level, counted on and on, for who knows that the level was there before. Without it the next one comes that was not there yet. */ look?: number; /** What was there before a short break goes on, with the look that it had. */ again?: boolean; /** Another part of the song begins on the same level, and brings another look. */ part?: boolean; /** Whether new colours come with it, for who knows the whole song. Otherwise they come in a quiet part after a while. */ fresh?: boolean; /** The first two colours of the mood have changed places. Without it they do so with every chapter that the music brings, so that it can be seen from far away, and are at home again after a rest and at a drop. */ turned?: boolean }

/** Beats: how long things take, after how many the look changes by itself, and after how many the next rest or break brings another mood. chapter and pause: a new level or a break that the music brings. */
export const BEATS = { build: 16, level: 4, look: 8, drop: .25, safe: 1, backOff: 2, auto: 256, mood: 512, chapter: 8, pause: 16 }

/** Seconds that a look or colours take to come when a hand picks them. Whoever presses wants to see that it worked, while the music and the automatic change keep their slow fades. */
export const HAND = 1

/** Seconds after which the last sound that somebody heard no longer moves the lights, how long they take to go back to the beat alone, for how long a kick counts, and how slowly the rest of the sound does. */
const HEARS = { lasts: .4, fades: .6, kick: 1, swell: 1.5 }

/** Beats in which the rest of the stage steps back for an accent, and in which it comes back at its end. */
const BACK = { down: .2, up: 1 }

/** Beats a minute from which every beat would be too many flashes a second: what pulses then takes twice as long. */
const HASTY = 150

/** What the laser does now. moved: how far its pattern has gone on, in place of seconds times speed. turn: degrees in a second of the stage's clock, which has two beats. colour: red, green and blue from 0 to 1. */
export interface LaserNow { pattern: string; beams: number; spread: number; tilt: number; turn: number; moved: number; /** What moved goes on by in a second. */ rate: number; bright: number; colour: number[] }

/** What shows, for buttons and agents. look, moment and mood: places in the plan's lists, moment -1 for none. build: 0 to 1. beat: 0 to 4, where the bar is. */
export interface LiveNow { level: number; look: number; moment: number; mood: number; /** The name of what shows. */ program: string; /** Beats since this level or moment began. */ since: number; /** The three colours that show. */ colours: number[][]; build: number; building: boolean; safe: boolean; /** Somebody holds the blackout. */ dark: boolean; auto: boolean; bpm: number; known: boolean; taps: number; beat: number; /** The level and the drop of the music count. A level, a look or a moment that somebody picks by hand holds until follow() says so again. */ follows: boolean; /** The lights move with sound that somebody hears. */ hears: boolean; /** The first two colours of the mood have changed places. */ turned: boolean }

/** A look with its colours, or a program with its own. */
type Scene = { look: LiveLook; colours: Colours } | { look?: undefined; program: Program; colours: null }
const NONE = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]

export function createLivePlay(plan: LivePlan, programs: Program[]) {
  const tempo = createTempo(), top = plan.levels.length - 1
  let level = 0, look = 0, moment = -1, mood = 0, turned = false, safe = false, dark = false, auto = false, building = false, built = 0, since = 0 /* beat of the last change of the look */, began = 0 /* of the level or moment */, moodAt = 0
  let from = { program: plan.safe, colours: null } as Scene, to = from, begun = -Infinity, long = 1, beat = 0, stepped = -Infinity
  let playing: { accent: Accent; at: number }[] = [], follows = true, held = false /* a hand has picked a level while the music led */, sound: Sound | null = null, heardAt = -Infinity, time = 0, listens = 0 /* 0 to 1 */, kick = 0, full = .5, moved = 0
  /** The last picture without accents. A change that comes in the middle of another one starts from it, so that nothing jumps. */
  let shown = new Float32Array(0), frozen: Float32Array | null = null, known: Pixel[] | null = null, tentWas: TentVideo | null = null, tentFrom: TentVideo | null = null

  /** The colours of each mood with the first two in each other's place: what was the main colour of the stage is that of the laser then. */
  const other = new Map<Colours, Colours>(), swap = (moods: LiveMood[]) => { for (const m of moods) for (const c of [m.play, m.peak]) if (!other.has(c)) other.set(c, [c[1], c[0], c[2]]) }; swap(plan.moods)
  /** What the stage wears, and the colours that looks bring along, painted for it. */
  let theme: Theme | null = null, moods = plan.moods; const painted = new Map<Colours, Colours>()
  const own = (c: Colours): Colours => { const { paint } = theme ?? {}; if (!paint) return c; let its = painted.get(c); if (!its) painted.set(c, its = c.map(v => { const o = v.slice(); paint(o); return o }) as Colours); return its }
  /** Which look comes next when the music brings a level or a moment again: the one that was not there for the longest time. */
  const turns = { level: plan.levels.map(() => 0), moment: plan.moments.map(() => 0) }
  const nextLook = (of: 'level' | 'moment', which: number, s: Signal) => s.look ?? (s.again ? max(0, turns[of][which] - 1) : turns[of][which]++)
  const looksOf = () => moment >= 0 ? [plan.moments[moment].look, ...plan.moments[moment].more ?? []] : plan.levels[level].looks
  function scene(): Scene {
    if (safe) return { program: plan.safe, colours: null }
    const its = looksOf()[look], m = moods[mood], colours = level === 0 ? m.rest : level === top ? m.peak : m.play; return { look: its, colours: its.colours ? own(its.colours) : (turned ? other.get(colours) ?? colours : colours) }
  }
  /** How far the change has come, 0 to 1. */
  const share = () => { const k = min(1, max(0, (beat - begun) / long)); return k * k * (3 - 2 * k) }
  const same = (a: Scene, b: Scene) => a.look === b.look && a.colours === b.colours && (a.colours !== null || b.colours !== null || a.program === b.program)
  /** What the laser fades from: the scene that it was in when the last change began, and how much of its light was left. */
  let beamFrom = from, beamLeft = 1
  /** The scene that the laser is in, how much of its light shows, and how far its colour has come from that of beamFrom. */
  function beam(): [Scene, number, number] { const m = share(); return beamFrom.look && beamFrom.look === to.look ? [to, beamLeft + (1 - beamLeft) * m, m] : m < .5 ? [beamFrom, beamLeft * (1 - 2 * m), 0] : [to, 2 * m - 1, 1] }
  function change(beats: number) {
    since = beat; const next = scene(); if (same(next, to)) return; [beamFrom, beamLeft] = beam()
    if (share() < 1) { frozen = shown.slice(); tentFrom = tentWas } else { frozen = tentFrom = null; from = to }
    to = next; begun = beat; long = beats
  }
  /** What the music gives to the looks now. Without sound the beat alone does. */
  const feel = (): Feel => ({ pulse: exp(-fract(tempo.bpm > HASTY ? beat / 2 : beat) * 3) * (1 - listens + listens * kick), swell: .5 + listens * (full - .5) })
  /** How far the stage has stepped back for an accent, 0 to 1. */
  const back = (a: { accent: Accent; at: number }) => a.accent.rest ? min(smooth(0, BACK.down, beat - a.at), 1 - smooth(a.accent.beats - BACK.up, a.accent.beats, beat - a.at)) : 0
  const inside = (n: number, list: { length: number }) => Number.isInteger(n) && n >= 0 && n < list.length

  /** A person picks something, and it holds. */
  function press(what: Press, value: number, at: number) { if (what === 'mood') moodAt = Infinity /* it stays */; if (what === 'level' || what === 'look' || what === 'moment') { if (follows) held = true; follows = false } act(what, value, at, HAND * tempo.bpm / 60) }
  /** Does what a button does. nth: which look a new level begins with, counted on and on. at: when it was pressed, in seconds of the clock of step(). It may lie a moment back. beats: how long a new level, look, moment or mood takes to come. */
  function act(what: Press, value: number, at: number, beats?: number, nth?: number) {
    beat = tempo.to(at)
    if (what === 'level') { if (!inside(value, plan.levels)) return; if (value !== level || moment >= 0) { look = (nth ?? 0) % plan.levels[value].looks.length; began = beat } safe = false; moment = -1; level = value; change(beats ?? BEATS.level) }
    else if (what === 'look') { if (!inside(value, plan.levels[level].looks)) return; safe = false; moment = -1; look = value; change(beats ?? BEATS.look) }
    else if (what === 'moment') { if (!inside(value, plan.moments)) return; safe = building = false; if (moment !== value) began = beat; moment = value; level = plan.moments[value].level; look = (nth ?? 0) % looksOf().length; change(beats ?? BEATS.look) }
    else if (what === 'mood') { if (!inside(value, plan.moods)) return; mood = value; change(beats ?? BEATS.look) }
    else if (what === 'accent') { if (inside(value, plan.accents) && !safe) playing.push({ accent: plan.accents[value], at: beat }) }
    else if (what === 'build') building = value > 0 && !safe
    else if (what === 'drop') { const many = plan.levels[top].looks.length; look = (nth ?? turns.level[top]++) % many; if (level !== top || moment >= 0 || safe) began = beat; level = top; moment = -1; safe = building = false; built = 0; change(BEATS.drop); if (plan.accents[0]) playing.push({ accent: plan.accents[0], at: beat }) }
    else if (what === 'safe') { if (value > 0 === safe) return; safe = value > 0; if (safe) { building = false; built = 0; playing = [] } change(BEATS.safe) }
    else if (what === 'blackout') dark = value > 0
    else if (what === 'auto') { auto = value > 0; since = beat; if (auto && moodAt === Infinity) moodAt = beat }
    else if (what === 'tap') tempo.tap(at)
    else if (what === 'bpm') tempo.set(value)
    else if (what === 'times') tempo.times(value)
    else if (what === 'follow') { follows = value > 0; held = false }
  }

  return {
    plan, press,
    /** The stage wears another theme. It fades in like another look, or shows at once while time stands still. */
    wear(next: Theme | undefined) { if ((next ?? null) === theme) return; theme = next ?? null; painted.clear(); moods = theme?.moods ?? plan.moods; swap(moods); if (to.colours === null && !safe) return /* the program from before still shows */; const was = since; change(BEATS.look); since = was },
    /** Begins with a program that shows already, so that the first change starts from there. */
    begin(name: string) { const program = programs[byName(programs, name)]; if (!program) return; from = to = beamFrom = { program, colours: null }; begun = -Infinity; frozen = tentFrom = null; safe = dark = building = false; built = 0; moment = -1; began = moodAt = beat; playing = []; follows = true; held = false },
    /** Takes over what a source knows about the music at second `at`. The safe light stays until a person turns it off: meanwhile only the tempo and the level are noted, for afterwards. */
    hear(s: Signal, at: number) {
      if (s.bpm !== undefined) tempo.hear(s.bpm, s.beat ?? s.phase, at, s.beat === undefined)
      if (s.sound) { const by = min(.1, max(0, at - heardAt)); sound = s.sound; heardAt = at; kick = max(sound.bass, kick * exp(-by / HEARS.kick)); full += ((sound.mid + sound.high) / 2 - full) * (1 - exp(-by / HEARS.swell)) }
      if (safe) { if (s.level !== undefined && inside(s.level, plan.levels)) { level = s.level; look = 0; moment = -1 } if (s.moment !== undefined && inside(s.moment, plan.moments)) { moment = s.moment; level = plan.moments[moment].level; look = 0 } return }
      if (s.accent !== undefined) act('accent', s.accent, at); if (!follows) return
      if (auto && moodAt !== Infinity && (s.fresh ?? ((s.level === 0 || s.moment !== undefined) && level > 0 && tempo.to(at) - moodAt >= BEATS.mood))) { mood = (mood + 1) % plan.moods.length; moodAt = tempo.to(at) } // the colours change while it is quiet
      if (s.level !== undefined && inside(s.level, plan.levels) && (s.level !== level || moment >= 0 || s.part || to.colours === null /* the program from before still shows */)) { if (!s.again) turned = s.turned ?? (s.level > 0 && (level > 0 || moment >= 0) && to.colours !== null && !turned); let nth = nextLook('level', s.level, s); if (s.level === level && moment < 0) { if (s.part && s.look === undefined && nth % plan.levels[level].looks.length === look) nth = nextLook('level', s.level, s) /* another part looks different */; look = nth % plan.levels[level].looks.length; began = tempo.to(at) } act('level', s.level, at, BEATS.chapter, nth) }
      if (s.moment !== undefined && inside(s.moment, plan.moments) && s.moment !== moment) act('moment', s.moment, at, BEATS.pause, nextLook('moment', s.moment, s))
      if (s.build !== undefined && s.build !== building) act('build', +s.build, at); if (s.drop) { turned = false; act('drop', 1, at, undefined, s.look) }
    },
    /** The music comes to its next part. What a hand has picked holds until then. */
    nextPart() { if (held) { held = false; follows = true } },
    /** The music picks level, build and drop again, or no longer. now: what a source hears now. */
    follow(on: boolean, at: number, now?: Signal) { follows = on; held = false; if (on && now) this.hear(now, at) },
    /** Goes on to this second. The clock may stand still. */
    step(now: number) {
      listens = max(0, min(1, listens + (now - heardAt < HEARS.lasts ? 1 : -1) * max(0, now - time) / HEARS.fades)); time = now
      const before = beat; beat = tempo.to(now); const by = max(0, beat - before); if (now === stepped && begun === beat) begun = -Infinity; stepped = now // while time stands still, a change shows at once
      moved = (moved + by * (beam()[0].look?.laser?.rate ?? 0)) % (200 * PI) // where every pattern is back at its beginning
      built = building ? min(1, built + by / BEATS.build) : max(0, built - by / BEATS.backOff); playing = playing.filter(a => beat - a.at < a.accent.beats)
      if (auto && !safe && !building && moment < 0 && beat - since >= BEATS.auto && plan.levels[level].looks.length > 1) { look = (look + 1) % plan.levels[level].looks.length; turns.level[level] = look + 1; change(BEATS.look) }
    },
    /** Fills buf and spill as run() does, and says what shows on the tent. master: how bright all of it is. */
    draw(px: Pixel[], master: number, buf: Uint8Array, spill: Float32Array): TentVideo {
      if (px !== known) { known = px; shown = new Float32Array(px.length * 3); if (frozen) { frozen = null; from = to } }
      spill.fill(0); const m = share(), secs = beat * .5, its = feel(), M = [0, 0, 0]
      const paint = (s: Scene): (p: Pixel, o: number[]) => void => {
        if (s.colours === null) { const one = painter(s.program, plainLook(secs, theme?.paint)); return (p, o) => { one(p, secs, o); for (let c = 0; c < 3; c++) o[c] = min(1, max(0, o[c])) } }
        const { look: { f }, colours: [a, b, d] } = s; return (p, o) => { M[0] = M[1] = M[2] = 0; f(p, beat, its, M); let most = 1; for (let c = 0; c < 3; c++) { o[c] = max(0, M[0] * a[c] + M[1] * b[c] + M[2] * d[c]); if (o[c] > most) most = o[c] } if (most > 1) for (let c = 0; c < 3; c++) o[c] /= most /* as bright as it gets, in the same colour */ }
      }
      const one = paint(from), two = paint(to), A = [0, 0, 0], B = [0, 0, 0], k = smooth(0, 1, built), mine = to.colours, down = playing.map(back)
      for (let i = 0; i < px.length; i++) {
        const p = px[i]; if (p.role === 'laser') continue
        if (m < 1 && !frozen) one(p, A); if (m > 0) two(p, B); const left = k > 0 && mine ? plan.build(p, k) : 1
        for (let c = 0; c < 3; c++) {
          const was = frozen ? frozen[i * 3 + c] : A[c], v = m >= 1 ? B[c] : m <= 0 ? was : was + (B[c] - was) * m
          shown[i * 3 + c] = v; B[c] = v * left // what gathers for the drop goes on top, so it can be let go at once
        }
        if (mine && playing.length) { let keeps = 1; playing.forEach((a, n) => { if (down[n] > 0) keeps = min(keeps, 1 - down[n] * (1 - a.accent.rest!(p))) }); if (playing.some(a => a.accent.rest?.(p) === 1)) keeps = 1 /* of two accents at once, neither darkens what the other shows */; for (let c = 0; c < 3; c++) B[c] *= keeps }
        if (mine) for (const a of playing) { M[0] = M[1] = M[2] = 0; a.accent.f(p, max(0, beat - a.at), M); for (let c = 0; c < 3; c++) B[c] += M[0] * mine[0][c] + M[1] * mine[1][c] + M[2] * mine[2][c] }
        for (let c = 0; c < 3; c++) { const v = min(1, max(0, B[c])) * master; buf[i * 4 + c] = v * 255 + .5 | 0; spill[p.z8 * 3 + c] += v * v * (p.weight || 0) }
      }
      const video = (s: Scene): TentVideo => s.colours === null ? tentVideo(s.program, s.program, 0, secs, theme?.paint) : { colours: ([] as number[]).concat(...[s.colours[0], s.colours[1], s.colours[0].map(v => v * .6)].map(c => c.map(asLight))), strength: s.look.tent * (.8 + .4 * its.swell), speed: .25 }
      const b = video(to), start = tentFrom ?? video(from); tentWas = { colours: b.colours.map((v, i) => start.colours[i] + (v - start.colours[i]) * m), strength: start.strength + (b.strength - start.strength) * m, speed: b.speed }
      if (dark) { for (let i = 0; i < px.length; i++) for (let c = 0; c < 3; c++) buf[i * 4 + c] = 0; spill.fill(0) } // only what leaves here: underneath, every change goes on. The flash limiter comes after this and counts how often the light returns
      return { ...tentWas, strength: dark ? 0 : tentWas.strength * (1 - .8 * k) }
    },
    /** What the laser does now, or null while it is dark. It fades out before another pattern fades in, and while the light gathers for a drop it closes to a line. flashes: how many in a second are allowed; if the beat is faster, it shines evenly. */
    laser(flashes: number): LaserNow | null {
      const [s, left, m] = beam(), L = s.look?.laser; if (safe || dark || s.colours === null || !L || left <= 0) return null
      const k = smooth(0, 1, built), often = tempo.bpm / 60 / (tempo.bpm > HASTY ? 2 : 1), pulse = often > flashes ? 0 : (L.pulse ?? 0) * (1 - k), was = beamFrom.colours && m < 1 ? beamFrom.colours[1] : s.colours[1]
      return { pattern: L.pattern, beams: L.beams, spread: max(3, L.spread * (1 - .95 * k)), tilt: L.tilt, turn: (L.turn ?? 0) * 2, moved, rate: L.rate * tempo.bpm / 60, bright: L.bright * left * (1 - pulse + pulse * feel().pulse), colour: s.colours[1].map((v, c) => was[c] + (v - was[c]) * m) }
    },
    /** The sets of colours, those of the theme if it has some. */
    get moods() { return moods },
    get now(): LiveNow { return { level, look, moment, mood, program: to.colours === null ? to.program.name : to.look.name, since: max(0, beat - began), colours: to.colours ?? NONE, build: built, building, safe, dark, auto, bpm: tempo.bpm, known: tempo.known, taps: tempo.taps, beat: fract(beat / TEMPO.bar) * TEMPO.bar, follows, hears: listens > 0, turned } },
  }
}
export type LivePlay = ReturnType<typeof createLivePlay>
