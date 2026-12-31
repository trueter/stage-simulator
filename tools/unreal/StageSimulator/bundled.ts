// Remembers which code the packaged app was made from, so that `pnpm app` can say whether it is older than the code in this folder.
// app.sh and windows.ts call it: "begin" before they build, "done" with the new app, which then takes the place of the old one.
// If the old one is open, the new one stays where it is until that is closed: tools/mcp/restart.ts asks for it, and whatever opens the app next looks for it too.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

const here = import.meta.dirname, root = path.join(here, '../../..'), mac = process.platform === 'darwin', linux = process.platform === 'linux'
/** What a person opens, and in it the program itself. */
export const APP = path.join(here, 'App', mac ? 'Stage Simulator.app' : `Stage Simulator/StageSimulator.${linux ? 'sh' : 'exe'}`)
const program = mac ? path.join(APP, 'Contents/Info.plist') : APP
const begun = path.join(here, 'Saved/made-from.json'), note = path.join(here, 'App/made-from.json'), waiting = path.join(here, 'Saved/ready.json'), before = path.join(here, 'Saved/Before')
/** What is moved as a whole. */
export const FOLDER = mac ? APP : path.dirname(APP)
/** "done" ends with this if the new app is ready, but the old one is open. */
export const OPEN = 3

const event = 'events/afrikaburn-2027', unreal = 'tools/unreal'
/** What ends up in the app. bundled.test.ts finds code that is missing here. */
const PLACES = [
  `${unreal}/StageSimulator`,
  `${event}/event.ts`, `${event}/poster-app.jpg`, `${event}/extras`, `${event}/site`, `${event}/stages`,
  'events/playground/event.ts', 'events/playground/site', 'events/playground/stages', 'events/prayer-grove/event.ts', 'events/prayer-grove/site', 'events/prayer-grove/stages', // under Fun, see places.ts
  'packages/core/src', 'packages/lights/src', 'packages/renderer/src', 'packages/viewer/src/icons.ts', 'packages/viewer/src/icons-license.txt', 'packages/viewer/src/playback.ts', 'packages/viewer/src/snap.ts',
  'tools/bridge/light-list.ts', 'tools/events/src', 'tools/rekordbox/song.ts',
]
/** In those places, but not in the app: tests, texts, pictures, the page's own files, and the scripts that build and start it. */
const NOT = /\.test\.ts$|\/StageBuilder\/(?!Scene\/|Places\/|Scripts\/(?:build|live|rig|tuning)\.py$)|\.md$|\.css$|\/\.gitignore$|\/Tests\/|\/reference\/|\/site\/.*\.py$|\/exports\/(?!pixel-positions\.json$)|\/StageSimulator\/(app\.sh|windows\.ts|engine\.ts|bundled\.ts|start\.ts|launch\.ts|icon\.svg)$/

/** Every file that the app is made from, with a fingerprint. Nothing if this folder is not from git. */
export function sources(): Record<string, string> | undefined {
  const { status, stdout } = spawnSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', ...PLACES], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 })
  if (status !== 0) return undefined
  const files = [...new Set(stdout.split('\0'))].filter(file => file && !NOT.test(file) && fs.existsSync(path.join(root, file))).sort()
  return Object.fromEntries(files.map(file => [file, createHash('sha1').update(fs.readFileSync(path.join(root, file))).digest('hex')]))
}

/** The files that are new, changed or gone. */
export const differences = (before: Record<string, string>, now: Record<string, string>) => [...new Set([...Object.keys(before), ...Object.keys(now)])].filter(file => before[file] !== now[file]).sort()

export function begin() {
  fs.rmSync(waiting, { force: true }) // the build is about to delete that app
  fs.rmSync(begun, { force: true }); const files = sources(); if (!files) return
  fs.mkdirSync(path.dirname(begun), { recursive: true }); fs.writeFileSync(begun, JSON.stringify(files))
}
/** Does the packaged app run right now? Then it can't be replaced, and opening it would only show the old one. */
export function runs() {
  if (mac || linux) return spawnSync('pgrep', ['-f', mac ? `${APP}/Contents/MacOS/` : `${FOLDER}/StageSimulator/Binaries/Linux/`]).status === 0
  const inner = path.join(FOLDER, 'StageSimulator/Binaries/Win64'), programs = [APP, ...fs.existsSync(inner) ? fs.readdirSync(inner).filter(name => name.endsWith('.exe')).map(name => path.join(inner, name)) : []]
  return programs.some(file => { if (!fs.existsSync(file)) return false; try { fs.closeSync(fs.openSync(file, 'r+')); return false } catch { return true } }) // Windows lets nobody write to a program that runs
}

/** Puts one folder in the place of another. If that does not work, the old one is there again. */
export function swap(made: string, to: string, aside: string) {
  fs.rmSync(aside, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); fs.mkdirSync(path.dirname(aside), { recursive: true }); fs.mkdirSync(path.dirname(to), { recursive: true })
  const old = fs.existsSync(to); if (old) fs.renameSync(to, aside)
  try { fs.renameSync(made, to) } catch (e) { if (old) fs.renameSync(aside, to); throw e }
  try { fs.rmSync(aside, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) } catch { /* the next swap tries again */ }
}

/** Whether a newer app is ready and only waits for the old one to close. */
export const isReady = () => fs.existsSync(waiting)

/** Puts the app that is ready in its place. "none": there is none. "open": the old one is still open. */
export function place(): 'placed' | 'none' | 'open' {
  if (!isReady()) return 'none'
  const { made, files } = JSON.parse(fs.readFileSync(waiting, 'utf8')) as { made: string; files?: Record<string, string> }
  if (!fs.existsSync(made)) { fs.rmSync(waiting); return 'none' }
  if (runs()) return 'open'
  swap(made, FOLDER, before); fs.rmSync(waiting); fs.rmSync(note, { force: true })
  // The time of the program is kept too: an app that somebody has put there by hand has another one, and then this note is not about it
  if (files) fs.writeFileSync(note, JSON.stringify({ time: fs.statSync(program).mtimeMs, files }))
  return 'placed'
}

/** The new app is finished. */
export function done(made: string) {
  fs.writeFileSync(waiting, JSON.stringify({ made: path.resolve(made), files: fs.existsSync(begun) ? JSON.parse(fs.readFileSync(begun, 'utf8')) : undefined })); return place()
}

/** The files that have changed since the packaged app was made. "none": there is no app. "unknown": nobody wrote down what it was made from. */
export function changedSince(): string[] | 'none' | 'unknown' {
  if (!fs.existsSync(program)) return 'none'
  const now = sources(); if (!now || !fs.existsSync(note)) return 'unknown'
  const { time, files } = JSON.parse(fs.readFileSync(note, 'utf8')) as { time: number; files: Record<string, string> }
  return time === fs.statSync(program).mtimeMs ? differences(files, now) : 'unknown'
}

if (import.meta.main) if (process.argv[2] === 'begin') begin(); else if (process.argv[2] === 'done' && process.argv[3]) {
  if (done(process.argv[3]) === 'open') { console.log('The new app is ready, but the old one is open. It takes its place when that is closed. To ask for it in the app: pnpm app restart'); process.exitCode = OPEN }
}
