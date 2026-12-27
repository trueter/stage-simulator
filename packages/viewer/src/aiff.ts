// AIFF is the music file of Macs and DJ programs, but Chrome can't play it. Without compression it is the same sound as a WAV file, only with the bytes the other way round, so the page turns it into one.

/** The same music as a WAV file, or nothing if this is no AIFF file or a compressed one. */
export function aiffToWav(file: ArrayBuffer): Blob | null {
  const v = new DataView(file), word = (o: number) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3))
  if (file.byteLength < 12 || word(0) !== 'FORM' || !['AIFF', 'AIFC'].includes(word(8))) return null
  let channels = 0, bits = 0, rate = 0, kind = 'NONE', from = 0, long = 0
  for (let o = 12; o + 8 <= file.byteLength;) {
    const name = word(o), size = v.getUint32(o + 4), at = o + 8
    if (name === 'COMM' && at + 18 <= file.byteLength) { channels = v.getInt16(at); bits = v.getInt16(at + 6); rate = Math.round((v.getUint32(at + 10) * 2 ** 32 + v.getUint32(at + 14)) * 2 ** ((v.getUint16(at + 8) & 0x7fff) - 16383 - 63)); if (word(8) === 'AIFC' && at + 22 <= file.byteLength) kind = word(at + 18) }
    if (name === 'SSND' && at + 8 <= file.byteLength) { from = at + 8 + v.getUint32(at); long = Math.min(size - 8 - v.getUint32(at), file.byteLength - from) }
    o = at + size + size % 2
  }
  const floats = kind === 'fl32' || kind === 'FL32', bytes = Math.ceil(bits / 8); if (!(channels > 0 && rate > 0 && long > 0) || ![2, 3, 4].includes(bytes) || !['NONE', 'twos', 'sowt', 'fl32', 'FL32'].includes(kind)) return null
  long -= long % (channels * bytes); const sound = new Uint8Array(file.slice(from, from + long))
  if (kind !== 'sowt') for (let i = 0; i < long; i += bytes) for (let a = i, b = i + bytes - 1; a < b; a++, b--) { const one = sound[a]; sound[a] = sound[b]; sound[b] = one }
  const head = new DataView(new ArrayBuffer(44)), write = (o: number, text: string) => { for (let i = 0; i < 4; i++) head.setUint8(o + i, text.charCodeAt(i)) }
  write(0, 'RIFF'); head.setUint32(4, 36 + long, true); write(8, 'WAVE'); write(12, 'fmt '); head.setUint32(16, 16, true); head.setUint16(20, floats ? 3 : 1, true); head.setUint16(22, channels, true); head.setUint32(24, rate, true); head.setUint32(28, rate * channels * bytes, true); head.setUint16(32, channels * bytes, true); head.setUint16(34, bytes * 8, true); write(36, 'data'); head.setUint32(40, long, true)
  return new Blob([head.buffer, sound], { type: 'audio/wav' })
}
