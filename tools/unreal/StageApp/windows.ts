// app.sh for Windows: the Why Not stage with live light data, without the Unreal editor.
//   node tools/unreal/StageApp/windows.ts run     builds what has changed and starts the stage at once. Needs Unreal on this PC
//   node tools/unreal/StageApp/windows.ts         packages App\Why Not Stage, a folder that needs no Unreal. Later runs do only what has changed
//   node tools/unreal/StageApp/windows.ts full    the same, all from the beginning
//   node tools/unreal/StageApp/windows.ts test    runs the packaged app with a moving test signal that stays on this PC, measures the speed and takes pictures
//   node tools/unreal/StageApp/windows.ts test run   the same without packaging
//   node tools/unreal/StageApp/windows.ts plan    uses the packaged app's plan mode by itself and takes pictures of it. plan run: builds what has changed, without packaging
//   node tools/unreal/StageApp/windows.ts day     goes through a whole day, measures the speed and takes pictures, about five minutes. day run: without packaging
//   node tools/unreal/StageApp/windows.ts drops   what the last log of slow frames says. Control and G in the app starts and ends one
// The first time it also builds the stage itself (StageTest), and again when that has changed.
// UNREAL_ENGINE=<path to the folder Engine> if the Epic Games Launcher does not know the engine.
// STAGE_SIGNAL, STAGE_SET, STAGE_HOUR, STAGE_TUNING and STAGE_CONFIG work as in app.sh.
import { spawn, spawnSync } from 'node:child_process';
import type { StdioOptions } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const here = import.meta.dirname, at = (...parts: string[]) => path.join(here, ...parts), project = at('StageApp.uproject'), saved = at('Saved'), app = at('App', 'Why Not Stage');
const stage = path.join(here, '..', 'StageTest'), built = path.join(stage, 'Content'), config = process.env.STAGE_CONFIG || 'Shipping';

function stop(why: string): never { console.error(why); process.exit(1); }
/** What went wrong, in the words of the program that wrote the log. */
function failed(what: string, log: string): never {
  if (fs.existsSync(log)) console.error(fs.readFileSync(log, 'utf8').split(/\r?\n/).filter(line => /error|unable to find/i.test(line)).slice(0, 20).join('\n'));
  stop(`${what}, see ${log}`);
}

/** Runs a program and waits for it. Unreal reads its command line itself and wants quotes only round the value: -script="C:\a b\c.py". So nothing may be quoted on the way. */
function run(program: string, words: string[], log?: string, env: NodeJS.ProcessEnv = {}) {
  const out = log ? fs.openSync(log, 'w') : undefined, stdio: StdioOptions = out === undefined ? 'inherit' : ['ignore', out, out];
  const batch = /\.bat$/i.test(program), line = [`"${program}"`, ...words].join(' ');
  const [file, args, argv0] = batch ? [process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `"${line}"`], undefined] : [program, words, `"${program}"`];
  const { status, error } = spawnSync(file, args, { stdio, argv0, windowsVerbatimArguments: true, env: { ...process.env, PYTHONUTF8: '1', ...env } });
  if (out !== undefined) fs.closeSync(out);
  if (error) stop(`${program} did not start: ${error.message}`);
  return status;
}

function findEngine() {
  const places = [process.env.UNREAL_ENGINE ?? ''];
  try { // the list of the Epic Games Launcher until version 20
    const { InstallationList } = JSON.parse(fs.readFileSync(path.join(process.env.ProgramData || 'C:\\ProgramData', 'Epic', 'UnrealEngineLauncher', 'LauncherInstalled.dat'), 'utf8'));
    for (const { AppName, InstallLocation } of InstallationList) if (AppName === 'UE_5.9') places.push(path.join(InstallLocation, 'Engine'));
  } catch { /* no such launcher here */ }
  try { // the one of its successor: a line for each installation, the last one counts
    const lines = fs.readFileSync(path.join(process.env.LOCALAPPDATA ?? '', 'com.epicgames.eglv2', 'installations.jsonl'), 'utf8').split(/\r?\n/).filter(Boolean);
    const last = lines.map(line => JSON.parse(line)).findLast(({ artifactId }) => artifactId === 'UE_5.9');
    if (last?.complete) places.push(path.join(last.dir, 'Engine')); else if (last && !process.env.UNREAL_ENGINE) stop('The Epic Games Launcher is still installing Unreal Engine 5.9.');
  } catch { /* no such launcher here */ }
  places.push(path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Epic Games', 'UE_5.9', 'Engine'));
  const engine = places.find(place => place && fs.existsSync(path.join(place, 'Binaries', 'Win64', 'UnrealEditor.exe')));
  return engine ?? stop('Unreal Engine 5.9 not found. Install it with the Epic Games Launcher, or put the path of its folder Engine in UNREAL_ENGINE.');
}

/** A fingerprint of files and folders, to see whether something has to be made again. */
function print(...places: string[]) {
  const all = createHash('sha1').update(process.env.STAGE_TUNING ?? '');
  const add = (place: string) => {
    if (fs.statSync(place).isDirectory()) for (const name of fs.readdirSync(place).sort()) { if (name !== '__pycache__') add(path.join(place, name)); }
    else all.update(place).update(fs.readFileSync(place));
  };
  places.forEach(add); return all.digest('hex');
}
const madeFile = (name: string) => path.join(saved, `${name}.made`);
const isMade = (name: string, now: string) => fs.existsSync(madeFile(name)) && fs.readFileSync(madeFile(name), 'utf8') === now;
const remove = (...places: string[]) => { for (const place of places) fs.rmSync(place, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); };

/** Unreal writes a security token into DefaultEngine.ini, so git has only the template. */
function settings(folder: string) {
  const template = path.join(folder, 'Config', 'DefaultEngine.template.ini'), file = path.join(folder, 'Config', 'DefaultEngine.ini');
  if (!fs.existsSync(file) || fs.statSync(template).mtimeMs > fs.statSync(file).mtimeMs) fs.copyFileSync(template, file);
}

/** What StageTest/run.sh does on a Mac: imports the model, builds the level and makes the material that shines with live light. */
function makeStage(editor: string) {
  const scripts = path.join(stage, 'Scripts'), now = print(path.join(stage, 'Scene'), ...['build.py', 'live.py', 'rig.py', 'tuning.py'].map(name => path.join(scripts, name)));
  if (isMade('stage', now) && fs.existsSync(path.join(built, 'StageTest.umap')) && fs.existsSync(path.join(built, 'Stage', 'M_LiveLight.uasset'))) return;
  settings(stage); remove(built);
  for (const [script, mode, result, what] of [['build', 'simple', 'report', 'Building the stage, Unreal opens and closes by itself. The first time takes long…'], ['live', 'material', 'live', 'Making the material for live light…']]) {
    console.log(what);
    const report = path.join(stage, 'Saved', 'StageTest', mode, `${result}.json`), log = path.join(saved, `stage-${script}.log`);
    remove(report); // so that only a report of this run counts
    run(editor, [`"${path.join(stage, 'StageTest.uproject')}"`, `-ExecutePythonScript="${path.join(scripts, `${script}.py`)}"`, '-nosplash', `-abslog="${log}"`], undefined, { STAGE_MODE: mode });
    if (!fs.existsSync(report)) failed('The stage was not built', log);
    const { error } = JSON.parse(fs.readFileSync(report, 'utf8')); if (error) stop(`${error}\nThe stage was not built, see ${log}`);
  }
  fs.writeFileSync(madeFile('stage'), now);
}

/** The level of the app, and what the app knows about the lights. */
function makeLevel(engine: string) {
  const pythons = path.join(engine, 'Binaries', 'ThirdParty', 'Python3'); // Unreal brings its own, in a folder with its version, such as 3.13
  const python = ['.', ...fs.readdirSync(pythons)].map(version => path.join(pythons, version, 'Win64', 'python.exe')).find(file => fs.existsSync(file));
  const data = spawnSync(process.execPath, [at('app.ts')], { stdio: 'inherit', env: { ...process.env, PYTHONUTF8: '1', PYTHON: process.env.PYTHON || python } });
  if (data.status !== 0) stop('The data about the lights was not made.');
  const now = print(path.join(built, 'Stage'), path.join(built, 'StageTest.umap'), path.join(saved, 'Sky'), at('Scripts', 'level.py'), at('Scripts', 'ground.py'), at('Scripts', 'people.py'), at('Scripts', 'gait.py'), ...process.env.STAGE_PEOPLE ? [process.env.STAGE_PEOPLE] : [], at('Shaders', 'Ground.ush'), at('Shaders', 'Mirror.ush'), at('Shaders', 'Candle.ush'), at('Shaders', 'Crowd.ush'), at('Shaders', 'Worm.ush'), path.join(stage, 'Scripts', 'tuning.py'), path.join(stage, 'Scripts', 'rig.py'), path.join(stage, 'Scene', 'scene.json'));
  if (isMade('level', now) && fs.existsSync(at('Content', 'Show.umap'))) return;
  console.log('Making the level…');
  const report = path.join(saved, 'level.json'), log = path.join(saved, 'level.log');
  remove(at('Content', 'Stage'), at('Content', 'Live'), at('Content', 'Sky'), at('Content', 'People'), at('Content', 'StageTest.umap'), at('Content', 'Show.umap'), report);
  fs.cpSync(path.join(built, 'Stage'), at('Content', 'Stage'), { recursive: true }); fs.copyFileSync(path.join(built, 'StageTest.umap'), at('Content', 'StageTest.umap'));
  run(path.join(engine, 'Binaries', 'Win64', 'UnrealEditor-Cmd.exe'), [`"${project}"`, '-run=pythonscript', `-script="${at('Scripts', 'level.py')}"`, '-unattended', '-nosplash', '-AllowCommandletRendering'], log);
  if (!fs.existsSync(report)) failed('The level was not made', log);
  const text = fs.readFileSync(report, 'utf8'); console.log(text); if (JSON.parse(text).error) process.exit(1);
  fs.writeFileSync(madeFile('level'), now);
}

/** The editor needs the code too: it makes the level, and cooks it. */
function buildEditor(engine: string) {
  const now = print(at('Source'), project), log = path.join(saved, 'build.log');
  if (isMade('editor', now) && fs.existsSync(at('Binaries', 'Win64'))) return;
  console.log('Building the code…');
  run(path.join(engine, 'Build', 'BatchFiles', 'Build.bat'), ['StageAppEditor', 'Win64', 'Development', `-project="${project}"`, '-waitmutex'], log);
  if (!fs.readFileSync(log, 'utf8').includes('Result: Succeeded')) failed('The code did not build. Is Visual Studio there, with "Game development with C++"?', log);
  fs.writeFileSync(madeFile('editor'), now);
}

function makePackage(engine: string) {
  const name = `code-${config}`, now = print(at('Source'), at('Build', 'Windows'), at('Config', 'DefaultEngine.template.ini'), at('Config', 'DefaultGame.ini'), at('Config', 'DefaultGameUserSettings.ini'), project);
  const fresh = path.join(saved, 'New'), log = path.join(saved, 'package.log'); // the app there is stays until a new one is ready
  remove(fresh); console.log('Packaging…');
  const status = run(path.join(engine, 'Build', 'BatchFiles', 'RunUAT.bat'), ['BuildCookRun', `-project="${project}"`, '-platform=Win64', `-clientconfig=${config}`, isMade(name, now) ? '-skipbuild' : '-build', '-cook',
    ...fs.existsSync(path.join(saved, 'Cooked', 'Windows')) ? ['-cookincremental'] : [], '-stage', '-pak', '-iostore', '-compressed', '-prereqs', '-nodebuginfo', '-package', '-archive', `-archivedirectory="${fresh}"`, '-map=/Game/Show', '-nop4', '-utf8output', '-unattended'], log);
  const made = path.join(fresh, 'Windows');
  if (status !== 0) failed('Packaging failed', log);
  if (!fs.existsSync(path.join(made, 'StageApp.exe'))) stop(`Unreal made no app, see ${log}`);
  try { remove(app); fs.mkdirSync(path.dirname(app), { recursive: true }); fs.renameSync(made, app); } catch (e) { stop(`The new app is in ${made}. It could not take the place of the old one, which may still be running: ${(e as Error).message}`); }
  fs.writeFileSync(madeFile(name), now);
  console.log(`Done: ${path.join(app, 'StageApp.exe')}\nTo hand it on, give away the whole folder.`);
}

/** Where the app may have left its files. A finished one of the kind Shipping keeps them with the user, others beside themselves. */
const kept = [path.join(process.env.LOCALAPPDATA ?? '', 'StageApp', 'Saved'), path.join(app, 'StageApp', 'Saved'), saved];
/** The result of a test, unless it is older than this one. */
const resultSince = (began: number) => kept.map(place => path.join(place, 'Pictures', 'test.txt')).find(file => fs.existsSync(file) && fs.statSync(file).mtimeMs >= began);

/** What the app can do by itself. It writes down how it went, and closes. */
const TRIES = {
  test: { as: '-StageTest', light: 'sacn', says: 'Measuring, a bit more than a minute' },
  plan: { as: '-StagePlanTest', light: 'none', says: 'Trying plan mode, less than a minute' },
  day: { as: '-StageDay', light: 'none', says: 'Going through a day, about five minutes' },
};
function test(packaged: boolean, what: keyof typeof TRIES) {
  const program = packaged ? path.join(app, 'StageApp.exe') : path.join(findEngine(), 'Binaries', 'Win64', 'UnrealEditor.exe');
  if (!fs.existsSync(program)) stop(`Package the app first: run this without "${what}".`);
  const { as, light, says } = TRIES[what], { STAGE_SET: set, STAGE_HOUR: hour } = process.env, signal = what !== 'plan' && process.env.STAGE_SIGNAL || light, began = Date.now(), log = fs.openSync(path.join(saved, 'signal.log'), 'w');
  const demo = signal === 'none' ? 'off' : signal === 'demo' ? '0' : undefined; // as in app.sh: the colours of the plan, or the light demos
  const sender = demo ? undefined : spawn(process.execPath, [path.join(here, '..', '..', 'bridge', 'fake-madmapper.ts'), signal, 'afrikaburn-2027', 'why-not', '--interface', '127.0.0.1'], { stdio: ['ignore', log, log] });
  console.log(`${says}. Leave the window of the app in front.`);
  const status = run(program, [...packaged ? [] : [`"${project}"`, '-game', '-log'], as, '-StageSpeed', '-StageInterface=127.0.0.1', ...demo ? [`-StageDemo=${demo}`] : [], ...set ? [`-StageSet=${set}`] : [], ...hour ? [`-StageHour=${hour}`] : []]);
  sender?.kill(); if (status !== 0) console.log(`It ended with status ${status}.`);
  const result = resultSince(began) ?? stop('The app wrote no result.');
  console.log(`${fs.readFileSync(result, 'utf8')}Pictures: ${path.dirname(result)}`);
}

function lastLog() {
  const folders = kept.map(place => path.join(place, 'Logs')).filter(folder => fs.existsSync(folder));
  const logs = folders.flatMap(folder => fs.readdirSync(folder).filter(name => /^frames .*\.csv$/.test(name)).map(name => path.join(folder, name)));
  return logs.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0];
}

/** Sums up a log of slow frames. */
function drops(file = lastLog()) {
  if (!file || !fs.existsSync(file)) stop('There is no log yet. Press Control and G in the app.');
  const [head, ...rows] = fs.readFileSync(file, 'utf8').trim().split(/\r?\n/).map(line => line.split(',')), get = (row: string[], name: string) => row[head.indexOf(name)] ?? '';
  const slow = rows.filter(row => get(row, 'kind') === 'DROP'), sums = rows.filter(row => get(row, 'kind') === '10 seconds'), most = (numbers: number[]) => Math.max(0, ...numbers);
  console.log(`${file}\n${slow.length} slow frames of about ${sums.reduce((n, row) => n + parseInt(get(row, 'why')), 0)}. The whole computer was up to ${most(sums.map(row => +get(row, 'computer cpu %')))}% busy.`);
  for (const [why, all] of Map.groupBy(slow, row => get(row, 'why'))) {
    const ms = all.map(row => +get(row, 'frame ms'));
    console.log(`${String(all.length).padStart(5)} x ${why}: ${(ms.reduce((a, b) => a + b) / ms.length).toFixed()} ms on average, ${most(ms).toFixed()} ms at most, ${all.filter(row => get(row, 'camera moves') === 'yes').length} of them while the camera moved`);
  }
  const names = Map.groupBy(slow.flatMap(row => get(row, 'busiest programs in the last seconds').split('; ')).filter(Boolean).map(text => text.replace(/ \d+%$/, '')), name => name);
  console.log('Busiest programs during slow frames:');
  for (const [name, all] of [...names].sort((a, b) => b[1].length - a[1].length).slice(0, 5)) console.log(`${String(all.length).padStart(5)} x ${name}`);
}

const [mode = 'package', how] = process.argv.slice(2);
if (process.platform !== 'win32') stop('This is for Windows. On a Mac: app.sh');
if (!['run', 'package', 'full', 'drops', ...Object.keys(TRIES)].includes(mode)) stop(fs.readFileSync(import.meta.filename, 'utf8').split(/\r?\n/).slice(1, 12).map(line => line.replace(/^\/\/ ?/, '')).join('\n'));
fs.mkdirSync(saved, { recursive: true });
if (mode === 'drops') drops(how);
else if (mode in TRIES && how !== 'run') test(true, mode as keyof typeof TRIES);
else {
  const engine = findEngine(), editor = path.join(engine, 'Binaries', 'Win64', 'UnrealEditor.exe');
  if (mode === 'full') remove(at('Content'), at('Intermediate'), at('Binaries'), path.join(saved, 'Cooked'), path.join(saved, 'StagedBuilds'), ...['stage', 'level', 'editor', `code-${config}`].map(madeFile));
  fs.mkdirSync(at('Content'), { recursive: true }); settings(here);
  makeStage(editor); buildEditor(engine); makeLevel(engine);
  if (mode === 'run') run(editor, [`"${project}"`, '-game']); else if (mode in TRIES) test(false, mode as keyof typeof TRIES); else makePackage(engine);
}
