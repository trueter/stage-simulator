import { spawn, spawnSync } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createInterface } from 'node:readline'
import { test } from 'node:test'
import type { TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { swap } from '../unreal/StageSimulator/bundled.ts'
import { starter } from '../unreal/StageSimulator/launch.ts'
import { toStart } from './restart.ts'

const APP = path.join(import.meta.dirname, '../unreal/StageSimulator')
const newFolder = (t: TestContext) => { const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'stage-restart-')); t.after(() => fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })); return folder }

/** Stands in for the app, in a process of its own that closes and can be started again. It answers from steps.json, one step for each time it is asked why. */
const FAKE = `
import fs from 'node:fs'; import net from 'node:net'; import path from 'node:path'; import { createInterface } from 'node:readline'
const folder = process.env.STAGE_CONTROL, log = line => fs.appendFileSync(path.join(folder, 'log'), line + '\\n'); log(['start', ...process.argv.slice(2)].join(' '))
const steps = JSON.parse(fs.readFileSync(path.join(folder, 'steps.json'), 'utf8')), mark = path.join(folder, 'restart.json')
const server = net.createServer(socket => { let known = false; createInterface(socket).on('line', line => {
  if (!known) { known = line === 'secret'; return }
  const ask = JSON.parse(line); if (ask.cancel) log('cancel'); const step = ask.why ? steps.length > 1 ? steps.shift() : steps[0] : 'nobody'; if (ask.why) log('ask ' + ask.name + ': ' + ask.why)
  socket.write(JSON.stringify({ ok: true, step, next: 'It ' + step, pid: process.pid, version: '1.2.3', program: process.execPath, words: [process.argv[1], '-StageResume'] }) + '\\n')
  if (step === 'closes') setTimeout(() => { fs.rmSync(mark); process.exit() }, 200)
}) })
server.listen(0, '127.0.0.1', () => { fs.writeFileSync(mark, JSON.stringify({ port: server.address().port, token: 'secret' })); console.log('open') }); setTimeout(() => process.exit(), 60_000)
`
async function fakeApp(t: TestContext, steps: string[]) {
  const folder = newFolder(t), program = path.join(folder, 'app.mjs'), env = { ...process.env, STAGE_CONTROL: folder }
  fs.writeFileSync(program, FAKE); fs.writeFileSync(path.join(folder, 'steps.json'), JSON.stringify(steps))
  const app = spawn(process.execPath, [program], { env, stdio: ['ignore', 'pipe', 'inherit'] }); await once(app.stdout, 'data')
  t.after(async () => { app.kill(); try { const { port } = JSON.parse(fs.readFileSync(path.join(folder, 'restart.json'), 'utf8')); assert.ok(port) } catch { /* closed */ } })
  const log = () => fs.readFileSync(path.join(folder, 'log'), 'utf8').trim().split('\n')
  return { folder, env, app, log }
}
/** An agent: asks in a process of its own, so that each has its own name. Every line on its input is another call. */
function agent(t: TestContext, env: NodeJS.ProcessEnv) {
  const code = `import { restart, cancel } from ${JSON.stringify(new URL('./restart.ts', import.meta.url).href)}; import { createInterface } from 'node:readline'
for await (const line of createInterface({ input: process.stdin })) { const q = JSON.parse(line); try { console.log(JSON.stringify(q.cancel ? await cancel() : await restart(q, q.longest))) } catch (e) { console.log(JSON.stringify({ error: e.message })) } }`
  const child: ChildProcess = spawn(process.execPath, ['--input-type=module', '-e', code], { env, stdio: ['pipe', 'pipe', 'inherit'] }); t.after(() => child.kill())
  const lines = createInterface({ input: child.stdout! })[Symbol.asyncIterator]()
  return async (question: object) => { child.stdin!.write(JSON.stringify(question) + '\n'); return JSON.parse((await lines.next()).value!) }
}

test('the app closes and starts again, with the words it gave', { timeout: 40_000 }, async t => {
  const { env, log, folder } = await fakeApp(t, ['waits', 'counts', 'closes']), ask = agent(t, env)
  const out = await ask({ name: 'Tester', why: 'A new build', longest: 30_000 }); assert.equal(out.over, 'done', out.text); assert.match(out.text, /restarted, version 1\.2\.3/)
  assert.deepEqual(log().filter(line => line.startsWith('start')), ['start', 'start -StageResume']); assert.ok(log().includes('ask Tester: A new build'))
  const { port, token } = JSON.parse(fs.readFileSync(path.join(folder, 'restart.json'), 'utf8')); assert.ok(port && token)
})

test('an agent need not wait, and hears later how it went', { timeout: 40_000 }, async t => {
  const { env, log, folder } = await fakeApp(t, ['waits', 'waits', 'waits', 'later']), ask = agent(t, env), askToo = agent(t, env), question = { name: 'Tester', why: 'A new build' }
  await askToo({ cancel: true }) // it runs now: on a busy computer its start can take longer than the three seconds that the question is open
  const first = await ask({ ...question, longest: 500 }); assert.equal(first.over, 'no'); assert.match(first.text, /stays in the app/)
  const other = await askToo({ name: 'Other', why: 'Me too', longest: 500 }); assert.match(other.error, /Tester asks for a restart already/)
  for (const end = Date.now() + 25_000; JSON.parse(fs.readFileSync(path.join(folder, 'restarting.json'), 'utf8')).over === 'no' && Date.now() < end;) await new Promise(done => { setTimeout(done, 200) })
  const second = await ask({ name: 'Tester', why: 'In other words', longest: 500 }); assert.equal(second.over, 'later'); assert.match(second.text, /It later/)
  assert.equal(log().filter(line => line.startsWith('start')).length, 1); assert.ok(!log().some(line => line.includes('other words')))
})

test('how it went is told once, also to a new process of the same agent', { timeout: 40_000 }, async t => {
  const { env } = await fakeApp(t, ['later']), named = { ...env, STAGE_AGENT: 'the same' }, question = { name: 'Tester', why: 'A new build' }
  const first = await agent(t, named)({ ...question, longest: 20_000 }); assert.equal(first.over, 'later', first.text)
  const second = await agent(t, named)({ ...question, longest: 20_000 }); assert.equal(second.over, 'later', second.text); assert.match(second.text, /^It later/)
})

test('a question can be taken back', { timeout: 40_000 }, async t => {
  const { env, log } = await fakeApp(t, ['waits']), ask = agent(t, env); await ask({ name: 'Tester', why: 'A new build', longest: 1500 })
  assert.equal(await ask({ cancel: true }), 'Taken back.'); await new Promise(done => { setTimeout(done, 2500) })
  assert.ok(log().includes('cancel')); const asked = log().length; await new Promise(done => { setTimeout(done, 1500) }); assert.equal(log().length, asked)
})

test('a question that is written once more just while it is taken back stays taken back', { timeout: 40_000 }, async t => {
  const { env, log, folder } = await fakeApp(t, ['waits']), ask = agent(t, env); await ask({ name: 'Tester', why: 'A new build', longest: 1500 })
  const file = path.join(folder, 'restarting.json'), mine = fs.readFileSync(file, 'utf8'); await ask({ cancel: true }); fs.writeFileSync(file, mine) // as the process that asks does when it looked just before
  await new Promise(done => { setTimeout(done, 2500) }); const asked = log().length; await new Promise(done => { setTimeout(done, 2500) }); assert.equal(log().length, asked); assert.deepEqual(fs.readdirSync(folder).filter(name => name.startsWith('restarting')), [])
})

test('an app that the person closes meanwhile stays closed', { timeout: 40_000 }, async t => {
  const { env, app, log } = await fakeApp(t, ['waits']), ask = agent(t, env); await ask({ name: 'Tester', why: 'A new build', longest: 1500 })
  while (log().filter(line => line.startsWith('ask')).length < 2) await new Promise(done => { setTimeout(done, 100) }) // on a busy computer the process that asks starts slowly. Its second question shows that it has the answer to the first, and so knows the app
  app.kill()
  const out = await ask({ name: 'Tester', why: 'A new build', longest: 20_000 }); assert.equal(out.over, 'done', out.text); assert.match(out.text, /not opened again/); assert.equal(log().filter(line => line.startsWith('start')).length, 1)
})

test('without an app the agent hears it at once', { timeout: 20_000 }, async t => {
  const out = await agent(t, { ...process.env, STAGE_CONTROL: newFolder(t) })({ name: 'Tester', why: 'A new build', longest: 10_000 }); assert.match(out.error, /does not run|before restarts were built/)
})

test('the right program starts on each system', t => {
  assert.deepEqual(toStart('/a b/Stage Simulator.app/Contents/MacOS/StageSimulator', ['-StageResume'], undefined, 'darwin'), ['open', ['-n', '/a b/Stage Simulator.app', '--args', '-StageResume']])
  assert.deepEqual(toStart('/UE/UnrealEditor.app/Contents/MacOS/UnrealEditor', ['-game', '-x'], '/r/StageSimulator.uproject', 'darwin')[1].slice(2), ['--args', '/r/StageSimulator.uproject', '-game', '-x'])
  const folder = newFolder(t).replaceAll('\\', '/'), inner = `${folder}/StageSimulator/Binaries/Win64/StageSimulator-Win64-Shipping.exe`
  assert.deepEqual(toStart(inner, [], undefined, 'win32'), [inner, []])
  fs.writeFileSync(path.join(folder, 'Stage Simulator.exe'), ''); assert.equal(path.basename(toStart(inner, [], undefined, 'win32')[0]), 'Stage Simulator.exe')
  const there = `${folder}/StageSimulator/Binaries/Linux/StageSimulator-Linux-Shipping`, script = path.join(folder, 'StageSimulator.sh')
  assert.deepEqual(toStart(there, [], undefined, 'linux'), [there, []])
  fs.writeFileSync(script, ''); assert.deepEqual(toStart(there, ['-StageResume'], undefined, 'linux'), [script, ['-StageResume']])
  assert.deepEqual(starter(script, ['-StageResume'], 'linux'), { file: 'sh', args: [script, '-StageResume'] })
  assert.deepEqual(toStart('/UE/Engine/Binaries/Linux/UnrealEditor', ['-game'], '/r/StageSimulator.uproject', 'linux'), ['/UE/Engine/Binaries/Linux/UnrealEditor', ['/r/StageSimulator.uproject', '-game']])
})

test('on Windows the app is started so that it does not hold the output of whoever starts it', () => {
  assert.deepEqual(starter('/bin/app', ['-a b'], 'darwin'), { file: '/bin/app', args: ['-a b'] })
  const { file, args, env } = starter("C:\\it's\\app.exe", ['-StageResume', '-StageSet=a b'], 'win32'); assert.match(file, /powershell\.exe$/)
  assert.deepEqual(env, { STAGE_PROGRAM: "C:\\it's\\app.exe", STAGE_WORDS: '-StageResume "-StageSet=a b"' }); assert.ok(!args.join(' ').includes("it's")); assert.doesNotMatch(starter('x', [], 'win32').args.join(' '), /ArgumentList/)
})

test('a command that waits for its own answer is not given an earlier one', { timeout: 40_000 }, async t => {
  const { env } = await fakeApp(t, ['later']), named = { ...env, STAGE_AGENT: 'the same' }, module = JSON.stringify(new URL('./restart.ts', import.meta.url).href)
  const run = () => spawnSync(process.execPath, ['--input-type=module', '-e', `import { restart } from ${module}; console.log((await restart({ name: 'T', why: 'w' }, Infinity)).text)`], { env: named, encoding: 'utf8' }).stdout
  assert.match(run(), /^It later/); assert.match(run(), /^It later/)
})

test('a newer app takes the place of the old one, or the old one stays', t => {
  const folder = newFolder(t), at = (...parts: string[]) => path.join(folder, ...parts), put = (name: string, text: string) => { fs.mkdirSync(at(name), { recursive: true }); fs.writeFileSync(at(name, 'app'), text) }
  put('new', '1'); swap(at('new'), at('App', 'It'), at('Saved', 'Before')); assert.equal(fs.readFileSync(at('App', 'It', 'app'), 'utf8'), '1')
  put('new', '2'); swap(at('new'), at('App', 'It'), at('Saved', 'Before')); assert.equal(fs.readFileSync(at('App', 'It', 'app'), 'utf8'), '2'); assert.ok(!fs.existsSync(at('Saved', 'Before')) && !fs.existsSync(at('new')))
  assert.throws(() => swap(at('not there'), at('App', 'It'), at('Saved', 'Before'))); assert.equal(fs.readFileSync(at('App', 'It', 'app'), 'utf8'), '2')
})

const compiler = spawnSync('clang++', ['--version']).status === 0 && process.platform !== 'win32'
test('the app restarts only when it may', { skip: !compiler && 'needs clang++, not on Windows', timeout: 60_000 }, t => {
  const program = path.join(newFolder(t), 'restart'), { status, stderr } = spawnSync('clang++', ['-std=c++20', '-O2', '-Wall', '-Wextra', '-Wshadow', '-Werror', path.join(APP, 'Tests/restart.cpp'), path.join(APP, 'Source/StageSimulator/RestartAsk.cpp'), '-o', program], { encoding: 'utf8' }); assert.equal(status, 0, stderr)
  const ran = spawnSync(program, { encoding: 'utf8' }); assert.equal(ran.status, 0, ran.stdout)
})
