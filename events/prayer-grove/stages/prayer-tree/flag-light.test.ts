import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildStage, createSky } from '@stage/core';
import event from '../../event.ts';
import { pixelMap, PROGRAMS } from '@stage/lights';
import { AS_PROGRAM, chooseFlags, flagLight, lightFlag, PALETTES, PATTERNS, placeLamps, PLANNED, SOURCES } from './flag-light.ts';
import stage from './stage.ts';

const pixels = pixelMap(buildStage(stage)), flags = pixels.filter(p => p.role === 'flag'), program = PROGRAMS.Rainbow, none = () => {}; placeLamps(pixels);
const light = (p: typeof flags[0], t: number) => { const o = [0, 0, 0]; program.f(p, t, o); lightFlag(program, p, t, o, none); return o; };
const choose = (source: string, pattern = AS_PROGRAM, palette = AS_PROGRAM) => { chooseFlags({ ...PLANNED, source, pattern, palette }, true); flagLight.clock = 3; };

test('the garland shows the program as it is, until something else is chosen', () => {
  choose('LED garland'); for (const p of flags) { const o = [0, 0, 0]; program.f(p, 5, o); const was = [...o]; lightFlag(program, p, 5, o, none); assert.deepEqual(o, was); }
});
test('every way to light the flags gives light, and never too much', () => {
  for (const source of Object.keys(SOURCES)) for (const pattern of PATTERNS) for (const palette of PALETTES) {
    choose(source, pattern, palette); let most = 0; for (const p of flags) for (const v of light(p, 5)) { assert.ok(Number.isFinite(v) && v >= 0); most = Math.max(most, v); }
    assert.ok(most > .1 && most < 2.5, `${source}, ${pattern}, ${palette}: ${most.toFixed(2)}`);
  }
});
test('lamps on the ground reach every line of flags', () => {
  choose('Floodlights', 'Still', 'Warm white'); const best = new Map<number, number>(); for (const p of flags) best.set(p.data.line, Math.max(best.get(p.data.line) ?? 0, light(p, 5)[0]));
  for (const [line, v] of best) assert.ok(v > .1, `line ${line} gets only ${v.toFixed(2)}`);
});
test('the demo shows every way to light the flags, every pattern and every set of colours', () => {
  const shown = stage.show!.flight!(createSky(event.site, event.stages[0].heading)).cues.map(c => c[2]?.flags ?? PLANNED);
  for (const [key, all] of [['source', Object.keys(SOURCES)], ['pattern', PATTERNS], ['palette', PALETTES]] as const) assert.deepEqual(all.filter(name => !shown.some(look => look[key] === name)), [], key);
});
