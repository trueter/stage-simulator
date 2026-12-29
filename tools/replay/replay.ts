// Tests a stage without a screen, as numbers, pictures or a video, and compares two versions: pnpm replay <what> [event] [stage]
import fs from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { gunzipSync, gzipSync } from 'node:zlib'
import type { SongParts } from '@stage/lights'
import { findStage, main, ROOT, stop } from '@tools/events'
import type { Found } from '@tools/events'
import { png, readPng } from '../unreal/StageSimulator/png.ts'
import { compareNumbers, comparePictures } from './compare.ts'
import { numbersOf } from './numbers.ts'
import type { Colours, Numbers } from './numbers.ts'
import { openPages } from './pictures.ts'
import { report } from './report.ts'
import type { PictureChange } from './report.ts'
import { mistake, standard, USUAL } from './setups.ts'
import type { Setup } from './setups.ts'

const HELP = `pnpm replay numbers [event] [stage]    what every light does, without any picture
pnpm replay pictures [event] [stage]   the pictures that are compared: views, light programs, times of day, playing live
pnpm replay picture [event] [stage]    one picture of your choice
pnpm replay video [event] [stage]      a video of your choice, without sound
pnpm replay compare <before> <after>   what differs between two folders of numbers and pictures

  --out <folder>     where the files go, "replay" if left out
  --only <text>      only runs or pictures with this in their name
  --songs <file>     numbers: plays the songs that "pnpm rekordbox --out" has written
  --size 960x540     --sharp 1        points of the picture, and pixels for each
  --view "DJ view"   --light "Heartbeat"   --hour ${USUAL.hour}   --at ${USUAL.at} (seconds that have played before)
  --live Peak        --look "Great star"   --mood Ocean   --bpm ${USUAL.bpm}
  --theme Thai       what the stage wears
  --demo 120         the demo flight from this second on
  --hide "Crowd,Tent"
  --seconds 10       --fps 30         of a video`

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
/** Where the files of a stage are inside a folder. */
const folderOf = (out: string, { event, placement }: Found) => path.join(out, event.id, placement.stage.id)
const saves = (file: string, data: string | Uint8Array) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, data) }
const near = (file: string) => path.relative(process.cwd(), file) || '.'

function readNumbers(dir: string): { numbers: Numbers; colours: Colours } | null {
  const file = path.join(dir, 'numbers.json'); if (!fs.existsSync(file)) return null
  const numbers = JSON.parse(fs.readFileSync(file, 'utf8')) as Numbers, all = gunzipSync(fs.readFileSync(path.join(dir, 'colours.gz'))), whole = numbers.runs.reduce((s, r) => s + r.moments.length, 0); let at = 0
  return { numbers, colours: numbers.runs.map(r => { const long = all.length / whole * r.moments.length; at += long; return all.subarray(at - long, at) }) }
}
/** The pictures in a folder: their names and files. */
const readPictures = (dir: string): Record<string, string> => { const file = path.join(dir, 'pictures.json'); return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, string> : {} }

/** Every stage that is in one of the two folders, as event/stage. */
const stagesIn = (dirs: string[]) => [...new Set(dirs.flatMap(d => fs.readdirSync(d, { withFileTypes: true }).filter(e => e.isDirectory()).flatMap(e => fs.readdirSync(path.join(d, e.name), { withFileTypes: true }).filter(s => ['numbers.json', 'pictures.json'].some(f => fs.existsSync(path.join(d, e.name, s.name, f)))).map(s => `${e.name}/${s.name}`))))].sort()

function compare(before: string, after: string, out: string) {
  for (const d of [before, after]) if (!fs.existsSync(d)) stop(`There is no folder "${d}".`)
  const found = stagesIn([before, after]).map(stage => {
    const [a, b] = [before, after].map(d => path.join(d, stage)), was = readNumbers(a), is = readNumbers(b), old = readPictures(a), now = readPictures(b), changes: PictureChange[] = []; let same = 0
    const copy = (from: string, as: string) => { const to = path.join(stage, as); saves(path.join(out, to), fs.readFileSync(from)); return to }
    for (const name of new Set([...Object.keys(old), ...Object.keys(now)])) {
      const x = old[name] && path.join(a, old[name]), y = now[name] && path.join(b, now[name]), its = slug(name)
      if (!x || !y) { changes.push({ name, share: 1, most: 255, before: x ? copy(x, `${its}-before.png`) : undefined, after: y ? copy(y, `${its}-after.png`) : undefined }); continue }
      const p = readPng(fs.readFileSync(y)), d = comparePictures(readPng(fs.readFileSync(x)), p); if (d?.share === 0) { same++; continue }
      const shown = path.join(stage, `${its}-difference.png`); if (d) saves(path.join(out, shown), png(p.wide, p.high, 3, d.shown))
      changes.push({ name, share: d?.share ?? 1, most: d?.most ?? 255, before: copy(x, `${its}-before.png`), after: copy(y, `${its}-after.png`), difference: d ? shown : undefined })
    }
    return { stage, numbers: was && is ? compareNumbers(was, is) : null, pictures: { changes: changes.sort((p, q) => q.share - p.share), same } }
  })
  const { page, summary } = report(found); saves(path.join(out, 'index.html'), page); saves(path.join(out, 'summary.md'), summary); console.log(summary); console.log(`The pictures side by side: ${near(path.join(out, 'index.html'))}`)
}

async function run() {
  const text = { type: 'string' } as const, { values: o, positionals } = parseArgs({ allowPositionals: true, options: { out: text, only: text, songs: text, size: text, sharp: text, view: text, light: text, live: text, look: text, mood: text, theme: text, bpm: text, hour: text, at: text, demo: text, hide: text, seconds: text, fps: text, help: { type: 'boolean' } } })
  const [what, first, second] = positionals, out = path.resolve(o.out ?? path.join(ROOT, 'replay')); if (o.help || !what) { console.log(HELP); return }
  const number = (name: 'sharp' | 'bpm' | 'hour' | 'at' | 'demo' | 'seconds' | 'fps', from: number, to: number) => { const v = o[name]; if (v === undefined) return undefined; const n = Number(v); if (!v.trim() || !(n >= from && n <= to)) stop(`--${name} goes from ${from} to ${to}.`); return n }
  if (what === 'compare') { if (!first || !second) stop('Name the folder from before and the one from after.'); compare(path.resolve(first), path.resolve(second), out); return }
  if (!['numbers', 'pictures', 'picture', 'video'].includes(what)) stop(HELP)
  const found = await findStage(first, second), dir = folderOf(out, found), began = performance.now(), took = () => `${Math.round((performance.now() - began) / 1000)} seconds`
  if (what === 'numbers') {
    const songs = o.songs ? JSON.parse(fs.readFileSync(o.songs, 'utf8')) as SongParts[] : [], { numbers, colours } = numbersOf(found.placement.stage, { songs, only: o.only }); if (!numbers.runs.length) stop(`Nothing has "${o.only}" in its name.`)
    saves(path.join(dir, 'numbers.json'), JSON.stringify(numbers)); saves(path.join(dir, 'colours.gz'), gzipSync(Buffer.concat(colours), { level: 1 }))
    for (const r of numbers.runs) console.log(`${r.name}: ${r.moments.at(-1)!.t} seconds, at most ${r.flashes} flashes a second${r.dark ? `, dark for ${r.dark} seconds` : ''}`); console.log(`${near(dir)}, ${took()}`); return
  }
  const size = /^(\d{2,4})x(\d{2,4})$/.exec(o.size ?? '960x540') ?? stop('A size looks like this: 1600x900.'), pages = { width: +size[1], height: +size[2], sharp: number('sharp', 1, 3) ?? 1 }
  if (what === 'pictures') {
    const all = standard(found.event, found.placement).map(b => b.filter(s => s.name.toLowerCase().includes((o.only ?? '').toLowerCase()))).filter(b => b.length), last = all[0]?.at(-1) ?? stop(`No picture has "${o.only}" in its name.`), files: Record<string, string> = {}; let known: Buffer | undefined
    const open = await openPages(found, pages), left = [...all]
    try {
      const work = async () => { for (let b = left.shift(); b; b = left.shift()) await open.pictures(b, (s, file) => { files[s.name] = `${slug(s.name)}.png`; saves(path.join(dir, files[s.name]), file); if (s === last) known = file; console.log(s.name) }) }
      await Promise.all([work(), work()]) // more at once are not faster: each uses all of the processor
      await open.pictures([last], (_, file) => { if (!known?.equals(file)) throw new Error(`"${last.name}" looks different when it is taken again, so these pictures can't be compared. Something moves by the real clock or by chance.`) })
    } finally { await open.close() }
    saves(path.join(dir, 'pictures.json'), JSON.stringify(Object.fromEntries(all.flat().map(s => [s.name, files[s.name]])), null, 2)); console.log(`${all.flat().length} pictures in ${near(dir)}, ${took()}. One was taken twice and came out the same.`); return
  }
  const setup: Setup = { name: '', view: o.view, light: o.light, live: o.live, look: o.look, mood: o.mood, theme: o.theme, bpm: number('bpm', 60, 200), hour: number('hour', 0, 24), at: number('at', 0, 600), demo: number('demo', 0, 3600), hide: o.hide?.split(',').map(h => h.trim()) }
  const wrong = mistake(found.placement, setup); if (wrong) stop(wrong)
  const its = slug([setup.demo === undefined ? setup.view ?? '' : `demo ${setup.demo}`, setup.light ?? '', setup.live ?? '', setup.look ?? '', setup.mood ?? '', setup.theme ?? '', setup.hour === undefined ? '' : `hour ${setup.hour}`].join(' ')) || 'stage', file = path.join(dir, `${its}.${what === 'video' ? 'mp4' : 'png'}`), open = await openPages(found, pages)
  try {
    if (what === 'picture') await open.pictures([setup], (_, data) => { saves(file, data) })
    else { fs.mkdirSync(dir, { recursive: true }); let told = 0; await open.video(setup, { seconds: number('seconds', .1, 600) ?? 10, fps: number('fps', 1, 60) ?? 30, file, says: share => { if (share >= told + .1 || share === 1) { told = share; console.log(`${Math.round(share * 100)} %, ${took()}`) } } }) }
  } finally { await open.close() }
  console.log(`${near(file)}, ${took()}`)
}
if (main(import.meta)) await run().catch((e: unknown) => stop((e as Error).message))
