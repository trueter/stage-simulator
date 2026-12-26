import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createTempo } from '../src/tempo.ts'

const near = (a: number, b: number, by: number, about = '') => assert.ok(Math.abs(a - b) <= by, `${about} ${a} is not ${b}`)
/** How far a count is from the beat of the music, or with 4 from its bar. */
const off = (a: number, b: number, round = 1) => { const d = a - b; return Math.abs(d - Math.round(d / round) * round) }
let seed = 3; const chance = () => (seed = seed * 16807 % 2147483647) / 2147483647 - .5

test('finds the speed and the beat from taps, also from uneven ones', () => {
  for (const bpm of [62, 90, 120, 128, 174, 198]) {
    const m = createTempo(), beat = 60 / bpm, start = 5.3; m.to(0); for (let i = 0; i < 8; i++) m.tap(start + i * beat + chance() * .03)
    near(m.bpm, bpm, bpm * .012, `${bpm}:`); assert.ok(m.known); const t = start + 16 * beat; near(off(m.to(t), 16, 4), 0, .12, `bar at ${bpm}:`)
  }
})
test('a tap that is left out does no harm', () => { const m = createTempo(); for (const i of [0, 1, 2, 3, 5, 6, 7]) m.tap(1 + i * .5); near(m.bpm, 120, .01) })
test('after a pause the taps begin again with a new bar', () => { const m = createTempo(); for (let i = 0; i < 6; i++) m.tap(i * .5); for (let i = 0; i < 6; i++) m.tap(20 + i * .4); near(m.bpm, 150, .01); near(off(m.to(20 + 40 * .4), 40, 4), 0, .01) })
test('two taps change nothing but where the bar begins', () => { const m = createTempo(); m.tap(1); m.tap(1.7); assert.equal(m.bpm, 120); assert.ok(!m.known) })
test('very slow and very fast taps are taken twice or half as fast', () => { const m = createTempo(); for (let i = 0; i < 6; i++) m.tap(i * 1.5); near(m.bpm, 80, .01); const f = createTempo(); for (let i = 0; i < 8; i++) f.tap(i * .2); near(f.bpm, 150, .01) })

test('the count never jumps and never runs backwards', () => {
  const m = createTempo(); let was = m.to(0), next = .4
  for (let t = 0; t < 60; t += .01) { if (t > next) { if (chance() < .3) m.tap(t); else if (chance() < 0) m.set(125 + chance() * 150); else m.hear(125 + chance() * 150, chance() * 40, t); next = t + .1 + (chance() + .5) } const now = m.to(t); assert.ok(now >= was && now - was < .01 * 200 / 60 * 1.5 + 1e-9, `from ${was} to ${now}`); was = now }
})
test('a program that knows the music sets both', () => { const m = createTempo(); m.to(0); m.hear(126, 2.5, 3); near(m.bpm, 126, 1e-9); near(off(m.to(10), 2.5 + 7 * 2.1, 4), 0, 1e-6); m.hear(126, undefined, 11); near(off(m.to(12), 2.5 + 9 * 2.1, 4), 0, 1e-6) })
test('twice and half stay within what it can do', () => { const m = createTempo(); m.set(110); m.times(2); assert.equal(m.bpm, 110); m.times(.5); assert.equal(m.bpm, 55); m.times(.5); assert.equal(m.bpm, 55); m.set(999); assert.equal(m.bpm, 200); m.set(NaN); assert.equal(m.bpm, 200) })
