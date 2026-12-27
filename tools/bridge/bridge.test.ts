// Runs a real bridge on free ports, so it can be tested beside MadMapper or another bridge. The packets stay on this computer.
import assert from 'node:assert/strict'
import dgram from 'node:dgram'
import http from 'node:http'
import { after, test } from 'node:test'
import { patchKey } from '@stage/core'
import { readInput } from '../../packages/viewer/src/input-view.ts'
import { lightList } from './light-list.ts'
import { artnet, sacn } from './packets.ts'
import { mayListen, parseArtnet, parseSacn, wsFrame } from './protocol.ts'
import { startBridge } from './server.ts'

const list = await lightList('afrikaburn-2027', 'why-not'), said: string[] = [], bridge = await startBridge({ list, http: 0, artnet: 0, sacn: 0, interface: '127.0.0.1', allow: ['https://stage.example.com'], log: t => said.push(t) }), udp = dgram.createSocket('udp4')
after(async () => { udp.close(); await bridge.close() })
const wait = (ms: number) => new Promise(r => setTimeout(r, ms)), sendTo = (port: number, packet: Buffer) => new Promise(r => udp.send(packet, port, '127.0.0.1', r)), full = (v: number) => Buffer.alloc(512, v)
function connect(path: string) { const ws = new WebSocket(`ws://127.0.0.1:${bridge.http}${path}`), texts: any[] = [], frames: Uint8Array[] = []; ws.binaryType = 'arraybuffer'; ws.onmessage = ({ data }) => { if (typeof data === 'string') texts.push(JSON.parse(data)); else frames.push(new Uint8Array(data)) }; return { ws, texts, frames, open: new Promise((r, f) => { ws.onopen = r; ws.onerror = f }) } }
const status = (origin?: string) => new Promise<number>(r => { const q = http.get({ port: bridge.http, host: '127.0.0.1', path: '/page', headers: { connection: 'Upgrade', upgrade: 'websocket', 'sec-websocket-key': 'dGVzdA==', 'sec-websocket-version': '13', ...(origin ? { origin } : {}) } }); q.on('upgrade', (res, s) => { s.destroy(); r(res.statusCode!) }); q.on('response', res => { res.resume(); r(res.statusCode!) }) })
/** Place of a light's first channel in a frame. */
const at = (id: string) => { let o = 0; for (const f of list.patch.fixtures) { if (f.id === id) return o; o += f.channels } throw new Error(id) }

test('packets of both protocols are read, and others are not', () => {
  const a = parseArtnet(artnet(7, 3, full(9)))!, s = parseSacn(sacn(300, 4, full(8)))!; assert.equal(a.universe, 7); assert.equal(a.data.length, 512); assert.equal(a.data[0], 9); assert.equal(s.universe, 300); assert.equal(s.data.length, 512); assert.equal(s.data[511], 8)
  assert.equal(parseArtnet(sacn(1, 1, full(1))), null); assert.equal(parseSacn(artnet(1, 1, full(1))), null); for (const parse of [parseArtnet, parseSacn]) for (const n of [0, 5, 17, 125]) assert.equal(parse(Buffer.alloc(n)), null)
  const end = sacn(1, 1, full(1)); end[112] = 0x40; assert.equal(parseSacn(end), null)
})
test('messages of every length have the right head', () => { for (const [n, head] of [[5, 2], [125, 2], [126, 4], [65535, 4], [65536, 10]]) assert.equal(wsFrame(Buffer.alloc(n), 2).length, n + head); assert.equal(wsFrame(Buffer.alloc(65536), 2).readBigUInt64BE(2), 65536n) })

test('the page hears which stage this is, and that no light has arrived yet', async () => {
  const p = connect('/page'); await p.open; await wait(100); const [hello, source] = p.texts; assert.deepEqual(hello, { type: 'hello', event: 'afrikaburn-2027', stage: 'why-not', key: patchKey(list.built), size: list.built.fixtures.reduce((n, f) => n + f.channels, 0) })
  assert.equal(source.type, 'source'); assert.equal(source.quiet, null); assert.equal(source.seen, 0); assert.equal(p.frames.length, 0, 'no frame before the first packet'); p.ws.close()
})
test('Unreal gets 60 frames a second and no text, also without any light data', async () => {
  const u = connect('/'); await u.open; let best = 0 // a busy computer wakes timers late, so one good half second out of twenty is enough. A bridge that is too slow has none
  for (let i = 0; i < 20 && best < 40; i++) { const n = u.frames.length, since = performance.now(); await wait(500); best = Math.max(best, (u.frames.length - n) * 1000 / (performance.now() - since)) }
  assert.ok(best >= 40, `${best.toFixed(1)} frames a second at best`); assert.equal(u.texts.length, 0); assert.ok(u.frames.every(f => f.length === bridge.size && f.every(v => v === 0))); u.ws.close()
})
for (const [protocol, make] of [['artnet', artnet], ['sacn', sacn]] as const) test(`${protocol}: light lands on its own pixels, also where a strip runs on into the next universe`, async () => {
  const p = connect('/page'); await p.open; const f = list.built.fixtures.find(f => f.id === 'left_triangle_large')!; assert.ok(f.lastUniverse > f.universe); const v = protocol === 'artnet' ? 100 : 200
  await sendTo(bridge[protocol], make(f.universe, 1, full(v))); await sendTo(bridge[protocol], make(f.lastUniverse, 1, full(v + 1))); await wait(700); const last = p.frames.at(-1)!, o = at(f.id), first = 170 * 3
  assert.equal(last[o], v); assert.equal(last[o + first - 1], v); assert.equal(last[o + first], v + 1); assert.equal(last[o + f.px * 3 - 1], v + 1); const s = p.texts.at(-1); assert.ok(s.quiet < 1500); assert.ok(s.seen >= 2); assert.ok(p.texts.some(t => t[protocol] >= 2)); p.ws.close()
})
test('the page gets a frame only after new packets, and hears how long it has been quiet', async () => {
  const p = connect('/page'); await p.open; await wait(100); const n = p.frames.length; assert.equal(n, 1, 'the last light, right away'); await wait(1200); assert.equal(p.frames.length, n); assert.ok(p.texts.at(-1).quiet > 1000); assert.equal(p.texts.at(-1).artnet + p.texts.at(-1).sacn, 0)
  await sendTo(bridge.artnet, artnet(1, 9, full(5))); await wait(100); assert.equal(p.frames.length, n + 1); p.ws.close()
})
test('the page hears since when all light is at zero, and whether MadMapper may send it', async () => {
  const p = connect('/page'), used = [...new Set(list.built.fixtures.flatMap(f => Array.from({ length: f.lastUniverse - f.universe + 1 }, (_, i) => f.universe + i)))], all = async (v: number, n: number, sender?: string) => { for (const u of used) await sendTo(bridge.sacn, sacn(u, n, full(v), sender)) }; await p.open
  await all(9, 21, 'MAD'); await wait(600); assert.equal(p.texts.at(-1).dark, null); assert.equal(p.texts.at(-1).madmapper, true); await all(0, 22, 'MAD'); await wait(800); assert.ok(p.texts.at(-1).dark >= 200 && p.texts.at(-1).dark < 5000, `dark: ${p.texts.at(-1).dark}`)
  await all(0, 23, 'desk'); await wait(600); assert.ok(p.texts.at(-1).dark > 600, 'more zeros do not start it again'); assert.equal(p.texts.at(-1).madmapper, false); await sendTo(bridge.sacn, sacn(used[0], 24, full(1))); await wait(600); assert.equal(p.texts.at(-1).dark, null); p.ws.close()
})
test('universes of other stages do not count', async () => { const p = connect('/page'); await p.open; await wait(50); const n = p.frames.length; await sendTo(bridge.artnet, artnet(900, 1, full(5))); await wait(600); assert.equal(p.frames.length, n); p.ws.close() })
test('the view of the light data hears every universe, who sends it and what is wrong', async () => {
  const v = connect('/input'), { universe } = list.built.fixtures[0]; await v.open; for (let n = 1; n < 4; n++) await sendTo(bridge.sacn, sacn(universe, 100 + n, full(n), 'two')); await sendTo(bridge.artnet, artnet(universe, 0, full(77))); await wait(400)
  const now = readInput(JSON.stringify(v.texts.at(-1)))!, its = now.universes.find(u => u.number === universe)!; assert.equal(now.key, patchKey(list.built)); assert.ok(its.arrives); assert.equal(its.data.length, 512); assert.equal(its.data[511], 77); assert.match(now.says, /sACN from "two" on this computer/); assert.ok(now.warnings.some(w => w.about === 'senders' && w.universes.includes(universe)))
  assert.equal(v.frames.length, 0); assert.equal(readInput('{"type":"hello"}'), null); assert.equal(readInput('no'), null); v.ws.close()
})
test('a browser that says goodbye gets an answer', async () => { const p = connect('/page'); await p.open; const closed = new Promise<CloseEvent>(r => { p.ws.onclose = r as any }); p.ws.close(); const e = await Promise.race([closed, wait(1000)]); assert.ok(e, 'the connection closed within a second') })

test('only pages from this computer, and those allowed, may listen', async () => {
  for (const ok of [undefined, 'http://localhost:5173', 'http://127.0.0.1:8090', 'http://[::1]:3000', 'https://why-not.localhost', 'https://stage.example.com']) { assert.ok(mayListen(ok, ['https://stage.example.com']), ok); assert.equal(await status(ok), 101, ok) }
  for (const no of ['https://evil.example', 'http://localhost.evil.example', 'http://evil.example:8090', 'null', '', 'https://stage.example.com.evil.example', 'http://127.0.0.1.evil.example']) { assert.ok(!mayListen(no, ['https://stage.example.com']), no); if (no) assert.equal(await status(no), 403, no) }
  assert.ok(said.some(t => t.includes('--allow https://evil.example')))
})
