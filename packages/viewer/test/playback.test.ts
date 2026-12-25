import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGrip } from '../src/grip.ts';
import { createPlayback } from '../src/playback.ts';

const part = (from: number, to: number, program: string) => ({ from, to, program, cue: {} }), demo = () => createPlayback({ long: 30, parts: [part(0, 10, 'A'), part(10, 22.4, 'B'), part(22.4, 30, 'C')] });

test('a paused demo stands still, and goes on from there', () => {
  const d = demo(); d.start(true); d.step(4); d.pause(); d.step(5); assert.equal(d.t, 4); assert.ok(d.following); d.pause(); d.step(1); assert.equal(d.t, 5);
  d.stop(); d.pause(true); assert.equal(d.paused, false); // there is nothing to pause
});
test('next and previous go to the start of a part', () => {
  const d = demo(); d.start(true); d.next(); assert.equal(d.t, 10); assert.equal(d.part, 1); d.next(); assert.equal(d.t, 22.4); assert.equal(d.part, 2); assert.ok(d.last); d.next(); assert.equal(d.t, 22.4);
  d.previous(); assert.equal(d.t, 10); d.seek(15); d.previous(); assert.equal(d.t, 10, 'in the middle of a part it starts again'); d.previous(); d.previous(); assert.equal(d.t, 0);
});
test('a part ends where the next one begins', () => { const d = demo(); d.seek(9.999); assert.equal(d.part, 0); d.seek(10); assert.equal(d.part, 1); d.seek(99); assert.equal(d.t, 30); assert.equal(d.part, 2); d.seek(-1); assert.equal(d.t, 0); });
test('the end is told once, and the demo starts again from the beginning', () => {
  const d = demo(); d.start(true); d.seek(29); assert.equal(d.step(.5), false); assert.equal(d.step(2), true); assert.equal(d.t, 30); d.stop(); assert.equal(d.step(1), false); d.start(false); assert.equal(d.t, 0);
  d.seek(12); d.stop(); d.start(true); assert.equal(d.t, 12, 'after a stop it goes on');
});
test('a free camera stays free when someone jumps in the demo', () => {
  const d = demo(); d.start(true); d.follow(false); d.seek(12); d.next(); d.previous(); d.pause(); d.pause(); d.step(3); assert.equal(d.following, false); d.follow(); assert.ok(d.following); d.stop(); d.follow(true); assert.equal(d.following, false);
});

const hand = () => { let n = 0; const g = createGrip(() => { n++; }); return { g, taken: () => n }; };
test('a tap does not take the camera, not even a shaky one', () => { const { g, taken } = hand(); g.down(1, 100, 100); g.move(1, 104, 103); g.up(1); g.move(1, 300, 300); assert.equal(taken(), 0); });
test('a drag takes the camera once', () => { const { g, taken } = hand(); g.down(1, 100, 100); g.move(1, 108, 100); g.move(1, 150, 100); assert.equal(taken(), 1); g.up(1); g.down(1, 0, 0); g.move(1, 0, 20); assert.equal(taken(), 2); });
test('two fingers that rest do not take the camera, a pinch does', () => { const { g, taken } = hand(); g.down(1, 100, 100); g.down(2, 200, 100); g.move(1, 98, 100); g.move(2, 203, 100); assert.equal(taken(), 0); g.move(2, 230, 100); assert.equal(taken(), 1); });
test('a touch of the wheel does not take the camera, a turn does', () => {
  const { g, taken } = hand(); g.wheel(3, 0); g.wheel(-4, 100); g.wheel(4, 900); g.wheel(4, 1800); assert.equal(taken(), 0); g.wheel(120, 3000); assert.equal(taken(), 1); g.wheel(3, 4000, { lines: true }); assert.equal(taken(), 2); for (let i = 0; i < 4; i++) g.wheel(1.2, 6000 + i * 16, { pinch: true }); assert.equal(taken(), 3);
});
