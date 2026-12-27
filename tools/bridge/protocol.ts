// The parts of the bridge that only read and write bytes: Art-Net, sACN, and the frames of a WebSocket.
import type { Arriving } from '@stage/core'

export interface Packet extends Arriving { data: Buffer; /** It may come from MadMapper. sACN names its sender, Art-Net does not, so there it always may. */ madmapper: boolean }

export function parseArtnet(p: Buffer): Packet | null {
  if (p.length < 18 || p.toString('latin1', 0, 8) !== 'Art-Net\0' || p.readUInt16LE(8) !== 0x5000) return null
  return { protocol: 'artnet', universe: p.readUInt16LE(14) & 0x7fff, sequence: p[12], data: p.subarray(18, 18 + p.readUInt16BE(16)), madmapper: true, name: '', sender: '', priority: -1 }
}

export function parseSacn(p: Buffer): Packet | null {
  if (p.length < 126 || p.toString('latin1', 4, 13) !== 'ASC-E1.17') return null
  if (p.readUInt32BE(18) !== 4 || p.readUInt32BE(40) !== 2 || p[125] !== 0) return null
  if (p[112] & 0xc0) return null // preview or end-of-stream packet
  return { protocol: 'sacn', universe: p.readUInt16BE(113), sequence: p[111], data: p.subarray(126, 126 + p.readUInt16BE(123) - 1), madmapper: p.toString('latin1', 44, 47) === 'MAD', name: p.toString('latin1', 44, 108).split('\0')[0].replace(/[^ -~]/g, ''), sender: p.toString('hex', 22, 38), priority: p[108] }
}

/** One message to a browser or to Unreal. opcode: 1 text, 2 binary, 8 goodbye. */
export function wsFrame(payload: Buffer, opcode: number) {
  const header = payload.length < 126 ? Buffer.from([0x80 | opcode, payload.length]) : Buffer.alloc(payload.length < 65536 ? 4 : 10)
  if (payload.length >= 65536) { header[0] = 0x80 | opcode; header[1] = 127; header.writeBigUInt64BE(BigInt(payload.length), 2) }
  else if (payload.length >= 126) { header[0] = 0x80 | opcode; header[1] = 126; header.writeUInt16BE(payload.length, 2) }
  return Buffer.concat([header, payload])
}

const LOCAL = /^https?:\/\/(localhost|127(\.\d{1,3}){3}|\[::1\]|[a-z0-9-]+\.localhost)(:\d+)?$/i
/**
 * May a page from this address read the light data? A browser lets every web site connect to programs on this computer, so the bridge has to say no itself.
 * Pages from this computer may, and those named with --allow. A program that is not a browser, such as Unreal, names no address.
 */
export const mayListen = (origin: string | undefined, allow: string[]) => origin === undefined || LOCAL.test(origin) || allow.includes(origin.toLowerCase())
