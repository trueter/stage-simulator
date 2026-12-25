import fs from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { channelMap, lightPoints, pixelMap, receive } from '@stage/lights';
import { lightList } from '../../bridge/light-list.ts';
import { readPng } from './png.ts';
import { mirrorCode, sparkleData, ZONES, zoneRuns } from './sparkle.ts';
import { clang, compare, numbers, program } from './Tests/processor.ts';
import { HIGH, MIRROR_FILE, MIRROR_FINER, MIRROR_LIGHT, MIRRORS, mirrorShaders, WIDE } from './Tests/sky-pictures.ts';

test('the mirror balls of the app and their spots look like those of the stage page', { skip: !clang && 'needs clang++', timeout: 60_000 }, t => {
  const page = readPng(fs.readFileSync(MIRROR_FILE)); assert.equal(page.note, mirrorShaders(), 'The mirror balls of the stage page have changed. Change Shaders/Mirror.ush too, and then run Tests/sky-pictures.ts');
  const { run } = program(t, 'mirror', { 'mirrors.inc': mirrorCode() }), { spin, zones, sky, ground, under, key, keyWay } = MIRROR_LIGHT;
  const light = numbers(run([spin, ...zones.flat(), ...sky, ...ground, ...under, ...key, ...keyWay, ...MIRRORS.flatMap(p => [...p.at, ...p.look, p.fov, WIDE * MIRROR_FINER, HIGH * MIRROR_FINER, ...p.shows === 'ball' ? [0, ...p.ball, p.radius, p.number] : [1, ...p.ball, p.number, p.shows === 'wall' ? 1 : 0]])]));
  t.diagnostic(compare(MIRRORS, light, MIRROR_FINER, page, .05));
});

test('every zone gives as much light as on the stage page', { skip: !clang && 'needs clang++', timeout: 60_000 }, async t => {
  const { built } = await lightList('afrikaburn-2027', 'why-not'), { runs, size } = zoneRuns(built), px = pixelMap(built), map = channelMap(built, px), want = new Float32Array(ZONES * 3); lightPoints(px, built);
  const frame = Uint8Array.from({ length: size }, (_, i) => (i * 7919 + (i >> 5) * 31) % 256), { write, run } = program(t, 'zones'); receive(px, map, frame, new Uint8Array(px.length * 4), want);
  write('runs', Buffer.from(new Float32Array(runs.flat()).buffer)); write('frame', frame);
  const got = run([]).toString().trim().split(/\s+/).map(Number); assert.equal(got.length, want.length); assert.ok(want.every(v => v > .01), 'a zone is dark'); got.forEach((v, i) => assert.ok(Math.abs(v - want[i]) < 1e-3 * want[i], `zone ${i / 3 | 0}: ${v} instead of ${want[i]}`));
  const { zones, throws, balls, spotsFrom } = await sparkleData(); assert.equal(zones.length, runs.length * 4); assert.ok(throws.some(v => v > 0)); assert.equal(spotsFrom.length, 2); assert.ok(spotsFrom.every(i => balls[i]));
});
