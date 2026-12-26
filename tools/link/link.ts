// Reads the tempo and the beat that music programs share over Ableton Link, such as rekordbox, Ableton Live or MadMapper.
//
// It only listens: it doesn't join, so no program counts it and it can never change anybody's tempo. Written by us from what the programs send over the network.
// Nothing here comes from Ableton's own library, which is GPL. Ableton and Link are names of Ableton AG.
//
// How it works: every program tells a multicast group about itself several times a second: which session it is in, and the session's timeline (how long a beat takes, and
// which beat was at which moment). Those moments are on the session's own clock. To read it, we ask one of the programs directly what time it has there, and take half the way back off.
import dgram from 'node:dgram'
import os from 'node:os'

export const LINK = { group: '224.76.78.75', port: 20808 }
const ABOUT = Buffer.from('_asdp_v\u0001', 'latin1'), CLOCK = Buffer.from('_link_v\u0001', 'latin1')
const HERE = new Set([1, 2]), GONE = 3, ASK = 1, ANSWER = 2
/** Clock answers that are kept, how many are wanted quickly, and how many programs are followed at most. */
const ANSWERS = 8, SOON = 4, MOST = 64

/** Microseconds a beat; millionths of a beat; microseconds of the session's clock. */
export interface Timeline { long: number; beat: number; at: number }
export interface Told { id: string; gone: boolean; /** Seconds that this counts. */ lasts: number; session: string; timeline: Timeline | null; /** Where it answers for its clock. */ port: number }

/** The named parts that a packet carries, or null if it is broken. */
function parts(p: Buffer, from: number) {
  const all = new Map<string, Buffer>()
  for (let i = from; i < p.length;) { if (i + 8 > p.length) return null; const size = p.readUInt32BE(i + 4), end = i + 8 + size; if (end > p.length) return null; all.set(p.toString('latin1', i, i + 4), p.subarray(i + 8, end)); i = end }
  return all
}
const long = (b: Buffer, at: number) => Number(b.readBigInt64BE(at))

export function parseTold(p: Buffer): Told | null {
  if (p.length < 20 || !p.subarray(0, 8).equals(ABOUT)) return null
  const kind = p[8], id = p.toString('hex', 12, 20), none = { id, lasts: p[9], session: '', timeline: null, port: 0 }; if (kind === GONE) return { ...none, gone: true }
  const all = HERE.has(kind) ? parts(p, 20) : null, session = all?.get('sess'), line = all?.get('tmln'), ask = all?.get('mep4'); if (session?.length !== 8 || line?.length !== 24) return null
  const timeline = { long: long(line, 0), beat: long(line, 8), at: long(line, 16) }; if (!(timeline.long >= 60e6 / 999 && timeline.long <= 60e6 / 20)) return null // 20 to 999 beats a minute, as Link has it
  return { ...none, gone: false, session: session.toString('hex'), timeline, port: ask?.length === 6 ? ask.readUInt16BE(4) : 0 }
}
const part = (name: string, value: number) => { const b = Buffer.alloc(16); b.write(name, 'latin1'); b.writeUInt32BE(8, 4); b.writeBigInt64BE(BigInt(Math.round(value)), 8); return b }
/** Asks a program for its clock. ours: our own time in microseconds, which comes back with the answer. */
export const askClock = (ours: number) => Buffer.concat([CLOCK, Buffer.from([ASK]), part('__ht', ours)])
export function parseClock(p: Buffer) {
  if (p.length < 9 || !p.subarray(0, 8).equals(CLOCK) || p[8] !== ANSWER) return null
  const all = parts(p, 9), session = all?.get('sess'), theirs = all?.get('__gt'), ours = all?.get('__ht')
  return session?.length === 8 && theirs?.length === 8 && ours?.length === 8 ? { session: session.toString('hex'), theirs: long(theirs, 0), ours: long(ours, 0) } : null
}

/** What the page hears. programs: how many share their tempo. beat: beats since a bar began, 0 to 4, at the moment of `at` (Date.now()), or null while only the tempo is known. */
export interface LinkNow { programs: number; bpm: number; beat: number | null; at: number; /** Why it can't listen, in words. */ problem: string }
export interface LinkOptions { /** Called when something is new, and once a second. */ says(now: LinkNow): void; group?: string; port?: number; /** Listen only here. Default: every network of this computer. */ address?: string }

export function listenToLink({ says, group = LINK.group, port = LINK.port, address }: LinkOptions) {
  interface Program { session: string; timeline: Timeline; doors: Map<string, number>; until: number }
  const programs = new Map<string, Program>(), joined = new Set<string>(), clock = () => performance.now() * 1000
  let session = '', answers: { apart: number; took: number }[] = [], turn = 0, told = '', saidAt = -Infinity, askedAt = -Infinity, lookedAt = -Infinity, problem = '', ended = false
  const asked = new Map<number, string>()

  const members = (s: string) => [...programs.values()].filter(p => p.session === s)
  /** The session that most programs are in. With as many in another one, it stays. */
  function choose() {
    let best = members(session).length ? session : ''; for (const p of programs.values()) if (members(p.session).length > members(best).length) best = p.session
    if (best !== session) { session = best; answers = []; asked.clear(); askedAt = -Infinity }
  }
  /** What the session agrees on. While a change goes round, some programs still tell the old one: the newer one begins at a later beat. */
  const agreed = () => members(session).reduce<Timeline | null>((best, { timeline }) => !best || timeline.beat > best.beat ? timeline : best, null)
  function now(): LinkNow {
    const line = agreed(), at = Date.now(); if (!line) return { programs: 0, bpm: 0, beat: null, at, problem }
    const best = answers.reduce<typeof answers[number] | null>((b, a) => !b || a.took < b.took ? a : b, null), beats = best && (line.beat + (clock() + best.apart - line.at) * 1e6 / line.long) / 1e6
    return { programs: members(session).length, bpm: 60e6 / line.long, beat: beats === null ? null : (beats % 4 + 4) % 4, at, problem }
  }
  /** Tells what is new. always: also if nothing is. */
  function say(always = false) {
    if (ended) return; const n = now(), news = JSON.stringify([n.programs, session, agreed(), n.beat === null, problem]); if (!always && news === told) return; told = news; saidAt = clock(); says(n)
  }

  const ear = dgram.createSocket({ type: 'udp4', reuseAddr: true }), voice = dgram.createSocket('udp4')
  ear.on('message', (p, from) => {
    const t = parseTold(p); if (!t) return
    if (t.gone) programs.delete(t.id); else {
      const known = programs.get(t.id), doors = known?.session === t.session ? known.doors : new Map<string, number>(); if (!known && programs.size >= MOST) return
      if (t.port) doors.set(from.address, t.port) // only ever the computer that spoke, so nobody can make us send elsewhere
      programs.set(t.id, { session: t.session, timeline: t.timeline!, doors, until: clock() + t.lasts * 1e6 })
    }
    choose(); say()
  })
  voice.on('message', (p, from) => {
    const a = parseClock(p), back = clock(); if (!a || a.session !== session || asked.get(a.ours) !== `${from.address}:${from.port}`) return
    asked.delete(a.ours); answers.push({ apart: a.theirs - (a.ours + back) / 2, took: back - a.ours }); if (answers.length > ANSWERS) answers.shift(); say()
  })
  const fail = (e: Error) => { problem = `This computer does not let us listen for Link: ${e.message}`; say() }
  ear.on('error', fail); voice.on('error', () => {}); voice.bind(0)

  /** Listens on every network that is there now. One may come later, when the cable or the Wi-Fi does. */
  function join() {
    const all = address ? [address] : Object.values(os.networkInterfaces()).flatMap(a => a ?? []).filter(a => a.family === 'IPv4').map(a => a.address)
    for (const a of joined) if (!all.includes(a)) joined.delete(a)
    for (const a of all) if (!joined.has(a)) try { ear.addMembership(group, a); joined.add(a) } catch { /* not every network can do it, and the others are enough */ }
  }
  function ask() {
    const doors = members(session).flatMap(p => [...p.doors]); if (!doors.length) return; const [host, at] = doors[turn++ % doors.length], ours = Math.round(clock())
    asked.set(ours, `${host}:${at}`); if (asked.size > ANSWERS) asked.delete(asked.keys().next().value!); voice.send(askClock(ours), at, host, () => {})
  }
  let timer: ReturnType<typeof setInterval> | undefined
  function beat() {
    const t = clock(); if (t - lookedAt > 5e6) { lookedAt = t; join() }
    for (const [id, p] of programs) if (t > p.until) programs.delete(id); choose()
    if (session && t - askedAt > (answers.length < SOON ? .1e6 : 1e6)) { askedAt = t; ask() } say(t - saidAt > 1e6)
  }
  const begin = () => { if (ended) return; timer = setInterval(beat, 100); beat() }
  // A Mac lets several programs share the port only at the group's own address, Windows only at no address in particular.
  if (process.platform === 'win32') ear.bind(port, begin); else ear.bind(port, group, begin)
  return { now, stop() { if (ended) return; ended = true; clearInterval(timer); ear.close(); voice.close() } }
}
