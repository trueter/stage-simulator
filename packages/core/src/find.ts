// Finds lights by name, universe and DMX channel, and says whether two copies of a stage have the same patch.
import { universeParts } from './madmapper.ts'
import type { Fixture, Stage } from './types.ts'

/** The channels a light takes in one universe, from and to included. */
export interface Channels { universe: number; from: number; to: number }

/** All channels of a light. A strip that runs on into the next universe has one entry for each. */
export function channelsOf(f: Pick<Fixture, 'kind' | 'px' | 'channels' | 'universe' | 'address'>): Channels[] {
  if (f.kind !== 'line') return [{ universe: f.universe, from: f.address, to: f.address + f.channels - 1 }]
  return universeParts(f).map(({ universe, address, pixels }) => ({ universe, from: address, to: address + pixels * 3 - 1 }))
}

type Addressed = Parameters<typeof channelsOf>[0]
/** Where a light begins and ends, short: "17.169–300", or "2.361 to 3.150" across universes. */
export const channelText = (f: Addressed) => { const all = channelsOf(f), a = all[0], b = all.at(-1)!; return all.length > 1 ? `${a.universe}.${a.from} to ${b.universe}.${b.to}` : `${a.universe}.${a.from}${a.to > a.from ? `–${a.to}` : ''}` }
/** The same as a sentence says it: "universe 17, channels 169 to 300 (132 channels)". */
export function addressText(f: Addressed) {
  const all = channelsOf(f), a = all[0], b = all.at(-1)!, count = f.px > 1 ? ` (${f.channels} channels)` : ''
  return (all.length > 1 ? `universe ${a.universe}, channel ${a.from} to universe ${b.universe}, channel ${b.to}` : a.to > a.from ? `universe ${a.universe}, channels ${a.from} to ${a.to}` : `universe ${a.universe}, channel ${a.from}`) + count
}

const RGB = ['red', 'green', 'blue'], plural = (n: number) => `${n} channel${n === 1 ? '' : 's'}`
/** What the channels of a light do, in order; of a strip, those of every pixel. Shorter than its channels if the rest is not known. */
export const usesOf = (f: Pick<Fixture, 'kind' | 'uses' | 'channels'>) => f.kind === 'line' ? RGB : f.uses ?? (f.kind !== 'laser' && f.channels === 3 ? RGB : [])
export function usesText(f: Pick<Fixture, 'kind' | 'uses' | 'channels'>) {
  const uses = usesOf(f), open = f.channels - uses.length
  if (f.kind === 'line') return `3 channels each (${uses.join(', ')})`
  return uses.length ? `${plural(f.channels)}: ${uses.join(', ')}${open > 0 ? `, and ${open} not decided` : ''}` : `${plural(f.channels)} kept free, their use is not decided`
}
/** Which channel does what, for a single light or a machine: "10 red, 11 green, 12 blue". Empty for a strip, and if nothing is known. */
export const usesByChannel = (f: Pick<Fixture, 'kind' | 'uses' | 'channels' | 'address'>) => f.kind === 'line' ? '' : usesOf(f).map((use, i) => `${f.address + i} ${use}`).join(', ')

/** What a light is, in words. */
export function aboutLight(f: Fixture) {
  if (f.kind === 'line') return `${f.spiral ? 'LED spiral, centre to rim' : f.wrap ? `LED strip, ${f.wrap} turns${f.note ? '' : ' round the leg'}` : 'LED strip'}, ${f.len.toFixed(1)} m, ${f.px} pixels with ${usesText(f)}`
  return f.kind === 'laser' ? `Laser, ${usesText(f)}. Its controls are under Laser` : `${f.kind === 'machine' ? 'Machine without light' : 'One light'}, ${usesText(f)}`
}

/** Universe and first channel of one pixel of a light. */
export function pixelAddress(f: Pick<Fixture, 'kind' | 'px' | 'universe' | 'address'>, pixel: number) {
  if (f.kind !== 'line') return { universe: f.universe, address: f.address }
  const part = universeParts(f).findLast(p => pixel >= p.from)!; return { universe: part.universe, address: part.address + (pixel - part.from) * 3 }
}

type Test = (f: Fixture) => boolean
const words = (f: Fixture) => `${f.label} ${f.group} ${f.id}`.toLowerCase()
const inUniverse = (u: number): Test => f => channelsOf(f).some(c => c.universe === u), onChannel = (n: number, u?: number): Test => f => channelsOf(f).some(c => (u === undefined || c.universe === u) && n >= c.from && n <= c.to)

/**
 * The lights that fit what someone typed. Every word has to fit:
 * "u12" or "universe 12", "ch 100" or "channel 100", "12.100" for channel 100 in universe 12, a plain number for a universe or part of a name, and anything else for a part of the name or group.
 */
export function findFixtures(fixtures: Fixture[], query: string): Fixture[] {
  const text = query.toLowerCase().replace(/\b(?:universe|uni|u)\s*(\d+)\s*[,./:]?\s*(?:channel|chan|ch|c)\s*(\d+)/g, ' $1.$2 ').replace(/\b(?:universe|uni|u)\s*(\d+)/g, ' u$1 ').replace(/\b(?:channel|chan|ch|c)\s*(\d+)/g, ' c$1 ').replace(/(\d)\s*[./:]\s*(\d)/g, '$1.$2')
  const tests = text.split(/[\s,]+/).filter(Boolean).map((word): Test => {
    let m = /^(\d+)\.(\d+)$/.exec(word); if (m) return onChannel(+m[2], +m[1])
    m = /^u(\d+)$/.exec(word); if (m) return inUniverse(+m[1])
    m = /^c(\d+)$/.exec(word); if (m) return onChannel(+m[1])
    if (/^\d+$/.test(word)) return f => inUniverse(+word)(f) || new RegExp(`(^|\\D)0*${+word}(\\D|$)`).test(words(f))
    return f => words(f).includes(word)
  })
  return fixtures.filter(f => tests.every(t => t(f)))
}

/** A short key of the patch: the same lights with the same pixels at the same addresses, in the same order, have the same key. */
export function patchKey(st: Pick<Stage, 'fixtures'>) {
  let h = 0x811c9dc5; for (const f of st.fixtures) for (const c of `${f.id} ${f.universe}.${f.address} ${f.channels} ${f.px};`) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0
  return `${st.fixtures.length}-${h.toString(16).padStart(8, '0')}`
}
