// Finds what rekordbox keeps on this computer. It only reads, rekordbox may stay open.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { readSong } from './song.ts'
import type { Song } from './song.ts'

export const home = () => process.platform === 'win32' ? join(process.env.APPDATA ?? homedir(), 'Pioneer', 'rekordbox') : join(homedir(), 'Library', 'Pioneer', 'rekordbox')

/** All songs that rekordbox has analysed, also those without parts. A file that can't be read is passed over and named in `failed`. */
export function readLibrary(folder: string) {
  const root = join(folder, 'share', 'PIONEER', 'USBANLZ'), songs: Song[] = [], failed: string[] = []
  if (!existsSync(root)) throw new Error(`rekordbox keeps nothing at ${root}. Give its folder with --from.`)
  for (const entry of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
    if (!entry.endsWith('ANLZ0000.DAT')) continue
    const dat = join(root, entry), ext = dat.replace(/DAT$/, 'EXT')
    try { songs.push(readSong(readFileSync(dat), existsSync(ext) ? readFileSync(ext) : undefined)) } catch (e) { failed.push(`${entry}: ${(e as Error).message}`) }
  }
  return { songs: songs.sort((a, b) => a.name.localeCompare(b.name)), failed }
}
