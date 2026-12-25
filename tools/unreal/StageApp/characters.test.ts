import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PEOPLE } from '@stage/renderer/crowd';
import { charactersData } from './characters.ts';
import { crowdData, thePeople } from './crowd.ts';
import { clang, numbers, program } from './Tests/processor.ts';

const CELLS = 14, SIZE = CELLS * 4, characters = charactersData(), long = (v: number[]) => [v.length, ...v];
const minus = (a: number[], b: number[]) => a.map((v, i) => v - b[i]), dot = (a: number[], b: number[]) => a.reduce((sum, v, i) => sum + v * b[i], 0), cross = ([a, b, c]: number[], [x, y, z]: number[]) => [b * z - c * y, c * x - a * z, a * y - b * x];
const three = (v: ArrayLike<number>, i: number) => [v[i * 3], v[i * 3 + 1], v[i * 3 + 2]];

test('characters are well made', () => {
  assert.deepEqual(characters.map(c => c.name), ['cat', 'bunny']);
  for (const { name, shape: { at, facing, part, corners }, coats, share } of characters) {
    const n = at.length / 3; assert.ok(at.every(Number.isFinite) && facing.every(Number.isFinite), name); assert.equal(facing.length, n * 3); assert.equal(part.length, n * 4); assert.ok(Math.max(...corners) < n && n < 10_000, `${name} has ${n} corners`);
    for (let i = 0; i < n; i++) { const [bone, stuff] = part.slice(i * 4); assert.ok(Number.isInteger(bone) && bone >= 0 && bone <= 13, `${name}: bone ${bone}`); assert.ok([0, 1, 2, 3, 5, 6, 7, 10].includes(stuff), `${name}: stuff ${stuff}`); }
    let wrong = 0; for (let i = 0; i < corners.length; i += 3) { const [a, b, c] = corners.slice(i, i + 3).map(k => three(at, k)), sum = [0, 1, 2].map(k => facing[corners[i] * 3 + k] + facing[corners[i + 1] * 3 + k] + facing[corners[i + 2] * 3 + k]); if (dot(cross(minus(b, a), minus(c, a)), sum) < -1e-9) wrong++; }
    assert.equal(wrong, 0, `${name}: ${wrong} triangles show their back`); // Unreal would light them from the wrong side
    assert.ok(coats.length > 2 && coats.every(c => c.length === 15 && c.every(v => v >= 0 && v <= 1)), name); assert.ok(share > 0 && share < .2);
  }
});

test('characters mix with the people, who stay as they are, and dance on the ground', { skip: !clang && 'needs clang++', timeout: 120_000 }, async t => {
  const d = await crowdData(), solid = (await thePeople()).map().solid, crowd = program(t, 'crowd'), shader = program(t, 'characters'); crowd.write('solid', solid);
  const steps: string[] = []; let time = 0; for (let i = 0; i < 6000; i++) { time += 1 / 30; steps.push([1 / 30, time * 2.03, 23, 1, 0, 60, 0, +(i % 97 === 0)].join(' ')); }
  const [plain, mixed] = [[], characters].map(all => { crowd.write('plan', Buffer.from(new Float64Array([...d.focus, d.most, d.seed, ...[d.busy, d.spots, d.skins, d.hairs, d.tops, d.trousers, d.coats, d.leds].flatMap(long), all.length, ...all.flatMap(c => [c.share, c.size, c.dance, c.arms, c.lit, ...long(c.coats.flat())])]).buffer)); return numbers(crowd.run([], steps.join('\n'))); });
  assert.equal(plain.length, mixed.length); const pictures = mixed.length / (1 + PEOPLE * SIZE), seen = characters.map(() => 0); let there = 0, highest = 0, ears = [9, -9];
  for (let f = 0; f < pictures; f++) {
    const from = f * (1 + PEOPLE * SIZE) + 1, table = mixed.slice(from, from + PEOPLE * SIZE); if (f % 6 === 0) shader.write('table', Buffer.from(table.buffer));
    for (let i = 0; i < PEOPLE; i++) {
      const at = i * SIZE, mine = table.subarray(at, at + SIZE), theirs = plain.subarray(from + at, from + at + SIZE); if (!mine[55]) continue; there++;
      assert.deepEqual(mine.slice(52, 55), theirs.slice(52, 55), 'everybody is where they would be'); const kind = characters.findIndex(c => c.lit === mine[44]);
      if (kind < 0) { assert.deepEqual(mine, theirs, 'people stay as they are'); continue; }
      seen[kind]++; ears = [Math.min(ears[0], mine[27]), Math.max(ears[1], mine[27])]; if (f % 6) continue;
      const { shape: { at: made, facing, part }, name } = characters[kind], n = made.length / 3;
      shader.write('corners', Buffer.from(new Float32Array(Array.from({ length: n }, (_, k) => [...three(made, k), ...three(facing, k), ...part.slice(k * 4, k * 4 + 4)]).flat()).buffer));
      const out = numbers(shader.run([i])); assert.equal(out.length, n * 12); let low = 9, high = 0; for (let k = 0; k < n; k++) { const y = out[k * 12 + 1], away = Math.hypot(out[k * 12] - mine[52], out[k * 12 + 2] - mine[53]); low = Math.min(low, y); high = Math.max(high, y); assert.ok(away < 1.7, `${name}: something is ${away} m away`); for (let c = 6; c < 12; c++) assert.ok(out[k * 12 + c] >= 0 && out[k * 12 + c] <= 1.05, `${name}: light or paint ${out[k * 12 + c]}`); }
      const grown = mine[55] > .6; if (grown) { assert.ok(low > -.03 && low < .2, `${name}: its feet are at ${low} m`); assert.ok(high > 1.3 && high < 2.5, `${name}: ${high} m high`); } highest = Math.max(highest, high);
    }
  }
  for (const [i, n] of seen.entries()) { const share = n / there; assert.ok(share > characters[i].share * .5 && share < characters[i].share * 1.6, `${characters[i].name}: ${share}`); } assert.ok(ears[0] < .1 && ears[1] > 1.8, `ears from ${ears}`);
  t.diagnostic(`${characters.map((c, i) => `${c.name} ${(seen[i] / there * 100).toFixed(1)}%`).join(', ')} of all guests, at most ${highest.toFixed(2)} m high`);
});
