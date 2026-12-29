// The files here are made up, after the published description of the format. No song of anybody is in this repo.
import assert from 'node:assert/strict'
import type { ServerResponse } from 'node:http'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { readLibrary } from './library.ts'
import { dat, ext, PARTS } from './made-up.ts'
import { answer, songFinder } from './serve.ts'
import { readSong } from './song.ts'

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

test('the page can ask for one song by the name of its file, and gets nothing else', () => {
  const folder = mkdtempSync(join(tmpdir(), 'rekordbox-')), put = (at: string, name: string, bytes: Buffer) => { const d = join(folder, 'share', 'PIONEER', 'USBANLZ', at); mkdirSync(d, { recursive: true }); writeFileSync(join(d, name), bytes) }
  const ask = (find: ReturnType<typeof songFinder>, url: string) => { let said = ''; answer(find, url, { writeHead() {}, end(s: string) { said = s } } as unknown as ServerResponse); return JSON.parse(said) as { name: string; parts: unknown[] } | null }
  try {
    assert.equal(ask(songFinder(join(folder, 'nowhere')), '/?file=a.mp3'), null)
    put('a/1', 'ANLZ0000.DAT', dat('?/Caf\u00e9.mp3')); put('a/1', 'ANLZ0000.EXT', ext(1, PARTS, 129)); put('b/2', 'ANLZ0000.DAT', dat('?/No parts.mp3')); put('c/3', 'ANLZ0000.DAT', Buffer.from('broken, not a song')); const find = songFinder(folder)
    assert.equal(ask(find, `/?file=${encodeURIComponent('Cafe\u0301.MP3')}`)?.parts.length, 4, 'also with the accent spelled the other way'); assert.equal(ask(find, '/?file=No%20parts.mp3'), null); assert.equal(ask(find, '/?file=mp3'), null); assert.equal(ask(find, '/'), null)
    put('d/4', 'ANLZ0000.DAT', dat('?/Later.mp3')); put('d/4', 'ANLZ0000.EXT', ext(1, PARTS, 129)); assert.equal(ask(find, '/?file=Later.mp3')?.name, 'Later.mp3', 'a song that rekordbox has analysed meanwhile')
  } finally { rmSync(folder, { recursive: true, force: true }) }
})
