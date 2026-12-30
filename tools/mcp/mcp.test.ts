import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { createInterface } from 'node:readline'
import { once } from 'node:events'
import { test } from 'node:test'
import type { TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { lightList } from '../bridge/light-list.ts'
import { runsOf } from '../unreal/StageSimulator/app.ts'
import { inputSays, lightOf, recordingInShort, recordingSays } from './input.ts'
import { colourRuns, distance, lightsFor, oneLight, sizes, slowFrames, timeOf } from './tools.ts'

const APP = path.join(import.meta.dirname, '../unreal/StageSimulator'), { built, patch } = await lightList('afrikaburn-2027', 'why-not')
const newFolder = (t: TestContext) => { const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'stage-mcp-')); t.after(() => fs.rmSync(folder, { recursive: true, force: true })); return folder }
const text = (result: any): string => result.content.find((c: any) => c.type === 'text').text

/** Starts the MCP server as an agent does. */
async function agent(t: TestContext, folder: string) {
  const client = new Client({ name: 'test', version: '1' })
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [path.join(import.meta.dirname, 'server.ts')], env: { ...process.env, STAGE_CONTROL: folder } }))
  t.after(() => client.close()); return client
}

/** Stands in for the app and remembers what it was asked. */
async function fakeApp(t: TestContext, folder: string, reply: (ask: any) => object | undefined, whos = new Set<string>()) {
  const asked: any[] = [], server = net.createServer(socket => { let known = false; createInterface(socket).on('line', line => { if (!known) { known = line === 'secret'; if (!known) socket.destroy(); return } const { who, ...ask } = JSON.parse(line); assert.ok(who); whos.add(who); asked.push(ask); const back = reply(ask); if (back) socket.write(JSON.stringify(back) + '\n'); else socket.destroy() }) })
  server.listen(0, '127.0.0.1'); await once(server, 'listening'); t.after(() => server.close())
  fs.writeFileSync(path.join(folder, 'control.json'), JSON.stringify({ port: (server.address() as net.AddressInfo).port, token: 'secret' })); return asked
}

test('the app knows every question that a tool asks, and the other way round', () => {
  const names = (file: string, what: RegExp) => [...new Set([...fs.readFileSync(file, 'utf8').matchAll(what)].map(m => m[1]))].sort()
  const app = names(path.join(APP, 'Source/StageSimulator/StageControl.cpp'), /(?:On\(|Name == )TEXT\("(\w+)"\)/g), tools = ['tools.ts', 'restart.ts'].flatMap(file => names(path.join(import.meta.dirname, file), /\bask\('(\w+)'/g)).sort()
  assert.ok(app.length > 5); assert.deepEqual(tools, app)
})

test('an agent waits until the app shows the other stage', async t => {
  const folder = newFolder(t), client = await agent(t, folder); let now = 'Why Not', left = 0
  const asked = await fakeApp(t, folder, ask => {
    if (ask.do === 'place') return { ok: true, stage: ask.name === now ? { now } : { now, goingTo: ask.name } }
    left++; if (left === 1) return { ok: true, stage: { now, goingTo: 'Playground' } }
    if (left === 2) return undefined // the old stage ends, and the door with it
    now = 'Playground'; return { ok: true, stage: { now } }
  })
  const go = () => client.callTool({ name: 'go_to_stage', arguments: { name: 'Playground' } })
  assert.match(text(await go()), /"now": ?"Playground"/); assert.deepEqual(asked.map(a => a.do), ['place', 'status', 'status', 'status'])
  asked.length = 0; assert.match(text(await go()), /Playground/); assert.deepEqual(asked, [{ do: 'place', name: 'Playground' }], 'it is there already')
})

test('an agent can use the app through the MCP server', async t => {
  const folder = newFolder(t), client = await agent(t, folder), call = (name: string, args = {}) => client.callTool({ name, arguments: args })
  const { tools } = await client.listTools(); assert.ok(tools.every(tool => tool.description)); assert.ok(tools.some(tool => tool.name === 'take_picture'))

  const gone = await call('get_status'); assert.equal(gone.isError, true); assert.match(text(gone), /Control and K/)
  const jpeg = Buffer.from('a picture').toString('base64')
  const asked = await fakeApp(t, folder, ask => ask.do === 'input' ? { ok: true, universes: [], used: 62, warnings: [] } : ask.do === 'picture' ? { ok: true, jpeg, wide: 16, high: 9 } : ask.do === 'demo' ? { error: 'There is no light demo' } : { ok: true, speed: '120 fps' })
  assert.match(text(await call('get_status')), /120 fps/)
  const picture = await call('take_picture', { view: 'Crowd' }); assert.deepEqual(picture.content[0], { type: 'image', data: jpeg, mimeType: 'image/jpeg' })
  await call('begin_work', { name: 'Tester', goal: 'Look at M2', steps: ['Open it'] }); assert.deepEqual(asked.pop(), { do: 'begin', name: 'Tester', goal: 'Look at M2', steps: ['Open it'] })
  await call('next_step', { step: 1 }); assert.deepEqual(asked.pop(), { do: 'step', step: 1 }); await call('finish_work'); assert.deepEqual(asked.pop(), { do: 'end' })
  await call('plan_mode', { open: true, sheet: 'front', code: 'M2' }); assert.deepEqual(asked.pop(), { do: 'plan', open: true, sheet: 'front', code: 'M2' })
  await call('plan_mode', { open: true, drawing: 'Wiring', code: 'WD1' }); assert.deepEqual(asked.pop(), { do: 'plan', open: true, drawing: 'Wiring', code: 'WD1' })
  await call('plan_mode', { open: true, sheet: '3d', whole: true }); assert.deepEqual(asked.pop(), { do: 'plan', open: true, sheet: '3d', whole: true })
  assert.equal((await call('plan_mode', { open: true, sheet: 'back' })).isError, true)
  await call('set_mode', { tab: 'Scene', panel: true }); assert.deepEqual(asked.pop(), { do: 'mode', tab: 'Scene', panel: true })
  await call('set_mode', { interface: false }); assert.deepEqual(asked.pop(), { do: 'mode', interface: false })
  await call('run_lights', { who: 'Autopilot', let_data_take: false }); assert.deepEqual(asked.pop(), { do: 'runs', runner: 'Autopilot', letDataTake: false }); assert.equal((await call('run_lights', { who: 'Demo', take_back: true })).isError, true)
  await call('press_key', { key: '3', shift: true }); assert.deepEqual(asked.pop(), { do: 'key', key: 'Three', shift: true })
  await call('click', { at: [10, 20], only_point: true }); assert.deepEqual(asked.pop(), { do: 'click', at: [10, 20], onlyPoint: true })
  await call('set_time_of_day', { time: '6:15', haze: 40 }); assert.deepEqual(asked.pop(), { do: 'sky', hour: 6.25, haze: .4 })
  await call('set_animals', { percent: 50 }); assert.deepEqual(asked.pop(), { do: 'animals', share: .5 })
  await call('set_theme', { name: 'Thai' }); assert.deepEqual(asked.pop(), { do: 'theme', name: 'Thai' }); assert.equal((await call('set_theme')).isError, true)
  await call('set_people', { percent: 25 }); assert.deepEqual(asked.pop(), { do: 'people', share: .25 }); assert.equal((await call('set_people', { percent: 101 })).isError, true)
  await call('set_laser', { pattern: 'Cone', beams: 20, brightness: .5 }); assert.deepEqual(asked.pop(), { do: 'laser', pattern: 'Cone', beams: 20, brightness: .5 }); assert.equal((await call('set_laser', { beams: 41 })).isError, true)
  await call('set_laser', { rotation: -45 }); assert.deepEqual(asked.pop(), { do: 'laser', rotation: -45 }); assert.equal((await call('set_laser', { rotation: 200 })).isError, true)
  await call('set_light_settings', { flowers: 'Chase', in_turn: 0, edge_clockwise: true }); assert.deepEqual(asked.pop(), { do: 'looks', flowers: 'Chase', inTurn: 0, edgeClockwise: true }); assert.equal((await call('set_light_settings', { logo: 'Ripple' })).isError, true)
  await call('set_light_settings', { flashes: 1 }); assert.deepEqual(asked.pop(), { do: 'looks', flashes: 1 }); assert.equal((await call('set_light_settings', { flashes: 9 })).isError, true)
  await call('play_live', { level: 'Peak', tempo: 126, change_looks: true }); assert.deepEqual(asked.splice(-2), [{ do: 'live', level: 'Peak', tempo: 126, changeLooks: true }, { do: 'status' }]); await call('play_live', { listen: 'test beat', link: true, follow: true, debug_view: true }); assert.deepEqual(asked.splice(-2), [{ do: 'live', listen: 'test beat', link: true, follow: true, debug: true }, { do: 'status' }]); assert.equal((await call('play_live', { listen: 'radio' })).isError, true); for (const no of [{}, { tempo: 400 }, { times: 3 }]) assert.equal((await call('play_live', no)).isError, true)
  await call('play_demo', { tent_video: .5 }); assert.deepEqual(asked.pop(), { do: 'tent', brightness: .5 }); assert.equal((await call('play_demo', {})).isError, true)
  await call('demo_flight', { play: true, second: 40, still: true }); assert.deepEqual(asked.pop(), { do: 'flight', play: true, second: 40, still: true })
  await call('play_opening', { arrive: false }); assert.deepEqual(asked.pop(), { do: 'opening', arrive: false }); await call('play_opening'); assert.deepEqual(asked.pop(), { do: 'opening' })
  await call('play_dune', { play: true, second: 19 }); assert.deepEqual(asked.pop(), { do: 'dune', play: true, second: 19 }); assert.equal((await call('play_dune', { second: -1 })).isError, true)
  await call('play_drum', { number: 3 }); assert.deepEqual(asked.pop(), { do: 'drum', number: 3 }); assert.equal((await call('play_drum', { number: 7 })).isError, true)
  await call('set_fire', { heart: false }); assert.deepEqual(asked.pop(), { do: 'fire', heart: false }); assert.equal((await call('set_fire', { heart: 'big' })).isError, true)
  await call('burn_lyrics', { say: 'Sand and stars', seconds: 5 }); assert.deepEqual(asked.pop(), { do: 'lyrics', say: 'Sand and stars', seconds: 5 }); await call('burn_lyrics', { on: true, later: -.5 }); assert.deepEqual(asked.pop(), { do: 'lyrics', on: true, later: -.5 }); for (const no of [{}, { seconds: 3 }, { later: 60 }]) assert.equal((await call('burn_lyrics', no)).isError, true)
  await call('use_saved_chapters', { on: true }); assert.deepEqual(asked.pop(), { do: 'saved', on: true }); assert.equal((await call('use_saved_chapters', {})).isError, true)
  await call('check_light', { light: 'pyramid_front_left', alone: 'light', chase: true, pixels_per_second: 20, look: true }); assert.deepEqual(asked.pop(), { do: 'fixture', light: 'pyramid_front_left', alone: 'light', chase: true, pace: 20, look: true }); await call('check_light', { light: 'none' }); assert.deepEqual(asked.pop(), { do: 'fixture', light: '' }); await call('check_light', { alone: 'group' }); assert.deepEqual(asked.pop(), { do: 'fixture', alone: 'group' }); for (const no of [{}, { light: 'pyramid' }, { light: 'no such light' }, { chase: true, pixels_per_second: 61 }]) assert.equal((await call('check_light', no)).isError, true)
  await call('mark_favourite', { view: 'Crowd' }); assert.deepEqual(asked.pop(), { do: 'favourite', view: 'Crowd', on: true }); assert.equal((await call('mark_favourite', { on: true })).isError, true)
  await call('show_parts', { show: ['all'], hide: ['Tent'] }); assert.deepEqual(asked.pop(), { do: 'parts', show: ['all'], hide: ['Tent'] }); assert.equal((await call('show_parts', {})).isError, true)
  await call('look_for_update'); assert.deepEqual(asked.pop(), { do: 'update' }); await call('look_for_update', { hide: true }); assert.deepEqual(asked.pop(), { do: 'update', hide: true })
  await call('light_data'); assert.deepEqual(asked.pop(), { do: 'input', light: [] }); await call('light_data', { light: 'pyramid_front_left' }); assert.equal(asked.pop().light.length > 0, true); assert.equal((await call('light_data', { light: 'no such light' })).isError, true); assert.equal((await call('record_light_data', { seconds: 31 })).isError, true)
  await call('record_light_data', { seconds: .5, universes: [3] }); assert.deepEqual(asked.splice(-2), [{ do: 'record', seconds: .5, light: [3] }, { do: 'record' }])
  const no = await call('play_demo', { name: 'x' }); assert.equal(no.isError, true); assert.match(text(no), /no light demo/)
  await call('set_light_colours', { colours: [{ lights: 'pyramid_front', colour: '#ff8000' }], others_off: true })
  assert.deepEqual(asked.map(a => a.do), ['status', 'picture', 'demo', 'colours']); assert.equal(asked[1].view, 'Crowd'); assert.equal(asked[3].keep, false); assert.equal(asked[3].runs.length, 2)
})

test('taking its own access away is no error', async t => {
  const folder = newFolder(t), client = await agent(t, folder), call = (name: string, args = {}) => client.callTool({ name, arguments: args }); await fakeApp(t, folder, () => undefined)
  const out = await call('press_key', { key: 'k', control: true }); assert.ok(!out.isError); assert.match(text(out), /no access/); assert.equal((await call('get_status')).isError, true)
})

test('an agent that is gone gives up control', async t => {
  const folder = newFolder(t), asked = await fakeApp(t, folder, () => ({ ok: true })), client = await agent(t, folder)
  await client.callTool({ name: 'begin_work', arguments: { name: 'Tester', goal: 'Leave' } }); await client.close(); assert.deepEqual(asked.map(a => a.do), ['begin', 'end'])
  const other = await agent(t, folder); await other.callTool({ name: 'get_status', arguments: {} }); await other.close(); assert.equal(asked.at(-1).do, 'status')
})

test('two agents have different names, and one keeps its own', async t => {
  const folder = newFolder(t), whos = new Set<string>(); await fakeApp(t, folder, () => ({ ok: true }), whos)
  const [a, b] = await Promise.all([agent(t, folder), agent(t, folder)]); for (const one of [a, b, a]) await one.callTool({ name: 'get_status', arguments: {} })
  assert.equal(whos.size, 2)
})

test('colours go to the channels of the right lights', () => {
  const { size } = runsOf(patch.fixtures), all = colourRuns(built, [{ lights: 'all', colour: '#010203' }]); assert.equal(all.size, size)
  for (const [from, pixels] of all.runs) assert.ok(from + pixels * 3 <= size)
  const [first, second] = built.fixtures, part = colourRuns(built, [{ lights: second.id, colour: '#0a0b0c', first_pixel: 3, last_pixel: 4 }])
  assert.deepEqual(part.runs, [[first.channels + 6, 2, 10, 11, 12]])
  for (const f of built.fixtures) if (built.fixtures.filter(o => o.label === f.label).length === 1) assert.equal(oneLight(built, f.label.toUpperCase()).id, f.id) // a number in a name is no universe
  assert.throws(() => oneLight(built, 'trees'), /lights fit/)
  assert.ok(lightsFor(built, 'trees').every(f => f.zone === 'trees')); assert.throws(() => colourRuns(built, [{ lights: 'no such light', colour: '#000000' }]), /No light fits/)
})

test('the light data is said light by light', () => {
  const light = Buffer.alloc(512), still = Array.from({ length: 512 }, () => -1), f = built.fixtures.find(l => l.id === 'pyramid_front_left')!, at = f.address - 1; light.set([255, 128, 0, 255, 128, 0], at); still[at + 1] = .4; light[511] = 7
  const sender = { who: 'sACN from "MAD" on this computer', quiet: .01, rate: 40, packets: 400, missing: 0, twice: 5, late: 0, behind: .116, steps: 6, gap: .03 }, input = { used: 62, warnings: ['Careful'], universes: [f.universe, f.universe + 1].map((universe, i) => ({ universe, channels: 512, quiet: .01, senders: [{ ...sender, rate: 40 + i }], light: light.toString('base64'), still })) }
  const all = inputSays(input); assert.deepEqual(all.warnings, ['Careful']); assert.equal(all.senders.length, 1); assert.equal(all.senders[0].universes, `${f.universe} and ${f.universe + 1}`); assert.equal(all.senders[0].packetsPerSecond, '40 to 41'); assert.equal(all.senders[0].twice, 10); assert.equal(all.senders[0].latestCopyMs, 116)
  const one = lightOf(built, input, f.universe, 3, f); assert.equal(one.lights.length, 1); assert.match(one.lights[0].pixels!, /^1 to 2 #ff8000, 3 to \d+ #000000$/); assert.equal(one.changed, String(at + 2)); assert.equal(lightOf(built, input, 61, 3).arrives, false)
  const lone = built.fixtures.find(l => l.kind !== 'line' && l.kind !== 'laser' && l.channels === 3)!, its = lightOf(built, { ...input, universes: [{ ...input.universes[0], universe: lone.universe }] }, lone.universe, 3, lone); assert.deepEqual(Object.keys(its.lights[0].channels!), ['red', 'green', 'blue'].map((c, i) => `${lone.address + i} ${c}`))
})

test('a recording says when something went wrong', () => {
  const row = (ms: number, sequence: number, became: string, lost = 0, light = '') => `${ms},3,${sequence},${became},${became === 'new' ? 1 : 0},${became === 'new' ? 0 : 116.2},${lost},512,"sACN from ""MAD"" on this computer",${light}`, { universes: [u], packets } = recordingSays(['ms,universe,sequence,became,shown,ms behind,lost before,channels,sender,light', row(0, 1, 'new', 0, '0000'), row(25, 2, 'new', 0, '00ff'), row(100, 5, 'new', 2, '00fe'), row(141.2, 1, 'twice', 0, '0000'), row(150, 4, 'late', 0, '0000')].join('\n') + '\n')
  assert.equal(packets, 5); assert.deepEqual(u, { universe: 3, sender: 'sACN from "MAD" on this computer', shown: 3, missing: 1, twice: 1, late: 1, latestMs: 116.2, longestGapMs: 75, trouble: ['at 100 ms 2 missing', 'at 141 ms number 1 came twice, 116 ms late', 'at 150 ms number 4 came late, 116 ms late'], changed: '2' })
})

test('sizes say how sure they are, and distances are right', () => {
  const { sizes: found } = sizes(built, 'M2'); assert.ok(found.some(s => s.code === 'M2' && s.metres > 0 && s.how_sure && s.source))
  assert.equal(distance(built, [0, 0, 0], [3, 4, 0]).metres, 5); assert.equal(distance(built, built.fixtures[0].id, built.fixtures[0].id).metres, 0)
})

test('a time is a clock time or a moment', () => {
  assert.deepEqual(timeOf('18:30'), { hour: 18.5 }); assert.deepEqual(timeOf(' Sunset '), { moment: 'Sunset' }); assert.throws(() => timeOf('25:00'), /not a clock time/)
})

test('a log of slow frames is cut down to the slow ones', () => assert.equal(slowFrames('clock,second,kind\n1,1,before\n1,2,DROP\n1,3,after\n'), 'clock,second,kind\n1,2,DROP'))

const compiler = spawnSync('clang++', ['--version']).status === 0 && process.platform !== 'win32'
test('only one agent controls the app at a time', { skip: !compiler && 'needs clang++, not on Windows', timeout: 60_000 }, t => {
  const program = path.join(newFolder(t), 'turn'), { status, stderr } = spawnSync('clang++', ['-std=c++20', '-O2', '-Wall', '-Wextra', '-Wshadow', '-Werror', path.join(APP, 'Tests/turn.cpp'), path.join(APP, 'Source/StageSimulator/ControlTurn.cpp'), '-o', program], { encoding: 'utf8' }); assert.equal(status, 0, stderr)
  const ran = spawnSync(program, { encoding: 'utf8' }); assert.equal(ran.status, 0, ran.stdout)
})

test('the door of the app opens only with the token', { skip: !compiler && 'needs clang++, not on Windows', timeout: 60_000 }, async t => {
  const folder = path.join(newFolder(t), 'new', 'Ünïcode'), program = path.join(newFolder(t), 'control'), source = path.join(APP, 'Source/StageSimulator'), file = path.join(folder, 'control.json')
  const { status, stderr } = spawnSync('clang++', ['-std=c++20', '-O2', '-Wall', '-Wextra', '-Wshadow', '-Werror', path.join(APP, 'Tests/control.cpp'), path.join(source, 'ControlDoor.cpp'), path.join(source, 'LightSockets.cpp'), '-o', program], { encoding: 'utf8' }); assert.equal(status, 0, stderr)
  const app = spawn(program, [folder]), ended = once(app, 'exit'); t.after(() => app.kill()); await once(app.stdout, 'data')
  const { port, token } = JSON.parse(fs.readFileSync(file, 'utf8')); assert.equal(fs.statSync(file).mode & 0o777, 0o600)
  /** Everything that comes back until enough lines are there or the app hangs up. */
  const talk = (words: string, lines = Infinity) => new Promise<string>((done, fail) => { let got = ''; const s = net.connect(port, '127.0.0.1', () => s.write(words)); s.setTimeout(10_000, () => s.destroy(new Error('no answer'))); s.on('data', d => { got += d; if (got.split('\n').length > lines) { s.destroy(); done(got) } }); s.on('error', fail); s.on('close', () => done(got)) })
  assert.equal(await talk(`${token}\none\ntwo ü\n`, 2), 'heard one\nheard two ü\n')
  assert.equal(await talk('wrong\none\n'), ''); assert.equal(await talk(`POST / HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n${token}\none\n`).catch(() => ''), '')
  assert.equal((await talk(`${token}\nlong\n`, 1)).length, (1 << 20) + 1)
  const elsewhere = Object.values(os.networkInterfaces()).flat().find(a => a?.family === 'IPv4' && !a.internal)?.address
  if (elsewhere) await assert.rejects(new Promise((done, fail) => { net.connect(port, elsewhere, () => done(0)).on('error', fail) }), /ECONNREFUSED/)
  await talk(`${token}\nend\n`).catch(() => ''); assert.equal((await ended)[0], 0); assert.ok(!fs.existsSync(file), 'control.json is still there')
})

test('a recording of a whole stage stays short', () => {
  const rows = Array.from({ length: 62 }, (_, i) => i + 1).flatMap(u => [`0,${u},1,new,1,0,0,512,"MAD",`, `25,${u},2,new,1,0,0,512,"MAD",`, ...(u === 40 ? [`30,${u},1,twice,0,30,0,512,"MAD",`] : [])]), all = recordingSays(['head', ...rows].join('\n'))
  const one = recordingInShort(all, [2]); assert.deepEqual(one.universes.map(u => u.universe), [2]); assert.equal(one.others![0].universes, '1 and 3 to 62'); assert.equal(one.others![0].twice, 1); assert.equal(one.others![0].shown, 122); assert.equal(one.packets, 125)
  const none = recordingInShort(all); assert.equal(none.universes.length, 8); assert.ok(none.universes.some(u => u.universe === 40), 'the one with trouble'); assert.equal(recordingInShort(recordingSays(['head', rows[0]].join('\n'))).others, undefined)
})
