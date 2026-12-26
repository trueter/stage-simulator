// pnpm rekordbox ["part of a name"] [--out songs.json] [--from folder]
// Shows the parts of the songs in rekordbox, or writes them to a file for the lights.
import { writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { home, readLibrary } from './library.ts'

const { values, positionals } = parseArgs({ allowPositionals: true, options: { out: { type: 'string' }, from: { type: 'string' } } })
const { songs, failed } = readLibrary(values.from ?? home()), wanted = positionals.join(' ').toLowerCase()
const found = songs.filter(s => s.name.toLowerCase().includes(wanted)), withParts = found.filter(s => s.parts.length)
const clock = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`

if (values.out) { writeFileSync(values.out, JSON.stringify(withParts)); console.log(`${withParts.length} songs with their parts are in ${values.out}. It holds the names of your songs, so keep it out of the repo.`) }
else if (wanted) for (const s of found) {
  console.log(`\n${s.name}: ${s.bpm} beats a minute${s.mood ? `, mood ${s.mood}` : ', no parts. Let rekordbox analyse its phrases'}`)
  for (const p of s.parts) console.log(`  ${clock(p.at).padStart(7)}  ${p.name.padEnd(7)} ${String(p.beats).padStart(4)} beats  loud ${(p.loud ?? 0).toFixed(2)}${p.fill === undefined ? '' : `  leads over from ${clock(p.fill)}`}`)
}
else console.log(`${songs.length} songs, ${withParts.length} of them with parts. Name one to see its parts, or write all to a file with --out.`)
if (!found.length) console.log('No song has that in its name.')
if (failed.length) console.log(`${failed.length} could not be read, the first one: ${failed[0]}`)
