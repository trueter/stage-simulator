// Tells the page what rekordbox knows about the music file that somebody plays there. A page can't read rekordbox's files itself, but `pnpm dev`, which serves it, can. It only reads, only when asked for a song by its file name, and nothing leaves the computer.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import type { ServerResponse } from 'node:http'
import { basename, join } from 'node:path'
import type { Plugin } from 'vite'
import { home } from './library.ts'
import { readSong } from './song.ts'
import type { Song } from './song.ts'

/** Where the page asks, see packages/viewer/src/rekordbox.ts. */
export const WHERE = '/rekordbox'

/** Accents come in two spellings, and Macs mix them. */
const plain = (name: string) => basename(name.replaceAll('\\', '/')).normalize('NFC').toLowerCase()

/** Finds songs by the names of their files. Reading all names takes a moment, so it keeps them until one is missing. */
export function songFinder(folder = home()) {
  let names: Map<string, string[]> | null = null
  function read() {
    const root = join(folder, 'share', 'PIONEER', 'USBANLZ'), all = new Map<string, string[]>(); if (!existsSync(root)) return all
    for (const entry of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
      if (!entry.endsWith('ANLZ0000.DAT')) continue
      const dat = join(root, entry); try { const name = plain(readSong(readFileSync(dat)).name); all.set(name, [...all.get(name) ?? [], dat]) } catch { /* a file that can't be read is no song */ }
    }
    return all
  }
  /** The song with its parts, if rekordbox has found any. Of several with one name the one with the most beats counts. */
  return (file: string): Song | null => {
    const name = plain(file); if (!names?.has(name)) names = read()
    const songs = (names.get(name) ?? []).flatMap(dat => { const ext = dat.replace(/DAT$/, 'EXT'); try { return [readSong(readFileSync(dat), existsSync(ext) ? readFileSync(ext) : undefined)] } catch { return [] } })
    return songs.filter(s => s.parts.length).sort((a, b) => b.beats.length - a.beats.length)[0] ?? null
  }
}

/** Answers ?file=name with the song, or with null. */
export function answer(find: ReturnType<typeof songFinder>, url: string, res: ServerResponse) {
  const file = new URL(url, 'http://here').searchParams.get('file'); let song: Song | null = null; if (file) try { song = find(file) } catch { /* rekordbox's folder may not be read */ }
  res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(song))
}

export function rekordbox(): Plugin {
  return { name: 'stage-rekordbox', apply: 'serve', configureServer(server) { const find = songFinder(); server.middlewares.use(WHERE, (req, res) => { answer(find, req.url ?? '/', res) }) } }
}
