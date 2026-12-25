import fs from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readPng } from './png.ts';
import { mirrorCode } from './sparkle.ts';
import { clang, compare, numbers, program } from './Tests/processor.ts';
import { HIGH, MIRROR_FILE, MIRROR_FINER, MIRROR_LIGHT, MIRRORS, mirrorShaders, WIDE } from './Tests/sky-pictures.ts';

test('the mirror balls of the app and their spots look like those of the stage page', { skip: !clang && 'needs clang++', timeout: 60_000 }, t => {
  const page = readPng(fs.readFileSync(MIRROR_FILE)); assert.equal(page.note, mirrorShaders(), 'The mirror balls of the stage page have changed. Change Shaders/Mirror.ush too, and then run Tests/sky-pictures.ts');
  const { run } = program(t, 'mirror', { 'mirrors.inc': mirrorCode() }), { spin, zones, sky, ground, under, key, keyWay } = MIRROR_LIGHT;
  const light = numbers(run([spin, ...zones.flat(), ...sky, ...ground, ...under, ...key, ...keyWay, ...MIRRORS.flatMap(p => [...p.at, ...p.look, p.fov, WIDE * MIRROR_FINER, HIGH * MIRROR_FINER, ...p.shows === 'ball' ? [0, ...p.ball, p.radius, p.number] : [1, ...p.ball, p.number, p.shows === 'wall' ? 1 : 0]])]));
  t.diagnostic(compare(MIRRORS, light, MIRROR_FINER, page, .05));
});
