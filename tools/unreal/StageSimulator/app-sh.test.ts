// Runs app.sh against an Unreal that is not there: scripts that write down how they were called and leave behind what Unreal would.
// It shows that the way from the code to the open app is right, not that Unreal can build it.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'

const here = import.meta.dirname, SHIPPING = 'StageSimulator/Binaries/Linux/StageSimulator-Linux-Shipping'
const SYSTEMS = [
  { on: 'Linux', platform: 'linux', uname: 'Linux', editor: 'UnrealEditor', app: 'App/Stage Simulator', starts: 'StageSimulator.sh', program: SHIPPING, keeps: '.config/Epic/StageSimulator', unlike: /NoUBA|Mac/ },
  { on: 'a Mac', platform: 'darwin', uname: 'Darwin', editor: 'UnrealEditor.app/Contents/MacOS/UnrealEditor', app: 'App/Stage Simulator.app', starts: 'Contents/MacOS/StageSimulator', program: 'Contents/MacOS/StageSimulator', keeps: 'Library/Application Support/Epic/StageSimulator', unlike: /nodebuginfo|Linux/ },
]

// Linux also takes the way of a Mac, with what a Mac has beyond it made up
for (const { on, platform, uname, editor, app: folder, starts, program, keeps, unlike } of SYSTEMS) test(`app.sh builds, packages, tests and replaces the app on ${on}`, { skip: process.platform !== platform && process.platform !== 'linux' && 'needs Linux', timeout: 60_000 }, async t => {
  const root = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'stage app ')); t.after(() => fs.rmSync(root, { recursive: true, maxRetries: 5 })) // with a space, as people have them
  const system = platform === 'linux' ? 'Linux' : 'Mac', app = path.join(root, 'tools/unreal/StageSimulator'), engine = path.join(root, 'UE/Engine'), home = path.join(root, 'home'), calls = path.join(root, 'calls'), inApp = (...parts: string[]) => path.join(app, ...parts)
  const put = (file: string, text = '') => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text, { mode: 0o755 }) }
  const script = (file: string, ...lines: string[]) => put(file, `#!/bin/sh\necho "$(basename "$0") $*" >>'${calls}'\n${lines.join('\n')}\n`)
  for (const file of ['app.sh', 'bundled.ts', 'StageBuilder/run.sh']) { put(inApp(file)); fs.copyFileSync(path.join(here, file), inApp(file)) }
  for (const file of ['app.ts', 'StageSimulator.uproject', 'Source/a.cpp', 'Config/DefaultEngine.template.ini', 'Build/icon', 'Scripts/level.py', 'Scripts/ground.py', 'StageBuilder/Scene/scene.json', 'StageBuilder/Places/other/scene.json', 'StageBuilder/Config/DefaultEngine.template.ini', '../../bridge/none']) put(inApp(file))
  put(inApp('places.ts'), "console.log('/Game/Show+/Game/Show_other')\n")
  for (const name of ['Ground', 'Mirror', 'Candle', 'Crowd', 'Animals', 'Worm', 'Wood']) put(inApp(`Shaders/${name}.ush`))
  for (const name of ['build', 'live', 'rig', 'tuning']) put(inApp(`StageBuilder/Scripts/${name}.py`))
  fs.mkdirSync(inApp('Saved/Sky'), { recursive: true }); fs.mkdirSync(home); fs.mkdirSync(path.join(root, 'bin')); fs.symlinkSync(process.execPath, path.join(root, 'bin/node')) // not the one of mise, which knows nothing about this folder
  put(path.join(root, 'bin/uname'), `#!/bin/sh\necho ${uname}\n`)
  if (system === 'Mac') { put(path.join(root, 'bin/xcrun'), '#!/bin/sh\n'); put(path.join(root, 'bin/open'), '#!/bin/sh\napp=$3; shift 4; exec sh "$app/Contents/MacOS/StageSimulator" "$@"\n') } // open -W -n <app> --args …

  // What Unreal would do. The app that it "packages" writes a result a moment after its start, because app.sh only takes a newer one, or stays open until it is told to end
  script(path.join(engine, 'Binaries', system, editor), `b='${inApp('StageBuilder')}'`, 'mkdir -p "$b/Content/Stage" "$b/Content/Stage_other" "$b/Saved/StageBuilder/$STAGE_MODE"; touch "$b/Content/StageBuilder.umap" "$b/Content/Place_other.umap" "$b/Content/Stage/M_LiveLight.uasset"; echo {} >"$b/Saved/StageBuilder/$STAGE_MODE/$([ "$STAGE_MODE" = material ] && echo live || echo report).json"')
  script(path.join(engine, 'Binaries', system, 'UnrealEditor-Cmd'), `echo '{}' >'${inApp('Saved/level.json')}'`)
  script(path.join(engine, 'Build/BatchFiles', system, 'Build.sh'), `mkdir -p '${inApp('Binaries', system)}'; echo "Result: Succeeded"`)
  const made = path.join(root, 'made'), packed = system === 'Mac' ? 'Stage Simulator.app' : '' // a Mac's app is one folder more
  put(path.join(made, packed, program), `#!/bin/sh\ncase "$*" in *-StageTest*) sleep .2; mkdir -p "$HOME/${keeps}/Saved/Pictures"; echo "it ran: $*" >"$HOME/${keeps}/Saved/Pictures/test.txt" ;; *) echo open; read -r end ;; esac\n`)
  if (system === 'Mac') put(path.join(made, packed, 'Contents/Info.plist')); else put(path.join(made, starts), `#!/bin/sh\nexec sh "$(dirname "$(readlink -f "$0")")/${SHIPPING}" "$@"\n`)
  script(path.join(engine, 'Build/BatchFiles/RunUAT.sh'), `for word; do case $word in -archivedirectory=*) to=\${word#*=}/${system} ;; esac; done`, `mkdir -p "$to"; cp -R '${made}/.' "$to/"`)
  const env = { PATH: `${path.join(root, 'bin')}:/usr/bin:/bin`, HOME: home, UNREAL_ENGINE: engine, STAGE_SIGNAL: 'none', NODE_OPTIONS: `--import=data:text/javascript,Object.defineProperty(process,'platform',{value:'${platform}'})` }
  const run = (...words: string[]) => { fs.rmSync(calls, { force: true }); const { status, stdout, stderr } = spawnSync('sh', [inApp('app.sh'), ...words], { env, encoding: 'utf8' }); return { status, out: stdout + stderr, calls: fs.existsSync(calls) ? fs.readFileSync(calls, 'utf8').trim().split('\n') : [] } }

  const first = run(); assert.equal(first.status, 0, first.out); assert.deepEqual(first.calls.map(line => line.split(' ')[0]), ['UnrealEditor', 'UnrealEditor', 'Build.sh', 'UnrealEditor-Cmd', 'RunUAT.sh'])
  assert.ok(first.calls[2].startsWith(`Build.sh StageSimulatorEditor ${system} Development `), first.calls[2]); assert.match(first.calls[4], new RegExp(` -platform=${system} -clientconfig=Shipping -build `)); assert.doesNotMatch(first.calls.join(), unlike)
  assert.match(first.calls[4], system === 'Mac' ? / -ubtargs=-NoUBA -cook / : / -nodebuginfo -cook /); assert.match(first.calls[4], / -map=\/Game\/Show\+\/Game\/Show_other /); assert.ok(fs.existsSync(inApp('Content/Place_other.umap'))); assert.ok(fs.existsSync(inApp(folder, starts)), first.out)

  const again = run(); assert.equal(again.status, 0, again.out); assert.deepEqual(again.calls.map(line => line.split(' ')[0]), ['RunUAT.sh'], 'only what has changed is done again'); assert.match(again.calls[0], / -skipbuild /)
  const tried = run('test'); assert.equal(tried.status, 0, tried.out); assert.match(tried.out, /it ran: -StageDemo=off -StageTest -StageSpeed -StageInterface=127\.0\.0\.1 -StageHour=23\nPictures: .*Saved\/Pictures/)

  const open = spawn('sh', [inApp(folder, starts)], { env, stdio: ['pipe', 'pipe', 'inherit'] }); t.after(() => open.kill()); await once(open.stdout, 'data')
  const waiting = inApp('Saved/New', system, packed, starts), meanwhile = run(); assert.equal(meanwhile.status, 3, meanwhile.out); assert.match(meanwhile.out, /the old one is open/); assert.ok(fs.existsSync(waiting), 'the new one waits')
  open.stdin.end(); await once(open, 'exit'); assert.equal(run().status, 0); assert.ok(!fs.existsSync(waiting), 'it has taken the place of the old one')

  if (system === 'Linux') assert.match(run('waits').out, /needs a Mac/)
  assert.match(run('help').out, /app\.sh run .*\n[^]*app\.sh waits/)
  assert.match(spawnSync('sh', [inApp('app.sh')], { env: { ...env, UNREAL_ENGINE: '/nowhere' }, encoding: 'utf8' }).stdout, /Unreal Engine not found: \/nowhere/)
})
