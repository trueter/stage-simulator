import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { drawnParts, readings, SHEETS } from '@stage/core';
import type { DrawingSheet, Stage } from '@stage/core';
import { gridStep, onGrid } from '../../../packages/viewer/src/snap.ts';
import { lightList } from '../../bridge/light-list.ts';
import { planText } from './plan.ts';

const skip = spawnSync('clang++', ['--version']).status !== 0 && 'needs clang++', SIZE = 'size 1230 813 1';
let folder: string, stage: Stage, says: ReturnType<typeof readings>;

/** Gives orders to plan mode, see Tests/plan.cpp, and returns the lines it answers. */
function plan(...orders: string[]) {
  const { status, stdout } = spawnSync(path.join(folder, 'plan'), [path.join(folder, 'plan.txt')], { input: [SIZE, ...orders].join('\n') + '\n', encoding: 'utf8' });
  assert.equal(status, 0, stdout); return stdout.trimEnd().split('\n');
}
type Spot = [x: number, y: number];
/** Where points of the stage are on a sheet. */
const places = (sheet: string, points: Vector3[]) => plan(`sheet ${sheet}`, ...points.map(p => `screen ${p.x} ${p.y} ${p.z}`)).map(l => l.split(' ').map(Number) as Spot);
/** What has been measured, as the app keeps it. */
const kept = (lines: string[]) => lines.filter(l => l.startsWith('measured ')).map(l => { const [, sheet, ...n] = l.split(' '), [a, b] = [new Vector3(+n[0], +n[1], +n[2]), new Vector3(+n[3], +n[4], +n[5])]; return { sheet, a, b, long: a.distanceTo(b) }; });
const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < .001, `${what}: ${a}, not ${b}`);

before(async () => {
  if (skip) return;
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'stage-plan-')); stage = (await lightList('afrikaburn-2027', 'why-not')).built; says = readings(stage.def.drawing!.measure(stage, stage.sizes));
  fs.writeFileSync(path.join(folder, 'plan.txt'), planText('Why Not 2027', stage));
  const source = path.join(import.meta.dirname, 'Source/StageApp/Plan'), parts = ['Drawing', 'Notes', 'Painter', 'Measure', 'Board'].map(n => path.join(source, `Plan${n}.cpp`));
  const built = spawnSync('clang++', ['-std=c++20', '-O1', '-Wall', '-Wextra', '-Wshadow', '-Werror', path.join(import.meta.dirname, 'Tests/plan.cpp'), ...parts, '-o', path.join(folder, 'plan')], { encoding: 'utf8' });
  assert.equal(built.status, 0, built.stderr);
});
after(() => { if (folder) fs.rmSync(folder, { recursive: true }); });

test('plan mode gets the whole drawing', { skip }, () => {
  const text = fs.readFileSync(path.join(folder, 'plan.txt'), 'utf8').split('\n'), { solids, lines } = drawnParts(stage.def, stage, stage.sizes), count = (word: string) => text.filter(l => l.startsWith(word + ' ')).length;
  assert.equal(count('solid'), solids.length); assert.equal(count('lines'), lines.length); assert.equal(count('reading'), says.length);
});

test('every sheet shows the same numbers as the stage page', { skip }, () => {
  for (const sheet of Object.keys(SHEETS) as DrawingSheet[]) {
    const out = plan(`sheet ${sheet}`, 'zoom 1 0 0', 'labels'), labels = out.filter(l => l.split('|').length > 5).map(l => l.split('|')), mine = says.filter(r => r.at[sheet]);
    for (const [code, words] of labels) if (code) assert.equal(words.trim(), mine.find(r => r.code === code)?.text, `${sheet} ${code}`);
    const hidden = parseInt(out.find(l => l.includes('without room'))!);
    assert.equal(labels.filter(l => l[0]).length + hidden, mine.length, sheet);
  }
});

test('measuring from end to end of a written measurement gives its number', { skip }, () => {
  for (const [code, sheet] of [['S4', 'front'], ['C1', 'plan'], ['M2', 'front'], ['C4', 'front']] as const) {
    const [a, b] = says.find(r => r.code === code)!.at[sheet]!, [A, B] = places(sheet, [a, b]);
    // clicks a little beside the ends, with a room for labels that leaves none, because a click on a label opens it
    const out = plan(`${SIZE} 0 0 9999 9999`, `sheet ${sheet}`, `click ${A[0] + 1} ${A[1] + 1} 0 0`, `move ${B[0] + 1} ${B[1] - 1} 0 0`, `click ${B[0] + 1} ${B[1] - 1} 0 0`, 'keep'), [m] = kept(out);
    assert.equal(out[0], 'Click the second point.|'); assert.match(out[1], new RegExp(`^${a.distanceTo(b).toFixed(2)} m\\|`)); assert.equal(m.sheet, sheet); near(m.long, a.distanceTo(b), code);
  }
});

test('the pointer catches the grid, or with Alt any point, and Shift keeps it straight', { skip }, () => {
  // far from everything, on the ground plan
  const [[x0, y0], [x1]] = places('plan', [new Vector3(0, 0, 0), new Vector3(1, 0, 0)]), k = x1 - x0, spot = (x: number, z: number) => `${x0 + x * k} ${y0 + z * k}`, step = gridStep(k);
  const from = new Vector3(-9.13, 0, 11.38), to = new Vector3(-6.71, 0, 12.11), axes = [new Vector3(1, 0, 0), new Vector3(0, 0, 1)], measure = (alt: number, shift: number) => kept(plan('sheet plan', `click ${spot(from.x, from.z)} ${alt} 0`, `click ${spot(to.x, to.z)} ${alt} ${shift}`, 'keep'))[0].long;
  near(measure(0, 0), onGrid(from, axes, step).distanceTo(onGrid(to, axes, step)), 'on the grid');
  near(measure(1, 0), from.distanceTo(to), 'any point');
  near(measure(1, 1), to.x - from.x, 'straight');
});

test('Shift goes straight up in the 3D drawing', { skip }, () => {
  const foot = new Vector3(4, 0, 9), [low, high] = places('3d', [foot, new Vector3(4, 2.5, 9)]), [m] = kept(plan('sheet 3d', `click ${low.join(' ')} 0 1`, `click ${low.join(' ')} 0 1`, `click ${high.join(' ')} 0 1`, 'keep'));
  assert.ok(m, 'something was measured'); near(m.b.y - m.a.y, 2.5, 'height'); near(m.long, 2.5, 'length');
});

test('corrections make a text to send, and everything is there the next time', { skip }, () => {
  const [a, b] = [says[0], says.at(-1)!], out = plan(`fix ${a.code} 5,1`, `fix ${b.code} 2.345`, 'fix nothing', 'click 40 700 0 0', 'click 300 740 1 0', 'again', 'letter', 'undo', `fix ${a.code} 0`, 'letter');
  const line = (r: typeof a, size: string) => `${r.code} (${r.part}: ${r.name.toLowerCase().replace('dj', 'DJ')}) is ${size} m. The drawing says ${r.text} m.`, title = `Corrections to the Why Not 2027 stage drawing of ${stage.def.drawing!.date}`;
  assert.deepEqual(out.filter(l => l && !l.startsWith('Click')), ['same', title, line(a, '5.10'), line(b, '2.35'), title, line(b, '2.35')]);
});

test('an agent can measure without a hand', { skip }, () => {
  const out = plan('measure 3d 0 0 0 3 4 12', 'measure front 0 0 0 3 4 12', 'keep'), made = kept(out);
  assert.deepEqual(out.slice(0, 2), ['1', '2']); near(made[0].long, 13, '3d'); near(made[1].long, 5, 'front');
  const less = plan('measure 3d 0 0 0 1 0 0', 'measure 3d 0 0 0 2 0 0', 'remove 1', 'remove 1', 'keep'); assert.deepEqual(less.slice(2, 4), ['removed', 'not there']); assert.equal(kept(less)[0].long, 2);
});
