import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import dgram from 'node:dgram'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createInterface } from 'node:readline'
import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { lightList } from '../../bridge/light-list.ts'
import { artnet, sacn } from '../../bridge/packets.ts'
import { fakeSession } from '../../link/fake-session.ts'
import { dat, ext, PARTS } from '../../rekordbox/made-up.ts'
import { startBridge } from '../../bridge/server.ts'
import { channelMap, lightPoints, pixelMap, run } from '@stage/lights'
import { show } from '../../../events/afrikaburn-2027/stages/why-not/show.ts'
import { appData, dataFiles, demoScript, placeFiles, runsOf } from './app.ts'
import { PLACES } from './places.ts'
import { CHOICE_BYTES, HEARD_BYTES, LIVE_BYTES, SOUND_BYTES, TENT_BYTES } from './Tests/demo-frame.ts'

const python = spawnSync('python3', ['--version']).status === 0, anyClang = spawnSync('clang++', ['--version']).status === 0
const mingw = 'x86_64-w64-mingw32-g++-posix', has = (...names: string[]) => names.every(name => spawnSync('which', [name]).status === 0), windows = process.platform === 'linux' && has(mingw, 'wine')
/** Parts of the app have a Windows side of their own. Wine runs that on Linux, where the packages g++-mingw-w64-x86-64-posix, wine64 and xvfb bring all it needs but the JavaScript engine. */
const SYSTEMS = [
  { on: 'this computer', skip: (process.platform === 'win32' || !anyClang) && 'needs clang++, not on Windows', compiler: 'clang++', more: [] as string[], wine: false },
  { on: 'Windows', skip: !windows && 'needs mingw and Wine on Linux', compiler: mingw, more: ['-static', '-lws2_32', '-liphlpapi', '-ldwmapi', '-lgdi32', '-lusp10'], wine: true },
]
/** Microsoft's ChakraCore.dll, which is nearly the chakra.dll of Windows: lib/native/v140/x64/release in the NuGet package microsoft.chakracore.vc140. */
const chakra = process.env.CHAKRA

const made: string[] = []; let home = ''
const newFolder = () => { const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'stage-app-')); made.push(folder); return folder }
/** Wine makes a Windows of its own in a folder. Some of what is in our environment makes it crash, so it gets nearly none of it. */
const wineEnv = (more = {}) => { home ||= newFolder(); return { PATH: process.env.PATH, HOME: home, WINEPREFIX: path.join(home, 'wine'), WINEDEBUG: '-all', ...more } }
after(() => { if (home) spawnSync('wineserver', ['-k', '-w'], { env: wineEnv() }); for (const folder of made) fs.rmSync(folder, { recursive: true, maxRetries: 5 }) })

/** Compiles a program from Tests with parts of the app. Gives back how to start it. */
function compile({ compiler, more, wine }: { compiler: string; more: string[]; wine: boolean }, name: string, ...parts: string[]) {
  const program = path.join(newFolder(), `${name}.exe`), files = [`Tests/${name}.cpp`, ...parts.map(part => `Source/StageSimulator/${path.extname(part) ? part : `${part}.cpp`}`)].map(file => path.join(import.meta.dirname, file))
  const { status, stderr } = spawnSync(compiler, ['-std=c++20', '-O2', '-Wall', '-Wextra', '-Wshadow', '-Werror', ...files, '-o', program, ...more], { encoding: 'utf8' }); assert.equal(status, 0, stderr)
  return wine ? { file: 'wine', first: [program], env: wineEnv() } : { file: program, first: [] as string[], env: process.env }
}
const HERE = '127.0.0.1'

test('the app knows every channel, light and view', { skip: !python && 'python3 is not installed' }, async () => {
  const { size, runs, picture: [wide, tall], dots, lights, views, moreViews } = await appData('')
  assert.equal(runs.reduce((n, r) => n + r[2], 0), size)
  for (const [, at, long] of runs) assert.ok(at >= 0 && at + long <= 512)
  for (const [from, column, row, count] of dots) assert.ok(from + count * 3 <= size && column + count <= wide && row < tall)
  for (const l of lights) { assert.ok(l.reach > 0 && l.candela > 0, l.name); for (const [a, b] of l.parts) assert.ok(a >= 0 && b <= size && (b - a) % 3 === 0 && b > a, l.name) }
  assert.equal(views.length, 9); assert.deepEqual(moreViews.filter(v => v.high).map(v => v.name), ['Streets'])
  assert.deepEqual(moreViews.find(v => v.name === 'From above')?.hide, ['Tent'])
})

test('every number that the app looks for in its data is there', { skip: !python && 'python3 is not installed' }, async () => {
  const { files } = await dataFiles(), others = await Promise.all(PLACES.map(async p => await placeFiles(p) as unknown as Record<string, object>)), source = path.join(import.meta.dirname, 'Source/StageSimulator'); let found = 0
  const all = Object.entries(files).map(([name, its]) => { const keys: string[] = []; JSON.stringify([its, ...others.map(o => o[name])], (key, value) => { keys.push(key); return value }); return { ways: [`TEXT("Data/${name}.json")`, `FStagePlace::File(TEXT("${name}.json"))`], name, keys } }) // with the other stages, because only the prayer grove has drums
  for (const { name, ways } of all) {
    const code = fs.readdirSync(source).filter(f => f.endsWith('.cpp')).map(f => fs.readFileSync(path.join(source, f), 'utf8')).filter(text => ways.some(way => text.includes(way))); assert.equal(code.length, 1, `${name}.json is read in one place`)
    const there = new Set(all.filter(one => one.ways.some(way => code[0].includes(way))).flatMap(one => one.keys)) // StagePlain.cpp reads two files
    for (const [, field] of code[0].matchAll(/(?:->Get\w+Field\(|\bRead\(|\bUnpack\(\w+, )TEXT\("(\w+)"\)/g)) { found++; assert.ok(there.has(field), `neither ${name}.json nor what is read beside it has "${field}"`) }
  }
  assert.ok(found > 25, `only ${found} found`)
})

// node velopack.ts fetches the library. Without it, this only checks that the app is content without it
test('the app finds a newer version and loads it, whole', { skip: SYSTEMS[0].skip, timeout: 120_000 }, () => {
  const { file, first } = compile({ ...SYSTEMS[0], more: ['-pthread', '-ldl', '-isystem', path.join(import.meta.dirname, 'ThirdParty/Velopack')] }, 'updater', 'Updater'), folder = newFolder(), place = (...parts: string[]) => path.join(folder, ...parts)
  const library = path.join(import.meta.dirname, 'ThirdParty/Velopack', process.platform === 'darwin' ? 'velopack.dylib' : 'velopack.so'), manifest = (version: string) => `<?xml version="1.0"?><package><metadata><id>StageSimulatorApp</id><title>Stage Simulator</title><version>${version}</version><channel>win</channel><mainExe>StageSimulator.exe</mainExe></metadata></package>`
  for (const name of ['releases', 'packages', 'current']) fs.mkdirSync(place(name))
  fs.writeFileSync(place('current/sq.version'), manifest('0.1.2')); fs.writeFileSync(place('current/StageSimulator.exe'), ''); fs.writeFileSync(place('Update.exe'), '')
  const bytes = Buffer.from('not a real package'), hash = (kind: string) => createHash(kind).update(bytes).digest('hex').toUpperCase()
  const look = (version: string, of: Buffer) => {
    const name = `StageSimulatorApp-${version}-full.nupkg`; fs.writeFileSync(place('releases', name), of)
    fs.writeFileSync(place('releases/releases.win.json'), JSON.stringify({ Assets: [{ PackageId: 'StageSimulatorApp', Version: version, Type: 'Full', FileName: name, SHA1: hash('sha1'), SHA256: hash('sha256'), Size: bytes.length }] }))
    return spawnSync(file, [...first, library, place('releases'), folder, place('Update.exe'), place('packages'), place('current/sq.version'), place('current')], { encoding: 'utf8' }).stdout.trim().split('\n')
  }
  const newest = look('0.1.2', bytes); if (/^not there: /.test(newest[0])) { assert.ok(!fs.existsSync(library), newest[0]); return }
  assert.deepEqual(newest, ['newest']); assert.deepEqual(look('0.1.3', bytes), [`found 0.1.3, ${bytes.length} bytes, all`, 'loaded'])
  assert.match(look('0.1.4', Buffer.from('NOT a real package'))[1], /^failed: /, 'a package that was changed on the way is not taken')
})

test('only a higher number counts as a newer version', { skip: SYSTEMS[0].skip, timeout: 60_000 }, () => {
  const { file, first } = compile(SYSTEMS[0], 'versions'); assert.equal(spawnSync(file, first, { encoding: 'utf8' }).stdout.trim(), 'ok')
})

test('the shader for all LEDs gives the light of the stage', { skip: (!python || !anyClang) && 'needs python3 and clang++', timeout: 60_000 }, async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'stage-light-')), program = path.join(folder, 'light'), source = import.meta.dirname
  t.after(() => fs.rmSync(folder, { recursive: true }))
  const built = spawnSync('clang++', ['-std=c++20', '-O2', '-Wall', '-Wextra', '-Werror', path.join(source, 'Tests/light.cpp'), path.join(source, 'Source/StageLight/LedGrid.cpp'), '-o', program], { encoding: 'utf8' })
  assert.equal(built.status, 0, built.stderr)
  const { lights } = await appData('')
  // As in StageData.cpp: metres with y up to centimetres with z up. White, because the colours do not matter here
  const list = lights.filter((l: { shadow: boolean }) => !l.shadow).map((l: { at: number[]; reach: number; size: number; candela: number }) => [l.at[0] * 100, l.at[2] * 100, l.at[1] * 100, l.reach, l.size * 100, l.candela, l.candela, l.candela].join(' ')).join('\n')
  const { status, stdout } = spawnSync(program, { input: list, encoding: 'utf8' })
  assert.equal(status, 0, stdout); t.diagnostic(stdout.trim())
})

/** Sends a pattern to the light receiver of the app and to the bridge, and wants the same frame from both. */
for (const system of SYSTEMS) test(`the app receives the same light as the bridge, on ${system.on}`, { skip: system.skip, timeout: 120_000 }, async t => {
  const { file, first, env } = compile(system, 'receiver', 'LightReceiver', 'LightSockets', 'ProcessorTime')
  const [about, load] = spawnSync(file, first, { encoding: 'utf8', env }).stdout.trim().split(/\r?\n/).map(line => line.split(' '))
  assert.ok(Number(about[1]) - Number(about[0]) > .1, `processor time: ${about}`); assert.ok(about.includes(HERE), `addresses: ${about}`)
  if (system.wine) { // for the log of slow frames
    const [busy, worked, ...others] = load; assert.ok(Number(busy) > 0 && Number(busy) <= 1, `computer busy: ${busy}`)
    assert.ok(Number(worked) > 0 && others.includes('services.exe') && !others.includes('receiver.exe'), `other programs: ${load}`)
  }
  const list = await lightList('afrikaburn-2027', 'why-not'), { runs, size } = runsOf(list.patch.fixtures), universes = [...new Set(runs.map(r => r[0]))]
  const bridge = await startBridge({ list, http: 0, artnet: 0, sacn: 0, interface: HERE }); t.after(() => bridge.close())
  const free = async () => { const s = dgram.createSocket('udp4'); await new Promise<void>(done => s.bind(0, HERE, done)); const { port } = s.address(); await new Promise<void>(done => s.close(done)); return port }
  const ports = { artnet: await free(), sacn: await free() }
  const app = spawn(file, [...first, ...[ports.artnet, ports.sacn, HERE, size, ...runs.flat()].map(String)], { env }); t.after(() => app.kill())
  let newest = '', sender = ''; createInterface(app.stdout).on('line', line => { if (line.startsWith('sender ')) sender = line.slice(7); else newest = line })
  const out = dgram.createSocket('udp4'); t.after(() => out.close())
  await new Promise<void>(done => out.bind(0, () => { out.setMulticastInterface(HERE); done() }))

  const web = new WebSocket(`ws://localhost:${bridge.http}/`); web.binaryType = 'arraybuffer'; t.after(() => web.close())
  let theirs = ''; web.onmessage = e => { theirs = Buffer.from(e.data).toString('hex') }
  let sequence = 0
  for (const protocol of ['artnet', 'sacn'] as const) {
    const data = (u: number) => Buffer.from(Array.from({ length: 512 }, (_, i) => (u * 31 + i * 7 + (protocol === 'sacn' ? 90 : 0)) & 255))
    let same = false
    for (let tries = 0; tries < 100 && !same; tries++) { // packets can get lost, and the programs need a moment to start
      sequence = sequence % 255 + 1
      for (const u of universes) for (const port of [ports[protocol], bridge[protocol]]) {
        if (protocol === 'artnet') out.send(artnet(u, sequence, data(u)), port, HERE); else out.send(sacn(u, sequence, data(u)), port, `239.255.${u >> 8}.${u & 255}`)
      }
      await new Promise(r => setTimeout(r, 60))
      same = theirs !== '' && !/^0*$/.test(theirs) && newest.split(' ')[0] === theirs && Buffer.from(theirs, 'hex').subarray(0, 3).equals(data(runs[0][0]).subarray(runs[0][1], runs[0][1] + 3))
    }
    assert.ok(same, `${protocol}: the app shows another frame than the bridge`)
    assert.match(newest, new RegExp(` ${universes.length}/${universes.length} $`)); assert.match(sender, protocol === 'sacn' ? /^sACN from ".+" on this computer$/ : /^Art-Net from this computer$/)
  }
  for (const [name, says] of [['MAD', 'demo'], ['a desk', 'dark']]) { // all at zero, as MadMapper's demo does it by itself
    const since = performance.now()
    while (performance.now() - since < 5000 && !(newest.endsWith(` ${says}`) && /^0+ /.test(newest))) { sequence = sequence % 255 + 1; for (const u of universes) out.send(sacn(u, sequence, Buffer.alloc(512), name), ports.sacn, `239.255.${u >> 8}.${u & 255}`); await new Promise(r => setTimeout(r, 60)) }
    assert.match(newest, new RegExp(`^0+ .* ${says}$`), `${name} at zero`); assert.equal(sender, `sACN from "${name}" on this computer`)
  }

  // Over Wi-Fi a packet can come a second time after newer ones. Both programs have to leave it out
  const [first1, at1] = runs[0], step = async (what: string, number: number, value: number, wanted: number, sender?: string) => {
    for (const port of [ports.sacn, bridge.sacn]) out.send(sacn(first1, number & 255, Buffer.alloc(512, value), sender), port, `239.255.${first1 >> 8}.${first1 & 255}`)
    const [run] = runs.filter(r => r[0] === first1 && r[1] === at1), shown = (frame: string) => Buffer.from(frame.split(' ')[0], 'hex')[run[3]], since = performance.now()
    do await new Promise(r => setTimeout(r, 80)); while ((shown(newest) !== wanted || shown(theirs) !== wanted) && performance.now() - since < 5000) // a busy computer may need longer. What has to be left out has 80 ms to show up wrongly
    assert.equal(app.exitCode, null, `the program of the app has ended before: ${what}`)
    for (const [name, frame] of [['app', newest], ['bridge', theirs]]) assert.equal(shown(frame), wanted, `${name}: ${what}`)
  }
  await step('a first packet', 250, 10, 10, 'another sender..'); await step('a newer one', 255, 20, 20, 'another sender..'); await step('the late copy', 250, 10, 20, 'another sender..')
  await step('newer, past the end of the numbers', 256, 30, 30, 'another sender..'); await step('late, from before the end', 255, 20, 30, 'another sender..'); await step('the same number again', 256, 40, 30, 'another sender..')
  await step('a sender that started again', 100, 50, 50, 'another sender..'); await step('another program with a lower number', 95, 60, 60, 'one more sender.')
})

for (const system of SYSTEMS) test(`the app reads tempo and beat from Ableton Link, on ${system.on}`, { skip: system.skip, timeout: 120_000 }, async t => {
  const { file, first, env } = compile(system, 'link', 'LinkIn', 'LightSockets'), link = await fakeSession(126); t.after(() => link.stop())
  const app = spawn(file, [...first, link.group, link.port, HERE, 60].map(String), { env }), heard: number[][] = []; t.after(() => app.kill()); createInterface(app.stdout).on('line', line => heard.push(line.trim().split(' ').map(Number)))
  const until = async (what: string, is: (at: number, programs: number, bpm: number, beat: number) => boolean) => { for (let i = 0; i < 300; i++) { const [at, ...rest] = heard.at(-1) ?? [0, -1, 0, -1]; if (is(at, rest[0], rest[1], rest[2])) return; await new Promise(r => setTimeout(r, 50)) } assert.fail(`${what}: ${heard.slice(-3).join(' | ')}`) }
  const near = (at: number, beat: number) => beat >= 0 && Math.abs((beat - link.beat(at * 1000) + 6) % 4 - 2) < .1 // a busy computer answers late, so not closer
  await until('the beat', (at, programs, bpm, beat) => programs === 1 && Math.abs(bpm - 126) < .01 && near(at, beat)); link.tempo(140); await until('another tempo', (at, _, bpm, beat) => Math.abs(bpm - 140) < .01 && near(at, beat)); link.leave(); await until('nobody any more', (_, programs) => programs === 0)
})

const PLAYERS = [
  { ...SYSTEMS[0], skip: (process.platform !== 'darwin' || !anyClang) && 'needs clang++ on a Mac', more: ['-framework', 'JavaScriptCore'] },
  { ...SYSTEMS[1], skip: SYSTEMS[1].skip || !chakra && 'needs CHAKRA=<path to ChakraCore.dll>' },
]
for (const system of PLAYERS) test(`the app plays the light programs of the stage page, on ${system.on}`, { skip: system.skip, timeout: 120_000 }, async t => {
  const { file, first, env } = compile(system, 'demo', 'DemoScript'), script = path.join(newFolder(), 'demos.js')
  if (system.wine) { spawnSync('wine', ['cmd', '/c', 'exit'], { env }); fs.copyFileSync(chakra!, path.join(home, 'wine/drive_c/windows/system32/chakra.dll')) }
  const { built: stage } = await lightList('afrikaburn-2027', 'why-not'), px = pixelMap(stage), { at, size } = channelMap(stage, px); lightPoints(px, stage); fs.writeFileSync(script, await demoScript(system.wine))
  const { programs } = show, when = programs.map((_, i) => 10 + i * 20)
  // Every program twice: the first frame begins to fade, the second one shows it alone
  const { status, stdout, stderr } = spawnSync(file, [...first, script, size, ...programs.flatMap((_, i) => [i + 1, when[i], i + 1, when[i] + 5])].map(String), { encoding: 'utf8', maxBuffer: 1 << 26, env }); assert.equal(status, 0, stderr)
  const lines = stdout.trim().split(/\r?\n/), buf = new Uint8Array(px.length * 4), spill = new Float32Array(24)
  programs.forEach((p, i) => {
    const line = lines[i * 2 + 1], cut = line.lastIndexOf(' '), got = Buffer.from(line.slice(cut + 1), 'hex'); assert.equal(line.slice(0, cut), p.name); assert.equal(got.length, size + TENT_BYTES + LIVE_BYTES + HEARD_BYTES + CHOICE_BYTES + SOUND_BYTES)
    run(px, p, p, 1, when[i] + 5, 1, buf, spill)
    // The two engines calculate alike but for the last digit, and the app has its places rounded. Now and then that turns a dot on or off that is close to the edge.
    let other = 0; for (let k = 0; k < px.length; k++) if (at[k] >= 0 && [0, 1, 2].some(c => Math.abs(got[at[k] + c] - buf[k * 4 + c]) > 2)) other++
    assert.ok(other < px.length * .01, `${p.name}: ${other} of ${px.length} pixels have another colour`)
  })
  t.diagnostic(`${lines.at(-1)} ms a frame`)
  const song = path.join(path.dirname(script), 'song'); fs.writeFileSync(`${song}.DAT`, dat()); fs.writeFileSync(`${song}.EXT`, ext(1, PARTS, 129))
  assert.equal(spawnSync(file, [...first, script, String(size), 'know', `${song}.DAT`, `${song}.EXT`], { encoding: 'utf8', env }).stdout.trim(), '4 0 goes on')
})

test('the app knows on Windows whether its window can be seen', { skip: SYSTEMS[1].skip || !has('xvfb-run', 'xauth') && 'needs xvfb', timeout: 120_000 }, () => {
  const { file, first, env } = compile(SYSTEMS[1], 'sight', 'Windows/WindowSight')
  const { stdout } = spawnSync('xvfb-run', ['-a', '-s', '-screen 0 1280x800x24', file, ...first], { encoding: 'utf8', env })
  assert.deepEqual(Object.fromEntries([...stdout.matchAll(/^(.+): ([01])\r?$/gm)].map(([, about, seen]) => [about, seen])), {
    'no window yet': '1', alone: '1', 'half covered': '1', 'covered by two': '0', 'a gap between them': '1', 'behind glass': '1', 'behind glass that is solid': '0',
    'in front again': '1', 'off the screen': '0', hidden: '0', shown: '1', 'in the taskbar': '0',
  })
})

/** What the packaged app says in its Info.plist. Without it macOS lets nobody listen. */
const plist = path.join(import.meta.dirname, 'Build/Mac/Resources/Info.Template.plist')
const LISTENERS = [
  { ...SYSTEMS[0], skip: (process.platform !== 'darwin' || !anyClang) && 'needs clang++ on a Mac', part: 'Mac/SoundIn.mm', more: ['-framework', 'AVFoundation', '-framework', 'CoreAudio', '-framework', 'Foundation', `-Wl,-sectcreate,__TEXT,__info_plist,${plist}`] },
  { ...SYSTEMS[1], part: 'Windows/SoundIn.cpp', more: [...SYSTEMS[1].more, '-lole32', '-lksuser', '-luuid'] },
]
for (const system of LISTENERS) test(`the app listens, or says why it can't, and stops at once, on ${system.on}`, { skip: system.skip, timeout: 120_000 }, t => {
  const { file, first, env } = compile(system, 'sound', system.part)
  for (const from of ['computer', 'microphone']) { const { status, stdout, stderr } = spawnSync(file, [...first, from, '3'], { encoding: 'utf8', env, timeout: 40_000 }); assert.equal(status, 0, stdout + stderr); assert.match(stdout, /^\d+ samples/); t.diagnostic(`${from}: ${stdout.trim()}`) }
})

test('the app reads lyrics, and knows when each line burns', { skip: !anyClang && 'needs clang++' }, () => {
  const { file } = compile(SYSTEMS[0], 'lyrics'), { stdout } = spawnSync(file, { encoding: 'utf8' }); assert.equal(stdout.trim(), 'fine')
})

for (const system of SYSTEMS) test(`the app finds songs from Spotify in rekordbox's folder, on ${system.on}`, { skip: system.skip, timeout: 120_000 }, () => {
  const { file, first, env } = compile(system, 'saved', 'SavedSongs'), folder = newFolder(), put = (at: string, name: string, bytes: Uint8Array) => { const d = path.join(folder, 'share/PIONEER/USBANLZ', at); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, name), bytes) }
  const one = dat('?/spotify:track:one'), more = ext(1, PARTS, 129), look = (from: string, ...ids: string[]) => spawnSync(file, [...first, from, ...ids], { encoding: 'utf8', env }).stdout.trim().split(/\r?\n/)
  put('a/1', 'ANLZ0000.DAT', one); put('a/1', 'ANLZ0000.EXT', more); put('b/2', 'ANLZ0000.DAT', dat('?/spotify:track:two')); put('c/3', 'ANLZ0000.DAT', dat('?/A song.aiff')); put('d/4', 'ANLZ0000.DAT', Buffer.from('PMAI, but broken PPTH')); put('e/5', 'ANLZ0000.DAT', Buffer.alloc(0))
  assert.deepEqual(look(folder, 'spotify:track:one', 'spotify:track:three', 'spotify:track:two', 'A song.aiff', 'spotify:track:one'), [`spotify:track:one found ${one.length} ${more.length}`, 'spotify:track:three missing 0 0', `spotify:track:two found ${one.length} 0`, 'A song.aiff missing 0 0', `spotify:track:one found ${one.length} ${more.length}`])
  assert.deepEqual(look(path.join(folder, 'nowhere'), 'spotify:track:one'), ['spotify:track:one no rekordbox 0 0'])
})

const READERS = [
  { ...SYSTEMS[0], skip: LISTENERS[0].skip, playing: 'Mac/NowPlaying.mm', words: 'Mac/WordPicture.mm', more: ['AppKit', 'ApplicationServices', 'CoreGraphics', 'CoreText', 'Foundation'].flatMap(name => ['-framework', name]) },
  { ...SYSTEMS[1], playing: 'Windows/NowPlaying.cpp', words: 'Windows/WordPicture.cpp', more: SYSTEMS[1].more },
]
for (const system of READERS) {
  test(`the app looks which song plays, and stops at once, on ${system.on}`, { skip: system.skip, timeout: 120_000 }, t => {
    const { file, first, env } = compile(system, 'playing', system.playing), { status, stdout, stderr } = spawnSync(file, [...first, '2'], { encoding: 'utf8', env, timeout: 40_000 })
    assert.equal(status, 0, stdout + stderr); assert.match(stdout, /^(closed|empty|paused|playing) /); t.diagnostic(stdout.trim().split(/ /)[0]) // not the song, which is nobody's business
  })
  test(`the app draws words, on ${system.on}`, { skip: system.skip, timeout: 120_000 }, t => {
    const { file, first, env } = compile(system, 'words', system.words), draw = (text: string, font = 'Fonts/Sriracha-Regular.ttf') => { const { stdout } = spawnSync(file, [...first, path.join(import.meta.dirname, font), text], { encoding: 'utf8', env }), [half, bytes, inside, took, ordered] = stdout.trim().split(' ').map(Number); return { half, bytes, inside, took, ordered } }
    const short = draw('Ho'), long = draw('Sand and stars'), two = draw('The fire writes these words into the sky over the desert tonight'), none = draw('')
    assert.notEqual(draw('Sand and stars', 'Fonts/none.ttf').inside, long.inside, 'it does not write with the font of the hand')
    assert.equal(none.bytes, 0); assert.equal(short.bytes, 3072 * 512 * 2); assert.ok(short.half > .5 && short.half < 2, `${short.half}`); assert.ok(long.half > short.half * 2 && two.inside > long.inside / 2, `${long.half}, ${two.inside}`)
    assert.ok(two.half < 8.4, 'it reaches over the edge of its picture'); for (const its of [short, long, two]) assert.equal(its.ordered, 1, 'its letters are not where they are drawn'); t.diagnostic(`${two.took} ms for a line in two rows`)
  })
}

test('the app may listen: its Info.plist and its rights say so', () => {
  const words = fs.readFileSync(plist, 'utf8'), code = fs.readFileSync(path.join(import.meta.dirname, 'Source/StageSimulator/Mac/SoundIn.mm'), 'utf8'), asked = [...new Set([...code.matchAll(/@"(NS\w+UsageDescription)"/g)].map(m => m[1]))]
  assert.equal(asked.length, 2); for (const name of asked) assert.match(words, new RegExp(`<key>${name}</key>\\s*<string>.{20,}</string>`)); assert.match(fs.readFileSync(path.join(path.dirname(plist), 'App.entitlements'), 'utf8'), /com\.apple\.security\.device\.audio-input<\/key>\s*<true\/>/)
  assert.match(words, /<key>NSAppleEventsUsageDescription<\/key>\s*<string>.{20,}<\/string>/); assert.match(fs.readFileSync(path.join(path.dirname(plist), 'App.entitlements'), 'utf8'), /com\.apple\.security\.automation\.apple-events<\/key>\s*<true\/>/) // for Spotify, see Mac/NowPlaying.mm
})
