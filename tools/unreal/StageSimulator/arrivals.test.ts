import assert from 'node:assert/strict'
import { test } from 'node:test'
import { arrivingText, channelSays, channelsOf, createArrivals, rangeText, usesByChannel, warningsOf, whoSends } from '@stage/core'
import type { Arriving, Fixture } from '@stage/core'
import { lightList } from '../../bridge/light-list.ts'
import { recordingSays } from '../../mcp/input.ts'
import { clang, program } from './Tests/processor.ts'

const { built } = await lightList('afrikaburn-2027', 'why-not'), all = [...new Set(built.fixtures.flatMap(f => channelsOf(f).map(c => c.universe)))].sort((a, b) => a - b)
type Sent = { t: number; protocol?: 'artnet' | 'sacn'; universe?: number; sequence: number; sender?: string; priority?: number; from?: string; port?: number; here?: boolean; socket?: number; channels?: number; value?: number }

/** The page's side: takes packets, and says at the end what there is. */
function counted(packets: Sent[], until: number, lights: Fixture[] = built.fixtures) {
  const came = createArrivals(all), took = packets.map(p => {
    const sacn = p.protocol !== 'artnet', name = sacn ? p.sender ?? 'MAD' : '', packet: Arriving = { protocol: p.protocol ?? 'sacn', universe: p.universe ?? 1, sequence: p.sequence, data: new Uint8Array(p.channels ?? 512).fill(p.value ?? 0), name, sender: name, priority: sacn ? p.priority ?? 100 : -1 }
    return came.take(packet, { from: p.from ?? '10.0.0.2', port: p.port ?? 6454, here: p.here ?? true, socket: p.socket ?? 0 }, p.t)
  }), now = came.look(until); return { took, now, warnings: warningsOf(now, lights) }
}
/** So many packets of a universe, evenly. */
const steady = (count: number, more: Partial<Sent> = {}, apart = .025, from = 100) => Array.from({ length: count }, (_, i): Sent => ({ sequence: (more.protocol === 'artnet' ? i % 255 + 1 : i & 255), t: from + i * apart, ...more }))
const only = (r: ReturnType<typeof counted>, universe = 1) => r.now.find(u => u.number === universe)!.senders[0], about = (r: ReturnType<typeof counted>) => r.warnings.map(w => w.about)

const everywhere = all.flatMap(universe => steady(200, { universe })).sort((a, b) => a.t - b.t), END = 105
const CASES: Record<string, Sent[]> = {
  'all is well': everywhere,
  'every tenth is missing': steady(200).filter((_, i) => i % 10 !== 3),
  'copies over Wi-Fi': [...steady(200), ...steady(200).filter((_, i) => i % 2 === 0).map(p => ({ ...p, t: p.t + .116 }))].sort((a, b) => a.t - b.t),
  'one packet on two sockets': steady(200).flatMap(p => [p, { ...p, t: p.t + .0001, socket: 1 }]),
  'one universe with its light': steady(60, { universe: 3, channels: 4 }).map((p, i) => ({ ...p, value: i })), 'every fifth comes late': steady(200).map((p, i) => i % 5 === 2 ? { ...p, t: p.t + .06 } : p).sort((a, b) => a.t - b.t),
  'two programs': [...steady(200, { value: 9 }), ...steady(200, { sender: 'a desk', here: false, priority: 150 }, .025, 100.01)].sort((a, b) => a.t - b.t),
  'two that send Art-Net': [...steady(200, { protocol: 'artnet' }), ...steady(200, { protocol: 'artnet', port: 7000 }, .025, 100.01)].sort((a, b) => a.t - b.t),
  'Art-Net all in one count': steady(200, { protocol: 'artnet' }).map((p, i) => ({ ...p, sequence: i * 62 % 255 + 1 })), 'Art-Net without a count': steady(200, { protocol: 'artnet', sequence: 0 }), 'Art-Net with one number': steady(200, { protocol: 'artnet', sequence: 7 }),
  'Art-Net late and missing': [...steady(300, { protocol: 'artnet' }, .016).filter((_, i) => i % 20 !== 9), ...steady(300, { protocol: 'artnet' }, .016).filter((_, i) => i > 50 && i % 10 === 0).map(p => ({ ...p, t: p.t + .05 }))].sort((a, b) => a.t - b.t),
  'Art-Net copies from the start': [...steady(200, { protocol: 'artnet' }), ...steady(200, { protocol: 'artnet' }).map(p => ({ ...p, t: p.t + .11 }))].sort((a, b) => a.t - b.t), 'Art-Net in steps of 128, with copies': [...steady(200, { protocol: 'artnet' }), ...steady(200, { protocol: 'artnet' }).map(p => ({ ...p, t: p.t + .11 }))].map(p => ({ ...p, sequence: p.sequence * 128 % 255 + 1 })).sort((a, b) => a.t - b.t),
  'light where none is': [...steady(100, { universe: 900, value: 3 }), ...steady(100, { value: 3 })].sort((a, b) => a.t - b.t), 'too short': steady(100, { universe: all[1], channels: 24, value: 1 }),
  'it starts again': [...steady(100), ...steady(100, {}, .025, 102.5).map(p => ({ ...p, sequence: p.sequence + 5 & 255 }))], 'it stops': steady(60), 'a slow one': steady(5, {}, 1), nothing: [],
  'nine programs, one after the other': Array.from({ length: 9 }, (_, n) => steady(5, { sender: `program ${n}` }, .025, 100 + n * .2)).flat(), 'more universes than anybody has': Array.from({ length: 300 }, (_, n) => ({ t: 100 + n / 100, universe: 1000 + n, sequence: 1, value: 1 })),
}

test('the numbers say what went wrong on the way', () => {
  const is = (name: string, until = END) => counted(CASES[name], until)
  const well = is('all is well'); assert.deepEqual(well.warnings, []); const s = only(well); assert.equal(s.rate, 40); assert.deepEqual([s.packets, s.missing, s.twice, s.late], [200, 0, 0, 0]); assert.ok(Math.abs(s.gap - .025) < 1e-6)
  const some = is('every tenth is missing'); assert.equal(only(some).missing, 20); assert.ok(about(some).includes('missing')); assert.match(some.warnings.find(w => w.about === 'missing')!.says, /^10 % of all packets .* universe 1\.$/)
  const copies = is('copies over Wi-Fi'), c = only(copies); assert.deepEqual([c.packets, c.missing, c.twice, c.late, c.steps], [200, 0, 100, 0, 4]); assert.ok(Math.abs(c.behind - .116) < 1e-6); assert.match(copies.warnings.find(w => w.about === 'twice')!.says, /up to 116 ms/); assert.equal(copies.took.filter(Boolean).length, 200)
  const twoSockets = only(is('one packet on two sockets')); assert.deepEqual([twoSockets.packets, twoSockets.twice], [200, 0], 'our own sockets are no fault of the network')
  const late = is('every fifth comes late'), l = only(late); assert.deepEqual([l.packets, l.missing, l.twice, l.late], [160, 0, 0, 40]); assert.ok(about(late).includes('late')); assert.ok(l.behind > .03 && l.behind < .04, 'since the next one came')
  const two = is('two programs').warnings[0]; assert.equal(two.about, 'senders'); assert.match(two.says, /"MAD" on this computer with priority 100 and sACN from "a desk" on another computer, 10\.0\.0\.2 with priority 150.*highest priority/); assert.equal(is('two that send Art-Net').warnings[0].about, 'senders')
  for (const name of ['Art-Net all in one count', 'Art-Net without a count', 'Art-Net with one number']) { const a = only(is(name)); assert.deepEqual([a.packets, a.missing, a.twice, a.late], [200, 0, 0, 0], name) }
  const start = is('Art-Net copies from the start'), copied = only(start); assert.ok(copied.twice >= 190 && copied.missing === 0 && copied.late === 0 && copied.packets < 210, JSON.stringify(copied)); assert.ok(about(start).includes('twice')); assert.ok(Math.abs(copied.behind - .11) < 1e-6)
  const steps = only(is('Art-Net in steps of 128, with copies')); assert.deepEqual([steps.missing, steps.twice, steps.late], [0, 0, 0])
  assert.match(is('two that send Art-Net').warnings[0].says, /Art-Net from this computer, port 6454 and Art-Net from this computer, port 7000/)
  const art = only(is('Art-Net late and missing')); assert.ok(art.missing > 5 && art.twice > 10, JSON.stringify(art))
  const none = is('light where none is', 102.5).warnings.find(w => w.about === 'no light')!; assert.deepEqual(none.universes.at(-1), 900)
  assert.ok(about(is('too short', 102.5)).includes('short')); assert.equal(only(is('it starts again')).missing, 0); assert.deepEqual(is('it stops').warnings, [], 'the panel says by itself that nothing arrives')
  assert.equal(only(is('a slow one')).missing, 0); assert.equal(is('nine programs, one after the other').now[0].senders.length, 8); assert.equal(is('more universes than anybody has').now.length, 200)
})

test('numbers in a row are said together', () => { for (const [numbers, text] of [[[1], '1'], [[1, 2], '1 and 2'], [[1, 2, 3], '1 to 3'], [[1, 2, 3, 4, 5, 7, 9], '1 to 5, 7 and 9'], [[1, 2, 4, 5, 6], '1, 2 and 4 to 6']] as const) assert.equal(rangeText([...numbers]), text) })

test('the app counts as the bridge does, and says the same', { skip: !clang && 'needs clang++' }, t => {
  const app = program(t, 'arrivals'), lights = built.fixtures.map(f => ['light', f.label, usesByChannel(f), +(f.kind === 'laser'), f.px, ...channelsOf(f).flatMap(c => [c.universe, c.from, c.to])].join('\t')), number = (v: number) => ` ${v.toFixed(3)}`
  for (const [name, packets] of Object.entries(CASES)) for (const until of [102.51, END, 109.99, 112.3]) {
    const sent = packets.filter(p => p.t < until), page = counted(sent, until)
    const lines = sent.map(p => { const sacn = p.protocol !== 'artnet'; return ['packet', p.t, p.protocol ?? 'sacn', p.universe ?? 1, p.sequence, sacn ? p.sender ?? 'MAD' : '', sacn ? p.priority ?? 100 : -1, p.from ?? '10.0.0.2', p.port ?? 6454, +(p.here ?? true), p.socket ?? 0, p.channels ?? 512, p.value ?? 0].join('\t') })
    const said = app.run([], [...lights, ...lines, `look\t${until}`].join('\n') + '\n').toString().split(/\r?\n/) // Windows ends a line with two characters
    assert.deepEqual(said.slice(0, sent.length), page.took.map(took => String(+took)), name)
    const ours = page.now.map(u => `u${u.number}${[u.size, u.quiet, u.data.reduce((a, b) => a + b, 0), u.still[0], u.still[511]].map(number).join('')}${u.senders.map(s => ` [${whoSends(s, u.senders)}${[s.priority, s.quiet, s.rate, s.packets, s.missing, s.twice, s.late, s.behind, s.steps, s.gap].map(number).join('')}]`).join('')}; `).join('') + page.warnings.map(w => `${w.about}: ${w.says}; `).join('') + arrivingText(page.now, 62)
    assert.equal(said[sent.length], ours, `${name}, second ${until}`); assert.equal(+said[sent.length + 1], sent.length - (name === 'one packet on two sockets' ? sent.filter(p => p.socket).length : name === 'more universes than anybody has' ? Math.max(0, sent.length - 200) : 0), `${name}: the recording has every packet`)
    const tape = recordingSays(said.slice(sent.length + 2).join('\n')).universes, sum = (what: 'shown' | 'twice' | 'late') => tape.reduce((n, u) => n + u[what], 0); assert.equal(sum('shown'), page.took.filter(Boolean).length); if (until === END) assert.deepEqual([sum('twice'), sum('late')], [page.now.reduce((n, u) => n + u.senders.reduce((m, s) => m + s.twice, 0), 0), page.now.reduce((n, u) => n + u.senders.reduce((m, s) => m + s.late, 0), 0)], name)
    if (name === 'one universe with its light' && until === END) assert.equal(tape[0].changed, '1 to 4')
  }
})

test('every channel is said as on the page', { skip: !clang && 'needs clang++' }, t => {
  const ask = all.flatMap(u => Array.from({ length: 512 }, (_, i) => [u, i + 1] as const)), lights = built.fixtures.map(f => ['light', f.label, usesByChannel(f), +(f.kind === 'laser'), f.px, ...channelsOf(f).flatMap(c => [c.universe, c.from, c.to])].join('\t'))
  const said = program(t, 'arrivals').run([], [...lights, ...ask.map(([u, c]) => `channel\t${u}\t${c}`)].join('\n') + '\n').toString().trim().split(/\r?\n/); assert.equal(said.length, ask.length)
  ask.forEach(([u, c], i) => assert.equal(said[i], channelSays(built.fixtures, u, c, 7))) // one by one: a comparison of all 32,000 lines takes minutes to print
  const strip = built.fixtures.find(f => f.kind === 'line' && channelsOf(f).length > 1)!, [first, second] = channelsOf(strip); assert.equal(channelSays(built.fixtures, second.universe, 1, 9), `${second.universe}.1 is at 9: red of pixel ${(first.to - first.from + 1) / 3 + 1}, ${strip.label}`)
})
