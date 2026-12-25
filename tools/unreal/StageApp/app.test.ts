import { spawn, spawnSync } from 'node:child_process';
import dgram from 'node:dgram';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lightList } from '../../bridge/light-list.ts';
import { artnet, sacn } from '../../bridge/packets.ts';
import { startBridge } from '../../bridge/server.ts';
import { appData, runsOf } from './app.ts';

const python = spawnSync('python3', ['--version']).status === 0, anyClang = spawnSync('clang++', ['--version']).status === 0;
/** The receiver has a Windows side of its own. Wine runs that on Linux, where the packages g++-mingw-w64-x86-64-posix and wine64 bring all it needs. */
const mingw = 'x86_64-w64-mingw32-g++-posix', wine = process.platform === 'linux' && spawnSync(mingw, ['--version']).status === 0 && spawnSync('which', ['wine']).status === 0;
const RECEIVERS = [
  { on: 'this computer', skip: (process.platform === 'win32' || !anyClang) && 'needs clang++, not on Windows', compiler: 'clang++', more: [] as string[], start: [] as string[] },
  { on: 'Windows', skip: !wine && 'needs mingw and Wine on Linux', compiler: mingw, more: ['-static', '-lws2_32', '-liphlpapi'], start: ['wine'] },
];
const HERE = '127.0.0.1';

test('the app knows every channel, light and view', { skip: !python && 'python3 is not installed' }, async () => {
  const { size, runs, picture: [wide, tall], dots, lights, views } = await appData('');
  assert.equal(runs.reduce((n, r) => n + r[2], 0), size);
  for (const [, at, long] of runs) assert.ok(at >= 0 && at + long <= 512);
  for (const [from, column, row, count] of dots) assert.ok(from + count * 3 <= size && column + count <= wide && row < tall);
  for (const l of lights) { assert.ok(l.reach > 0 && l.candela > 0, l.name); for (const [a, b] of l.parts) assert.ok(a >= 0 && b <= size && (b - a) % 3 === 0 && b > a, l.name); }
  assert.equal(views.length, 9);
});

test('the shader for all LEDs gives the light of the stage', { skip: (!python || !anyClang) && 'needs python3 and clang++', timeout: 60_000 }, async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'stage-light-')), program = path.join(folder, 'light'), source = import.meta.dirname;
  t.after(() => fs.rmSync(folder, { recursive: true }));
  const built = spawnSync('clang++', ['-std=c++20', '-O2', '-Wall', '-Wextra', '-Werror', path.join(source, 'Tests/light.cpp'), path.join(source, 'Source/StageLight/LedGrid.cpp'), '-o', program], { encoding: 'utf8' });
  assert.equal(built.status, 0, built.stderr);
  const { lights } = await appData('');
  // As in StageData.cpp: metres with y up to centimetres with z up. White, because the colours do not matter here
  const list = lights.filter((l: { shadow: boolean }) => !l.shadow).map((l: { at: number[]; reach: number; size: number; candela: number }) => [l.at[0] * 100, l.at[2] * 100, l.at[1] * 100, l.reach, l.size * 100, l.candela, l.candela, l.candela].join(' ')).join('\n');
  const { status, stdout } = spawnSync(program, { input: list, encoding: 'utf8' });
  assert.equal(status, 0, stdout); t.diagnostic(stdout.trim());
});

/** Sends a pattern to the light receiver of the app and to the bridge, and wants the same frame from both. */
for (const { on, skip, compiler, more, start } of RECEIVERS) test(`the app receives the same light as the bridge, on ${on}`, { skip, timeout: 120_000 }, async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'stage-app-')), program = path.join(folder, 'receiver.exe'), source = import.meta.dirname;
  t.after(() => fs.rmSync(folder, { recursive: true }));
  const code = ['LightReceiver', 'LightSockets', 'ProcessorTime'].map(name => path.join(source, `Source/StageApp/${name}.cpp`));
  const built = spawnSync(compiler, ['-std=c++20', '-Wall', '-Wextra', '-Wshadow', '-Werror', path.join(source, 'Tests/receiver.cpp'), ...code, '-o', program, ...more], { encoding: 'utf8' });
  assert.equal(built.status, 0, built.stderr);
  // Wine makes a Windows of its own in the folder. Some of what is in our environment makes it crash
  const env = start.length ? { PATH: process.env.PATH, HOME: folder, WINEPREFIX: path.join(folder, 'wine'), WINEDEBUG: '-all' } : process.env, [first, ...rest] = [...start, program];
  if (start.length) t.after(() => { spawnSync('wineserver', ['-k'], { env }); });
  const about = spawnSync(first, rest, { encoding: 'utf8', env }).stdout.trim().split(' ');
  assert.ok(Number(about[1]) - Number(about[0]) > .1, `processor time: ${about}`); assert.ok(about.includes(HERE), `addresses: ${about}`);
  const list = await lightList('afrikaburn-2027', 'why-not'), { runs, size } = runsOf(list.patch.fixtures), universes = [...new Set(runs.map(r => r[0]))];
  const bridge = await startBridge({ list, http: 0, artnet: 0, sacn: 0, interface: HERE }); t.after(() => bridge.close());
  const free = async () => { const s = dgram.createSocket('udp4'); await new Promise<void>(done => s.bind(0, HERE, done)); const { port } = s.address(); await new Promise<void>(done => s.close(done)); return port; };
  const ports = { artnet: await free(), sacn: await free() };
  const app = spawn(first, [...rest, ...[ports.artnet, ports.sacn, HERE, size, ...runs.flat()].map(String)], { env }); t.after(() => app.kill());
  let newest = ''; createInterface(app.stdout).on('line', line => { newest = line; });
  const out = dgram.createSocket('udp4'); t.after(() => out.close());
  await new Promise<void>(done => out.bind(0, () => { out.setMulticastInterface(HERE); done(); }));

  const web = new WebSocket(`ws://localhost:${bridge.http}/`); web.binaryType = 'arraybuffer'; t.after(() => web.close());
  let theirs = ''; web.onmessage = e => { theirs = Buffer.from(e.data).toString('hex'); };
  let sequence = 0;
  for (const protocol of ['artnet', 'sacn'] as const) {
    const data = (u: number) => Buffer.from(Array.from({ length: 512 }, (_, i) => (u * 31 + i * 7 + (protocol === 'sacn' ? 90 : 0)) & 255));
    let same = false;
    for (let tries = 0; tries < 100 && !same; tries++) { // packets can get lost, and the programs need a moment to start
      sequence = sequence % 255 + 1;
      for (const u of universes) for (const port of [ports[protocol], bridge[protocol]]) {
        if (protocol === 'artnet') out.send(artnet(u, sequence, data(u)), port, HERE); else out.send(sacn(u, sequence, data(u)), port, `239.255.${u >> 8}.${u & 255}`);
      }
      await new Promise(r => setTimeout(r, 60));
      same = theirs !== '' && !/^0*$/.test(theirs) && newest.split(' ')[0] === theirs && Buffer.from(theirs, 'hex').subarray(0, 3).equals(data(runs[0][0]).subarray(runs[0][1], runs[0][1] + 3));
    }
    assert.ok(same, `${protocol}: the app shows another frame than the bridge`);
    assert.match(newest, new RegExp(` ${universes.length}/${universes.length} $`));
  }
});
