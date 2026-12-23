// Stands in for MadMapper: sends a moving colour pattern as Art-Net or sACN.
// Run: pnpm fake-madmapper artnet [event] [stage] [--to 192.168.1.20]   or   pnpm fake-madmapper sacn [event] [stage] [--interface 127.0.0.1]
// sACN goes to everyone on the network. With --interface 127.0.0.1 it stays on this computer; start the bridge with the same option.
import dgram from 'node:dgram';
import { parseArgs } from 'node:util';
import { lightList } from './light-list.ts';

const { values: { to: target, interface: iface }, positionals: [mode = 'artnet', event, stage] } = parseArgs({ allowPositionals: true, options: { to: { type: 'string', default: '127.0.0.1' }, interface: { type: 'string' } } });
const { patch: { fixtures } } = await lightList(event, stage);
const UNIVERSES = Math.max(...fixtures.map((f) => f.universe + Math.floor((f.address + f.channels - 2) / 510)));
const socket = dgram.createSocket('udp4');
if (iface) await new Promise<void>((done) => socket.bind(0, () => { socket.setMulticastInterface(iface); done(); }));

const artnet = (universe: number, sequence: number, data: Buffer) => {
  const h = Buffer.alloc(18);
  h.write('Art-Net\0', 'latin1');
  h.writeUInt16LE(0x5000, 8);
  h.writeUInt16BE(14, 10);
  h[12] = sequence || 1;
  h.writeUInt16LE(universe, 14);
  h.writeUInt16BE(data.length, 16);
  return Buffer.concat([h, data]);
};

const sacn = (universe: number, sequence: number, data: Buffer) => {
  const h = Buffer.alloc(126);
  h.writeUInt16BE(0x10, 0);
  h.write('ASC-E1.17\0\0\0', 4, 'latin1');
  h.writeUInt16BE(0x7000 | 622, 16);
  h.writeUInt32BE(4, 18);
  h.write('stage-simulation', 22, 'latin1');
  h.writeUInt16BE(0x7000 | 600, 38);
  h.writeUInt32BE(2, 40);
  h.write('fake-madmapper', 44, 'latin1');
  h[108] = 100;
  h[111] = sequence;
  h.writeUInt16BE(universe, 113);
  h.writeUInt16BE(0x7000 | 523, 115);
  h[117] = 2;
  h[118] = 0xa1;
  h.writeUInt16BE(1, 121);
  h.writeUInt16BE(513, 123);
  return Buffer.concat([h, data]);
};

const wave = (x: number) => Math.round(127.5 + 127.5 * Math.sin(x));
let sequence = 0;
setInterval(() => {
  sequence = (sequence + 1) & 255;
  const t = Date.now() / 1000;
  for (let u = 1; u <= UNIVERSES; u++) {
    const data = Buffer.alloc(512);
    for (let i = 0; i < 170; i++) {
      const p = t * 3 - (i + u * 170) * 0.06;
      data[i * 3] = wave(p);
      data[i * 3 + 1] = wave(p + 2) >> 2;
      data[i * 3 + 2] = wave(p + 4);
    }
    if (mode === 'sacn') socket.send(sacn(u, sequence, data), 5568, `239.255.${u >> 8}.${u & 255}`);
    else socket.send(artnet(u, sequence, data), 6454, target);
  }
}, 25);
console.log(`Sending ${UNIVERSES} universes of ${mode} at 40 frames per second`);
