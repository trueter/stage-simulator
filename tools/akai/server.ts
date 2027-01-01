// The virtual Akai: a page that looks like the controller, and the two ways its messages can go.
//   stage      it plays the stage by the stage's own list (desk.ts) and sends the light as sACN, in place of MadMapper. The sACN never leaves this computer
//   madmapper  the messages go out as MIDI, as from the real device, and MadMapper lights the stage
// Only one way at a time, so that no press counts twice.
import { createHash } from 'node:crypto'
import dgram from 'node:dgram'
import { readFileSync } from 'node:fs'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import type { Duplex } from 'node:stream'
import { join } from 'node:path'
import { createDesk, faderAbout, keyAbout, keyName, keyTakes, lightPoints, pixelMap } from '@stage/lights'
import type { lightList } from '../bridge/light-list.ts'
import { sacn } from '../bridge/packets.ts'
import { mayListen, wsFrame } from '../bridge/protocol.ts'
import { APC, createApc } from './apc.ts'
import type { Cable, plugIn } from './cable.ts'

export type Way = 'stage' | 'madmapper'
export interface AkaiOptions {
  list: Awaited<ReturnType<typeof lightList>>;
  /** 0 takes any free port. */
  http?: number;
  /** Where the sACN goes: to everyone on this computer, or for tests to one port. */
  sacn?: { port: number; to?: string };
  /** Makes the MIDI device. */
  plug: typeof plugIn;
  /** What the MIDI device is called. */
  name?: string;
}

const PIXELS_PER_UNIVERSE = 170, HERE = '127.0.0.1', PACE = 40

/** Reads the short text messages of a browser. */
function wsReader(says: (text: string) => void, bye: () => void) {
  let all = Buffer.alloc(0)
  return (d: Buffer) => {
    all = Buffer.concat([all, d])
    while (all.length >= 6) {
      const long = all[1] & 127, at = long === 126 ? 4 : 2, size = long === 126 ? all.readUInt16BE(2) : long
      if (long === 127 || !(all[1] & 128)) { bye(); return } // a browser masks everything, and the page sends nothing long
      if (all.length < at + 4 + size) return
      const mask = all.subarray(at, at + 4), text = Buffer.from(all.subarray(at + 4, at + 4 + size).map((v, i) => v ^ mask[i & 3])), kind = all[0] & 15; all = all.subarray(at + 4 + size)
      if (kind === 8) { bye(); return } if (kind === 1) says(text.toString())
    }
  }
}

export async function startAkai({ list, http: port = 8091, sacn: { port: sacnPort, to } = { port: 5568 }, plug, name = 'APC mini mk2 Control' }: AkaiOptions) {
  const { built } = list, show = built.def.show; if (!show?.live || !show.desk) throw new Error(`${list.name} does not say what the pads and faders do. That goes into its show, as "desk".`)
  const plan = show.live, desk = createDesk(show.desk, plan, show.programs, built.fixtures), px = pixelMap(built); lightPoints(px, built)
  const buf = new Uint8Array(px.length * 4), spill = new Float32Array(24), clock = () => performance.now() / 1000

  // ---- The light, in place of MadMapper ----
  const place = px.map(p => { const f = built.fixtures[p.f], slot = (f.address - 1) / 3 + p.i; return f.kind === 'line' ? { universe: f.universe + Math.floor(slot / PIXELS_PER_UNIVERSE), at: slot % PIXELS_PER_UNIVERSE * 3 } : { universe: f.universe, at: f.address - 1 } })
  const universes = new Map([...new Set(place.map(p => p.universe))].map(u => [u, Buffer.alloc(512)])), udp = dgram.createSocket('udp4'); let sequence = 0
  await new Promise<void>(done => udp.bind(0, HERE, () => { udp.setMulticastInterface(HERE); done() }))
  udp.on('error', () => {})
  function light() {
    const now = clock(); desk.step(now); desk.draw(px, buf, spill); sequence = (sequence + 1) & 255
    px.forEach((p, i) => { if (p.role !== 'laser') universes.get(place[i].universe)!.set(buf.subarray(i * 4, i * 4 + 3), place[i].at) })
    for (const [u, data] of universes) udp.send(sacn(u, sequence, data, 'Virtual Akai'), sacnPort, to ?? `239.255.${u >> 8}.${u & 255}`)
  }

  // ---- The device ----
  let way: Way = 'stage', cable: Cable | null = null, plugged = true, problem = '', turn = 0
  const down = new Set<number>(), answers = (m: number[]) => cable?.send(m)
  let device = createApc(answers); const faders = device.faders
  const clear = () => { device = createApc(answers); device.faders.splice(0, APC.count, ...faders) }
  /** What the device sends when somebody touches it. */
  function send(m: number[]) { if (!plugged) return; if (way === 'stage') desk.midi(m, clock()); else cable?.send(m) }
  const key = (note: number, on: boolean) => { if (on === down.has(note)) return; if (on) down.add(note); else down.delete(note); send(on ? [0x90, note, 127] : [0x80, note, 0]) }
  const letGo = () => { for (const note of down) key(note, false) }
  const slide = (i: number, v: number) => { if (faders[i] === v) return; faders[i] = v; device.faders[i] = v; send([0xb0, APC.faders + i, v]) }
  /** Puts the cable in, as the chosen way needs it. The stage asks where the faders are. MadMapper only finds out when one moves, as with the real device. */
  async function connect() {
    const mine = ++turn; cable?.unplug(); cable = null; problem = ''; clear(); if (!plugged) return
    if (way === 'stage') { faders.forEach((v, i) => { desk.midi([0xb0, APC.faders + i, v], clock()) }); return }
    try { const c = await plug(name, m => { device.hear(m) }, why => { cable = null; problem = why }); if (mine === turn) cable = c; else c.unplug() }
    catch (e: any) { if (mine === turn) problem = e.stderr || e.message }
  }
  async function choose(next: Way) { if (next === way) return; letGo(); way = next; await connect() }
  /** Pulls the cable or puts it back. A pad that is held meanwhile is never let go for the program behind it: that is what a blackout has to survive. */
  async function plugged_(on: boolean) { if (on === plugged) return; plugged = on; await connect() }
  await connect()

  // ---- The page ----
  const pages = new Set<Duplex>(), text = (o: object) => wsFrame(Buffer.from(JSON.stringify(o)), 1)
  const hello = { type: 'hello', stage: built.def.title, keys: Object.fromEntries(Object.entries(show.desk.keys).map(([n, k]) => [n, { name: keyName(k, plan), does: k.does, about: keyAbout(k, plan), takes: keyTakes(k), ...k.does === 'look' && { level: plan.levels[k.level].name, of: plan.levels[k.level].about }, ...k.does === 'colours' && { colours: plan.moods[k.mood][k.of] }, laser: k.does === 'look' ? !!plan.levels[k.level].looks[k.look].laser : k.does === 'moment' && !!(k.look ? plan.moments[k.moment].more![k.look - 1] : plan.moments[k.moment].look).laser }])), faders: Object.values(show.desk.faders).map(f => ({ name: f.name, about: faderAbout(f) })) }
  const state = () => ({ type: 'now', way, plugged, ready: way === 'stage' || cable !== null, problem, name, faders, lamps: Object.fromEntries(device.lamps), down: [...down], says: way === 'stage' ? desk.now : null })
  function obey(message: string) {
    let m: any; try { m = JSON.parse(message) } catch { return } if (!m || typeof m !== 'object') return
    if (m.type === 'key' && Number.isInteger(m.note) && m.note >= 0 && m.note <= APC.shift) key(m.note, m.on === true)
    else if (m.type === 'fader' && Number.isInteger(m.fader) && m.fader >= 0 && m.fader < APC.count && Number.isFinite(m.value)) slide(m.fader, Math.round(Math.min(127, Math.max(0, m.value))))
    else if (m.type === 'way' && (m.way === 'stage' || m.way === 'madmapper')) void choose(m.way)
    else if (m.type === 'cable') void plugged_(m.on === true)
  }
  const server = http.createServer((req, res) => { if (req.url === '/') res.setHeader('content-type', 'text/html; charset=utf-8').end(readFileSync(join(import.meta.dirname, 'page.html'))); else res.writeHead(404).end() })
  server.on('upgrade', (req, socket) => {
    if (!mayListen(req.headers.origin, [])) return socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n') // other web sites may not play
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')}\r\n\r\n`)
    pages.add(socket); socket.write(text(hello)); socket.write(text(state()))
    const bye = () => { if (!pages.delete(socket)) return; socket.destroy(); if (!pages.size) letGo() } // no finger can be left on a pad that nobody sees
    socket.on('data', wsReader(obey, bye)).on('close', bye).on('end', bye).on('error', bye)
  })
  await new Promise<void>((done, fail) => { server.once('error', fail); server.listen(port, HERE, done) })
  let told = ''
  const pace = setInterval(() => {
    if (way === 'stage') { light(); if (plugged) for (const m of desk.lamps()) device.hear(m) }
    const now = state(), says = JSON.stringify(now); if (says !== told) { told = says; for (const p of pages) if (p.writableLength < 65536) p.write(text(now)) }
  }, 1000 / PACE)
  return {
    http: (server.address() as AddressInfo).port, key, slide, choose, plug: plugged_, state,
    async close() { clearInterval(pace); turn++; cable?.unplug(); udp.close(); for (const p of pages) p.destroy(); await new Promise(r => server.close(r)) },
  }
}
