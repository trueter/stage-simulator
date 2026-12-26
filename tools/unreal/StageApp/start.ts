// The short commands for the Unreal app, on a Mac and on Windows:
//   pnpm app           opens the packaged app at once, and says if the code here is newer
//   pnpm app latest    packages it first if the code here is newer, then opens it
//   pnpm bundle        packages it. Only what has changed is done again
//   pnpm bundle full   the same, all from the beginning
// Packaging needs Unreal, see README.md. Opening needs nothing.
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { APP, changedSince } from './bundled.ts'

const here = import.meta.dirname, root = path.join(here, '../../..'), mac = process.platform === 'darwin'
function stop(why: string): never { console.error(why); process.exit(1) }

/** Does the packaged app run right now? Then it can't be replaced, and opening it would only show the old one. */
function runs() {
  if (mac) return spawnSync('pgrep', ['-f', `${APP}/Contents/MacOS/`]).status === 0
  if (!fs.existsSync(APP)) return false
  try { fs.closeSync(fs.openSync(APP, 'r+')); return false } catch { return true } // Windows lets nobody write to a program that runs
}

function bundle(full = false) {
  if (runs()) stop('The app is open. Close it first, then run this again.')
  // Old files would give an app that looks finished and shows the stage as it was
  for (const words of [['tools/check/check.ts', 'afrikaburn-2027', 'why-not'], ['--test', 'tools/unreal/scene.test.ts']]) {
    const { status, stdout, stderr } = spawnSync(process.execPath, words, { cwd: root, encoding: 'utf8' })
    if (status !== 0) stop(`${stdout}${stderr}\nNothing was packaged: the files made from the stage are not in order. After a change of a size, do steps 3 and 4 under "Record a fact" in AGENTS.md.`)
  }
  const [program, words] = mac ? ['sh', [path.join(here, 'app.sh')]] : [process.execPath, [path.join(here, 'windows.ts')]]
  const { status } = spawnSync(program, full ? [...words, 'full'] : words, { cwd: root, stdio: 'inherit' })
  if (status !== 0) stop('The app was not packaged. If there was one before, it is still there.')
}

function open() {
  const child = mac ? spawn('open', [APP], { stdio: 'ignore' }) : spawn(APP, [], { stdio: 'ignore', detached: true })
  child.on('error', e => stop(`The app did not start: ${e.message}`)); child.unref()
}

const [what, how, ...more] = process.argv.slice(2)
if (more.length || !(what === 'app' && (!how || how === 'latest') || what === 'bundle' && (!how || how === 'full'))) stop('pnpm app, pnpm app latest, pnpm bundle or pnpm bundle full')
if (!mac && process.platform !== 'win32') stop('The app runs on a Mac or on Windows only. The web page runs everywhere: pnpm web')

if (what === 'bundle') { bundle(how === 'full'); console.log('Open it with: pnpm app') } else {
  let changed = changedSince()
  if (how === 'latest' && (typeof changed === 'string' || changed.length)) { bundle(); changed = changedSince() }
  if (changed === 'none') stop('There is no packaged app here yet. Make it with: pnpm bundle\nThat needs Unreal. Without it, take the newest release: https://github.com/trueter/stage-simulator/releases/latest')
  if (changed === 'unknown') console.log('Opening the app. It is not known which code it was made from. For the newest: pnpm app latest')
  else if (changed.length) console.log(`Opening the app. It is OLDER than the code here, ${changed.length} ${changed.length === 1 ? 'file has' : 'files have'} changed since:\n${changed.slice(0, 5).map(file => `  ${file}\n`).join('')}${changed.length > 5 ? `  and ${changed.length - 5} more\n` : ''}For the newest: pnpm app latest`)
  else console.log('Opening the app. It is up to date with the code here.')
  open()
}
