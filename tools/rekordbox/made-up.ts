// Files as rekordbox writes them, for the tests, after the published description of the format. The songs do not exist.

const MASK = Buffer.from('cbe1eefae5eeadeee9d2e9ebe1e9f3e8e9f4e1', 'hex')
const u16 = (...n: number[]) => Buffer.concat(n.map(v => { const b = Buffer.alloc(2); b.writeUInt16BE(v); return b })), u32 = (...n: number[]) => Buffer.concat(n.map(v => { const b = Buffer.alloc(4); b.writeUInt32BE(v); return b }))
const section = (name: string, head: Buffer, body: Buffer) => Buffer.concat([Buffer.from(name), u32(12 + head.length, 12 + head.length + body.length), head, body])
const file = (...parts: Buffer[]) => { const all = Buffer.concat(parts); return Buffer.concat([Buffer.from('PMAI'), u32(28, 28 + all.length), Buffer.alloc(16), all]) }

/** 120 beats a minute: beat 1 is at .1 s, beat 33 at 16.1 s. */
export const dat = (name = '?/A song.aiff', count = 128) => {
  const path = Buffer.from(`${name}\0`, 'utf16le').swap16()
  return file(section('PPTH', u32(path.length), path), section('PQTZ', Buffer.concat([u32(0, 0x80000), u32(count)]), Buffer.concat(Array.from({ length: count }, (_, i) => Buffer.concat([u16(i % 4 + 1, 12000), u32(100 + i * 500)])))))
}
export function ext(mood: number, parts: { beat: number; kind: number; fill?: number }[], end: number, masked = false) {
  const body = Buffer.concat([u16(mood), Buffer.alloc(6), u16(end), Buffer.alloc(4), ...parts.map((p, i) => { const b = Buffer.alloc(24); b.writeUInt16BE(i + 1, 0); b.writeUInt16BE(p.beat, 2); b.writeUInt16BE(p.kind, 4); if (p.fill) { b[21] = 1; b.writeUInt16BE(p.fill, 22) } return b })])
  if (masked) body.forEach((b, i) => { body[i] = b ^ (MASK[i % 19] + parts.length & 255) })
  // The first 16 seconds are half as loud as the rest. The upper three bits are the colour, which doesn't count.
  const wave = Buffer.from(Array.from({ length: 64 * 150 }, (_, i) => (i < 16.1 * 150 ? 10 : 20) | 0xe0))
  return file(section('PWV3', u32(1, wave.length, 0), wave), section('PSSI', Buffer.concat([u32(24), u16(parts.length)]), body))
}
export const PARTS = [{ beat: 1, kind: 1 }, { beat: 33, kind: 2, fill: 61 }, { beat: 65, kind: 5 }, { beat: 97, kind: 6 }]
