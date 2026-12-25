import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readPng } from './png.ts';
import { CELLS, HOUR, skyData, skyPictures, starCells } from './sky.ts';
import { ACROSS, FILE, FINER, HIGH, PICTURES, shaders, smaller, toByte, WIDE } from './Tests/sky-pictures.ts';

const clang = spawnSync('clang++', ['--version']).status === 0, here = import.meta.dirname;

test('the app reads the minutes of the day in the order in which sky.ts writes them', () => {
  const source = fs.readFileSync(path.join(here, 'Source/StageLight/SkyHours.h'), 'utf8').replaceAll('\r', ''), [, body] = source.match(/struct Hour\n\{([\s\S]*?)\n\};/)!;
  const fields = [...body.matchAll(/^\t(Three|float) ([^;]+);/gm)].flatMap(([, kind, names]) => names.split(', ').map(n => [n, kind === 'Three' ? 3 : 1]));
  assert.deepEqual(fields, Object.entries(HOUR));
});

test('every star is listed wherever it can be seen', () => {
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, unit = (v: number[]) => { const l = Math.hypot(...v); return v.map(x => x / l); };
  const stars = Array.from({ length: 3000 }, () => unit([r() - .5, r() - .5, r() - .5])), list = starCells(stars), cell = (d: number[]) => { // as SkyFold in Shaders/Sky.ush
    const l = Math.abs(d[0]) + Math.abs(d[1]) + Math.abs(d[2]), [x, y] = [d[0] / l, d[1] / l], up = d[2] >= 0, sign = (v: number) => v < 0 ? -1 : 1, at = (v: number) => Math.min(CELLS - 1, Math.floor((v * .5 + .5) * CELLS));
    return at(up ? y : (1 - Math.abs(x)) * sign(y)) * CELLS + at(up ? x : (1 - Math.abs(y)) * sign(x));
  };
  for (let i = 0; i < 100_000; i++) { const n = Math.floor(r() * stars.length), near = unit(stars[n].map(v => v + (r() - .5) * .009)), c = cell(near); if (Math.hypot(...near.map((v, k) => v - stars[n][k])) < .0079) assert.ok(list.slice(list[c], list[c + 1]).includes(n), `star ${n} is missing in cell ${c}`); }
});

test('the sky of the app looks like the one of the stage page', { skip: !clang && 'needs clang++', timeout: 60_000 }, async t => {
  const page = readPng(fs.readFileSync(FILE)); assert.equal(page.note, shaders(), 'The sky of the stage page has changed. Change Shaders/Sky.ush too, and then run Tests/sky-pictures.ts');
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'stage-sky-')), program = path.join(folder, 'sky'); t.after(() => fs.rmSync(folder, { recursive: true }));
  const built = spawnSync('clang++', ['-std=c++20', '-O2', '-Wall', '-Wextra', '-Werror', path.join(here, 'Tests/sky.cpp'), '-o', program], { encoding: 'utf8' }); assert.equal(built.status, 0, built.stderr);
  const sky = await skyData(), { Noise, Galaxy } = skyPictures(), write = (name: string, data: Uint8Array) => fs.writeFileSync(path.join(folder, name), data);
  for (const k of ['hours', 'stars', 'starCells', 'ranges', 'outline'] as const) write(k, Buffer.from(sky[k], 'base64')); write('noise', Noise.pixels); write('galaxy', Galaxy.pixels); write('more', Buffer.from(new Float32Array([...sky.galaxy, ...sky.compass, sky.highest, sky.cells]).buffer));
  const { status, stdout, stderr } = spawnSync(program, [folder, ...PICTURES.flatMap(p => [p.hour, p.clouds, p.eye, ...p.ahead, p.fov, WIDE * FINER, HIGH * FINER])].map(String), { maxBuffer: 1 << 28 }); assert.equal(status, 0, stderr.toString());
  const light = new Float32Array(stdout.buffer.slice(stdout.byteOffset, stdout.byteOffset + stdout.byteLength)); assert.equal(light.length, PICTURES.length * WIDE * HIGH * FINER ** 2 * 3);
  const said = PICTURES.map((p, n) => {
    const size = light.length / PICTURES.length, ours = smaller(light.subarray(n * size, (n + 1) * size)); let off = 0, sum = 0; for (let y = 0; y < HIGH; y++) for (let x = 0; x < WIDE; x++) for (let c = 0; c < 3; c++) { const theirs = page.pixels[(((n / ACROSS | 0) * HIGH + y) * page.wide + n % ACROSS * WIDE + x) * 3 + c]; off += Math.abs(toByte(ours[(y * WIDE + x) * 3 + c], p.white) - theirs); sum += theirs; }
    assert.ok(sum > WIDE * HIGH * 3 * 10, `${p.name}: the page's picture is black`); assert.ok(off / sum < .05, `${p.name}: ${(off / sum * 100).toFixed(1)}% off`); return `${p.name} ${(off / sum * 100).toFixed(1)}%`;
  });
  t.diagnostic(said.join(', '));
});
