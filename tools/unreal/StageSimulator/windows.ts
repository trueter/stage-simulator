// app.sh for Windows: the Why Not stage with live light data, without the Unreal editor.
//   node tools/unreal/StageSimulator/windows.ts run     builds what has changed and starts the stage at once. Needs Unreal on this PC
//   node tools/unreal/StageSimulator/windows.ts         packages App\Stage Simulator, a folder that needs no Unreal. Later runs do only what has changed
//   node tools/unreal/StageSimulator/windows.ts full    the same, all from the beginning
//   node tools/unreal/StageSimulator/windows.ts test    runs the packaged app with a moving test signal that stays on this PC, measures the speed and takes pictures
//   node tools/unreal/StageSimulator/windows.ts test run   the same without packaging
//   node tools/unreal/StageSimulator/windows.ts plan    uses the packaged app's plan mode by itself and takes pictures of it. plan run: builds what has changed, without packaging
//   node tools/unreal/StageSimulator/windows.ts day     goes through a whole day, measures the speed and takes pictures, about five minutes. day run: without packaging
//   node tools/unreal/StageSimulator/windows.ts linux   packages App\Stage Simulator for Linux, which runs on Linux only. Needs Unreal's Linux target and Epic's toolchain, see README.md
//   node tools/unreal/StageSimulator/windows.ts drops   what the last log of slow frames says. Control and G in the app starts and ends one
// From anywhere in the repo: pnpm app opens the packaged app, pnpm bundle packages it.
// The first time it also builds the stage itself (StageBuilder), and again when that has changed.
// UNREAL_ENGINE=<path to the folder Engine> if the Epic Games Launcher does not know the engine.
// STAGE_SIGNAL, STAGE_SET, STAGE_HOUR, STAGE_TUNING and STAGE_CONFIG work as in app.sh.
import { spawn, spawnSync } from 'node:child_process'
import type { StdioOptions } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { begin, done, OPEN, swap } from './bundled.ts'
import { findEngine } from './engine.ts'
import { levelName, levels, PLACES } from './places.ts'

const here = import.meta.dirname, at = (...parts: string[]) => path.join(here, ...parts), project = at('StageSimulator.uproject'), saved = at('Saved'), app = at('App', 'Stage Simulator')
const stage = at('StageBuilder'), built = path.join(stage, 'Content'), config = process.env.STAGE_CONFIG || 'Shipping'

function stop(why: string): never { console.error(why); process.exit(1) }
/** What went wrong, in the words of the program that wrote the log. */
function failed(what: string, log: string): never {
  if (fs.existsSync(log)) console.error(fs.readFileSync(log, 'utf8').split(/\r?\n/).filter(line => /error|unable to find/i.test(line)).slice(0, 20).join('\n'))
  stop(`${what}, see ${log}`)
}

/** Runs a program and waits for it. Unreal reads its command line itself and wants quotes only round the value: -script="C:\a b\c.py". So nothing may be quoted on the way. */
function run(program: string, words: string[], log?: string, env: NodeJS.ProcessEnv = {}) {
  const out = log ? fs.openSync(log, 'w') : undefined, stdio: StdioOptions = out === undefined ? 'inherit' : ['ignore', out, out]
  const batch = /\.bat$/i.test(program), line = [`"${program}"`, ...words].join(' ')
  const [file, args, argv0] = batch ? [process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `"${line}"`], undefined] : [program, words, `"${program}"`]
  const { status, error } = spawnSync(file, args, { stdio, argv0, windowsVerbatimArguments: true, env: { ...process.env, PYTHONUTF8: '1', ...env } })
  if (out !== undefined) fs.closeSync(out)
  if (error) stop(`${program} did not start: ${error.message}`)
  return status
}

function engineHere() { try { return findEngine() } catch (e) { return stop((e as Error).message) } }

/** A fingerprint of files and folders, to see whether something has to be made again. */
function print(...places: string[]) {
  const all = createHash('sha1').update(process.env.STAGE_TUNING ?? '')
  const add = (place: string) => {
    if (fs.statSync(place).isDirectory()) for (const name of fs.readdirSync(place).sort()) { if (name !== '__pycache__') add(path.join(place, name)) }
    else all.update(place).update(fs.readFileSync(place))
  }
  places.forEach(add); return all.digest('hex')
}
const madeFile = (name: string) => path.join(saved, `${name}.made`)
const isMade = (name: string, now: string) => fs.existsSync(madeFile(name)) && fs.readFileSync(madeFile(name), 'utf8') === now
const remove = (...places: string[]) => { for (const place of places) fs.rmSync(place, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) }

/** Unreal writes a security token into DefaultEngine.ini, so git has only the template. */
function settings(folder: string) {
  const template = path.join(folder, 'Config', 'DefaultEngine.template.ini'), file = path.join(folder, 'Config', 'DefaultEngine.ini')
  if (!fs.existsSync(file) || fs.statSync(template).mtimeMs > fs.statSync(file).mtimeMs) fs.copyFileSync(template, file)
}

/** What StageBuilder/run.sh does on a Mac: imports the model, builds the level and makes the material that shines with live light. */
function makeStage(editor: string) {
  const scripts = path.join(stage, 'Scripts'), now = print(path.join(stage, 'Scene'), path.join(stage, 'Places'), ...['build.py', 'live.py', 'rig.py', 'tuning.py'].map(name => path.join(scripts, name)))
  if (isMade('stage', now) && fs.existsSync(path.join(built, 'StageBuilder.umap')) && fs.existsSync(path.join(built, 'Stage', 'M_LiveLight.uasset'))) return
  settings(stage); remove(built)
  for (const [script, mode, result, what] of [['build', 'simple', 'report', 'Building the stage, Unreal opens and closes by itself. The first time takes long…'], ['live', 'material', 'live', 'Making the material for live light…']]) {
    console.log(what)
    const report = path.join(stage, 'Saved', 'StageBuilder', mode, `${result}.json`), log = path.join(saved, `stage-${script}.log`)
    remove(report) // so that only a report of this run counts
    run(editor, [`"${path.join(stage, 'StageBuilder.uproject')}"`, `-ExecutePythonScript="${path.join(scripts, `${script}.py`)}"`, '-nosplash', `-abslog="${log}"`], undefined, { STAGE_MODE: mode })
    if (!fs.existsSync(report)) failed('The stage was not built', log)
    const { error } = JSON.parse(fs.readFileSync(report, 'utf8')); if (error) stop(`${error}\nThe stage was not built, see ${log}`)
  }
  fs.writeFileSync(madeFile('stage'), now)
}

/** The level of the app, and what the app knows about the lights. */
function makeLevel(engine: string) {
  const pythons = path.join(engine, 'Binaries', 'ThirdParty', 'Python3') // Unreal brings its own, in a folder with its version, such as 3.13
  const python = ['.', ...fs.readdirSync(pythons)].map(version => path.join(pythons, version, 'Win64', 'python.exe')).find(file => fs.existsSync(file))
  const data = spawnSync(process.execPath, [at('app.ts')], { stdio: 'inherit', env: { ...process.env, PYTHONUTF8: '1', PYTHON: process.env.PYTHON || python } })
  if (data.status !== 0) stop('The data about the lights was not made.')
  const folders = PLACES.map(({ id }) => levelName(id)) // the stages under Fun
  const now = print(path.join(built, 'Stage'), path.join(built, 'StageBuilder.umap'), path.join(saved, 'Sky'), at('Scripts', 'level.py'), at('Scripts', 'ground.py'), at('Shaders', 'Ground.ush'), at('Shaders', 'Mirror.ush'), at('Shaders', 'Candle.ush'), at('Shaders', 'Crowd.ush'), at('Shaders', 'Animals.ush'), at('Shaders', 'Worm.ush'), at('Shaders', 'Wood.ush'), path.join(stage, 'Scripts', 'tuning.py'), path.join(stage, 'Scripts', 'rig.py'), path.join(stage, 'Scene', 'scene.json'), ...PLACES.map(({ id }) => path.join(stage, 'Places', id, 'scene.json')), ...folders.map(name => path.join(built, `Stage_${name}`)))
  if (isMade('level', now) && ['Show', ...folders.map(name => `Show_${name}`)].every(name => fs.existsSync(at('Content', `${name}.umap`)))) return
  console.log('Making the level…')
  const report = path.join(saved, 'level.json'), log = path.join(saved, 'level.log')
  remove(at('Content', 'Stage'), at('Content', 'Live'), at('Content', 'Sky'), at('Content', 'StageBuilder.umap'), at('Content', 'Show.umap'), ...folders.flatMap(name => [`Stage_${name}`, `Live_${name}`, `Place_${name}.umap`, `Show_${name}.umap`].map(one => at('Content', one))), report)
  for (const name of ['Stage', 'StageBuilder.umap', ...folders.flatMap(one => [`Stage_${one}`, `Place_${one}.umap`])]) fs.cpSync(path.join(built, name), at('Content', name), { recursive: true })
  run(path.join(engine, 'Binaries', 'Win64', 'UnrealEditor-Cmd.exe'), [`"${project}"`, '-run=pythonscript', `-script="${at('Scripts', 'level.py')}"`, '-unattended', '-nosplash', '-AllowCommandletRendering'], log)
  if (!fs.existsSync(report)) failed('The level was not made', log)
  const text = fs.readFileSync(report, 'utf8'); console.log(text); if (JSON.parse(text).error) process.exit(1)
  fs.writeFileSync(madeFile('level'), now)
}

/** The editor needs the code too: it makes the level, and cooks it. */
function buildEditor(engine: string) {
  const now = print(at('Source'), project), log = path.join(saved, 'build.log')
  if (isMade('editor', now) && fs.existsSync(at('Binaries', 'Win64'))) return
  console.log('Building the code…')
  run(path.join(engine, 'Build', 'BatchFiles', 'Build.bat'), ['StageSimulatorEditor', 'Win64', 'Development', `-project="${project}"`, '-waitmutex'], log)
  if (!fs.readFileSync(log, 'utf8').includes('Result: Succeeded')) failed('The code did not build. Is Visual Studio there, with "Game development with C++"?', log)
  fs.writeFileSync(madeFile('editor'), now)
}

/** Cooks and packages for a system, into a folder of its own, which it gives back. Starts: the file in it that a person starts. */
function pack(engine: string, system: 'Windows' | 'Linux', starts: string, words: string[]) {
  const fresh = path.join(saved, system === 'Windows' ? 'New' : `New${system}`), log = path.join(saved, 'package.log'), made = path.join(fresh, system)
  remove(fresh); console.log('Packaging…')
  const status = run(path.join(engine, 'Build', 'BatchFiles', 'RunUAT.bat'), ['BuildCookRun', `-project="${project}"`, `-platform=${system === 'Windows' ? 'Win64' : system}`, `-clientconfig=${config}`, '-cook',
    ...fs.existsSync(path.join(saved, 'Cooked', system)) ? ['-cookincremental'] : [], '-stage', '-pak', '-iostore', '-compressed', '-nodebuginfo', '-package', '-archive', `-archivedirectory="${fresh}"`, `-map=${levels()}`, '-nop4', '-utf8output', '-unattended', ...words], log)
  if (status !== 0) failed('Packaging failed', log)
  if (!fs.existsSync(path.join(made, starts))) stop(`Unreal made no app, see ${log}`)
  return made
}

/** The app for Linux. Only Windows can build it for another system. Nobody here can try it, so `pnpm app` does not know it. */
function makeLinux(engine: string) {
  if (!fs.existsSync(path.join(engine, 'Binaries', 'Linux'))) stop('Unreal has no Linux target yet: Epic Games Launcher > Unreal Engine > Library > the arrow at 5.9 > Options > Linux.')
  if (!process.env.LINUX_MULTIARCH_ROOT) stop("Epic's toolchain for Linux is missing. README.md says which one, under On Linux. After its installer, open a new terminal.")
  const to = at('App', 'Stage Simulator for Linux'); swap(pack(engine, 'Linux', 'StageSimulator.sh', ['-build']), to, path.join(saved, 'BeforeLinux'))
  console.log(`Done: ${to}\nTo hand it on, give away the whole folder. On Linux: sh StageSimulator.sh`)
}

function makePackage(engine: string) {
  const name = `code-${config}`, now = print(at('Source'), at('Build', 'Windows'), at('Config', 'DefaultEngine.template.ini'), at('Config', 'DefaultGame.ini'), at('Config', 'DefaultGameUserSettings.ini'), project)
  const made = pack(engine, 'Windows', 'StageSimulator.exe', [isMade(name, now) ? '-skipbuild' : '-build', '-prereqs']) // the app there is stays until a new one is ready
  fs.writeFileSync(madeFile(name), now)
  try {
    if (done(made) === 'open') { console.log('The new app is ready, but the old one is open. It takes its place when that is closed. To ask for it in the app: pnpm app restart'); process.exitCode = OPEN; return }
  } catch (e) { stop(`The new app is in ${made}. It could not take the place of the old one: ${(e as Error).message}`) }
  console.log(`Done: ${path.join(app, 'StageSimulator.exe')}\nTo hand it on, give away the whole folder.`)
}

/** Where the app may have left its files. A finished one of the kind Shipping keeps them with the user, others beside themselves. */
const kept = [path.join(process.env.LOCALAPPDATA ?? '', 'StageSimulator', 'Saved'), path.join(app, 'StageSimulator', 'Saved'), saved]
/** The result of a test, unless it is older than this one. */
const resultSince = (began: number) => kept.map(place => path.join(place, 'Pictures', 'test.txt')).find(file => fs.existsSync(file) && fs.statSync(file).mtimeMs >= began)

/** What the app can do by itself. It writes down how it went, and closes. */
const TRIES = {
  test: { as: '-StageTest', light: 'sacn', says: 'Measuring, a bit more than a minute' },
  plan: { as: '-StagePlanTest', light: 'none', says: 'Trying plan mode, less than a minute' },
  day: { as: '-StageDay', light: 'none', says: 'Going through a day, about five minutes' },
}
function test(packaged: boolean, what: keyof typeof TRIES) {
  const program = packaged ? path.join(app, 'StageSimulator.exe') : path.join(engineHere(), 'Binaries', 'Win64', 'UnrealEditor.exe')
  if (!fs.existsSync(program)) stop(`Package the app first: run this without "${what}".`)
  const { as, light, says } = TRIES[what], { STAGE_SET: set, STAGE_HOUR: hour = '23' } = process.env, signal = what !== 'plan' && process.env.STAGE_SIGNAL || light, began = Date.now(), log = fs.openSync(path.join(saved, 'signal.log'), 'w')
  const demo = signal === 'none' ? 'off' : signal === 'demo' ? '0' : undefined // as in app.sh: the colours of the plan, or the light demos
  const sender = demo ? undefined : spawn(process.execPath, [path.join(here, '..', '..', 'bridge', 'fake-madmapper.ts'), signal, 'afrikaburn-2027', 'why-not', '--interface', '127.0.0.1'], { stdio: ['ignore', log, log] })
  console.log(`${says}. Leave the window of the app in front.`)
  const status = run(program, [...packaged ? [] : [`"${project}"`, '-game', '-log'], as, '-StageSpeed', '-StageInterface=127.0.0.1', ...demo ? [`-StageDemo=${demo}`] : [], ...set ? [`-StageSet=${set}`] : [], `-StageHour=${hour}`])
  sender?.kill(); if (status !== 0) console.log(`It ended with status ${status}.`)
  const result = resultSince(began) ?? stop('The app wrote no result.')
  console.log(`${fs.readFileSync(result, 'utf8')}Pictures: ${path.dirname(result)}`)
}

function lastLog() {
  const folders = kept.map(place => path.join(place, 'Logs')).filter(folder => fs.existsSync(folder))
  const logs = folders.flatMap(folder => fs.readdirSync(folder).filter(name => /^frames .*\.csv$/.test(name)).map(name => path.join(folder, name)))
  return logs.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0]
}

/** Sums up a log of slow frames. */
function drops(file = lastLog()) {
  if (!file || !fs.existsSync(file)) stop('There is no log yet. Press Control and G in the app.')
  const [head, ...rows] = fs.readFileSync(file, 'utf8').trim().split(/\r?\n/).map(line => line.split(',')), get = (row: string[], name: string) => row[head.indexOf(name)] ?? ''
  const slow = rows.filter(row => get(row, 'kind') === 'DROP'), sums = rows.filter(row => get(row, 'kind') === '10 seconds'), most = (numbers: number[]) => Math.max(0, ...numbers)
  console.log(`${file}\n${slow.length} slow frames of about ${sums.reduce((n, row) => n + parseInt(get(row, 'why')), 0)}. The whole computer was up to ${most(sums.map(row => +get(row, 'computer cpu %')))}% busy.`)
  for (const [why, all] of Map.groupBy(slow, row => get(row, 'why'))) {
    const ms = all.map(row => +get(row, 'frame ms'))
    console.log(`${String(all.length).padStart(5)} x ${why}: ${(ms.reduce((a, b) => a + b) / ms.length).toFixed()} ms on average, ${most(ms).toFixed()} ms at most, ${all.filter(row => get(row, 'camera moves') === 'yes').length} of them while the camera moved`)
  }
  const names = Map.groupBy(slow.flatMap(row => get(row, 'busiest programs in the last seconds').split('; ')).filter(Boolean).map(text => text.replace(/ \d+%$/, '')), name => name)
  console.log('Busiest programs during slow frames:')
  for (const [name, all] of [...names].sort((a, b) => b[1].length - a[1].length).slice(0, 5)) console.log(`${String(all.length).padStart(5)} x ${name}`)
}

const [mode = 'package', how] = process.argv.slice(2)
if (process.platform !== 'win32') stop('This is for Windows. On a Mac and on Linux: app.sh')
if (!['run', 'package', 'full', 'linux', 'drops', ...Object.keys(TRIES)].includes(mode)) stop(fs.readFileSync(import.meta.filename, 'utf8').split(/\r?\n/).slice(1, 11).map(line => line.replace(/^\/\/ ?/, '')).join('\n'))
fs.mkdirSync(saved, { recursive: true })
if (mode === 'drops') drops(how)
else if (mode in TRIES && how !== 'run') test(true, mode as keyof typeof TRIES)
else {
  const engine = engineHere(), editor = path.join(engine, 'Binaries', 'Win64', 'UnrealEditor.exe')
  if (mode === 'full') remove(at('Content'), at('Intermediate'), at('Binaries'), path.join(saved, 'Cooked'), path.join(saved, 'StagedBuilds'), ...['stage', 'level', 'editor', `code-${config}`].map(madeFile))
  fs.mkdirSync(at('Content'), { recursive: true }); settings(here)
  if (mode === 'package' || mode === 'full') begin()
  makeStage(editor); buildEditor(engine); makeLevel(engine)
  if (mode === 'run') run(editor, [`"${project}"`, '-game']); else if (mode in TRIES) test(false, mode as keyof typeof TRIES); else if (mode === 'linux') makeLinux(engine); else makePackage(engine)
}
