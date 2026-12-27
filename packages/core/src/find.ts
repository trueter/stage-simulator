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
export const channelText = (f: Parameters<typeof channelsOf>[0]) => { const all = channelsOf(f), a = all[0], b = all.at(-1)!; return all.length > 1 ? `${a.universe}.${a.from} to ${b.universe}.${b.to}` : `${a.universe}.${a.from}–${a.to}` }

/** What a light is, in words. */
export function aboutLight(f: Fixture) {
  if (f.kind === 'line') return `${f.spiral ? 'LED spiral, centre to rim' : f.wrap ? `LED strip, ${f.wrap} turns${f.note ? '' : ' round the leg'}` : 'LED strip'}, ${f.len.toFixed(1)} m, ${f.px} pixels`
  return f.kind === 'laser' ? `Laser, ${f.channels} channels. Its controls are under Laser` : `One light, ${f.channels} channels`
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
