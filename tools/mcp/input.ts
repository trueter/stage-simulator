// Puts the light data that the app receives into words and short tables, for agents.
import { channelsOf, rangeText, usesOf } from '@stage/core'
import type { Fixture, Stage } from '@stage/core'

interface Sender { who: string; priority?: number; quiet: number; rate?: number; packets: number; missing: number; twice: number; late: number; behind: number; steps: number; gap: number }
/** What the question "input" of StageControl.cpp gives back. Times in seconds. */
export interface Input { used: number; warnings: string[]; universes: { universe: number; channels: number; quiet: number; senders: Sender[]; /** In base64, only for universes that were asked for. */ light?: string; /** Seconds since each channel changed, or -1. */ still?: number[] }[] }

const ms = (seconds: number) => Math.round(seconds * 1000)
/** With one digit: the app's numbers can end in 0000000000003. */
const fromTo = (all: number[]) => { const [low, high] = [Math.min(...all), Math.max(...all)].map(v => Math.round(v * 10) / 10); return low === high ? `${low}` : `${low} to ${high}` }

/** Who sends what. Universes that come from the same sender are one entry. */
export function inputSays({ used, warnings, universes }: Input) {
  const by = new Map<string, { number: number; s: Sender; channels: number }[]>()
  for (const u of universes) for (const s of u.senders) { const key = `${s.who} ${s.priority} ${s.quiet < 2}`; by.set(key, [...by.get(key) ?? [], { number: u.universe, s, channels: u.channels }]) }
  const sum = (all: { s: Sender }[], what: 'missing' | 'twice' | 'late') => all.reduce((n, { s }) => n + s[what], 0), most = (all: { s: Sender }[], what: 'behind' | 'gap' | 'steps') => Math.max(...all.map(({ s }) => s[what]))
  return {
    universesUsed: used, universesArriving: rangeText(universes.filter(u => u.quiet < 2).map(u => u.universe)) || 'none', warnings,
    senders: [...by.values()].map(all => {
      const { who, priority } = all[0].s, rates = all.flatMap(({ s }) => s.rate ?? []), old = sum(all, 'twice') + sum(all, 'late')
      return { who, priority, universes: rangeText(all.map(a => a.number)), stopped: all[0].s.quiet >= 2 || undefined, channels: fromTo(all.map(a => a.channels)), packetsPerSecond: rates.length ? fromTo(rates) : 'not known yet', missing: sum(all, 'missing'), twice: sum(all, 'twice'), late: sum(all, 'late'), latestCopyMs: old ? ms(most(all, 'behind')) : undefined, stepsBehind: old ? most(all, 'steps') : undefined, longestGapMs: ms(most(all, 'gap')) }
    }),
  }
}

/** The values of a universe, light by light. Only: just this light. */
export function lightOf(st: Stage, input: Input, universe: number, within: number, only?: Fixture) {
  const u = input.universes.find(one => one.universe === universe), light = Buffer.from(u?.light ?? '', 'base64'), known = new Set<number>()
  if (!u) return { universe, arrives: false, lights: [], changed: '' }
  const lights = st.fixtures.flatMap(f => channelsOf(f).filter(c => c.universe === universe).map(c => {
    for (let n = c.from; n <= c.to; n++) known.add(n)
    const its = { id: f.id, name: f.label, from: c.from, to: c.to }, uses = usesOf(f), channels = Array.from({ length: c.to - c.from + 1 }, (_, i) => c.from + i)
    if (f.kind !== 'line') return { f, its: { ...its, channels: Object.fromEntries(channels.map((n, i) => [`${n} ${uses[i] ?? 'not decided'}`, light[n - 1]])) as Record<string, number> } }
    const colours = channels.filter((_, i) => i % 3 === 0).map(n => `#${light.toString('hex', n - 1, n + 2)}`), before = (channelsOf(f).filter(o => o.universe < universe).reduce((n, o) => n + o.to - o.from + 1, 0)) / 3, runs: string[] = [] // a strip may begin in the universe before
    for (let i = 0; i < colours.length;) { let to = i; while (colours[to + 1] === colours[i]) to++; runs.push(`${before + i + 1}${to > i ? ` to ${before + to + 1}` : ''} ${colours[i]}`); i = to + 1 }
    return { f, its: { ...its, pixels: runs.join(', ') } }
  })).filter(({ f }) => !only || f === only).map(({ its }): { id: string; name: string; from: number; to: number; channels?: Record<string, number>; pixels?: string } => its)
  const mine = (n: number) => !only || lights.some(l => n >= l.from && n <= l.to), stray = Array.from(light.keys()).filter(i => light[i] && !known.has(i + 1)).map(i => i + 1)
  return { universe, arrives: u.quiet < 2, lights, aboveZeroWithoutALight: only || !stray.length ? undefined : rangeText(stray), changed: rangeText((u.still ?? []).flatMap((s, i) => s >= 0 && s <= within && mine(i + 1) ? [i + 1] : [])) }
}

/** What a recording shows, universe by universe and sender by sender. */
export function recordingSays(csv: string, most = 12) {
  const rows = csv.trim().split('\n').slice(1).map(line => { const [, numbers, who, light] = /^([^"]*),"((?:[^"]|"")*)",(.*)$/.exec(line)!, [at, universe, sequence, became, shown, behind, lost] = numbers.split(','); return { at: +at, universe: +universe, sequence: +sequence, became, shown: shown === '1', behind: +behind, lost: +lost, who: who.replaceAll('""', '"'), light } })
  const by = Map.groupBy(rows, r => `${String(r.universe).padStart(5, '0')} ${r.who}`)
  return {
    packets: rows.length,
    universes: [...by].sort(([a], [b]) => a < b ? -1 : 1).map(([, all]) => {
      const taken = all.filter(r => r.shown), late = all.filter(r => r.became === 'late'), twice = all.filter(r => r.became === 'twice'), changed = new Set<number>()
      const trouble = all.flatMap(r => [...(r.lost ? [`at ${Math.round(r.at)} ms ${r.lost} missing`] : []), ...(r.became === 'new' ? [] : [`at ${Math.round(r.at)} ms number ${r.sequence} came ${r.became}, ${Math.round(r.behind)} ms late`])])
      taken.forEach((r, i) => { const before = taken[i - 1]?.light; if (before && r.light !== before) for (let c = 0; c < r.light.length; c += 2) if (r.light.slice(c, c + 2) !== before.slice(c, c + 2)) changed.add(c / 2 + 1) })
      return {
        universe: all[0].universe, sender: all[0].who, shown: taken.length, missing: Math.max(0, all.reduce((n, r) => n + r.lost, 0) - late.length), twice: twice.length, late: late.length, latestMs: Math.max(0, ...late.map(r => r.behind), ...twice.map(r => r.behind)), longestGapMs: Math.round(Math.max(0, ...taken.slice(1).map((r, i) => r.at - taken[i].at))),
        ...(trouble.length ? { trouble: trouble.length > most ? [...trouble.slice(0, most), `and ${trouble.length - most} more`] : trouble } : {}), ...(all.some(r => r.light) ? { changed: rangeText([...changed].sort((a, b) => a - b)) || 'none' } : {}),
      }
    }),
  }
}

/** The same for reading: the wanted universes one by one, or without any the 8 with the most trouble, and the others added up for each sender. */
export function recordingInShort({ packets, universes }: ReturnType<typeof recordingSays>, wanted: number[] = []) {
  const wrong = (u: typeof universes[number]) => u.missing + u.twice + u.late, close = new Set(wanted.length ? universes.filter(u => wanted.includes(u.universe)) : universes.toSorted((a, b) => wrong(b) - wrong(a)).slice(0, 8)), rest = Map.groupBy(universes.filter(u => !close.has(u)), u => u.sender)
  const sum = (all: typeof universes, what: 'shown' | 'missing' | 'twice' | 'late') => all.reduce((n, u) => n + u[what], 0), most = (all: typeof universes, what: 'latestMs' | 'longestGapMs') => Math.max(...all.map(u => u[what]))
  return {
    packets, universes: universes.filter(u => close.has(u)),
    ...(rest.size ? { others: [...rest].map(([sender, all]) => ({ sender, universes: rangeText([...new Set(all.map(u => u.universe))]), shown: sum(all, 'shown'), missing: sum(all, 'missing'), twice: sum(all, 'twice'), late: sum(all, 'late'), latestMs: most(all, 'latestMs'), longestGapMs: most(all, 'longestGapMs') })) } : {}),
  }
}
