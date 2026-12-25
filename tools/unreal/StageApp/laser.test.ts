import fs from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { LASER_PATTERNS, LASER_RANGES } from '@stage/lights';
import type { Stage } from '@stage/core';
import { beamsNow, laserDefaults, laserLight, laserRoom } from '@stage/renderer/laser-beams';
import type { LaserSettings } from '@stage/renderer/laser-beams';
import { lightList } from '../../bridge/light-list.ts';
import { laserData, roomData } from './laser.ts';
import { readPng } from './png.ts';
import { clang, compare, numbers, program } from './Tests/processor.ts';
import { HIGH, LASER_BOX, LASER_FILE, LASER_FINER, LASER_FROM, LASERS, laserShaders, WIDE } from './Tests/sky-pictures.ts';

/** For room.h. */
function room(write: (part: string, data: Uint8Array) => void, built: Stage) {
  const { from, grid, roof, blocks, heights } = roomData(built); write('room', Buffer.from(new Float64Array([...from, grid, ...roof, blocks.length, ...blocks.flat()]).buffer)); write('heights', Buffer.from(heights, 'base64'));
}
const words = (time: number, L: LaserSettings) => [time, LASER_PATTERNS.indexOf(L.pattern), L.beams, L.spread, L.tilt, L.speed, L.color === 'rainbow' ? 1 : 0, ...(L.color === 'rainbow' ? [0, 0, 0] : new T.Color(L.color).toArray())];

test('the beams of the laser end where those of the stage page do', { skip: !clang && 'needs clang++', timeout: 60_000 }, async t => {
  const { built } = await lightList('afrikaburn-2027', 'why-not'), its = laserRoom(built)!, { write, run } = program(t, 'beams'); room(write, built); let landed = 0, free = 0;
  for (const pattern of LASER_PATTERNS) for (const [time, more] of [[0, {}], [12.34, { color: 'rainbow', beams: 23, spread: 140, tilt: -20, speed: 1.7 }], [987.6, { beams: 1 }], [55.5, { beams: 40, spread: 95, tilt: 30, speed: 3 }]] as [number, Partial<LaserSettings>][]) {
    const L = { ...laserDefaults(), pattern, ...more }, want = beamsNow(L, time, its), out = run(words(time, L)), got = new Float64Array(out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer); assert.equal(got.length, want.length * 7);
    want.forEach((b, i) => { [...b.end.toArray(), b.stops ? 1 : 0, b.color.r, b.color.g, b.color.b].forEach((v, k) => assert.ok(Math.abs(got[i * 7 + k] - v) < 1e-4, `${pattern} at ${time} s, beam ${i}, number ${k}: ${got[i * 7 + k]} instead of ${v}`)); if (b.stops) landed++; else free++; });
  }
  assert.ok(landed > 100 && free > 10, `${landed} beams land on something, ${free} do not`);
});

test('the laser of the app looks like the one of the stage page', { skip: !clang && 'needs clang++', timeout: 60_000 }, t => {
  const page = readPng(fs.readFileSync(LASER_FILE)); assert.equal(page.note, laserShaders(), 'The laser of the stage page has changed. Change Shaders/Laser.ush too, and then run Tests/sky-pictures.ts');
  const { m, x, y, z } = LASER_BOX, { write, run } = program(t, 'laser'); room(write, { laser: new T.Vector3(...LASER_FROM), meshes: [], blocks: [{ m: new T.Matrix4().makeTranslation(m[0], m[1], m[2]), x0: x[0], x1: x[1], y0: y[0], y1: y[1], z0: z[0], z1: z[1] }] } as unknown as Stage);
  t.diagnostic(compare(LASERS, numbers(run(LASERS.flatMap(p => [...p.at, ...p.look, p.fov, WIDE * LASER_FINER, HIGH * LASER_FINER, ...words(p.time, p.laser), 1]))), LASER_FINER, page, .06));
});

test('the app knows the patterns, colours and limits of the laser', async () => {
  const { patterns, colors, ranges, opens, heights, grid, blocks } = await laserData(), code = fs.readFileSync(new URL('Source/StageLight/LaserBeams.h', import.meta.url), 'utf8');
  assert.deepEqual(code.match(/enum class LaserPattern \{ (.*) \}/)![1].split(', '), patterns.map(p => p.name.replace(/ (.)/g, (_, c: string) => c.toUpperCase()))); assert.ok(blocks.length); assert.equal(Buffer.from(heights, 'base64').length, grid * grid * 4);
  assert.ok(colors[opens.color]); assert.equal(colors.filter(c => !c.light.length).length, 1); for (const k of ['beams', 'spread', 'tilt', 'speed', 'bright'] as const) assert.ok(opens[k] >= ranges[k].min && opens[k] <= LASER_RANGES[k].max);
  const dust = /DustLight.*?\((\S+)f \+ (\S+)f \* Night \* Night\)/.exec(code)!.slice(1).map(Number), L = laserDefaults(); assert.ok(Math.abs(laserLight(L, .5).dust - L.bright * (dust[0] + dust[1] * .25)) < 1e-9);
});
