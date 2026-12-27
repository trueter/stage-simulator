import assert from 'node:assert/strict'
import { test } from 'node:test'
import { aiffToWav } from '../src/aiff.ts'

const chunk = (name: string, body: Buffer) => { const size = Buffer.alloc(4); size.writeUInt32BE(body.length); return Buffer.concat([Buffer.from(name), size, body, Buffer.alloc(body.length % 2)]) }
/** 44100 a second, as an 80 bit number. */
const RATE = Buffer.from('400eac44000000000000', 'hex')
function aiff(bits: number, sound: Buffer, kind?: string) { const comm = Buffer.alloc(8); comm.writeInt16BE(2, 0); comm.writeUInt32BE(sound.length / (bits / 4), 2); comm.writeInt16BE(bits, 6); const all = Buffer.concat([Buffer.from(kind ? 'AIFC' : 'AIFF'), chunk('NAME', Buffer.from('odd')), chunk('COMM', Buffer.concat([comm, RATE, Buffer.from(kind ? `${kind}\0\0` : '')])), chunk('SSND', Buffer.concat([Buffer.alloc(8), sound]))]), size = Buffer.alloc(4); size.writeUInt32BE(all.length); const b = Buffer.concat([Buffer.from('FORM'), size, all]); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }

test('an AIFF file becomes a WAV file with the same sound', async () => {
  for (const [bits, from, to] of [[16, '0102030405060708', '0201040306050807'], [24, '010203040506', '030201060504']] as const) {
    const wav = Buffer.from(await aiffToWav(aiff(bits, Buffer.from(from, 'hex')))!.arrayBuffer()); assert.equal(wav.toString('latin1', 0, 4) + wav.toString('latin1', 8, 12), 'RIFFWAVE'); assert.deepEqual([wav.readUInt16LE(20), wav.readUInt16LE(22), wav.readUInt32LE(24), wav.readUInt16LE(34), wav.readUInt32LE(40)], [1, 2, 44_100, bits, from.length / 2]); assert.equal(wav.toString('hex', 44), to)
  }
  assert.equal(Buffer.from(await aiffToWav(aiff(16, Buffer.from('01020304', 'hex'), 'sowt'))!.arrayBuffer()).toString('hex', 44), '01020304', 'some are the right way round already')
})
test('what is no AIFF file, or a compressed one, is left alone', () => { assert.equal(aiffToWav(new ArrayBuffer(4)), null); assert.equal(aiffToWav(new Uint8Array(64).buffer), null); assert.equal(aiffToWav(aiff(16, Buffer.alloc(4), 'ima4')), null) })
