// A program with Ableton Link that is not there, for the tests: it tells its tempo as rekordbox would, but only to this computer, at an address and a port of its own, so that no real program hears it.
import dgram from 'node:dgram'
import { randomBytes } from 'node:crypto'
import type { Timeline } from './link.ts'
import { answerClock, tell } from './packets.ts'

const HERE = '127.0.0.1'
export async function fakeSession(bpm: number, group = '239.255.76.78') {
  const id = randomBytes(8).toString('hex'), session = randomBytes(8).toString('hex'), clock = () => (performance.timeOrigin + performance.now()) * 1000, zero = clock() - 5e6 // the session's clock begins five seconds back
  const voice = dgram.createSocket('udp4'), door = dgram.createSocket('udp4'), free = dgram.createSocket('udp4'); let line: Timeline = { long: 60e6 / bpm, beat: 0, at: 0 }, there = true, asks = 0
  const open = (s: dgram.Socket) => new Promise<number>(done => { s.bind(0, HERE, () => { done(s.address().port) }) })
  const port = await open(free); await new Promise<void>(done => { free.close(done) }); const answers = await open(door); await open(voice); voice.setMulticastInterface(HERE)
  door.on('message', (p, from) => { asks++; if (there) door.send(answerClock(p, session, clock() - zero), from.port, from.address) })
  const say = (kind = 1) => { voice.send(tell({ id, session, timeline: line, port: answers, kind }), port, group) }, timer = setInterval(() => { if (there) say() }, 50); say()
  const beats = (theirs: number) => line.beat + (theirs - line.at) * 1e6 / line.long
  return {
    group, port,
    /** How often somebody asked for the clock. */
    get asks() { return asks },
    /** Where the bar is, 0 to 4, at a time of Date.now(). A computer may set that clock while the test runs, so what is between the two clocks is looked up each time. */
    beat: (at: number) => (beats(clock() - (Date.now() - at) * 1000 - zero) / 1e6 % 4 + 4) % 4,
    tempo(v: number) { const at = clock() - zero; line = { beat: beats(at), at, long: 60e6 / v }; say() },
    /** Says goodbye, or just falls silent. */
    leave(politely = true) { there = false; if (politely) say(3) },
    stop() { clearInterval(timer); voice.close(); door.close() },
  }
}
