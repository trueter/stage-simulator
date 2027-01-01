// Plays the stage from a controller with pads and faders, by the stage's own list of what each of them does (Desk in packages/core).
// It takes the plain MIDI messages of the controller and answers with those for its lamps, so a real one and one on the screen are the same to it.
import type { Desk, DeskFader, DeskKey, Fixture, LiveLook, LivePlan, Program } from '@stage/core'
import { createLimiter, FLASHES } from './limit.ts'
import { createLivePlay, HAND } from './live-play.ts'
import type { Pixel } from './pixels.ts'

/** Lamps of the Akai APC mini mk2: how bright a pad is and whether it pulses goes by the channel, its colour by a number from Akai's list. The small buttons know only off, on and blinking.
 * What runs pulses and the rest is steady, as with MadMapper's own module for the Akai. */
const LAMP = { steady: 2, bright: 6, pulse: 10, off: 0, on: 1 }, COLOUR = { white: 3, red: 5, warm: 8, yellow: 13, rest: 45, groove: 33, lift: 53, peak: 9 }
const LEVELS = [COLOUR.rest, COLOUR.groove, COLOUR.lift, COLOUR.peak]
/** From here on a note is one of the small buttons round the pads. */
const BUTTONS = 100

const looksOfMoment = (plan: LivePlan, moment: number): LiveLook[] => { const m = plan.moments[moment]; return m ? [m.look, ...m.more ?? []] : [] }

/** What a key is called on the screen. */
export function keyName(k: DeskKey, plan: LivePlan): string {
  switch (k.does) {
    case 'blackout': return 'Blackout'
    case 'start': return 'Start'
    case 'safe': return 'Safe light'
    case 'last': return 'Last bar'
    case 'tap': return 'Tap'
    case 'look': return plan.levels[k.level].looks[k.look].name
    case 'moment': return looksOfMoment(plan, k.moment)[k.look ?? 0].name
    case 'colours': return plan.moods[k.mood].name + (k.of === 'rest' ? ' calm' : k.of === 'peak' ? ' peak' : '')
    case 'accent': return plan.accents[k.accent].name
  }
}

/** What somebody should see after pressing a key. Beats are written as numbers, "16 beats", so that a page can add the seconds. */
export function keyAbout(k: DeskKey, plan: LivePlan): string {
  switch (k.does) {
    case 'blackout': return 'Everything is dark at once, for as long as you hold it. The show goes on underneath.'
    case 'start': return `Back to the beginning: ${plan.levels[0].looks[0].name} in the colours ${plan.moods[0].name}.`
    case 'safe': return 'Warm, even light to walk and work by. Nothing moves, and the accents do nothing. Any look ends it.'
    case 'last': return `Hold it just before the drop: only the sign and the tips of the pyramids stay lit. Let go on the beat and the drop hits, with a look of ${plan.levels[plan.levels.length - 1].name}. Hold on for longer and the crowd waits.`
    case 'tap': return 'Press it on the beat, at least three times. From the third time on the looks move at that tempo.'
    case 'look': case 'moment': return (k.does === 'look' ? plan.levels[k.level].looks[k.look] : looksOfMoment(plan, k.moment)[k.look ?? 0]).about
    case 'colours': return `Colours ${k.of === 'rest' ? 'for breaks' : 'to dance in'}. ${plan.wears} The look goes on.`
    case 'accent': return `${plan.accents[k.accent].about}. Once, for ${plan.accents[k.accent].beats} beats, on top of the look.`
  }
}
/** How long it takes until all of it shows, or nothing if it shows at once.  */
export const keyTakes = (k: DeskKey) => k.does === 'look' || k.does === 'moment' || k.does === 'start' || k.does === 'colours' ? `It fades in within ${HAND === 1 ? 'a second' : `${HAND} seconds`}.` : ''
/** What somebody should see when a fader goes down. */
export function faderAbout(f: DeskFader): string {
  if (f.does === 'master') return 'How bright everything is. At zero the stage stays dark until you move it up again.'
  if (f.does !== 'lights') return 'How much the looks move. At zero the lights stand still and glow. Accents still come.'
  return `How bright some of the lights are: ${[...f.groups ?? [], ...(f.roles ?? []).map(r => `everything ${r}`)].join(', ')}.`
}

/** The fader that a light hangs on: the one that names its role, or else its group. Without one only the master moves it. */
export function faderOf(desk: Desk, f: Pick<Fixture, 'group' | 'role'>): number {
  const all = Object.entries(desk.faders).flatMap(([cc, d]) => d.does === 'lights' ? [{ cc: Number(cc), d }] : [])
  return (all.find(({ d }) => d.roles?.includes(f.role)) ?? all.find(({ d }) => d.groups?.includes(f.group)))?.cc ?? -1
}

/** What is wrong with a list, for whoever writes one. */
export function deskMistakes(desk: Desk, plan: LivePlan, fixtures: Pick<Fixture, 'id' | 'group' | 'role' | 'px'>[]): string[] {
  const out: string[] = [], groups = new Set(fixtures.map(f => f.group))
  for (const [note, k] of Object.entries(desk.keys)) if ((k.does === 'look' && !plan.levels[k.level]?.looks[k.look]) || (k.does === 'moment' && !looksOfMoment(plan, k.moment)[k.look ?? 0]) || (k.does === 'colours' && !plan.moods[k.mood]) || (k.does === 'accent' && !plan.accents[k.accent]) || (k.does === 'last' && !plan.last)) out.push(`Pad ${note} starts a ${k.does} that this stage does not have.`)
  for (const d of Object.values(desk.faders)) if (d.does === 'lights') for (const g of d.groups ?? []) if (!groups.has(g)) out.push(`The fader "${d.name}" moves the group "${g}", which this stage does not have.`)
  return out
}

/** Seconds in which the stage goes dark for the last bar, and in which the drop brings the light back. */
const LAST = { dark: .15, light: .08 }

/** Beats at which a look is asked for its light to find its still glow: far enough apart to meet every movement in all its places, as those take 8 to 64 beats. */
const STILL = Array.from({ length: 32 }, (_, i) => i * 3), CALM = { pulse: .32, swell: .5 } // the middle of a beat's pulse

/** The plan as the pads play it. Every set of colours is a mood of its own, which is the same on every level, and every look of a moment is a moment of its own. So colours and looks never change each other. movement: 0 to 1, how much of a look moves. */
function planFor(desk: Desk, plan: LivePlan, movement: () => number) {
  const sets = Object.values(desk.keys).flatMap(k => k.does === 'colours' && plan.moods[k.mood] ? [k] : [])
  const calmer = (look: LiveLook): LiveLook => {
    const glow = new Map<unknown, number[]>(), one = [0, 0, 0]
    /** What a pixel gives on the whole, which is what is left without the movement. */
    const still = (p: unknown) => { let g = glow.get(p); if (!g) { g = [0, 0, 0]; for (const beat of STILL) { one[0] = one[1] = one[2] = 0; look.f(p, beat, CALM, one); for (let c = 0; c < 3; c++) g[c] += one[c] / STILL.length } glow.set(p, g) } return g }
    return { ...look, f(p, beat, feel, o) { look.f(p, beat, feel, o); const k = movement(); if (k < 1) { const g = still(p); for (let c = 0; c < 3; c++) o[c] = g[c] + (o[c] - g[c]) * k } } }
  }
  const moments = plan.moments.flatMap((m, moment) => looksOfMoment(plan, moment).map((l, look) => ({ of: moment, which: look, own: true, moment: { ...m, look: calmer(l), more: undefined } })))
  for (const m of moments.filter(x => x.moment.look.colours)) moments.push({ ...m, own: false, moment: { ...m.moment, look: { ...m.moment.look, colours: undefined } } }) // once more, for when somebody gives it other colours
  return {
    sets, moments,
    plan: { ...plan, levels: plan.levels.map(l => ({ ...l, looks: l.looks.map(calmer) })), moments: moments.map(m => m.moment), moods: sets.length ? sets.map(k => { const c = plan.moods[k.mood][k.of]; return { name: keyName(k, plan), about: plan.moods[k.mood].about, rest: c, play: c, peak: c } }) : plan.moods } satisfies LivePlan,
  }
}

export function createDesk(desk: Desk, plan: LivePlan, programs: Program[], fixtures: Pick<Fixture, 'group' | 'role'>[]) {
  let movement = 1, now = 0, waits = 0 /* how far the stage has gone dark for the last bar, 0 to 1 */
  const own = planFor(desk, plan, () => movement), live = createLivePlay(own.plan, programs)
  const limiter = createLimiter(), faders = fixtures.map(f => faderOf(desk, f)), values = new Map(Object.keys(desk.faders).map(cc => [Number(cc), 1])), held = new Set<number>(), lit = new Map<number, number>() // accents: until when their pad is lit
  const master = Object.entries(desk.faders).filter(([, d]) => d.does === 'master').map(([cc]) => Number(cc))
  const start = () => { live.press('level', 0, now); live.press('look', 0, now); live.press('mood', 0, now) }
  /** Where a moment of the list is in our own plan. */
  const momentOf = (k: DeskKey & { does: 'moment' }, its = true) => own.moments.findIndex(m => m.of === k.moment && m.which === (k.look ?? 0) && m.own === its)
  live.begin(plan.safe.name); start()

  /** The last bar: somebody holds its pad. The safe light stays as it is. */
  const last = () => !live.now.safe && [...held].some(n => desk.keys[n]?.does === 'last')
  const dark = () => [...held].some(n => desk.keys[n]?.does === 'blackout')
  function press(k: DeskKey, note: number) {
    switch (k.does) {
      case 'blackout': case 'last': return
      case 'start': return start()
      case 'safe': return live.press('safe', 1, now)
      case 'tap': return live.press('tap', 1, now)
      case 'look': live.press('level', k.level, now); return live.press('look', k.look, now)
      case 'moment': return live.press('moment', momentOf(k), now)
      case 'colours': {
        const shows = own.moments[live.now.moment]; live.press('mood', own.sets.indexOf(k), now)
        if (!live.now.safe && shows?.own && shows.moment.look.colours) live.press('moment', own.moments.findIndex(m => m.of === shows.of && m.which === shows.which && !m.own), now); return
      }
      case 'accent': lit.set(note, now + plan.accents[k.accent].beats * 60 / live.now.bpm); return live.press('accent', k.accent, now)
    }
  }
  /** The look that shows brought its own colours along. */
  const wearsOwn = () => !!own.moments[live.now.moment]?.moment.look.colours
  const active = (k: DeskKey, note: number) => {
    const n = live.now
    switch (k.does) {
      case 'blackout': case 'start': case 'tap': case 'last': return held.has(note)
      case 'safe': return n.safe
      case 'look': return !n.safe && n.moment < 0 && n.level === k.level && n.look === k.look
      case 'moment': return !n.safe && (n.moment === momentOf(k) || (n.moment >= 0 && n.moment === momentOf(k, false)))
      case 'colours': return !n.safe && !wearsOwn() && n.mood === own.sets.indexOf(k)
      case 'accent': return (lit.get(note) ?? 0) > now
    }
  }
  const colour = (k: DeskKey) => k.does === 'blackout' ? COLOUR.red : k.does === 'safe' ? COLOUR.warm : k.does === 'last' ? COLOUR.yellow : k.does === 'look' ? LEVELS[k.level] : k.does === 'moment' ? COLOUR.rest : k.does === 'colours' ? k.lamp : COLOUR.white

  return {
    live,
    /** Takes one message of the controller. at: seconds of the clock of step(). Everything that the list does not name is left out. */
    midi([status, a, b]: ArrayLike<number> & Iterable<number>, at: number) {
      now = Math.max(now, at); const kind = status & 0xf0
      if (kind === 0xb0) { if (!values.has(a)) return; values.set(a, b / 127); if (desk.faders[a].does === 'movement') movement = b / 127; return }
      const k = desk.keys[a]; if (!k || (kind !== 0x90 && kind !== 0x80)) return
      if (kind === 0x90 && b > 0) { held.add(a); press(k, a) } else if (held.delete(a) && k.does === 'last' && !live.now.safe) live.press('drop', 1, now)
    },
    step(at: number) { const by = Math.max(0, at - now), on = last(); now = Math.max(now, at); waits = Math.min(1, Math.max(0, waits + (on ? by / LAST.dark : -by / LAST.light))); live.step(now) },
    /** Fills buf and spill as run() does. The flash limit counts for looks and accents, not for what hands do with blackout and faders. */
    draw(px: Pixel[], buf: Uint8Array, spill: Float32Array) {
      live.draw(px, 1, buf, spill)
      if (waits > 0 && plan.last) { const colours = live.now.colours, its = [0, 0, 0]; spill.fill(0); px.forEach((p, i) => { if (p.role === 'laser') return; plan.last!(p, its); for (let c = 0; c < 3; c++) { const to = Math.min(1, its[0] * colours[0][c] + its[1] * colours[1][c] + its[2] * colours[2][c]), v = buf[i * 4 + c] / 255 * (1 - waits) + to * waits; buf[i * 4 + c] = Math.round(v * 255); spill[p.z8 * 3 + c] += v * v * (p.weight || 0) } }) }
      limiter.apply(px, buf, spill, now, FLASHES.opens)
      const all = dark() ? 0 : master.reduce((v, cc) => v * (values.get(cc) ?? 1), 1)
      px.forEach((p, i) => { const k = all * (values.get(faders[p.f]) ?? 1); if (k < 1) for (let c = 0; c < 3; c++) buf[i * 4 + c] = Math.round(buf[i * 4 + c] * k) })
    },
    /** The messages that set every lamp as it should be now. */
    lamps(): number[][] {
      return Object.entries(desk.keys).map(([n, k]) => { const note = Number(n), on = active(k, note); return note >= BUTTONS ? [0x90, note, on ? LAMP.on : LAMP.off] : [0x90 + (!on ? LAMP.steady : held.has(note) || k.does === 'accent' ? LAMP.bright : LAMP.pulse), note, colour(k)] })
    },
    get now() { const n = live.now; return { shows: n.program, colours: n.safe || wearsOwn() ? '' : live.moods[n.mood]?.name ?? '', dark: dark(), last: last(), bpm: n.bpm, faders: Object.fromEntries(values) } },
  }
}
export type DeskPlay = ReturnType<typeof createDesk>
