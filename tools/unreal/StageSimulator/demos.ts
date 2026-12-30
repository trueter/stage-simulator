// The light programs of the stage page, for the app: app.ts packs this file and everything it needs into Content/Data/demos.js, and Source/StageSimulator/DemoPlayer runs it in the JavaScript engine of macOS or Windows.
import { ALL_IN_TURN, applyOpening, asLight, BANDS, createLimiter, createListener, createLivePlay, createTestBeat, inTurn, LASER_PATTERNS, PATTERN_MODES, planSong, PRESSES, run, SIGN_MODES, smooth, tentVideo, turnAt } from '@stage/lights'
import type { Note, Pixel, SongParts } from '@stage/lights'
import type { LivePlan, Program, Show } from '@stage/core'
import { readSong } from '../../rekordbox/song.ts'
import { struck } from '../../../events/prayer-grove/stages/prayer-tree/drum-sound.ts'
import * as stage from '../../../events/afrikaburn-2027/stages/why-not/show.ts' // app.ts puts that of another stage here for the stages under Fun

/** One light: what all its pixels have in common, and lists of what differs. at: the red channel of each pixel in a frame, or -1. */
export interface PackedLight { count: number; same: Record<string, unknown>; differ: Record<string, number[]>; at: number[] }

const show: Show = stage.show
/** What somebody can do with their hands at a stage, such as play a drum. */
const { hit } = stage as { hit?(which: number, colour: number[]): void }
/** For a stage that nobody plays live. The app has no buttons for it there. */
const NO_LIVE: LivePlan = { levels: [], moments: [], accents: [], moods: [], safe: show.programs[0] } as unknown as LivePlan, plan = show.live ?? NO_LIVE
const FADE = 2.5 // seconds that one program takes to turn into the next
const programs: Program[] = show.programs, order = inTurn(programs)

export const names = [ALL_IN_TURN, ...programs.map(p => p.name)]

let px: Pixel[] = [], at: number[] = [], buf = new Uint8Array(0), from = 0, to = 0, since = -Infinity, last = -Infinity
const spill = new Float32Array(24)
const tent = new Float32Array(11), tentBytes = new Uint8Array(tent.buffer) // what Tent in DemoScript.h holds
const now = new Float32Array(36), nowBytes = new Uint8Array(now.buffer) // LiveNow
const heard = new Float32Array(17 + BANDS + 8 + 7), heardBytes = new Uint8Array(heard.buffer), LONGEST = 160, SIGN = 16, HEARD = heardBytes.length + 3 * LONGEST + 2 * SIGN // Heard: numbers, then words
const look = new Float64Array(18), lookBytes = new Uint8Array(look.buffer) // and what Choices holds, in the same order
const lot = new Float64Array(11), lotBytes = new Uint8Array(lot.buffer), samples = new Float32Array(8192), sampleBytes = new Uint8Array(samples.buffer), LOT = lotBytes.length + sampleBytes.length // SoundLot
const limiter = createLimiter(), live = createLivePlay(plan, programs); let wasLive = false

const notes: Note[] = []; let told = 0, hits = 0, off = 0, source = 0, beatFrom = 0, song: ReturnType<typeof createTestBeat> | null = null
const listener = createListener(plan, live, n => { notes.push(n) }, between => { hits++; if (between) off++ })
/** Where sound comes from, in the order of SoundFrom in DemoScript.h. */
const SOURCES = ['', 'this computer', 'the microphone', 'the test beat'], MIC = 2, TEST = 3, RATE = 48_000

/** The song that rekordbox has taken apart, with the number that the app gave it, and the number of the one that leads the lights now, or 0. */
let saved: { number: number; song: SongParts } | null = null, leads = 0

function bytesOf(base64: string) {
  const all = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', out = new Uint8Array(Math.floor(base64.replace(/=+$/, '').length * 3 / 4)); let bits = 0, held = 0, n = 0
  for (let i = 0; i < base64.length && n < out.length; i++) { held = held << 6 | all.indexOf(base64[i]); bits += 6; if (bits >= 8) { bits -= 8; out[n++] = held >> bits; held &= (1 << bits) - 1 } }
  return out
}
/** Takes in the two files that rekordbox keeps about a song, as base64. number: what the app calls it from now on. Gives back how many chapters it has, 0 if rekordbox knows none. */
export function know(number: number, dat: string, ext: string): number {
  try { const song = readSong(bytesOf(dat), ext ? bytesOf(ext) : undefined); saved = { number, song }; return song.beats.length < 2 ? 0 : planSong(song).length } catch { saved = null; return 0 }
}
/** Lets the known song lead while it plays. The test beat is another song. */
function follow(number: number, second: number, clock: number) {
  const its = saved && saved.number === number && source && source !== TEST ? saved : null, now = its ? number : 0
  if (now !== leads) { leads = now; if (!its || !listener.know(its.song, 'rekordbox')) listener.forget(clock) }
  if (leads) listener.play(second, clock)
}

/** Writes words as the UTF-8 of C++, with a zero at the end. */
function write(words: string, frame: Uint8Array, at: number, size: number) { const bytes = unescape(encodeURIComponent(words)), n = Math.min(bytes.length, size - 1); for (let i = 0; i < size; i++) frame[at + i] = i < n ? bytes.charCodeAt(i) : 0 }

/** Takes the sound in that has come since the last frame. */
function hear(frame: Uint8Array, from: number, clock: number) {
  lotBytes.set(frame.subarray(from, from + lotBytes.length)); const [wanted, rate, count, ago, link, programs, bpm, beat, saidAgo, known, second] = lot
  if (wanted !== source) { listener.end(); song = null; leads = 0; source = wanted; if (source) listener.begin(SOURCES[source], clock, source === MIC); if (source === TEST) { song = createTestBeat(RATE); beatFrom = clock } }
  follow(known, second, clock); listener.takeLink(link > 0, clock); if (link > 0) listener.link({ programs, bpm, beat: beat < 0 ? null : beat }, clock - saidAgo)
  if (song) { const n = Math.min(samples.length, Math.round((clock - beatFrom) * RATE)); beatFrom += n / RATE; if (n > 0) listener.feed(song.next(n), RATE, clock) }
  else if (source && count > 0) { const at = from + lotBytes.length; sampleBytes.set(frame.subarray(at, at + count * 4)); listener.feed(samples.subarray(0, count), rate, clock - ago) }
}
/** Writes down for the debug view what is heard and what the lights do. */
function tell(frame: Uint8Array, at: number, clock: number) {
  const h = listener.heard, n = live.now, [words, wrong] = source ? listener.says(clock) : ['', false]
  if (h) heard.set([1, 20 * Math.log10(h.rms + 1e-6), +h.silent, h.sound.bass, h.sound.mid, h.sound.high, hits, h.follows, h.sure, h.strength, h.parts.loudness, h.parts.bass, h.parts.treble, h.gap]); else heard.set([0, -120, 0, 0, 0, 0, hits, 0, 0, 0, 0, 0, 0, 0])
  heard.set([+n.follows, +n.hears, limiter.lost], 14); if (h) heard.set(h.db, 17); else heard.fill(-120, 17, 17 + BANDS); for (let z = 0; z < 8; z++) heard[17 + BANDS + z] = spill[z * 3] + spill[z * 3 + 1] + spill[z * 3 + 2]
  const text = at + heardBytes.length, note = notes.shift(); heard[25 + BANDS] = listener.deaf(clock) ? 2 : +wrong; if (note) { heard[26 + BANDS] = ++told; heard[27 + BANDS] = +(note.who === 'hand') }
  heard[28 + BANDS] = +listener.linked; heard[29 + BANDS] = off
  const next = leads ? listener.next : null; heard[30 + BANDS] = +(listener.planned.length > 0); heard[31 + BANDS] = next ? next.bars : 0; write(next ? next.name : '', frame, text + 3 * LONGEST + SIGN, SIGN)
  frame.set(heardBytes, at); write(listener.linkSays(clock), frame, text + 2 * LONGEST + SIGN, LONGEST); write(words, frame, text, LONGEST); if (note) { write(note.what, frame, text + LONGEST, LONGEST); write(note.sign, frame, text + 2 * LONGEST, SIGN) }
}

export function begin(lights: PackedLight[]) {
  px = []; at = []
  const all = new Set<string>(); for (const l of lights) for (const k of [...Object.keys(l.same), ...Object.keys(l.differ)]) all.add(k) // not flatMap, which Windows' engine does not know
  const keys = [...all].sort()
  for (const l of lights) for (let i = 0; i < l.count; i++) {
    const p: Record<string, unknown> = {}; for (const k of keys) p[k] = k in l.differ ? l.differ[k][i] : l.same[k] // all in the same order: the engine is then twice as fast
    px.push(p as unknown as Pixel); at.push(l.at[i])
  }
  notes.length = 0; buf = new Uint8Array(px.length * 4); from = to = 0; since = -Infinity; wasLive = false
}

/** Somebody hits a drum. Its pixels know which one it is, and its colour. */
function strike(pad: number) { const its = px.map(p => p.data as { pad?: number; color?: number[] } | undefined).find(d => d?.pad === pad); if (its?.color) hit?.(pad, struck(its.color)) }

/** Fills a frame, with the channels as tools/bridge sends them, and after them what shows on the tent, how far playing live has come and what it hears. Behind that it finds what people have chosen, and new sound. choice: a number from names. t: seconds for the programs, which only go up or stand still. Gives back which program shows. */
export function draw(choice: number, t: number, frame: Uint8Array): number {
  const end = frame.length - LOT - lookBytes.length - HEARD; lookBytes.set(frame.subarray(end + HEARD, end + HEARD + lookBytes.length)); const [level, spirals, poles, wires, spread, logo, logoWay, edge, edgeWay, sign, clock, flashes, playing, pressed, value, ago, opens, theme] = look, worn = show.themes ? show.themes[theme] : undefined // clock: real seconds, however fast the programs run
  if (worn) live.wear(worn); if (playing > 0 && !wasLive) live.begin(programs[to].name)
  if (playing > 0) hear(frame, frame.length - LOT, clock); else if (wasLive) { listener.end(); listener.takeLink(false, clock); song = null; source = leads = 0 }
  if (pressed > PRESSES.length) strike(value); else if (pressed > 0) listener.press(PRESSES[pressed - 1], value, clock - ago)
  const next = choice > 0 ? choice - 1 : turnAt(order, clock); let video
  if (playing > 0) { live.step(clock); video = live.draw(px, level, buf, spill); from = to; since = clock - FADE } else {
    if (since === -Infinity) { from = to = next; since = clock - FADE } else if (next !== to) { from = to; to = next; since = clock === last ? clock - FADE : clock } // no time to fade while it stands still
    const k = Math.min(1, (clock - since) / FADE), m = k * k * (3 - 2 * k); video = tentVideo(programs[from], programs[to], m, t, worn?.paint)
    run(px, programs[from], programs[to], m, t, level, buf, spill, { spirals: PATTERN_MODES[spirals], poles: PATTERN_MODES[poles], t: wires, spread, sign: [{ mode: SIGN_MODES[logo], dir: logoWay }, { mode: SIGN_MODES[edge], dir: edgeWay }], signT: sign, paint: worn?.paint })
    if (opens >= 0 && show.opening) { applyOpening(px, show.opening, opens, buf, spill); video.strength *= smooth(...show.opening.tent, opens) }
  }
  last = clock; wasLive = playing > 0; video.strength *= limiter.apply(px, buf, spill, clock, flashes)
  const n = live.now; now.set([playing, n.level, n.look, n.moment, n.build, +n.building, +n.safe, +n.auto, n.bpm, +n.known, n.taps, n.beat, limiter.held, n.mood, n.since]); n.colours.forEach((c, i) => now.set(c, 15 + i * 3)); const L = playing > 0 ? live.laser(flashes) : null; now.set(L ? [LASER_PATTERNS.indexOf(L.pattern), L.beams, L.spread, L.tilt, L.turn, L.moved, L.rate, L.bright, ...L.colour.map(asLight)] : [-1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 24); now[35] = +(playing > 0 && n.dark); frame.set(nowBytes, end - nowBytes.length)
  tent.set(video.colours); tent[9] = video.strength; tent[10] = video.speed; frame.set(tentBytes, end - nowBytes.length - tentBytes.length); tell(frame, end, clock)
  for (let i = 0; i < px.length; i++) { const a = at[i]; if (a >= 0) { frame[a] = buf[i * 4]; frame[a + 1] = buf[i * 4 + 1]; frame[a + 2] = buf[i * 4 + 2] } }
  return to + 1
}
