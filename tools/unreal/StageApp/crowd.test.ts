import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BODY_GLSL, bodyShapes, PEOPLE, ROW } from '@stage/renderer/crowd';
import type { BufferGeometry } from 'three';
import { crowdData, thePeople } from './crowd.ts';
import { clang, numbers, program } from './Tests/processor.ts';

const CELLS = 14; // the page has one more, for the light, which Unreal gives

/** For Tests/crowd-plan.h. */
async function writePlan(write: (part: string, data: Uint8Array) => void) {
  const d = await crowdData(), long = (v: number[]) => [v.length, ...v]; write('solid', (await thePeople()).map().solid);
  write('plan', Buffer.from(new Float64Array([...d.focus, d.most, d.seed, ...[d.busy, d.spots, d.skins, d.hairs, d.tops, d.trousers, d.coats, d.leds].flatMap(long)]).buffer));
}

test('the people of the app are those of the stage page, and walk and dance like them', { skip: !clang && 'needs clang++', timeout: 120_000 }, async t => {
  const people = await thePeople(), { write, run } = program(t, 'crowd'); await writePlan(write);
  const steps: [dt: number, beat: number, hour: number, amount: number, eye: [number, number, number], shown: boolean][] = []; let time = 0;
  for (let i = 0; i < 9000; i++) { const dt = i % 700 < 20 ? 0 : 1 / 30 + (i % 7) * .002; time += dt; steps.push([dt, time * 2.03, (22 + time / 40) % 24, i < 6500 ? 1 : .3, [Math.sin(time * .1) * 4, 1.7, 5 + Math.cos(time * .07) * 3], i % 100 === 0 || i < 3]); }
  const out = numbers(run([], steps.map(([dt, beat, hour, amount, eye, shown]) => [dt, beat, hour, amount, ...eye, +shown].join(' ')).join('\n'))), size = 1 + PEOPLE * CELLS * 4;
  const page = people.tex.image.data as Float32Array, spots = { array: new Float32Array(PEOPLE * 4), needsUpdate: false }; let n = 0, most = 0, least = Infinity, off = 0;
  for (const [dt, beat, hour, amount, [x, y, z], shown] of steps) {
    const there = people.update(dt, beat, hour, amount, { x, y, z } as never, [], spots); if (!shown) continue;
    const at = n++ * size; assert.equal(out[at], there, `picture ${n}`); most = Math.max(most, there); least = Math.min(least, there);
    for (let i = 0; i < PEOPLE; i++) if (page[(i * ROW + 13) * 4 + 3]) for (let k = 0; k < CELLS * 4; k++) { if (k >= 27 && k < 48 && [27, 31, 35, 39, 43, 44].includes(k)) continue; const by = Math.abs(out[at + 1 + i * CELLS * 4 + k] - page[i * ROW * 4 + k]); off = Math.max(off, by); assert.ok(by < 1e-3, `picture ${n}, person ${i}, number ${k}: ${out[at + 1 + i * CELLS * 4 + k]} instead of ${page[i * ROW * 4 + k]}`); }
  }
  assert.equal(out.length, n * size); assert.ok(most > 90 && least < 60, `${least} to ${most} people`); t.diagnostic(`${least} to ${most} people over ${Math.round(time)} seconds, at most ${off.toExponential(1)} apart`);
});

test('the shader of the app bends, paints and lights the people like that of the page', { skip: !clang && 'needs clang++', timeout: 60_000 }, async t => {
  const page = BODY_GLSL.slice(BODY_GLSL.indexOf('void rx')).replace(/\b(?:inout|out) vec3 (\w+)/g, 'float3& $1').replace(/\bvec([234]) (?=\w)/g, 'float$1 ').replace(/(?<![\w.])(\d*\.\d+|\d+\.)(?![\w.])/g, '$1f'), { write, run } = program(t, 'people', { 'page.inc': page });
  const people = await thePeople(), spots = { array: new Float32Array(PEOPLE * 4), needsUpdate: false }; for (let i = 0; i < 400; i++) people.update(1 / 20, i / 10, 23, 1, { x: 0, y: 1.7, z: 9 } as never, [], spots);
  write('table', Buffer.from((people.tex.image.data as Float32Array).buffer));
  write('corners', Buffer.from(new Float32Array((bodyShapes() as [number, BufferGeometry][]).flatMap(([, { attributes: { position: p, normal: n, part: q } }]) => Array.from({ length: p.count }, (_, i) => [...p.array.slice(i * 3, i * 3 + 3), ...n.array.slice(i * 3, i * 3 + 3), ...q.array.slice(i * 4, i * 4 + 4)]).flat())).buffer));
  const [place, way, paint, light, corners] = run([]).toString().split(' ').map(Number); assert.ok(corners > 3000); for (const v of [place, way, paint, light]) assert.ok(v < 1e-4, `${place} m, ${way}, ${paint}, ${light}`);
});

test('people with recorded moves keep time, and their feet do not slide', { skip: !clang && 'needs clang++', timeout: 60_000 }, async t => {
  const STAND = 0, TALK = 1, DANCE = 2, WALK = 3, moves = [[WALK, 1.1, 0, 1.4], [WALK, 1.2, 0, 1.1], [STAND, 7, 0, 0], [TALK, 9, 0, 0], [TALK, 5, 0, 0], [DANCE, 8, 16, 0], [DANCE, 4.4, 8, 0], [DANCE, 13, 24, 0], [DANCE, 6, 0, 0]];
  const { write, run } = program(t, 'acting'); await writePlan(write); write('moves', Buffer.from(new Float64Array(moves.flat()).buffer));
  const [wrong, news, offBeat, slides, shortest, leap, stood, talked, danced, walked, used] = run([]).toString().split(' ').map(Number);
  assert.equal(wrong, 0); assert.equal(used, moves.length); assert.ok(offBeat < 1e-9, `${offBeat} beats off`); assert.ok(slides < .02, `feet slide ${slides * 100}% of the way`);
  assert.ok(leap < 2.5, `a move goes on ${leap} times as fast as recorded`); assert.ok(shortest > .34, `somebody changes the move after ${shortest} seconds`); assert.ok(Math.min(stood, talked, danced, walked) > 100, `${stood}, ${talked}, ${danced} and ${walked} seconds`);
  t.diagnostic(`${news} changes, feet slide ${(slides * 100).toFixed(2)}%, the shortest move took ${shortest.toFixed(1)} s, ${[stood, talked, danced, walked].map(Math.round).join(', ')} seconds of standing, talking, dancing and walking`);
});
