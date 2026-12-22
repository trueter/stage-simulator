// Receives Art-Net and sACN light data and forwards it to a browser page over WebSocket.
// Run: pnpm bridge [event] [stage] [--interface 192.168.1.20] [--http 8090]   Then open http://localhost:8090
import dgram from 'node:dgram';
import http from 'node:http';
import os from 'node:os';
import type { Duplex } from 'node:stream';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { lightList } from './light-list.ts';

// The light list from the 3D stage model. Universe numbers are the same in Art-Net and sACN.
const { values: { http: port, interface: iface }, positionals: [event, stage] } = parseArgs({ allowPositionals: true, options: { http: { type: 'string', default: '8090' }, interface: { type: 'string' } } });
const { name, patch } = await lightList(event, stage);
const HTTP_PORT = Number(port);
const PIXELS_PER_UNIVERSE = 170; // 510 channels; a pixel is never split across universes

const universes = new Map<number, Buffer>();
const stats = { artnet: 0, sacn: 0 };
const store = (universe: number, data: Buffer, protocol: keyof typeof stats) => {
  let buffer = universes.get(universe);
  if (!buffer) universes.set(universe, (buffer = Buffer.alloc(512)));
  data.copy(buffer, 0, 0, Math.min(512, data.length));
  stats[protocol]++;
};

function parseArtnet(p: Buffer) {
  if (p.length < 18 || p.toString('latin1', 0, 8) !== 'Art-Net\0' || p.readUInt16LE(8) !== 0x5000) return;
  const length = p.readUInt16BE(16);
  store(p.readUInt16LE(14) & 0x7fff, p.subarray(18, 18 + length), 'artnet');
}

const lastSequence = new Map<number, number>();
function parseSacn(p: Buffer) {
  if (p.length < 126 || p.toString('latin1', 4, 13) !== 'ASC-E1.17') return;
  if (p.readUInt32BE(18) !== 4 || p.readUInt32BE(40) !== 2 || p[125] !== 0) return;
  if (p[112] & 0xc0) return; // preview or end-of-stream packet
  const count = p.readUInt16BE(123) - 1;
  const universe = p.readUInt16BE(113);
  if (lastSequence.get(universe) === p[111]) stats.sacn--; // the same packet can arrive on several sockets
  lastSequence.set(universe, p[111]);
  store(universe, p.subarray(126, 126 + count), 'sacn');
}

// Where each light's channels sit: 3 per pixel, or all channels of a single fixture. Pixels that do not fit in a universe continue in the next one.
const lights = patch.fixtures.flatMap((f) => (f.pixels ?? [f.position]).map((_, i) => {
  if (!f.pixels) return { universe: f.universe, at: f.address - 1, size: f.channels };
  const slot = (f.address - 1) / 3 + i;
  return { universe: f.universe + Math.floor(slot / PIXELS_PER_UNIVERSE), at: (slot % PIXELS_PER_UNIVERSE) * 3, size: 3 };
}));
const usedUniverses = [...new Set(lights.map((l) => l.universe))].sort((a, b) => a - b);

function listen(port: number, onPacket: (p: Buffer) => void, onReady?: (socket: dgram.Socket) => void) {
  const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  socket.on('message', onPacket);
  socket.on('error', (e) => console.error(`UDP ${port}: ${e.message}`));
  socket.bind(port, () => onReady?.(socket));
  return socket;
}

listen(6454, parseArtnet);
// Join on every network interface so the sender's choice of interface does not matter.
// Some systems allow only 20 multicast groups per socket, so the groups are spread over several sockets.
const GROUPS_PER_SOCKET = 20;
const addresses = iface ? [iface] : Object.values(os.networkInterfaces()).flatMap((a) => a ?? [])
  .filter((a) => a.family === 'IPv4').map((a) => a.address);
const groups = addresses.flatMap((address) => usedUniverses.map((n) => ({ address, n })));
for (let i = 0; i < groups.length; i += GROUPS_PER_SOCKET) {
  listen(5568, parseSacn, (socket) => {
    for (const { address, n } of groups.slice(i, i + GROUPS_PER_SOCKET)) {
      try { socket.addMembership(`239.255.${n >> 8}.${n & 255}`, address); }
      catch (e: any) { console.error(`sACN universe ${n} on ${address}: ${e.message}`); }
    }
  });
}

// One frame is every fixture's channels in light-list order, so each fixture takes `channels` bytes.
const frameSize = lights.reduce((n, l) => n + l.size, 0);
function buildFrame() {
  const out = Buffer.alloc(frameSize);
  let o = 0;
  for (const { universe, at, size } of lights) {
    universes.get(universe)?.copy(out, o, at, at + size);
    o += size;
  }
  return out;
}

const clients = new Set<Duplex>();
const wsFrame = (payload: Buffer, opcode: number) => {
  const header = payload.length < 126 ? Buffer.from([0x80 | opcode, payload.length]) : Buffer.alloc(4);
  if (payload.length >= 126) { header[0] = 0x80 | opcode; header[1] = 126; header.writeUInt16BE(payload.length, 2); }
  return Buffer.concat([header, payload]);
};

const server = http.createServer((req, res) => {
  if (req.url === '/pixel-positions.json') return res.setHeader('content-type', 'application/json').end(JSON.stringify(patch));
  if (req.url === '/') return res.setHeader('content-type', 'text/html').end(readFileSync(join(import.meta.dirname, 'viewer.html')));
  res.writeHead(404).end();
});
server.on('upgrade', (req, socket) => {
  const accept = createHash('sha1')
    .update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  clients.add(socket);
  socket.resume();
  const drop = () => { clients.delete(socket); socket.destroy(); };
  socket.on('close', drop).on('end', drop).on('error', drop);
});
server.listen(HTTP_PORT, '127.0.0.1', () => console.log(`Lights of ${name}. Open http://localhost:${HTTP_PORT}`));

setInterval(() => {
  if (!clients.size) return;
  const message = wsFrame(buildFrame(), 2);
  for (const c of clients) if (c.writableLength < 65536) c.write(message);
}, 1000 / 60);

setInterval(() => {
  console.log(`packets/s  Art-Net ${stats.artnet}  sACN ${stats.sacn}  universes seen ${universes.size} of ${usedUniverses.length}`);
  stats.artnet = stats.sacn = 0;
}, 1000);
