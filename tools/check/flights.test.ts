import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildStage, createFlight, createSky } from '@stage/core';
import { LASER_PATTERNS, POLE_FX, SIGN_FX, SPIRAL_FX } from '@stage/lights';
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
  const st = buildStage(placement.stage), programs = placement.stage.show!.programs, parts = plan.cues.map(([from, program, cue], i) => ({ program: programs.find(p => p.name === program)!, laser: cue?.laser, a: from / (plan.pace ?? 1), b: (plan.cues[i + 1]?.[0] ?? plan.way.at(-1)![0]) / (plan.pace ?? 1) }));
  test(`the demo of ${name} starts at sunset`, () => { const { alt } = sky.sunAt(first.hour); assert.ok(alt > 0 && alt < 4 && sky.sunAt(first.hour + .5).alt < alt, `the sun stands at ${alt.toFixed(1)} degrees`); });
  test(`the demo of ${name} shows every light effect, each for at least 9 seconds`, () => {
    const missing = (all: string[], shown: (string | undefined)[]) => shown.includes('All different') ? [] : all.filter(n => !shown.includes(n));
    assert.deepEqual(missing(programs.map(p => p.name), parts.map(p => p.program?.name)), []); for (const { name } of programs) { const long = parts.reduce((sum, p) => sum + (p.program.name === name ? p.b - p.a : 0), 0); assert.ok(long > 9, `${name} has ${long.toFixed(1)} s`); } for (const p of parts) assert.ok(p.b - p.a > 8, `a part with ${p.program.name} has ${(p.b - p.a).toFixed(1)} s`);
    if (st.fixtures.some(f => f.spiral)) assert.deepEqual(missing(Object.keys(SPIRAL_FX), parts.map(p => p.program.spirals)), []);
    if (st.fixtures.some(f => f.role === 'pole')) assert.deepEqual(missing(Object.keys(POLE_FX), parts.map(p => p.program.poles)), []);
    if (st.fixtures.some(f => f.sign)) assert.deepEqual(missing(Object.keys(SIGN_FX), parts.flatMap(p => p.program.sign ?? [])), []);
    if (st.laser) assert.deepEqual(missing(LASER_PATTERNS, parts.map(p => p.laser?.pattern)), []);
  });
  test(`the demo of ${name} shows every light effect at a fitting hour`, () => {
    const sun = (s: number) => sky.sunAt(flight.at(s).hour).alt;
    for (const { program, laser, a, b } of parts) {
      if (laser) assert.ok(sun(a) < -10 && sun(b) < -8, `the laser with ${program.name} needs the dark`);
      if (['Lights off', 'Pixel test'].includes(program.name)) assert.ok(sun(a) > 15 && sun(b) > 15, `${program.name} belongs to the day`);
      if (program.name === 'First light') assert.ok(sun(a) < 0 && sun(b) > 0, 'First light goes with the sunrise'); if (program.name === 'Deep night') assert.ok(sun(a) < -10, 'Deep night belongs to the night');
    }
  });
}
