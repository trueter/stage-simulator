import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildStage, defineStage, madmapperSvg, stretch, universeParts, V } from '../src/index.ts';

test('a strip is cut where a universe is full', () => {
  assert.deepEqual(universeParts({ px: 39, universe: 17, address: 508 }), [{ from: 0, pixels: 1, universe: 17, address: 508 }, { from: 1, pixels: 38, universe: 18, address: 1 }]);
  assert.deepEqual(universeParts({ px: 170, universe: 1, address: 1 }).length, 1);
});
test('a stretch of a line keeps the corners in between', () => {
  const line: [number, number][] = [[0, 0], [10, 0], [10, 10]];
  assert.deepEqual(stretch(line, 0, .75), [[0, 0], [10, 0], [10, 5]]);
  assert.deepEqual(stretch(line, .75, 1), [[10, 5], [10, 10]]);
  assert.deepEqual(stretch(line, .5, 1), [[10, 0], [10, 10]]);
});
test('MadMapper gets every light but the laser, in the universes of the light list', () => {
  const file = madmapperSvg(buildStage(defineStage({ id: 'test', title: 'Test', sizes: [], zones: [{ id: 'a' }], build: kit => {
    const o = { group: 'My lights', role: 'edge', zone: 'a' } as const;
    kit.line('long', { ...o, path: [V(0, 0, 0), V(1, 0, 0)], pixels: 200 }); kit.line('bent', { ...o, path: [V(0, 0, 0), V(1, 0, 0), V(1, 1, 0)], pixels: 20, closed: true });
    kit.light('lamp', { ...o, at: V(0, 1, 0) }); kit.laser('laser', { ...o, at: V(0, 2, 0) });
  } })));
  const all = [...file.matchAll(/<(line|polyline) id="(\w+)".* universe="(\d+)" channel="(\d+)" .* strip_length="(\d+)"/g)].map(m => m.slice(1).join(' ')).sort();
  assert.deepEqual(all, ['line lamp 1 1 1', 'line long_part_1 2 1 170', 'line long_part_2 3 1 30', 'polyline bent 3 91 20']);
  assert.match(file, /<g id="My_lights"/);
});
