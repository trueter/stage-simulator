// The light demos without the app: asks the script for a frame as Source/StageSimulator/DemoPlayer does.
import vm from 'node:vm'
import { demoScript } from '../app.ts'
import type { Where } from '../places.ts'

export const TENT_BYTES = 44, LIVE_BYTES = 144, HEARD_BYTES = 736, CHOICE_BYTES = 144, SOUND_BYTES = 88 + 8192 * 4 // Tent, LiveNow, Heard, Choices and SoundLot in DemoScript.h
/** Takes away what JavaScript has learnt since 2017, because the engine of Windows does not know it. */
export const OLD = `for (const [its, names] of [[Array.prototype, 'flat flatMap at findLast findLastIndex toSorted toReversed toSpliced with'], [Object, 'fromEntries hasOwn groupBy'], [String.prototype, 'at matchAll replaceAll trimStart trimEnd'], [Object.getPrototypeOf(Uint8Array.prototype), 'at findLast findLastIndex toSorted toReversed with'], [Promise, 'allSettled any withResolvers']]) for (const name of names.split(' ')) delete its[name];`

/** In the order of Choices in DemoScript.h. */
export interface Choices { level: number; spirals: number; poles: number; wireTime: number; turn: number; logo: number; logoWay: number; edge: number; edgeWay: number; signTime: number; clock: number; flashes: number; live: number; pressed: number; value: number; ago: number; opens: number; /** A place in themes. */ theme: number }
/** In the order of LiveNow. */
const LIVE = ['on', 'level', 'look', 'moment', 'build', 'building', 'safe', 'auto', 'bpm', 'known', 'taps', 'beat', 'held', 'mood', 'since', 'red', 'green', 'blue', 'red2', 'green2', 'blue2', 'red3', 'green3', 'blue3', 'pattern', 'beams', 'spread', 'tilt', 'turn', 'moved', 'rate', 'bright', 'laserRed', 'laserGreen', 'laserBlue', 'dark'] as const

/** In the order of Heard, up to the bands. */
const HEARD = ['arrives', 'loud', 'silent', 'bass', 'middle', 'treble', 'kicks', 'bpm', 'sure', 'strength', 'loudness', 'low', 'high', 'gap', 'follows', 'moves', 'lost'] as const
/** The next sound, as in SoundLot. from: a place in SoundFrom. */
export interface Sound { from: number; rate?: number; samples?: Float32Array; ago?: number; /** As in LinkNow: beat -1 for none. */ link?: { programs: number; bpm: number; beat: number; ago?: number }; /** The number of a known song, and where in it. */ song?: [number, number] }

/** old: OLD, or nothing. where: another stage than Why Not. */
export async function demoPlayer(size: number, windows = false, old = '', where?: Where) {
  const demos = vm.runInNewContext(`${old}${await demoScript(windows, where)};demos`)
  /** Nothing is chosen but for what is in more, and all clocks are alike. */
  const draw = (choice: number, t: number, more: Partial<Choices> = {}, sound: Sound = { from: 0 }) => {
    const frame = new Uint8Array(size + TENT_BYTES + LIVE_BYTES + HEARD_BYTES + CHOICE_BYTES + SOUND_BYTES), c: Choices = { level: 1, spirals: 0, poles: 0, wireTime: t, turn: .5, logo: 0, logoWay: 1, edge: 0, edgeWay: -1, signTime: t, clock: t, flashes: 3, live: 0, pressed: 0, value: 0, ago: 0, opens: -1, theme: 0, ...more }
    frame.set(new Uint8Array(new Float64Array([c.level, c.spirals, c.poles, c.wireTime, c.turn, c.logo, c.logoWay, c.edge, c.edgeWay, c.signTime, c.clock, c.flashes, c.live, c.pressed, c.value, c.ago, c.opens, c.theme]).buffer), size + TENT_BYTES + LIVE_BYTES + HEARD_BYTES)
    const { from, rate = 48_000, samples = new Float32Array(0), ago = 0, link, song = [0, 0] } = sound, lot = size + TENT_BYTES + LIVE_BYTES + HEARD_BYTES + CHOICE_BYTES; frame.set(new Uint8Array(new Float64Array([from, rate, samples.length, ago, +!!link, link?.programs ?? 0, link?.bpm ?? 0, link?.beat ?? -1, link?.ago ?? 0, ...song]).buffer), lot); frame.set(new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength), lot + 88)
    const shows: number = demos.draw(choice, t, frame), now = new Float32Array(frame.slice(size + TENT_BYTES, size + TENT_BYTES + LIVE_BYTES).buffer); const at = size + TENT_BYTES + LIVE_BYTES, hears = new Float32Array(frame.slice(at, at + 224).buffer), words = (from: number, long: number) => Buffer.from(frame.slice(at + from, at + from + long)).toString().split('\0')[0]
    return { heard: { ...Object.fromEntries(HEARD.map((k, i) => [k, hears[i]])) as Record<typeof HEARD[number], number>, bands: hears.slice(17, 41), zones: hears.slice(41, 49), trouble: hears[49], told: hears[50], byHand: hears[51], linked: hears[52], between: hears[53], known: hears[54], nextIn: hears[55], words: words(224, 160), what: words(384, 160), sign: words(544, 16), linkWords: words(560, 160), next: words(720, 16) }, live: Object.fromEntries(LIVE.map((k, i) => [k, now[i]])) as Record<typeof LIVE[number], number>, shows, lights: frame.slice(0, size), tent: new Float32Array(frame.slice(size, size + TENT_BYTES).buffer) }
  }
  /** As DemoScript::Know. */
  const know = (number: number, dat: Buffer, ext?: Buffer): number => demos.know(number, dat.toString('base64'), ext?.toString('base64') ?? '')
  return Object.assign(draw, { know })
}
