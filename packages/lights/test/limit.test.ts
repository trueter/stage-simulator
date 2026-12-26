import assert from 'node:assert/strict'
import { test } from 'node:test'
import { box, buildStage, defineStage, V } from '@stage/core'
import { createLimiter, lightPoints, pixelMap } from '../src/index.ts'
import type { Pixel } from '../src/index.ts'
import { mostFlashes, watcher } from './flashes.ts'

const stage = buildStage(defineStage({
  id: 'test', title: 'Test', sizes: [], zones: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
  build({ prop, line }) { prop('box', { group: 'g', material: 'm', shape: box(1, 1, 1) }); for (const [n, zone] of ['a', 'b', 'c'].entries()) for (const role of ['edge', 'pole']) line(`${zone} ${role}`, { group: 'g', role, zone, path: [V(n + 1, 0, 0), V(n + 1, 1, 0)], pixels: 10 }) },
})), px = pixelMap(stage); lightPoints(px, stage)
const each = [...new Set(px.map(p => p.f))].map(f => px.flatMap((p, i) => p.f === f ? [i] : [])), every = px.map((_, i) => i)

/** Sends light through the limiter and gives back the most flashes a second, before and after. */
function through(flashes: number, fps: number, seconds: number, light: (p: Pixel, t: number, frame: number) => number[]) {
  const limiter = createLimiter(), buf = new Uint8Array(px.length * 4), spill = new Float32Array(24), raw = watcher([...each, every], i => px[i].weight!), out = watcher([...each, every], i => px[i].weight!); let held = 0
  for (let i = 0; i < seconds * fps; i++) {
    const t = i / fps; px.forEach((p, n) => { const o = light(p, t, i); for (let c = 0; c < 3; c++) buf[n * 4 + c] = Math.max(0, Math.min(1, o[c])) * 255 }); raw.see(buf, t)
    limiter.apply(px, buf, spill, t, flashes); out.see(buf, t); held = Math.max(held, limiter.held)
    const zone = [0, 0, 0]; for (const p of px) if (p.z8 === 1) for (let c = 0; c < 3; c++) zone[c] += (buf[p.id * 4 + c] / 255) ** 2 * p.weight!
    if (limiter.held) zone.forEach((v, c) => assert.ok(Math.abs(v - spill[3 + c]) < .02, 'the light round the stage goes with the pixels'))
  }
  return { raw: raw.most(), out: out.most(), bright: out.brightest(), held }
}
const strobe = (hz: number, t: number, shift = 0) => ((t * hz + shift) % 1 + 1) % 1 < .5 ? 1 : 0
let seed = 5; const chance = () => (seed = seed * 16807 % 2147483647) / 2147483647

test('the counter counts', () => {
  const at = (hz: number) => Array.from({ length: 300 }, (_, i) => ({ t: i / 100, v: strobe(hz, i / 100) })); assert.equal(mostFlashes(at(5)), 5); assert.equal(mostFlashes(at(1)), 1); assert.equal(mostFlashes(at(0)), 0)
})

const harm: [string, (p: Pixel, t: number, frame: number) => number[]][] = [
  ['a strobe', (p, t) => Array(3).fill(strobe(12, t))],
  ['a slow strobe just above the limit', (p, t) => Array(3).fill(strobe(3.4, t))],
  ['zones that flash in turn', (p, t) => Array(3).fill(strobe(3, t, p.z8 / 3))],
  ['parts that flash at different speeds', (p, t) => Array(3).fill(strobe(4 + p.f, t))],
  ['red against blue', (p, t) => [strobe(8, t), 0, 1 - strobe(8, t)]],
  ['a flicker on top of a slow rise', (p, t) => Array(3).fill(Math.min(1, t % 3 / 2) * (.6 + .4 * strobe(9, t)))],
  ['every frame another light', (p, t, frame) => [0, 1, 2].map(c => Math.abs(Math.sin(frame * 91.7 + c * 3 + p.z8)))],
  ['short flashes', (p, t) => Array(3).fill((t * 7) % 1 < .1 ? 1 : 0)],
]
for (const [name, light] of harm) test(`holds back ${name}`, () => {
  for (const flashes of [1, 2, 3]) for (const fps of [30, 40, 60, 144]) { const { raw, out, held } = through(flashes, fps, 8, light); assert.ok(raw > flashes, `${raw} before`); assert.ok(out <= flashes, `${out} flashes a second at ${fps} frames, allowed are ${flashes}`); assert.ok(held > 0) }
})

test('holds back whatever comes by chance', () => {
  for (let round = 0; round < 60; round++) {
    const waves = Array.from({ length: 6 }, () => ({ hz: 1 + chance() * 14, shift: chance(), size: chance(), kind: chance() })), light = (p: Pixel, t: number) => { const w = waves[p.f % 6]; return [0, 1, 2].map(c => w.size * (w.kind < .5 ? strobe(w.hz, t, w.shift + c * .2) : .5 + .5 * Math.sin((t * w.hz + w.shift + c * .3) * 6.283))) }
    const flashes = 1 + round % 3, { out } = through(flashes, 40, 6, light); assert.ok(out <= flashes, `round ${round}: ${out} of ${flashes}`)
  }
})

test('leaves slow light alone, and lets the allowed flashes shine in full', () => {
  assert.equal(through(3, 60, 6, (p, t) => Array(3).fill(.5 + .5 * Math.sin(t * 3 + p.z8))).held, 0); const { out, bright, held } = through(3, 60, 6, (p, t) => Array(3).fill(strobe(2, t))); assert.equal(held, 0); assert.equal(out, 2); assert.ok(bright > .99)
  assert.equal(through(3, 60, 6, (p, t) => Array(3).fill(p.i === Math.floor(t * 20) % 10 ? 1 : .1)).held, 0, 'a light that runs along a strip is not a flash')
})

test('a picture that somebody picks while time stands still shows as it is', () => {
  const limiter = createLimiter(), buf = new Uint8Array(px.length * 4), spill = new Float32Array(24); for (let i = 0; i < 9; i++) { buf.fill(i % 2 ? 255 : 0); limiter.apply(px, buf, spill, 7, 1); assert.equal(buf[0], i % 2 ? 255 : 0) }
})
