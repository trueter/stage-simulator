import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyCheck, chased, channelMap, lightPoints, pixelMap, receive, run, PROGRAMS } from '@stage/lights';
import type { Check } from '@stage/lights';
import { buildStage } from '@stage/core';
import { allStages } from '@tools/events';

for (const { event, placement } of await allStages()) {
  const name = `${event.id} / ${placement.stage.id}`, st = buildStage(placement.stage), px = pixelMap(st); lightPoints(px, st); const map = channelMap(st, px);
  const room = () => ({ buf: new Uint8Array(px.length * 4), spill: new Float32Array(24) });
  /** A frame as the bridge makes it, from a colour for every pixel. */
  const frame = (colour: (id: number) => number[]) => { const out: number[] = []; let id = 0; for (const f of st.fixtures) { if (f.kind === 'line') for (let i = 0; i < f.px; i++) out.push(...colour(id++)); else out.push(...[...colour(id++), ...Array(f.channels).fill(200)].slice(0, f.channels)); } return Uint8Array.from(out); };
  const mark = (id: number) => [id % 251, (id >> 8) + 1, 7];

  test(`${name}: every pixel finds its own channels in a frame`, () => {
    const bytes = frame(mark), { buf, spill } = room(); assert.equal(bytes.length, map.size); receive(px, map, bytes, buf, spill);
    for (const p of px) assert.deepEqual([...buf.subarray(p.id * 4, p.id * 4 + 3)], p.role === 'laser' ? [0, 0, 0] : mark(p.id), `${st.fixtures[p.f].id}, pixel ${p.i}`);
  });
  test(`${name}: received light gives the same picture and the same light round it as the program it came from`, () => {
    const a = room(), b = room(), { Rainbow } = PROGRAMS; run(px, Rainbow, Rainbow, 1, 7.3, 1, a.buf, a.spill); receive(px, map, frame(id => [...a.buf.subarray(id * 4, id * 4 + 3)]), b.buf, b.spill);
    assert.deepEqual(b.buf, a.buf); a.spill.forEach((v, i) => assert.ok(Math.abs(v - b.spill[i]) < .01, `zone ${i}: ${v} and ${b.spill[i]}`)); // the program's own light is worked out before it is rounded to bytes
  });
  test(`${name}: a dark frame leaves no light behind`, () => { const { buf, spill } = room(); buf.fill(9); spill.fill(9); receive(px, map, new Uint8Array(map.size), buf, spill); assert.ok(px.every(p => !buf[p.id * 4] && !buf[p.id * 4 + 1] && !buf[p.id * 4 + 2])); assert.ok(spill.every(v => v === 0)); });

  const white = (check: Check) => { const { buf, spill } = room(); receive(px, map, frame(() => [255, 255, 255]), buf, spill); applyCheck(px, check, buf, spill); return { on: (min: number) => px.filter(p => buf[p.id * 4] >= min), spill }; };
  test(`${name}: one light alone keeps only its own light`, () => {
    const f = st.fixtures.findIndex(f => f.kind === 'line'), { on, spill } = white({ only: new Set([f]) }); assert.equal(on(1).length, st.fixtures[f].px); assert.ok(on(1).every(p => p.f === f));
    const z = px.find(p => p.f === f)!.z8, share = px.reduce((sum, p) => sum + (p.f === f ? p.weight! : 0), 0); spill.forEach((v, i) => assert.ok(Math.abs(v - (Math.floor(i / 3) === z ? share : 0)) < 1e-4));
  });
  test(`${name}: a chase visits every pixel once, in the order of the light list`, () => {
    const lines = st.fixtures.flatMap((f, i) => f.kind === 'laser' ? [] : [i]).slice(0, 3), chase = new Set(lines), way = chased(px, chase); assert.equal(way.length, lines.reduce((n, i) => n + (st.fixtures[i].kind === 'line' ? st.fixtures[i].px : 1), 0));
    for (const step of [0, 1, way.length - 1, way.length, way.length * 3 + 2.7]) { const { on } = white({ only: chase, chase, step }); assert.deepEqual(on(255).map(p => p.id), [way[Math.floor(step) % way.length].id]); assert.equal(on(1).length, way.length); }
    assert.equal(white({ chase, step: 0 }).on(255).length, px.filter(p => p.role !== 'laser').length - way.length + 1); // the others go on as they were
  });
}
