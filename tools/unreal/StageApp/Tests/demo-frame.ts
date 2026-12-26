// The light demos without the app: asks the script for a frame as Source/StageApp/DemoPlayer does.
import vm from 'node:vm'
import { demoScript } from '../app.ts'

export const TENT_BYTES = 44, LIVE_BYTES = 52, CHOICE_BYTES = 128 // Tent, LiveNow and Choices in DemoScript.h
/** Takes away what JavaScript has learnt since 2017, because the engine of Windows does not know it. */
export const OLD = `for (const [its, names] of [[Array.prototype, 'flat flatMap at findLast findLastIndex toSorted toReversed toSpliced with'], [Object, 'fromEntries hasOwn groupBy'], [String.prototype, 'at matchAll replaceAll trimStart trimEnd'], [Object.getPrototypeOf(Uint8Array.prototype), 'at findLast findLastIndex toSorted toReversed with'], [Promise, 'allSettled any withResolvers']]) for (const name of names.split(' ')) delete its[name];`

/** In the order of Choices in DemoScript.h. */
export interface Choices { level: number; spirals: number; poles: number; wireTime: number; turn: number; logo: number; logoWay: number; edge: number; edgeWay: number; signTime: number; clock: number; flashes: number; live: number; pressed: number; value: number; ago: number }
/** In the order of LiveNow. */
const LIVE = ['on', 'level', 'look', 'moment', 'build', 'building', 'safe', 'auto', 'bpm', 'known', 'taps', 'beat', 'held'] as const

/** old: OLD, or nothing. */
export async function demoPlayer(size: number, windows = false, old = '') {
  const demos = vm.runInNewContext(`${old}${await demoScript(windows)};demos`)
  /** Nothing is chosen but for what is in more, and all clocks are alike. */
  return (choice: number, t: number, more: Partial<Choices> = {}) => {
    const frame = new Uint8Array(size + TENT_BYTES + LIVE_BYTES + CHOICE_BYTES), c: Choices = { level: 1, spirals: 0, poles: 0, wireTime: t, turn: .5, logo: 0, logoWay: 1, edge: 0, edgeWay: -1, signTime: t, clock: t, flashes: 3, live: 0, pressed: 0, value: 0, ago: 0, ...more }
    frame.set(new Uint8Array(new Float64Array([c.level, c.spirals, c.poles, c.wireTime, c.turn, c.logo, c.logoWay, c.edge, c.edgeWay, c.signTime, c.clock, c.flashes, c.live, c.pressed, c.value, c.ago]).buffer), size + TENT_BYTES + LIVE_BYTES)
    const shows: number = demos.draw(choice, t, frame), now = new Float32Array(frame.slice(size + TENT_BYTES, size + TENT_BYTES + LIVE_BYTES).buffer); return { live: Object.fromEntries(LIVE.map((k, i) => [k, now[i]])) as Record<typeof LIVE[number], number>, shows, lights: frame.slice(0, size), tent: new Float32Array(frame.slice(size, size + TENT_BYTES).buffer) }
  }
}
