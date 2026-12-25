import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGovernor, QUALITIES, qualityFor } from '../src/quality.ts';

const ms = (n: number) => n / 1000, near = (a: number, b: number) => assert.ok(Math.abs(a - b) < .01, `${a} is not ${b}`);
/** Feeds it windows of 50 frames for some seconds. draw: how long a frame takes at a sharpness. */
function run(g: ReturnType<typeof createGovernor>, seconds: number, draw: (sharp: number) => number) { const seen: number[] = []; for (let t = 0; t < seconds;) { const frame = draw(g.sharp); g.step(frame, frame * 50); t += frame * 50; seen.push(g.sharp); } return seen; }
const changes = (seen: number[]) => seen.filter((v, i) => i && v !== seen[i - 1]).length;

test('the case from the audit: slow frames lower the sharpness, and lasting fast ones bring it back', () => {
  const g = createGovernor(2); g.step(ms(40)); near(g.sharp, 1.64); g.step(ms(30)); near(g.sharp, 1.64); for (let i = 0; i < 40; i++) g.step(ms(16)); near(g.sharp, 2);
});
test('a short good moment is not enough', () => { const g = createGovernor(2); g.step(ms(40)); g.step(ms(30)); for (let i = 0; i < 5; i++) g.step(ms(16)); near(g.sharp, 1.64); });
test('a phone that is held at 30 frames a second keeps its sharpness', () => { const g = createGovernor(2), seen = run(g, 120, () => ms(33.3)); near(g.sharp, 2); assert.ok(changes(seen) <= 1, `${changes(seen)} changes`); });
test('a device at its limit does not swing to and fro', () => {
  const g = createGovernor(2), draw = (s: number) => ms(s > 1.7 ? 31 : 18), seen = run(g, 600, draw), late = seen.slice(Math.floor(seen.length / 2)); assert.ok(changes(seen) < 14, `${changes(seen)} changes in ten minutes`); assert.ok(changes(late) <= 5, `${changes(late)} in the last five`); assert.ok(late.filter(s => s < 1.7).length > late.length * .95);
});
test('a slow device goes down step by step, and never below one', () => { const g = createGovernor(2), seen = run(g, 60, s => ms(20 + 14 * s * s)); near(g.sharp, 1); assert.ok(seen.every((v, i) => !i || v <= seen[i - 1])); });
test('after a hot spell it climbs all the way back', () => { const g = createGovernor(3); run(g, 30, s => ms(18 * s)); assert.ok(g.sharp < 2); run(g, 90, () => ms(12)); near(g.sharp, 3); });
test('frames that are neither slow nor fast change nothing', () => { const g = createGovernor(2); g.step(ms(40)); g.step(ms(30)); const seen = run(g, 100, () => ms(23)); assert.equal(changes(seen), 0); });
test('a reset starts from the top of the new screen', () => { const g = createGovernor(2); g.step(ms(40)); g.reset(1); assert.equal(g.sharp, 1); run(g, 20, () => ms(50)); assert.equal(g.sharp, 1); });

test('settings respect what a device can do', () => {
  const small = { ratio: 1, samples: 4, texture: 2048 }, big = { ratio: 3, samples: 16, texture: 16384 };
  for (const name of QUALITIES) { const q = qualityFor(name, small); assert.ok(q.sharp <= 1 && q.samples <= 4 && q.shadow <= 2048, name); }
  assert.equal(qualityFor('Ultra', big).sharp, 3); assert.equal(qualityFor('Auto', big).sharp, 2); assert.equal(qualityFor('Balanced', { ...big, ratio: 1.25 }).sharp, 1.25); assert.equal(qualityFor('Battery saver', { ...big, samples: 0 }).samples, 0);
});
test('every setting asks for at least as much as the one before', () => { const [, ...rest] = QUALITIES, device = { ratio: 3, samples: 16, texture: 16384 }; const q = rest.map(n => qualityFor(n, device)); for (const k of ['sharp', 'samples', 'glow', 'shadow', 'crowd', 'scenery'] as const) for (let i = 1; i < q.length; i++) assert.ok(q[i][k] >= q[i - 1][k], k); });
