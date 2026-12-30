// Plays the stage from a controller with pads and faders, by the stage's own list of what each of them does (Desk in packages/core).
// It takes the plain MIDI messages of the controller and answers with those for its lamps, so a real one and one on the screen are the same to it.
import type { Desk, DeskKey, Fixture, LivePlan, Program } from '@stage/core'
import { createLimiter, FLASHES } from './limit.ts'
import { createLivePlay } from './live-play.ts'
import type { Pixel } from './pixels.ts'

/** Lamps of the Akai APC mini mk2: how bright a pad is goes by the channel, its colour by a number from Akai's list. The small buttons know only off, on and blinking. */
const LAMP = { dim: 1, bright: 6, off: 0, on: 1 }, COLOUR = { white: 3, red: 5, warm: 8, amber: 13, rest: 45, groove: 33, lift: 53, peak: 9 }
const LEVELS = [COLOUR.rest, COLOUR.groove, COLOUR.lift, COLOUR.peak]
/** From here on a note is one of the small buttons round the pads. */
const BUTTONS = 100

/** What a key is called on the screen. */
export function keyName(k: DeskKey, plan: LivePlan): string {
  switch (k.does) {
    case 'blackout': return 'Blackout'
    case 'safe': return 'Safe light'
    case 'tap': return 'Tap'
    case 'look': return plan.levels[k.level].looks[k.look].name
    case 'moment': return plan.moments[k.moment].name
    case 'accent': return plan.accents[k.accent].name
  }
}

/** The fader that a light hangs on: the one that names its role, or else its group. Without one only the master moves it. */
export function faderOf(desk: Desk, f: Pick<Fixture, 'group' | 'role'>): number {
  const all = Object.entries(desk.faders).flatMap(([cc, d]) => d.does === 'lights' ? [{ cc: Number(cc), d }] : [])
  return (all.find(({ d }) => d.roles?.includes(f.role)) ?? all.find(({ d }) => d.groups?.includes(f.group)))?.cc ?? -1
}

/** What is wrong with a list, for whoever writes one. */
export function deskMistakes(desk: Desk, plan: LivePlan, fixtures: Pick<Fixture, 'id' | 'group' | 'role' | 'px'>[]): string[] {
  const out: string[] = [], groups = new Set(fixtures.map(f => f.group))
  for (const [note, k] of Object.entries(desk.keys)) if ((k.does === 'look' && !plan.levels[k.level]?.looks[k.look]) || (k.does === 'moment' && !plan.moments[k.moment]) || (k.does === 'accent' && !plan.accents[k.accent])) out.push(`Pad ${note} starts a ${k.does} that this stage does not have.`)
  for (const d of Object.values(desk.faders)) if (d.does === 'lights') for (const g of d.groups ?? []) if (!groups.has(g)) out.push(`The fader "${d.name}" moves the group "${g}", which this stage does not have.`)
  return out
}

export function createDesk(desk: Desk, plan: LivePlan, programs: Program[], fixtures: Pick<Fixture, 'group' | 'role'>[]) {
  let accents = 1, now = 0
  const M = [0, 0, 0], live = createLivePlay({ ...plan, accents: plan.accents.map(a => ({ ...a, f(p, age, o) { M[0] = M[1] = M[2] = 0; a.f(p, age, M); for (let c = 0; c < 3; c++) o[c] += M[c] * accents } })) }, programs)
  const limiter = createLimiter(), faders = fixtures.map(f => faderOf(desk, f)), values = new Map(Object.keys(desk.faders).map(cc => [Number(cc), 1])), held = new Set<number>(), lit = new Map<number, number>() // accents: until when their pad is lit
  const master = Object.entries(desk.faders).filter(([, d]) => d.does === 'master').map(([cc]) => Number(cc))
  live.begin(plan.safe.name); live.press('level', 0, 0)

  const dark = () => [...held].some(n => desk.keys[n]?.does === 'blackout')
  function press(k: DeskKey, note: number) {
    switch (k.does) {
      case 'blackout': return
      case 'safe': return live.press('safe', 1, now)
      case 'tap': return live.press('tap', 1, now)
      case 'look': live.press('level', k.level, now); return live.press('look', k.look, now)
      case 'moment': return live.press('moment', k.moment, now)
      case 'accent': lit.set(note, now + plan.accents[k.accent].beats * 60 / live.now.bpm); return live.press('accent', k.accent, now)
    }
  }
  const active = (k: DeskKey, note: number) => {
    const n = live.now
    switch (k.does) {
      case 'blackout': case 'tap': return held.has(note)
      case 'safe': return n.safe
      case 'look': return !n.safe && n.moment < 0 && n.level === k.level && n.look === k.look
      case 'moment': return !n.safe && n.moment === k.moment
      case 'accent': return (lit.get(note) ?? 0) > now
    }
  }
  const colour = (k: DeskKey) => k.does === 'blackout' ? COLOUR.red : k.does === 'safe' ? COLOUR.warm : k.does === 'look' ? LEVELS[k.level] : k.does === 'moment' ? COLOUR.amber : COLOUR.white

  return {
    live,
    /** Takes one message of the controller. at: seconds of the clock of step(). Everything that the list does not name is left out. */
    midi([status, a, b]: ArrayLike<number> & Iterable<number>, at: number) {
      now = Math.max(now, at); const kind = status & 0xf0
      if (kind === 0xb0) { if (!values.has(a)) return; values.set(a, b / 127); if (desk.faders[a].does === 'accents') accents = b / 127; return }
      const k = desk.keys[a]; if (!k || (kind !== 0x90 && kind !== 0x80)) return
      if (kind === 0x90 && b > 0) { held.add(a); press(k, a) } else held.delete(a)
    },
    step(at: number) { now = Math.max(now, at); live.step(now) },
    /** Fills buf and spill as run() does. The flash limit counts for looks and accents, not for what hands do with blackout and faders. */
    draw(px: Pixel[], buf: Uint8Array, spill: Float32Array) {
      live.draw(px, 1, buf, spill); limiter.apply(px, buf, spill, now, FLASHES.opens)
      const all = dark() ? 0 : master.reduce((v, cc) => v * (values.get(cc) ?? 1), 1)
      px.forEach((p, i) => { const k = all * (values.get(faders[p.f]) ?? 1); if (k < 1) for (let c = 0; c < 3; c++) buf[i * 4 + c] = Math.round(buf[i * 4 + c] * k) })
    },
    /** The messages that set every lamp as it should be now. */
    lamps(): number[][] {
      return Object.entries(desk.keys).map(([n, k]) => { const note = Number(n), on = active(k, note); return note >= BUTTONS ? [0x90, note, on ? LAMP.on : LAMP.off] : [0x90 + (on ? LAMP.bright : LAMP.dim), note, colour(k)] })
    },
    get now() { const n = live.now; return { shows: n.program, dark: dark(), bpm: n.bpm, faders: Object.fromEntries(values) } },
  }
}
export type DeskPlay = ReturnType<typeof createDesk>
