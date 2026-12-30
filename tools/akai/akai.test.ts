import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import dgram from 'node:dgram'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { createDesk, deskMistakes, faderOf, lightPoints, pixelMap } from '@stage/lights'
import { lightList } from '../bridge/light-list.ts'
import { parseSacn } from '../bridge/protocol.ts'
import { createApc, midiReader } from './apc.ts'
import type { Cable } from './cable.ts'
import { startAkai } from './server.ts'

const list = await lightList('afrikaburn-2027', 'why-not'), { built } = list, show = built.def.show!, list_ = show.desk!, plan = show.live!, px = pixelMap(built); lightPoints(px, built)
const PRESS = 0x90, FREE = 0x80, SLIDE = 0xb0, BLACKOUT = 0, MASTER = 56, FULL_STAGE = 32, EMBERS = 8

/** A desk whose clock a test moves by hand. */
function play() {
  const desk = createDesk(list_, plan, show.programs, built.fixtures), buf = new Uint8Array(px.length * 4), spill = new Float32Array(24); let t = 0
  const wait = (seconds: number) => { for (const end = t + seconds; t < end;) { t += 1 / 40; desk.step(t); desk.draw(px, buf, spill) } }
  const light = (which: (group: string) => boolean = () => true) => { let sum = 0; px.forEach((p, i) => { if (which(built.fixtures[p.f].group)) sum += buf[i * 4] + buf[i * 4 + 1] + buf[i * 4 + 2] }); return sum }
  wait(1); return { desk, wait, light, send: (...m: number[]) => { desk.midi(m, t) } }
}

test('the list of Why Not fits its stage, and every light but the laser hangs on a fader', () => {
  assert.deepEqual(deskMistakes(list_, plan, built.fixtures), [])
  assert.deepEqual(built.fixtures.filter(f => f.role !== 'laser' && faderOf(list_, f) < 0).map(f => f.id), [])
  const looks = Object.values(list_.keys).filter(k => k.does === 'look').length; assert.equal(looks, plan.levels.reduce((n, l) => n + l.looks.length, 0), 'every look has a pad')
  assert.equal(deskMistakes({ keys: { 5: { does: 'look', level: 9, look: 0 } }, faders: { 48: { name: 'X', does: 'lights', groups: ['Nobody'] } } }, plan, built.fixtures).length, 2)
})
test('a blackout holds through a new look and a moved fader, and letting go shows both', () => {
  const { desk, wait, light, send } = play(), star = (g: string) => g === 'Star garland', other = (g: string) => g === 'Main pyramid'
  send(PRESS, EMBERS, 127); send(FREE, EMBERS, 0); wait(5); assert.ok(light() > 0)
  send(PRESS, BLACKOUT, 127); wait(.1); assert.equal(light(), 0); assert.equal(desk.now.dark, true)
  send(PRESS, FULL_STAGE, 127); send(FREE, FULL_STAGE, 0); send(SLIDE, 49, 0); for (let i = 0; i < 50; i++) { wait(.1); assert.equal(light(), 0) }
  send(FREE, BLACKOUT, 0); wait(.05); assert.ok(light(other) > 0); assert.equal(light(star), 0); assert.equal(desk.now.shows, 'Full stage')
})
test('a note with no strength lets go too, and a blackout under a master at zero stays dark', () => {
  const { wait, light, send } = play(); wait(3); send(PRESS, BLACKOUT, 127); send(SLIDE, MASTER, 0); send(PRESS, BLACKOUT, 0); wait(.1); assert.equal(light(), 0); send(SLIDE, MASTER, 64); wait(.1); assert.ok(light() > 0)
})
test('the accent fader takes the accents away and nothing else', () => {
  const run = (value: number, accent: boolean) => { const { wait, light, send } = play(); send(PRESS, EMBERS, 127); wait(8); send(SLIDE, 55, value); if (accent) send(PRESS, 4, 127); wait(.8); return light() }
  assert.equal(run(0, true), run(0, false)); assert.ok(run(127, true) > run(127, false))
})
test('pads and buttons that the list does not name do nothing', () => { const { desk, wait, send } = play(), before = JSON.stringify(desk.now); for (const n of [63, 100, 122]) send(PRESS, n, 127); send(SLIDE, 7, 0); wait(.1); assert.equal(JSON.stringify(desk.now), before) })

test('MIDI is read in any pieces', () => {
  const all: number[][] = [], read = midiReader(m => all.push(m)); read([0x90, 1]); read([127, 2, 0xf8, 126]); read([0xf0, 0x47, 1]); read([2, 0xf7, 0xb3, 48, 9]); read([0xc0, 4])
  assert.deepEqual(all, [[0x90, 1, 127], [0x90, 2, 126], [0xf0, 0x47, 1, 2, 0xf7], [0xb3, 48, 9], [0xc0, 4]])
})
test('the device lights its lamps as it is told and answers questions', () => {
  const said: number[][] = [], apc = createApc(m => said.push(m)); apc.faders[2] = 40
  apc.hear([0x96, 0, 5]); assert.deepEqual(apc.lamps.get(0), { colour: 'ff0000', bright: 1, moves: undefined }); apc.hear([0x9b, 1, 21]); assert.equal(apc.lamps.get(1)?.moves, 'blink'); apc.hear([0x90, 112, 1]); assert.equal(apc.lamps.get(112)?.colour, '20ff40'); apc.hear([0x90, 0, 0]); assert.equal(apc.lamps.get(0)?.bright, 0)
  apc.hear([0xf0, 0x47, 0x7f, 0x4f, 0x24, 0, 8, 3, 4, 1, 127, 0, 64, 0, 0, 0xf7]); assert.equal(apc.lamps.get(3)?.colour, 'ff4000'); assert.equal(apc.lamps.get(4)?.colour, 'ff4000')
  apc.hear([0xf0, 0x7e, 0x7f, 6, 1, 0xf7]); assert.deepEqual(said[0].slice(4, 7), [2, 0x47, 0x4f]); apc.hear([0xf0, 0x47, 0x7f, 0x4f, 0x60, 0, 4, 0, 1, 0, 0, 0xf7]); assert.deepEqual(said[1].slice(4, 10), [0x61, 0, 9, 127, 127, 40])
})

const udp = dgram.createSocket('udp4'), seen = new Map<number, Buffer>(); await new Promise<void>(r => udp.bind(0, '127.0.0.1', r)); udp.on('message', m => { const p = parseSacn(m); if (p) seen.set(p.universe, Buffer.from(p.data)) })
const sent: number[][] = [], cables: string[] = []; let hears = (_: number[]) => {}
const akai = await startAkai({ list, http: 0, sacn: { port: udp.address().port, to: '127.0.0.1' }, plug: (name, h) => { cables.push(`in ${name}`); hears = h; return Promise.resolve({ send(m) { sent.push(m) }, unplug() { cables.push('out') } } satisfies Cable) } })
after(async () => { await akai.close(); udp.close() })
const soon = (ms = 150) => new Promise(r => setTimeout(r, ms)), lit = () => [...seen.values()].reduce((n, d) => n + d.reduce((s, v) => s + v, 0), 0)
/** Waits until it is so. A computer that is busy with other tests needs longer than a fixed time, and then these failed. Only what must not happen gets a fixed time, with soon. */
async function until(what: string, is: () => boolean) { for (const end = Date.now() + 15_000; !is(); await soon(10)) assert.ok(Date.now() < end, `not after 15 seconds: ${what}`) }
async function page(origin?: string) { const ws = new WebSocket(`ws://127.0.0.1:${akai.http}`, origin ? { headers: { origin } } as any : undefined), all: any[] = []; ws.onmessage = ({ data }) => { all.push(JSON.parse(data)) }; const open = await new Promise<boolean>(r => { ws.onopen = () => { r(true) }; ws.onerror = () => { r(false) } }); return { ws, all, open, tell: (o: object) => { ws.send(JSON.stringify(o)) } } }

test('straight to the stage: pads reach the light data, and closing the page lets go of what is held', async () => {
  const p = await page(); p.tell({ type: 'key', note: FULL_STAGE, on: true }); p.tell({ type: 'key', note: FULL_STAGE, on: false }); await until('the look of the pad', () => p.all.at(-1)?.says?.shows === 'Full stage' && lit() > 0); assert.equal(p.all[0].keys[0].name, 'Blackout'); assert.equal(p.all[0].faders.length, 9)
  p.tell({ type: 'key', note: BLACKOUT, on: true }); await until('a blackout', () => lit() === 0 && p.all.at(-1).says.dark === true); assert.deepEqual(sent, [], 'nothing goes to MadMapper')
  p.ws.close(); await until('light again', () => lit() > 0)
})
test('through MadMapper: presses go out as MIDI, its lamps come back, and the stage gets no light from here', async () => {
  const p = await page(); p.tell({ type: 'way', way: 'madmapper' }); await until('the other way', () => p.all.at(-1)?.way === 'madmapper'); await soon(); seen.clear(); await soon(); assert.equal(seen.size, 0)
  p.tell({ type: 'key', note: 9, on: true }); p.tell({ type: 'key', note: 9, on: false }); p.tell({ type: 'fader', fader: 8, value: 300 }); p.tell({ type: 'fader', fader: 8, value: 12.4 }); await until('three messages', () => sent.length >= 3); assert.deepEqual(sent, [[PRESS, 9, 127], [FREE, 9, 0], [SLIDE, 56, 12]])
  hears([0x96, 9, 5]); await until('a red lamp', () => p.all.at(-1).lamps[9]?.colour === 'ff0000')
  p.tell({ type: 'key', note: 0, on: true }); await until('a fourth message', () => sent.length >= 4); p.tell({ type: 'cable', on: false }); await until('the cable is out', () => cables.at(-1) === 'out'); p.tell({ type: 'key', note: 0, on: false }); await soon(); assert.deepEqual(sent.slice(3), [[PRESS, 0, 127]], 'a pulled cable never says that the pad was let go')
  p.tell({ type: 'cable', on: true }); await until('the cable is in', () => p.all.at(-1).ready === true); p.tell({ type: 'way', way: 'stage' }); await until('light from here again', () => seen.size > 50); p.ws.close()
})
test('other web sites may not play', async () => { assert.equal((await page('https://example.com')).open, false) })
test('the MIDI device can be built', { skip: process.platform !== 'darwin' && 'only on a Mac' }, () => { const r = spawnSync('xcrun', ['swiftc', '-typecheck', join(import.meta.dirname, 'midi.swift')], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr) })
