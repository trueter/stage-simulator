// The short commands for the Unreal app, on a Mac, on Windows and on Linux:
//   pnpm app           opens the packaged app at once, and says if the code here is newer
//   pnpm app latest    packages it first if the code here is newer, then opens it
//   pnpm app restart "why"   asks in the open app for a restart. A new app that is ready takes the place of the old one meanwhile
//   pnpm bundle        packages it. Only what has changed is done again
//   pnpm bundle full   the same, all from the beginning
// Packaging needs Unreal, see README.md. Opening needs nothing.
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { restart } from '../../mcp/restart.ts'
import { APP, changedSince, isReady, OPEN, place } from './bundled.ts'
import { launch } from './launch.ts'

const here = import.meta.dirname, root = path.join(here, '../../..'), mac = process.platform === 'darwin', pc = process.platform === 'win32'
function stop(why: string): never { console.error(why); process.exit(1) }

/** False: the new app is ready, but waits until the old one is closed. */
function bundle(full = false) {
  // Old files would give an app that looks finished and shows the stage as it was
  for (const words of [['tools/check/check.ts', 'afrikaburn-2027', 'why-not'], ['--test', 'tools/unreal/scene.test.ts']]) {
    const { status, stdout, stderr } = spawnSync(process.execPath, words, { cwd: root, encoding: 'utf8' })
    if (status !== 0) stop(`${stdout}${stderr}\nNothing was packaged: the files made from the stage are not in order. After a change of a size, do steps 3 and 4 under "Record a fact" in AGENTS.md.`)
  }
  const [program, words] = pc ? [process.execPath, [path.join(here, 'windows.ts')]] : ['sh', [path.join(here, 'app.sh')]]
  const { status } = spawnSync(program, full ? [...words, 'full'] : words, { cwd: root, stdio: 'inherit' })
  if (status === OPEN) return false
  if (status !== 0) stop('The app was not packaged. If there was one before, it is still there.')
  return true
}

async function open() {
  try { await (mac ? launch('open', [APP]) : launch(APP)) } catch (e) { stop(`The app did not start: ${(e as Error).message}`) }
}

const [what, how, ...more] = process.argv.slice(2)
if (what !== 'app' || how !== 'restart') if (more.length || !(what === 'app' && (!how || how === 'latest') || what === 'bundle' && (!how || how === 'full'))) stop('pnpm app, pnpm app latest, pnpm app restart "why", pnpm bundle or pnpm bundle full')
if (!mac && !pc && process.platform !== 'linux') stop('The app runs on a Mac, on Windows and on Linux only. The web page runs everywhere: pnpm web')

if (what === 'bundle') { if (bundle(how === 'full')) console.log('Open it with: pnpm app') } else if (how === 'restart') {
  const why = more.join(' ') || (isReady() ? 'A new version of the app is ready.' : 'Somebody asked for it with pnpm app restart.')
  let last = '' // not a line for every second of the countdown
  const { over, text } = await restart({ name: process.env.STAGE_NAME || 'pnpm app restart', why }, Infinity, said => { const words = said.replace(/\d+/g, ''); if (words !== last) console.log(said); last = words }).catch((e: unknown) => stop((e as Error).message))
  if (over !== 'done') stop(text)
  console.log(text)
} else {
  if (place() === 'open') console.log('A newer app is ready, but the old one is open. To swap them: pnpm app restart')
  let changed = changedSince()
  if (how === 'latest' && (typeof changed === 'string' || changed.length)) { if (!bundle()) process.exit(); changed = changedSince() }
  if (changed === 'none') stop(`There is no packaged app here yet. Make it with: pnpm bundle\nThat needs Unreal.${mac || pc ? ' Without it, take the newest release: https://github.com/trueter/stage-simulator/releases/latest' : ''}`)
  if (changed === 'unknown') console.log('Opening the app. It is not known which code it was made from. For the newest: pnpm app latest')
  else if (changed.length) console.log(`Opening the app. It is OLDER than the code here, ${changed.length} ${changed.length === 1 ? 'file has' : 'files have'} changed since:\n${changed.slice(0, 5).map(file => `  ${file}\n`).join('')}${changed.length > 5 ? `  and ${changed.length - 5} more\n` : ''}For the newest: pnpm app latest`)
  else console.log('Opening the app. It is up to date with the code here.')
  await open()
}
