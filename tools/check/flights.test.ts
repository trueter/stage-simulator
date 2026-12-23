import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFlight, createSky } from '@stage/core';
import { allStages } from '@tools/events';

for (const { event, placement } of await allStages()) {
  const sky = createSky(event.site, placement.heading), plan = placement.stage.show?.flight?.(sky); if (!plan) continue;
  const name = `${event.id} / ${placement.stage.id}`, flight = createFlight(plan), at = Array.from({ length: 3001 }, (_, i) => flight.at(i / 3000 * flight.long)), first = at[0], last = at.at(-1)!, step = flight.long / 3000;
  test(`the demo of ${name} is one whole day and ends where it began`, () => {
    assert.ok(Math.abs(last.hour - first.hour - 24) < 1e-6); assert.equal(plan.cues.at(-1)![1], plan.cues[0][1]);
    for (const k of [0, 1, 2]) { assert.ok(Math.abs(last.p[k] - first.p[k]) < 1e-6); assert.ok(Math.abs(last.look[k] - first.look[k]) < 1e-6); } assert.equal(last.fov, first.fov);
  });
  test(`the demo of ${name} never jumps`, () => {
    for (let i = 1; i < at.length; i++) { const a = at[i - 1], b = at[i]; assert.ok(b.hour >= a.hour); assert.ok(Math.hypot(...b.p.map((v, k) => v - a.p[k])) / step < 2.5, 'metres a second'); assert.ok(Math.abs(b.a - a.a) / step < Math.PI / 6, 'turns less than 30 degrees a second'); }
  });
  test(`the demo of ${name} spends a little more time at night than by day`, () => {
    const dark = at.filter(({ hour }) => sky.sunAt(hour).alt < -7).length / at.length; assert.ok(dark > .5 && dark < .6, `${(dark * 100).toFixed(0)}% of the time it is dark`);
  });
}
