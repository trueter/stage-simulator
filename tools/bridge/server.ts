// Receives Art-Net and sACN light data and passes it on over WebSocket, to programs on this computer only.
//
//   ws://localhost:8090/       for Unreal and the test page: 60 times a second all channels of all lights, in the order of the light list.
//   ws://localhost:8090/page   for the stage page: first a hello with the stage and the key of its patch, twice a second what arrives from
//                              the network, and the same frames, but only after new packets. So the page can tell a dark show from no show.
//   ws://localhost:8090/input  for the view of the light data on the stage page: eight times a second every universe that has arrived, with who sends it, its
//                              channels, and what is wrong with it.
//
// Nothing that a WebSocket sends to the bridge is passed on.
import dgram from 'node:dgram'
import http from 'node:http'
import os from 'node:os'
import type { AddressInfo } from 'node:net'
import type { Duplex } from 'node:stream'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { arrivingText, createArrivals, patchKey, warningsOf } from '@stage/core'
import type { Way } from '@stage/core'
import type { lightList } from './light-list.ts'
import { mayListen, parseArtnet, parseSacn, wsFrame } from './protocol.ts'
import type { Packet } from './protocol.ts'

const PIXELS_PER_UNIVERSE = 170 // 510 channels; a pixel is never split across universes
const RECENT = 2000 // milliseconds after which a universe no longer counts as arriving
// Some systems allow only 20 multicast groups per socket, so the groups are spread over several sockets.
const GROUPS_PER_SOCKET = 20

export interface BridgeOptions {
  list: Awaited<ReturnType<typeof lightList>>;
  /** 0 takes any free port. */
  http?: number; artnet?: number; sacn?: number;
  /** Address of the network interface for sACN. Default: all of them, so the sender's choice does not matter. */
  interface?: string;
  /** Web pages outside this computer that may listen, such as https://stage.example.com. */
  allow?: string[];
  log?(text: string): void;
}

export async function startBridge({ list: { event, stage, patch, built }, http: httpPort = 8090, artnet = 6454, sacn = 5568, interface: iface, allow = [], log = () => {} }: BridgeOptions) {
  // Where each light's channels sit: 3 per pixel, or all channels of a single fixture. Pixels that do not fit in a universe continue in the next one.
  const lights = patch.fixtures.flatMap((f) => (f.pixels ?? [f.position]).map((_, i) => {
    if (!f.pixels) return { universe: f.universe, at: f.address - 1, size: f.channels }
    const slot = (f.address - 1) / 3 + i
    return { universe: f.universe + Math.floor(slot / PIXELS_PER_UNIVERSE), at: (slot % PIXELS_PER_UNIVERSE) * 3, size: 3 }
  }))
  const used = new Set(lights.map((l) => l.universe)), size = lights.reduce((n, l) => n + l.size, 0)

  // ---- From the network ----
  const came = createArrivals(used), litNow = new Set<number>(), count = { artnet: 0, sacn: 0 }
  let last = -Infinity, news = false, darkSince: number | null = null, madmapper = false // darkSince: when the last light went to zero
  function store(p: Packet | null, way: Way) {
    if (!p) return
    const now = performance.now()
    // The same packet can arrive on several sockets, and over Wi-Fi once more after newer ones. Shown again, old light flickers
    if (!came.take(p, way, now / 1000) || !used.has(p.universe)) return
    const before = litNow.size; if (came.find(p.universe)!.data.some((v) => v > 0)) litNow.add(p.universe); else litNow.delete(p.universe)
    if (litNow.size) darkSince = null; else if (before) darkSince = now
    count[p.protocol]++; last = now; news = true; madmapper = p.madmapper
  }
  const sockets: dgram.Socket[] = [], own = Object.values(os.networkInterfaces()).flatMap((a) => a ?? []).filter((a) => a.family === 'IPv4').map((a) => a.address), mine = new Set(own)
  const listen = (port: number, parse: (p: Buffer) => Packet | null, join?: (socket: dgram.Socket) => void) => new Promise<number>((done) => {
    const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true }); const number = sockets.push(socket)
    socket.on('message', (p, { address, port: from }) => store(parse(p), { from: address, port: from, here: address.startsWith('127.') || mine.has(address), socket: number }))
    socket.on('error', (e) => { log(`UDP ${port}: ${e.message}`); done(0) })
    socket.bind(port, () => { join?.(socket); done(socket.address().port) })
  })
  const addresses = iface ? [iface] : own
  const artnetPort = await listen(artnet, parseArtnet)
  const groups = addresses.flatMap((address) => [...used].sort((a, b) => a - b).map((n) => ({ address, n }))); let sacnPort = sacn
  for (let i = 0; i < groups.length; i += GROUPS_PER_SOCKET) {
    sacnPort = await listen(sacnPort, parseSacn, (socket) => {
      for (const { address, n } of groups.slice(i, i + GROUPS_PER_SOCKET)) {
        try { socket.addMembership(`239.255.${n >> 8}.${n & 255}`, address) }
        catch (e: any) { log(`sACN universe ${n} on ${address}: ${e.message}`) }
      }
    })
  }

  // ---- To programs on this computer ----
  /** One frame is every fixture's channels in light-list order, so each fixture takes `channels` bytes. */
  function frame() {
    const out = Buffer.alloc(size)
    let o = 0
    for (const { universe, at, size } of lights) {
      const light = came.find(universe); if (light) out.set(light.data.subarray(at, at + size), o)
      o += size
    }
    return out
  }
  const programs = new Set<Duplex>(), pages = new Set<Duplex>(), views = new Set<Duplex>(), send = (to: Iterable<Duplex>, message: Buffer) => { for (const c of to) if (c.writableLength < 65536) c.write(message) }
  const text = (o: object) => wsFrame(Buffer.from(JSON.stringify(o)), 1)
  const source = (artnet: number, sacn: number) => { const now = performance.now(); return text({ type: 'source', artnet, sacn, seen: [...used].filter((u) => now - (came.find(u)?.at ?? -Infinity) * 1000 < RECENT).length, used: used.size, quiet: last === -Infinity ? null : Math.round(now - last), dark: darkSince === null ? null : Math.round(now - darkSince), madmapper }) }
  /** What the page shows of the light data in DMX. Channels in base64. */
  const input = () => { const now = came.look(performance.now() / 1000); return text({ type: 'input', key: patchKey(built), says: arrivingText(now, used.size), warnings: warningsOf(now, built.fixtures), universes: now.map(({ number, quiet, data }) => ({ number, arrives: quiet < 2, data: Buffer.from(data).toString('base64') })) }) }

  const server = http.createServer((req, res) => {
    if (req.url === '/pixel-positions.json') return res.setHeader('content-type', 'application/json').end(JSON.stringify(patch))
    if (req.url === '/') return res.setHeader('content-type', 'text/html').end(readFileSync(join(import.meta.dirname, 'viewer.html')))
    res.writeHead(404).end()
  })
  server.on('upgrade', (req, socket) => {
    const { origin } = req.headers
    if (!mayListen(origin, allow)) { log(`Turned away a page from ${origin}. If it is yours, start the bridge with --allow ${origin}`); return socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n') }
    const accept = createHash('sha1')
      .update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`)
    const page = req.url === '/page', view = req.url === '/input', all = page ? pages : view ? views : programs; all.add(socket); if (view) socket.write(input())
    if (page) { socket.write(text({ type: 'hello', event, stage, key: patchKey(built), size })); if (last > -Infinity) socket.write(wsFrame(frame(), 2)); socket.write(source(0, 0)) }
    const drop = () => { all.delete(socket); socket.destroy() }
    socket.on('data', (d) => { if ((d[0] & 15) === 8) { all.delete(socket); socket.end(wsFrame(Buffer.alloc(0), 8)) } }) // a browser says goodbye and waits for an answer; everything else is ignored
    socket.on('close', drop).on('end', drop).on('error', drop)
  })
  await new Promise<void>((done, fail) => { server.once('error', fail); server.listen(httpPort, '127.0.0.1', done) })

  // Windows wakes a timer only every 15.6 ms, so an interval of 16.7 ms would take two of those and give half the frames. Waiting for the time when the next one is due evens that out
  const apart = 1000 / 60; let due = performance.now() + apart, pace = setTimeout(beat, apart)
  function beat() {
    const now = performance.now(); due = Math.max(due + apart, now - apart) // after a long pause it does not catch up
    pace = setTimeout(beat, Math.max(1, due - now))
    if (!programs.size && !(pages.size && news)) return
    const message = wsFrame(frame(), 2)
    send(programs, message); if (news) send(pages, message); news = false
  }
  const look = setInterval(() => { if (views.size) send(views, input()) }, 125)
  let half = { artnet: 0, sacn: 0 }
  const report = setInterval(() => { // both halves of the last second
    if (pages.size) send(pages, source(half.artnet + count.artnet, half.sacn + count.sacn))
    half = { ...count }; whole.artnet += count.artnet; whole.sacn += count.sacn; count.artnet = count.sacn = 0
  }, 500), whole = { artnet: 0, sacn: 0 }
  return {
    http: (server.address() as AddressInfo).port, artnet: artnetPort, sacn: sacnPort, size,
    /** Packets since the last call, and universes that have ever arrived. */
    stats() { const now = { ...whole, seen: [...used].filter((u) => came.find(u)).length, used: used.size }; whole.artnet = whole.sacn = 0; return now },
    async close() { clearTimeout(pace); clearInterval(report); clearInterval(look); for (const s of sockets) s.close(); for (const c of [...programs, ...pages, ...views]) c.destroy(); await new Promise((r) => server.close(r)) },
  }
}
