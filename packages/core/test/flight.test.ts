import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFlight } from '@stage/core';

const flight = createFlight({ pace: 1.12, way: [[0, 18, [0, 1, 9], [0, 2, 0], 50], [11, 20, [1, 1, 5], [0, 2, 0], 60], [40, 30, [0, 1, 7], [0, 2, 0], 50], [71, 42, [0, 1, 9], [0, 2, 0], 50]], cues: [[0, 'A'], [11, 'B', { laser: { pattern: 'Fan' } }], [34, 'C'], [57, 'A']] });

test('the parts of a demo follow its pace and fill it without a gap', () => {
  assert.equal(flight.parts[0].from, 0); assert.equal(flight.parts.at(-1)!.to, flight.long); assert.ok(Math.abs(flight.long - 71 / 1.12) < 1e-9);
  flight.parts.slice(1).forEach((p, i) => assert.equal(p.from, flight.parts[i].to)); assert.ok(Math.abs(flight.parts[1].from - 11 / 1.12) < 1e-9);
});
test('the first moment of a part already belongs to it, and the last one before does not', () => {
  flight.parts.forEach((p, i) => { assert.equal(flight.at(p.from).part, i); assert.equal(flight.at(p.from).program, p.program); if (i) assert.equal(flight.at(p.from - .001).part, i - 1); });
  assert.equal(flight.at(flight.long).part, 3); assert.equal(flight.at(flight.long + 5).part, 3); assert.equal(flight.at(-1).part, 0); assert.equal(flight.at(flight.parts[1].from).laserLevel, 0);
});
