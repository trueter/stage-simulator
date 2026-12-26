// Play live: somebody picks how strong the light is, and the programs move with the beat of the music. The page and the Unreal app share all of this, they only have the buttons.
// What the lights follow is the show signal: beat, level, part of the song and accents. Buttons give it, and whatever hears or knows the music may give it too, all of it or a part.
import type { Accent, LivePlan, Program, Sound } from '@stage/core'
import { exp, fract, max, min, smooth } from './colour.ts'
import type { Pixel } from './pixels.ts'
import { byName, painter, plainLook } from './run.ts'
import { createTempo, TEMPO } from './tempo.ts'
import { tentVideo } from './tent.ts'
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
] as const
export type Press = typeof PRESSES[number]

/** What is known about the music. A source leaves out what it doesn't know, and several may take turns: the last one to say something counts. */
export interface Signal { bpm?: number; /** Beats since a bar began. */ beat?: number; /** For who knows the beat, but not the bar: beats since any of them. */ phase?: number; /** What sounds right now. Say it again and again. */ sound?: Sound; level?: number; moment?: number; accent?: number; build?: boolean; drop?: boolean }

/** Beats: how long things take, and after how many the look changes by itself. */
export const BEATS = { build: 16, level: 4, look: 8, drop: .25, safe: 1, backOff: 2, auto: 64 }

/** Seconds after which the last sound that somebody heard no longer moves the lights, and how long they take to go back to the beat alone. */
const HEARS = { lasts: .4, fades: .6 }

/** Beats a minute from which every beat would be too many flashes a second: what pulses then takes twice as long. */
const HASTY = 150

/** What shows, for buttons and agents. look and moment: places in the plan's lists, moment -1 for none. build: 0 to 1. beat: 0 to 4, where the bar is. */
export interface LiveNow { level: number; look: number; moment: number; program: string; build: number; building: boolean; safe: boolean; auto: boolean; bpm: number; known: boolean; taps: number; beat: number; /** The level and the drop of the music count. A level, a look or a moment that somebody picks by hand holds until follow() says so again. */ follows: boolean; /** The lights move with sound that somebody hears. */ hears: boolean }

/** pace: seconds of the program a beat. */
interface Scene { program: Program; level: number; pace: number }

export function createLivePlay(plan: LivePlan, programs: Program[]) {
  const tempo = createTempo(), find = (name: string) => { const p = programs[byName(programs, name)]; if (!p) throw new Error(`Play live wants the program "${name}", which this stage doesn't have.`); return p }
  const looks = plan.levels.map(l => l.looks.map(find)), moments = plan.moments.map(m => ({ program: find(m.look), level: m.level }))
  let level = 0, look = 0, moment = -1, safe = false, auto = false, building = false, built = 0, since = 0 /* beat of the last change of the look */
  let from: Scene = { program: plan.safe, level: -1, pace: .5 }, to = from, begun = -Infinity, long = 1, beat = 0, stepped = -Infinity
  let playing: { accent: Accent; at: number }[] = [], follows = true, sound: Sound | null = null, heardAt = -Infinity, time = 0, listens = 0 /* 0 to 1 */
  /** The last picture without accents. A change that comes in the middle of another one starts from it, so that nothing jumps. */
  let shown = new Float32Array(0), frozen: Float32Array | null = null, known: Pixel[] | null = null, tentWas: TentVideo | null = null, tentFrom: TentVideo | null = null

  function scene(): Scene {
    const { program, level: at } = safe ? { program: plan.safe, level: -1 } : moment >= 0 ? moments[moment] : { program: looks[level][look], level }
    return { program, level: at, pace: (program.beat ?? .5) * (program.pulses && tempo.bpm > HASTY ? .5 : 1) } // it stays like this until another one comes, or it would jump
  }
  /** How far the change has come, 0 to 1. */
  const share = () => { const k = min(1, max(0, (beat - begun) / long)); return k * k * (3 - 2 * k) }
  function change(beats: number) {
    since = beat; const next = scene(); if (next.program === to.program && next.level === to.level) return
    if (share() < 1) { frozen = shown.slice(); tentFrom = tentWas } else { frozen = tentFrom = null; from = to }
    to = next; begun = beat; long = beats
  }
  const inside = (n: number, list: { length: number }) => Number.isInteger(n) && n >= 0 && n < list.length

  /** A person picks something, and it holds. */
  function press(what: Press, value: number, at: number) { if (what === 'level' || what === 'look' || what === 'moment') follows = false; act(what, value, at) }
  /** Does what a button does. at: when it was pressed, in seconds of the clock of step(). It may lie a moment back. */
  function act(what: Press, value: number, at: number) {
    beat = tempo.to(at)
    if (what === 'level') { if (!inside(value, plan.levels)) return; safe = false; moment = -1; if (value !== level) look = 0; level = value; change(BEATS.level) }
    else if (what === 'look') { if (!inside(value, looks[level])) return; safe = false; moment = -1; look = value; change(BEATS.look) }
    else if (what === 'moment') { if (!inside(value, moments)) return; safe = building = false; moment = value; level = moments[value].level; look = 0; change(BEATS.look) }
    else if (what === 'accent') { if (inside(value, plan.accents) && !safe) playing.push({ accent: plan.accents[value], at: beat }) }
    else if (what === 'build') building = value > 0 && !safe
    else if (what === 'drop') { const top = plan.levels.length - 1; if (level === top && moment < 0 && !safe) look = (look + 1) % looks[top].length; else look = 0; level = top; moment = -1; safe = building = false; built = 0; change(BEATS.drop); if (plan.accents[0]) playing.push({ accent: plan.accents[0], at: beat }) }
    else if (what === 'safe') { if (value > 0 === safe) return; safe = value > 0; if (safe) { building = false; built = 0; playing = [] } change(BEATS.safe) }
    else if (what === 'auto') { auto = value > 0; since = beat }
    else if (what === 'tap') tempo.tap(at)
    else if (what === 'bpm') tempo.set(value)
    else if (what === 'times') tempo.times(value)
    else if (what === 'follow') follows = value > 0
  }

  return {
    plan, press,
    /** Begins with a program that shows already, so that the first change starts from there. */
    begin(name: string) { const program = programs[byName(programs, name)]; if (!program) return; from = to = { program, level: -1, pace: .5 }; begun = -Infinity; frozen = tentFrom = null; safe = building = false; built = 0; moment = -1; playing = []; follows = true },
    /** Takes over what a source knows about the music at second `at`. The safe light stays until a person turns it off: meanwhile only the tempo and the level are noted, for afterwards. */
    hear(s: Signal, at: number) {
      if (s.bpm !== undefined) tempo.hear(s.bpm, s.beat ?? s.phase, at, s.beat === undefined)
      if (s.sound) { sound = s.sound; heardAt = at }
      if (safe) { if (s.level !== undefined && s.level !== level && inside(s.level, plan.levels)) { level = s.level; look = 0; moment = -1 } return }
      if (s.accent !== undefined) act('accent', s.accent, at); if (!follows) return
      if (s.level !== undefined && (s.level !== level || moment >= 0)) act('level', s.level, at); if (s.moment !== undefined) act('moment', s.moment, at)
      if (s.build !== undefined && s.build !== building) act('build', +s.build, at); if (s.drop) act('drop', 1, at)
    },
    /** The music picks level, build and drop again, or no longer. level: the one that a source hears now. */
    follow(on: boolean, at: number, now?: number) { follows = on; if (on && now !== undefined && !safe) { act('level', Math.min(now, plan.levels.length - 1), at) } },
    /** Goes on to this second. The clock may stand still. */
    step(now: number) {
      listens = max(0, min(1, listens + (now - heardAt < HEARS.lasts ? 1 : -1) * max(0, now - time) / HEARS.fades)); time = now
      const before = beat; beat = tempo.to(now); const by = max(0, beat - before); if (now === stepped && begun === beat) begun = -Infinity; stepped = now // while time stands still, a change shows at once
      built = building ? min(1, built + by / BEATS.build) : max(0, built - by / BEATS.backOff); playing = playing.filter(a => beat - a.at < a.accent.beats)
      if (auto && !safe && !building && moment < 0 && beat - since >= BEATS.auto && looks[level].length > 1) { look = (look + 1) % looks[level].length; change(BEATS.look) }
    },
    /** Fills buf and spill as run() does, and says what shows on the tent. master: how bright all of it is. */
    draw(px: Pixel[], master: number, buf: Uint8Array, spill: Float32Array): TentVideo {
      if (px !== known) { known = px; shown = new Float32Array(px.length * 3); if (frozen) { frozen = null; from = to } }
      spill.fill(0); const m = share(), secs = beat * .5, about = { ...plainLook(secs), t: secs * 1.19, signT: secs * 1.25 } // so the patterns take whole bars, or close to it
      const one = painter(from.program, about), two = painter(to.program, about), tA = beat * from.pace, tB = beat * to.pace, hit = exp(-fract(tempo.bpm > HASTY ? beat / 2 : beat) * 3)
      const ear = plan.sound && sound && !safe ? listens : 0 // what is heard takes the place of the jump on the beat
      const strength = (s: Scene, role: string) => { if (s.level < 0) return 1; const l = plan.levels[s.level], jump = s.program.pulses ? 0 : (l.pulse?.[role] ?? 0) * (1 - ear); return l.strength * (l.light[role] ?? 1) * (1 - jump + jump * hit) }
      const roles = new Map<string, [number, number]>(), A = [0, 0, 0], B = [0, 0, 0], k = smooth(0, 1, built), moves = ear * (1 - k), H = [0, 0, 0]
      for (let i = 0; i < px.length; i++) {
        const p = px[i]; if (p.role === 'laser') continue; let g = roles.get(p.role); if (!g) roles.set(p.role, g = [strength(from, p.role), strength(to, p.role)])
        if (m < 1 && !frozen) one(p, tA, A); if (m > 0) two(p, tB, B); const left = k > 0 && to.level >= 0 ? plan.build(p, k) : 1
        for (let c = 0; c < 3; c++) {
          const was = frozen ? frozen[i * 3 + c] : min(1, max(0, A[c])) * g[0], v = m >= 1 ? min(1, max(0, B[c])) * g[1] : m <= 0 ? was : was + (min(1, max(0, B[c])) * g[1] - was) * m
          shown[i * 3 + c] = v; B[c] = v * left // what gathers for the drop goes on top, so it can be let go at once
        }
        if (moves > 0) { for (let c = 0; c < 3; c++) H[c] = B[c]; plan.sound!(p, sound!, time, H); for (let c = 0; c < 3; c++) B[c] += (H[c] - B[c]) * moves }
        for (const a of playing) a.accent.f(p, max(0, beat - a.at), B)
        for (let c = 0; c < 3; c++) { const v = min(1, max(0, B[c])) * master; buf[i * 4 + c] = v * 255 + .5 | 0; spill[p.z8 * 3 + c] += v * v * (p.weight || 0) }
      }
      const amount = (s: Scene) => s.level < 0 ? 1 : plan.levels[s.level].tent, a = tentVideo(from.program, from.program, 0, tA), b = tentVideo(to.program, to.program, 0, tB); a.strength *= amount(from); b.strength *= amount(to)
      const start = tentFrom ?? a; tentWas = { colours: b.colours.map((v, i) => start.colours[i] + (v - start.colours[i]) * m), strength: start.strength + (b.strength - start.strength) * m, speed: b.speed }
      return { ...tentWas, strength: tentWas.strength * (1 - .8 * k) * (1 + moves * ((sound?.bass ?? 0) * .7 - .4)) }
    },
    get now(): LiveNow { return { level, look, moment, program: to.program.name, build: built, building, safe, auto, bpm: tempo.bpm, known: tempo.known, taps: tempo.taps, beat: fract(beat / TEMPO.bar) * TEMPO.bar, follows, hears: listens > 0 } },
  }
}
export type LivePlay = ReturnType<typeof createLivePlay>
