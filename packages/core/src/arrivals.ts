// What becomes of every packet of light data on its way here: who sends which universe, how often, and what is missing, comes twice or comes too late.
// The app does the same in Arrivals.h, and arrivals.test.ts beside it compares the two. Knows nothing about the clock: whoever calls it says what time it is, in seconds.
import { channelsOf, usesOf } from './find.ts'
import type { Fixture } from './types.ts'

/** Is an sACN packet a copy, or older than the newest one of the same sender? The sACN standard says to leave out those up to 19 steps behind. A sender that starts again is further off. */
export const isLate = (sequence: number, newest: number) => ((newest - sequence) & 255) < 20

export interface Arriving { protocol: 'artnet' | 'sacn'; universe: number; sequence: number; data: Uint8Array; /** What the sender calls itself. Art-Net does not say. */ name: string; /** Names the program that sent it, or nothing for Art-Net. */ sender: string; /** Of sACN, 100 if nobody chose one. Art-Net has none: -1. */ priority: number }
/** How it came. Socket: if the system hands one packet to several sockets, it did not arrive twice. */
export interface Way { from: string; port: number; here: boolean; socket: number }

/** Who sends: from is an IP address, here says whether it is this computer. */
export interface Who { protocol: 'artnet' | 'sacn'; name: string; from: string; port: number; here: boolean; priority: number }
/** One program that sends a universe, with what it did in the last ten seconds. Times in seconds. */
export interface SenderNow extends Who {
  quiet: number;
  /** Packets a second, copies not counted, or -1 in the first two seconds. */ rate: number;
  packets: number; missing: number; twice: number; late: number;
  /** How long after its original the latest copy came, or a late packet after a newer one. */ behind: number;
  /** And how many packets it was behind the newest. */ steps: number;
  /** The longest time without a new packet. */ gap: number;
}
export interface UniverseNow { number: number; /** Channels in the last packet. */ size: number; quiet: number; /** Those of the last ten seconds, the oldest first. */ senders: SenderNow[]; data: Uint8Array; /** Seconds since each channel changed, or -1 if it never did. */ still: number[] }
/** Something about the light data that somebody should look at. */
export interface Warning { about: 'senders' | 'no data' | 'short' | 'no light' | 'missing' | 'late' | 'twice'; says: string; universes: number[] }

const COUNTED = 10, OTHERS = 200, SENDERS = 8, RECENT = 2 // seconds that are counted; universes that are not of this stage, at most; senders of a universe, at most; seconds after which one no longer counts as arriving
interface Second { number: number; packets: number; missing: number; twice: number; late: number; steps: number; behind: number; gap: number }
interface OneSender { its: Who; id: string; began: number; at: number; newest: number; /** How many steps back it is known what came. */ known: number; /** Whether an Art-Net sender counts on by one in every universe. Some count all their packets together. */ trust: number; /** The numbers of its last four packets, copies too. */ last: number[]; /** Bit n: the packet n steps before the newest was here. */ came: number; when: number[]; socket: number[]; seconds: Second[] }
interface OneUniverse { data: Uint8Array; changed: number[]; at: number; size: number; senders: OneSender[] }

const inWords = (s: Omit<Who, 'priority' | 'port'>) => `${s.protocol === 'sacn' ? 'sACN' : 'Art-Net'} from ${s.name ? `"${s.name}" on ` : ''}${s.here ? 'this computer' : `another computer, ${s.from}`}`
/** among: the others that send the same. If two of them would be called the same, the port tells them apart. */
export const whoSends = (s: Omit<Who, 'priority'>, among: Omit<Who, 'priority'>[] = []) => inWords(s) + (among.some(o => o !== s && inWords(o) === inWords(s)) ? `, port ${s.port}` : '')

function senderNow(s: OneSender, t: number): SenderNow {
  const number = Math.floor(t), whole = Math.min(3, number - Math.floor(s.began) - 1), out: SenderNow = { ...s.its, quiet: t - s.at, rate: -1, packets: 0, missing: 0, twice: 0, late: 0, behind: 0, steps: 0, gap: 0 }; let few = 0
  for (const each of s.seconds) {
    if (!each || each.number <= number - COUNTED) continue
    out.packets += each.packets; out.missing += each.missing; out.twice += each.twice; out.late += each.late
    out.behind = Math.max(out.behind, each.behind); out.steps = Math.max(out.steps, each.steps); out.gap = Math.max(out.gap, each.gap)
    if (each.number < number && each.number >= number - whole) few += each.packets
  }
  out.missing = Math.max(0, out.missing) // one that was missing in a second that is no longer counted can still come
  out.gap = Math.max(out.gap, out.quiet); if (whole > 0) out.rate = few / whole
  return out
}

/** ours: the universes of the stage. */
export function createArrivals(ours: Iterable<number>) {
  const mine = new Set(ours), all = new Map<number, OneUniverse>(); let strangers = 0

  function senderOf(u: OneUniverse, p: Arriving, { from, port }: Way, t: number) {
    const id = p.sender || `${from}:${port}` // two programs on one computer can both send Art-Net. Only the port tells them apart
    const known = u.senders.find(s => s.its.protocol === p.protocol && s.id === id); if (known) { known.its.from = from; known.its.port = port; return known }
    if (u.senders.length >= SENDERS) u.senders.splice(u.senders.reduce((least, s, i) => s.at < u.senders[least].at ? i : least, 0), 1)
    const made: OneSender = { its: { protocol: p.protocol, name: p.name, from, port, here: false, priority: -1 }, id, began: t, at: -Infinity, newest: -1, known: 0, trust: 0, last: [], came: 0, when: [], socket: [], seconds: [] }; u.senders.push(made); return made
  }
  function judge(s: OneSender, p: Arriving, socket: number, t: number): boolean {
    const sacn = p.protocol === 'sacn', number = Math.floor(t), n = p.sequence; let here = s.seconds[number % COUNTED]
    if (here?.number !== number) here = s.seconds[number % COUNTED] = { number, packets: 0, missing: 0, twice: 0, late: 0, steps: 0, behind: 0, gap: 0 }
    const fresh = () => { if (s.at > -Infinity) here.gap = Math.max(here.gap, t - s.at); s.at = t; here.packets++; return true }, remember = () => { s.when[n] = t; s.socket[n] = socket }
    if (!sacn && n === 0) return fresh() // an Art-Net sender that does not count
    const round = sacn ? 256 : 255 /* Art-Net counts from 1 to 255 */, back = (by: number) => (n - by - 1 + 2 * round) % round + 1, lately = (one: number) => t - (s.when[one] ?? -Infinity) < 1
    if (!sacn) {
      const before = s.trust
      if (t - (s.when[n] ?? -Infinity) >= .005) { // or it came through another socket
        const by = s.last.length ? (n - s.last.at(-1)! + round) % round : round / 2, follows = Math.min(by, round - by) < 20 && s.last.includes(back(1)) // copies may stand between a packet and the one before it
        s.trust = Math.min(20, Math.max(0, s.trust + (follows ? 1 : -1))); s.last = [...s.last, n].slice(-4)
      } else if (before < 5) return false
      if (s.trust < 5) { s.newest = -1; remember(); return fresh() } // its numbers say nothing yet, or never
      if (before < 5) { // from now on they do. What came in the last second says where it is
        let ahead = 19; while (ahead > 0 && !lately(back(-ahead))) ahead--
        s.newest = back(-ahead); s.known = 1; s.came = 0; for (let i = 0; i < 20; i++) if (lately(back(i - ahead))) s.came = (s.came | 1 << i) >>> 0
      }
    }
    const steps = s.newest < 0 ? round : ((s.newest - n) % round + round) % round, came = steps < 20 && (s.came >>> steps & 1) === 1
    if (steps >= 20) {
      const on = s.newest < 0 ? 0 : round - steps
      if (on > 0 && on <= Math.floor(round / 2)) { here.missing += on - 1; s.came = on < 32 ? (s.came << on | 1) >>> 0 : 1; s.known = Math.min(32, s.known + on) } // further off, it has started again. If it lands closer by chance, some count as missing once
      else s.came = s.known = 1
      s.newest = n; remember(); return fresh()
    }
    let behind = 0, show = !sacn
    if (came) { behind = t - s.when[n]; show &&= behind >= .005; if (s.socket[n] !== socket) return show; here.twice++ } else {
      for (let newer = steps - 1; newer >= 0; newer--) if (s.came >>> newer & 1) { behind = t - s.when[sacn ? (s.newest - newer) & 255 : (s.newest - newer - 1 + round) % round + 1]; break } // since when it was too late
      s.came = (s.came | 1 << steps) >>> 0; remember(); here.late++; if (steps < s.known) here.missing--
    }
    here.behind = Math.max(here.behind, behind); here.steps = Math.max(here.steps, steps); return show
  }

  return {
    /** Counts a packet, and takes its light unless it is old. Returns whether it did. */
    take(p: Arriving, way: Way, t: number) {
      let u = all.get(p.universe)
      if (!u) {
        if (!mine.has(p.universe) && strangers >= OTHERS) return false // whoever sends more fills no memory
        strangers += Number(!mine.has(p.universe)); u = { data: new Uint8Array(512), changed: Array.from({ length: 512 }, () => -1), at: -Infinity, size: 0, senders: [] }; all.set(p.universe, u)
      }
      const s = senderOf(u, p, way, t); s.its.here = way.here; s.its.priority = p.priority; if (!judge(s, p, way.socket, t)) return false
      u.size = Math.min(512, p.data.length); u.at = t; for (let i = 0; i < u.size; i++) if (u.data[i] !== p.data[i]) { u.data[i] = p.data[i]; u.changed[i] = t }
      return true
    },
    /** The light of a universe and when it came, or nothing. */
    find: (number: number): { readonly data: Uint8Array; readonly at: number } | undefined => all.get(number),
    /** Everything that has arrived, in order. */
    look: (t: number): UniverseNow[] => [...all].sort(([a], [b]) => a - b).map(([number, u]) => ({ number, size: u.size, quiet: t - u.at, data: u.data, still: u.changed.map(c => c < 0 ? -1 : t - c), senders: u.senders.filter(s => t - s.at < COUNTED).map(s => senderNow(s, t)) })),
  }
}
export type Arrivals = ReturnType<typeof createArrivals>

const listed = (parts: string[]) => parts.map((p, i) => (i === 0 ? '' : i === parts.length - 1 ? ' and ' : ', ') + p).join('')
/** "1", "1 and 2", "1 to 5, 7 and 9" */
export function rangeText(numbers: number[]) {
  const parts: string[] = []
  for (let i = 0; i < numbers.length;) { let to = i; while (numbers[to + 1] === numbers[to] + 1) to++; if (to - i < 2) to = i; parts.push(numbers[i] + (to > i ? ` to ${numbers[to]}` : '')); i = to + 1 } // two in a row are said one by one
  return listed(parts)
}
const said = (which: number[], one: string, more: string) => `${which.length === 1 ? 'Universe' : 'Universes'} ${rangeText(which)} ${which.length === 1 ? one : more}`, inside = (which: number[]) => `${which.length === 1 ? 'universe' : 'universes'} ${rangeText(which)}`
const ordered = (some: Iterable<number>) => [...new Set(some)].sort((a, b) => a - b), ms = (seconds: number) => `${Math.floor(seconds * 1000 + .5)} ms`

/** What is wrong with the light data, or may be, the worst first. Nothing if none arrives at all. */
export function warningsOf(universes: UniverseNow[], lights: Fixture[]): Warning[] {
  const here = new Map(universes.filter(u => u.quiet < RECENT).map(u => [u.number, u])), out: Warning[] = []; if (!here.size) return out

  // Several programs send the same universe. Those with the same programs are said together
  const shared = new Map<string, number[]>()
  for (const [number, u] of here) {
    const sending = u.senders.filter(s => s.quiet < RECENT); if (sending.length < 2) continue
    const ranks = sending.every(s => s.priority >= 0) && sending.some(s => s.priority !== sending[0].priority)
    const who = `${listed(sending.map(s => whoSends(s, u.senders) + (s.priority < 0 ? '' : ` with priority ${s.priority}`)))}. This app shows whatever came last, so the light can jump between them${ranks ? '. Most controllers take only the one with the highest priority' : ''}.`
    shared.set(who, [...shared.get(who) ?? [], number])
  }
  for (const [who, which] of shared) out.push({ about: 'senders', says: `${said(which, 'comes', 'come')} from more than one program: ${who}`, universes: which })

  // Which channels have a light
  const taken = new Map<number, boolean[]>(), noData: number[] = [], tooShort: number[] = [], dark: string[] = []
  for (const f of lights) {
    let gets = true
    for (const { universe, from, to } of channelsOf(f)) {
      let channels = taken.get(universe); if (!channels) taken.set(universe, channels = []); for (let c = from; c <= to; c++) channels[c - 1] = true
      const u = here.get(universe); if (!u) { gets = false; noData.push(universe) } else if (u.size < to) tooShort.push(universe)
    }
    if (!gets) dark.push(f.label)
  }
  const gone = ordered(noData), short = ordered(tooShort)
  if (gone.length) out.push({ about: 'no data', says: `${said(gone, 'does', 'do')} not arrive, so ${dark.length} ${dark.length === 1 ? 'light gets' : 'lights get'} no data or only a part of it: ${dark.slice(0, 3).join(', ')}${dark.length > 3 ? ' and others.' : '.'}`, universes: gone })
  if (short.length) out.push({ about: 'short', says: `${said(short, 'arrives', 'arrive')} with fewer channels than the lights there need.`, universes: short })

  // Light where no light is
  const lost = [...here.values()].map(u => ({ number: u.number, lit: Array.from(u.data.keys()).filter(c => u.data[c] && !taken.get(u.number)?.[c]) })).filter(u => u.lit.length), count = lost.reduce((n, u) => n + u.lit.length, 0), where = lost.map(u => u.number)
  if (count) out.push({ about: 'no light', says: `${count} ${count === 1 ? 'channel is' : 'channels are'} above zero where no light has its address, in ${inside(where)}. The first is ${where[0]}.${lost[0].lit[0] + 1}.`, universes: where })

  // The way here
  const senders = [...here.values()].flatMap(u => u.senders), sum = (some: SenderNow[], what: 'missing' | 'packets' | 'twice' | 'late') => some.reduce((n, s) => n + s[what], 0), which = (is: (all: SenderNow[]) => boolean) => [...here].filter(([, u]) => is(u.senders)).map(([n]) => n)
  const losing = which(s => sum(s, 'missing') * 100 > sum(s, 'missing') + sum(s, 'packets')), belated = which(s => sum(s, 'late') > 2), doubled = which(s => sum(s, 'twice') > 2), missing = sum(senders, 'missing'), of = missing + sum(senders, 'packets')
  const late = senders.filter(s => s.late), twice = senders.filter(s => s.twice), most = (some: SenderNow[], what: 'behind' | 'steps') => Math.max(0, ...some.map(s => s[what])), steps = most(late, 'steps')
  if (losing.length) out.push({ about: 'missing', says: `${missing * 100 < of ? 'Less than 1' : Math.floor(missing * 100 / of + .5)} % of all packets got lost on the way in the last 10 seconds, most of them in ${inside(losing)}.`, universes: losing })
  if (belated.length) out.push({ about: 'late', says: `${said(belated, 'has', 'have')} packets that came after newer ones, up to ${ms(most(late, 'behind'))} and ${steps} ${steps === 1 ? 'step' : 'steps'} late. ${late.some(s => s.protocol === 'artnet') ? 'Art-Net is shown as it comes, so the light jumps back.' : 'The app leaves them out, a controller may not.'}`, universes: belated })
  if (doubled.length) out.push({ about: 'twice', says: `${said(doubled, 'arrives', 'arrive')} twice, the copies up to ${ms(most(twice, 'behind'))} after the first. ${twice.some(s => s.protocol === 'artnet' && s.steps > 0) ? 'Art-Net is shown as it comes, so the light can jump back.' : 'The app leaves the copies out, a controller may not and would flicker.'}`, universes: doubled })
  return out
}

/** Who sends, how much and how often, in one line. used: how many universes the stage has. */
export function arrivingText(universes: UniverseNow[], used: number) {
  const here = universes.filter(u => u.quiet < RECENT); if (!here.length) return universes.length ? 'No light data arrives any more.' : 'No light data has arrived yet.'
  const senders = here.flatMap(u => u.senders.filter(s => s.quiet < RECENT)), rates = senders.filter(s => s.rate >= 0).map(s => Math.floor(s.rate + .5)), low = Math.min(...rates), high = Math.max(...rates)
  return `${listed([...new Set(senders.map(s => whoSends(s)))])}: ${here.length} universe${here.length === 1 ? '' : 's'} (the stage has ${used})${rates.length ? `, ${low === high ? low : `${low} to ${high}`} packets a second each` : ''}.`
}
/** The light that has a channel, or nothing. */
export const lightAt = (lights: Fixture[], universe: number, channel: number) => lights.find(f => channelsOf(f).some(c => c.universe === universe && channel >= c.from && channel <= c.to))
/** What a channel is at and what it does: "12.169 is at 255: red of pixel 1, Star 3". */
export function channelSays(lights: Fixture[], universe: number, channel: number, value: number) {
  const f = lightAt(lights, universe, channel), start = `${universe}.${channel} is at ${value}: `; if (!f) return `${start}no light has this address`
  if (f.kind !== 'line') return `${start}${usesOf(f)[channel - f.address] ?? 'not decided'}, ${f.label}`
  let before = 0; for (const c of channelsOf(f)) { if (c.universe === universe && channel >= c.from && channel <= c.to) { before += channel - c.from; break } before += c.to - c.from + 1 }
  return `${start}${usesOf(f)[before % 3]} of pixel ${Math.floor(before / 3) + 1}, ${f.label}`
}
