// Stands in for MadMapper: sends a moving colour pattern as Art-Net or sACN.
// Run: pnpm fake-madmapper artnet [event] [stage] [--to 192.168.1.20]   or   pnpm fake-madmapper sacn [event] [stage] [--interface 127.0.0.1]
// With --blackouts all lights go to zero for 9 of every 30 seconds, as MadMapper's demo does it.
// With --copies 100 every packet comes once more, so many milliseconds later, as some Wi-Fi networks do it. Shows what the counting of light data makes of that.
// sACN goes to everyone on the network. With --interface 127.0.0.1 it stays on this computer; start the bridge with the same option.
import dgram from 'node:dgram'
import { parseArgs } from 'node:util'
import { lightList } from './light-list.ts'
import { artnet, sacn } from './packets.ts'

const { values: { to: target, interface: iface, blackouts, copies }, positionals: [mode = 'artnet', event, stage] } = parseArgs({ allowPositionals: true, options: { to: { type: 'string', default: '127.0.0.1' }, interface: { type: 'string' }, blackouts: { type: 'boolean' }, copies: { type: 'string' } } })
const { patch: { fixtures } } = await lightList(event, stage)
const UNIVERSES = Math.max(...fixtures.map((f) => f.universe + Math.floor((f.address + f.channels - 2) / 510)))
const socket = dgram.createSocket('udp4')
if (iface) await new Promise<void>((done) => socket.bind(0, () => { socket.setMulticastInterface(iface); done() }))

const wave = (x: number) => Math.round(127.5 + 127.5 * Math.sin(x))
let sequence = 0
setInterval(() => {
  sequence = mode === 'sacn' ? (sequence + 1) & 255 : sequence % 255 + 1 // in Art-Net 0 means that nobody counts
  const t = Date.now() / 1000
  for (let u = 1; u <= UNIVERSES; u++) {
    const data = Buffer.alloc(512)
    if (!blackouts || t % 30 >= 9) for (let i = 0; i < 170; i++) {
      const p = t * 3 - (i + u * 170) * 0.06
      data[i * 3] = wave(p)
      data[i * 3 + 1] = wave(p + 2) >> 2
      data[i * 3 + 2] = wave(p + 4)
    }
    const packet = mode === 'sacn' ? sacn(u, sequence, data, blackouts ? 'MAD' : undefined) : artnet(u, sequence, data), send = () => { if (mode === 'sacn') socket.send(packet, 5568, `239.255.${u >> 8}.${u & 255}`); else socket.send(packet, 6454, target) }
    send(); if (copies) setTimeout(send, Number(copies))
  }
}, 25)
console.log(`Sending ${UNIVERSES} universes of ${mode} at 40 frames per second`)
