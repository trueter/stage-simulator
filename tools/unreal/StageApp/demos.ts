// The light programs of the stage page, for the app: app.ts packs this file and everything it needs into Content/Data/demos.js, and Source/StageApp/DemoPlayer runs it in the JavaScript engine of macOS or Windows.
import { byName, createLimiter, createLivePlay, PATTERN_MODES, PRESSES, run, SIGN_MODES, tentVideo } from '@stage/lights'
import type { Pixel } from '@stage/lights'
import { show } from '../../../events/afrikaburn-2027/stages/why-not/show.ts'

/** One light: what all its pixels have in common, and lists of what differs. at: the red channel of each pixel in a frame, or -1. */
export interface PackedLight { count: number; same: Record<string, unknown>; differ: Record<string, number[]>; at: number[] }

const LONG = 24, FADE = 2.5 // seconds: how long each program plays when all come in turn, and how long one takes to turn into the next
const NOT_A_SHOW = new Set(['Pixel test', 'Lights off']), programs = show.programs // these two only play when somebody picks them, or in the demo flight
const inTurn = programs.map((_, i) => i).filter(i => !NOT_A_SHOW.has(programs[i].name))

export const names = ['All in turn', ...programs.map(p => p.name)]

let px: Pixel[] = [], at: number[] = [], buf = new Uint8Array(0), from = 0, to = 0, since = -Infinity, last = -Infinity
const spill = new Float32Array(24)
const tent = new Float32Array(11), tentBytes = new Uint8Array(tent.buffer) // what Tent in DemoScript.h holds
const now = new Float32Array(13), nowBytes = new Uint8Array(now.buffer) // LiveNow
const look = new Float64Array(16), lookBytes = new Uint8Array(look.buffer) // and what Choices holds, in the same order
const limiter = createLimiter(), live = createLivePlay(show.live!, programs); let wasLive = false

export function begin(lights: PackedLight[]) {
  px = []; at = []
  const all = new Set<string>(); for (const l of lights) for (const k of [...Object.keys(l.same), ...Object.keys(l.differ)]) all.add(k) // not flatMap, which Windows' engine does not know
  const keys = [...all].sort()
  for (const l of lights) for (let i = 0; i < l.count; i++) {
    const p: Record<string, unknown> = {}; for (const k of keys) p[k] = k in l.differ ? l.differ[k][i] : l.same[k] // all in the same order: the engine is then twice as fast
    px.push(p as unknown as Pixel); at.push(l.at[i])
  }
  buf = new Uint8Array(px.length * 4); from = to = 0; since = -Infinity; wasLive = false
}

/** Fills a frame, with the channels as tools/bridge sends them, and after them what shows on the tent and how far playing live has come. Behind that it finds what people have chosen. choice: a number from names. t: seconds for the programs, which only go up or stand still. Gives back which program shows. */
export function draw(choice: number, t: number, frame: Uint8Array): number {
  const end = frame.length - lookBytes.length; lookBytes.set(frame.subarray(end)); const [level, spirals, poles, wires, spread, logo, logoWay, edge, edgeWay, sign, clock, flashes, playing, pressed, value, ago] = look // clock: real seconds, however fast the programs run
  if (playing > 0 && !wasLive) live.begin(programs[to].name)
  if (pressed > 0) live.press(PRESSES[pressed - 1], value, clock - ago)
  const next = choice > 0 ? choice - 1 : inTurn[Math.floor(clock / LONG) % inTurn.length]; let video
  if (playing > 0) { live.step(clock); video = live.draw(px, level, buf, spill); from = to = Math.max(0, byName(programs, live.now.program)); since = clock - FADE } else {
    if (since === -Infinity) { from = to = next; since = clock - FADE } else if (next !== to) { from = to; to = next; since = clock === last ? clock - FADE : clock } // no time to fade while it stands still
    const k = Math.min(1, (clock - since) / FADE), m = k * k * (3 - 2 * k); video = tentVideo(programs[from], programs[to], m, t)
    run(px, programs[from], programs[to], m, t, level, buf, spill, { spirals: PATTERN_MODES[spirals], poles: PATTERN_MODES[poles], t: wires, spread, sign: [{ mode: SIGN_MODES[logo], dir: logoWay }, { mode: SIGN_MODES[edge], dir: edgeWay }], signT: sign })
  }
  last = clock; wasLive = playing > 0; video.strength *= limiter.apply(px, buf, spill, clock, flashes)
  const n = live.now; now.set([playing, n.level, n.look, n.moment, n.build, +n.building, +n.safe, +n.auto, n.bpm, +n.known, n.taps, n.beat, limiter.held]); frame.set(nowBytes, end - nowBytes.length)
  tent.set(video.colours); tent[9] = video.strength; tent[10] = video.speed; frame.set(tentBytes, end - nowBytes.length - tentBytes.length)
  for (let i = 0; i < px.length; i++) { const a = at[i]; if (a >= 0) { frame[a] = buf[i * 4]; frame[a + 1] = buf[i * 4 + 1]; frame[a + 2] = buf[i * 4 + 2] } }
  return to + 1
}
