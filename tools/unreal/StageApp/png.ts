// Writes and reads PNG without any library.
import { crc32, deflateSync, inflateSync } from 'node:zlib';

/** channels: 1 for grey, 3 for colour. note: a line of text that goes along with the picture. */
export function png(wide: number, high: number, channels: 1 | 3, pixels: Uint8Array, note?: string) {
  if (pixels.length !== wide * high * channels) throw new Error(`${pixels.length} bytes are not ${wide} x ${high} x ${channels}`);
  const part = (name: string, data: Uint8Array) => { const body = Buffer.concat([Buffer.from(name, 'latin1'), data]), out = Buffer.alloc(body.length + 8); out.writeUInt32BE(data.length); body.copy(out, 4); out.writeUInt32BE(crc32(body), body.length + 4); return out; };
  const head = Buffer.alloc(13); head.writeUInt32BE(wide); head.writeUInt32BE(high, 4); head[8] = 8; head[9] = channels === 1 ? 0 : 2;
  const row = wide * channels, lines = Buffer.alloc((row + 1) * high); for (let y = 0; y < high; y++) lines.set(pixels.subarray(y * row, (y + 1) * row), y * (row + 1) + 1); // each line begins with 0: not filtered
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), part('IHDR', head), ...note ? [part('tEXt', Buffer.from(`Comment\0${note}`, 'latin1'))] : [], part('IDAT', deflateSync(lines)), part('IEND', new Uint8Array())]);
}

/** Only for pictures that png() has written. */
export function readPng(file: Buffer) {
  let wide = 0, high = 0, channels = 1, note = '', packed = Buffer.alloc(0);
  for (let at = 8; at < file.length;) {
    const long = file.readUInt32BE(at), name = file.toString('latin1', at + 4, at + 8), data = file.subarray(at + 8, at + 8 + long); at += long + 12;
    if (name === 'IHDR') { wide = data.readUInt32BE(0); high = data.readUInt32BE(4); channels = data[9] === 0 ? 1 : 3; } else if (name === 'tEXt') note = data.toString('latin1').split('\0')[1]; else if (name === 'IDAT') packed = Buffer.concat([packed, data]);
  }
  const lines = inflateSync(packed), row = wide * channels, pixels = new Uint8Array(row * high);
  for (let y = 0; y < high; y++) { if (lines[y * (row + 1)]) throw new Error('This picture was not written by png()'); pixels.set(lines.subarray(y * (row + 1) + 1, (y + 1) * (row + 1)), y * row); }
  return { wide, high, channels, note, pixels };
}
