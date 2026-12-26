// The files here are made up, after the published description of the format. No song of anybody is in this repo.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { readLibrary } from './library.ts'
import { readSong } from './song.ts'

const MASK = Buffer.from('cbe1eefae5eeadeee9d2e9ebe1e9f3e8e9f4e1', 'hex')
const u16 = (...n: number[]) => Buffer.concat(n.map(v => { const b = Buffer.alloc(2); b.writeUInt16BE(v); return b })), u32 = (...n: number[]) => Buffer.concat(n.map(v => { const b = Buffer.alloc(4); b.writeUInt32BE(v); return b }))
const section = (name: string, head: Buffer, body: Buffer) => Buffer.concat([Buffer.from(name), u32(12 + head.length, 12 + head.length + body.length), head, body])
const file = (...parts: Buffer[]) => { const all = Buffer.concat(parts); return Buffer.concat([Buffer.from('PMAI'), u32(28, 28 + all.length), Buffer.alloc(16), all]) }

/** 120 beats a minute: beat 1 is at .1 s, beat 33 at 16.1 s. */
const dat = (name = '?/A song.aiff', count = 128) => {
  const path = Buffer.from(`${name}\0`, 'utf16le').swap16()
  return file(section('PPTH', u32(path.length), path), section('PQTZ', Buffer.concat([u32(0, 0x80000), u32(count)]), Buffer.concat(Array.from({ length: count }, (_, i) => Buffer.concat([u16(i % 4 + 1, 12000), u32(100 + i * 500)])))))
}
function ext(mood: number, parts: { beat: number; kind: number; fill?: number }[], end: number, masked = false) {
  const body = Buffer.concat([u16(mood), Buffer.alloc(6), u16(end), Buffer.alloc(4), ...parts.map((p, i) => { const b = Buffer.alloc(24); b.writeUInt16BE(i + 1, 0); b.writeUInt16BE(p.beat, 2); b.writeUInt16BE(p.kind, 4); if (p.fill) { b[21] = 1; b.writeUInt16BE(p.fill, 22) } return b })])
  if (masked) body.forEach((b, i) => { body[i] = b ^ (MASK[i % 19] + parts.length & 255) })
  // The first 16 seconds are half as loud as the rest. The upper three bits are the colour, which doesn't count.
  const wave = Buffer.from(Array.from({ length: 64 * 150 }, (_, i) => (i < 16.1 * 150 ? 10 : 20) | 0xe0))
  return file(section('PWV3', u32(1, wave.length, 0), wave), section('PSSI', Buffer.concat([u32(24), u16(parts.length)]), body))
}
const PARTS = [{ beat: 1, kind: 1 }, { beat: 33, kind: 2, fill: 61 }, { beat: 65, kind: 5 }, { beat: 97, kind: 6 }]

test('beats and parts of a song come out in seconds', () => {
  const s = readSong(dat(), ext(1, PARTS, 129))
  assert.equal(s.name, 'A song.aiff'); assert.equal(s.bpm, 120); assert.equal(s.mood, 'high'); assert.equal(s.beats.length, 128); assert.deepEqual(s.bar.slice(0, 5), [1, 2, 3, 4, 1])
  assert.deepEqual(s.parts, [
    { at: .1, until: 16.1, beats: 32, name: 'intro', loud: .5 },
    { at: 16.1, until: 32.1, beats: 32, name: 'up', fill: 30.1, loud: 1 },
    { at: 32.1, until: 48.1, beats: 32, name: 'chorus', loud: 1 },
    { at: 48.1, until: 64.1, beats: 32, name: 'outro', loud: 1 },
  ])
})

test('the same number means another part in a calmer song', () => {
  assert.deepEqual(readSong(dat(), ext(2, PARTS, 129)).parts.map(p => p.name), ['intro', 'verse', 'verse', 'verse'])
  assert.deepEqual(readSong(dat(), ext(3, [{ beat: 1, kind: 8 }, { beat: 33, kind: 9 }, { beat: 65, kind: 10 }], 129)).parts.map(p => p.name), ['bridge', 'chorus', 'outro'])
})

test('parts that are hidden, as on a USB stick, are the same', () => assert.deepEqual(readSong(dat(), ext(1, PARTS, 129, true)), readSong(dat(), ext(1, PARTS, 129))))

test('a song without parts still has its beats, and another file is refused', () => {
  const s = readSong(dat()); assert.equal(s.beats.length, 128); assert.deepEqual(s.parts, [])
  assert.throws(() => readSong(Buffer.from('something else entirely')), /not an analysis file/)
})

test('the library is read as a whole, and a broken file does not stop it', () => {
  const folder = mkdtempSync(join(tmpdir(), 'rekordbox-')), put = (at: string, name: string, bytes: Buffer) => { const d = join(folder, 'share', 'PIONEER', 'USBANLZ', at); mkdirSync(d, { recursive: true }); writeFileSync(join(d, name), bytes) }
  try {
    put('a/1', 'ANLZ0000.DAT', dat('?/Second.mp3')); put('a/1', 'ANLZ0000.EXT', ext(1, PARTS, 129)); put('b/2', 'ANLZ0000.DAT', dat('?/First.mp3')); put('c/3', 'ANLZ0000.DAT', Buffer.from('broken, not a song'))
    const { songs, failed } = readLibrary(folder)
    assert.deepEqual(songs.map(s => [s.name, s.parts.length]), [['First.mp3', 0], ['Second.mp3', 4]]); assert.equal(failed.length, 1)
    assert.throws(() => readLibrary(join(folder, 'nowhere')), /--from/)
  } finally { rmSync(folder, { recursive: true, force: true }) }
})
