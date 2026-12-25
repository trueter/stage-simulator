// Art-Net and sACN packets as MadMapper or a lighting desk sends them, for tests and for fake-madmapper.ts.

export const artnet = (universe: number, sequence: number, data: Buffer) => {
  const h = Buffer.alloc(18);
  h.write('Art-Net\0', 'latin1');
  h.writeUInt16LE(0x5000, 8);
  h.writeUInt16BE(14, 10);
  h[12] = sequence || 1;
  h.writeUInt16LE(universe, 14);
  h.writeUInt16BE(data.length, 16);
  return Buffer.concat([h, data]);
};

export const sacn = (universe: number, sequence: number, data: Buffer) => {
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
