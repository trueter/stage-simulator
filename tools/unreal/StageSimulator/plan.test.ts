import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { drawnParts, readings, SHEETS, taskText, midSentence } from '@stage/core'
import type { DrawingSheet, Stage } from '@stage/core'
import { gridStep, onGrid } from '../../../packages/viewer/src/snap.ts'
import { standing } from '../../../packages/viewer/src/sight.ts'
import { lightList } from '../../bridge/light-list.ts'
import { VIEW_KEYS } from '../../../events/afrikaburn-2027/stages/why-not/stage.ts'
import { planText } from './plan.ts'

const skip = spawnSync('clang++', ['--version']).status !== 0 && 'needs clang++', SIZE = 'size 1230 813 1'
let folder: string, stage: Stage, says: ReturnType<typeof readings>

/** Gives orders to plan mode, see Tests/plan.cpp, and returns the lines it answers. */
function plan(...orders: string[]) {
  const { status, stdout } = spawnSync(path.join(folder, 'plan'), [path.join(folder, 'plan.txt'), path.join(folder, 'wiring.txt')], { input: [SIZE, ...orders].join('\n') + '\n', encoding: 'utf8' })
  assert.equal(status, 0, stdout); return stdout.trimEnd().split('\n')
}
type Spot = [x: number, y: number]
/** Where points of the stage are on a sheet. */
const places = (sheet: string, points: Vector3[]) => plan(`sheet ${sheet}`, ...points.map(p => `screen ${p.x} ${p.y} ${p.z}`)).map(l => l.split(' ').map(Number) as Spot)
/** What has been measured, as the app keeps it. */
const kept = (lines: string[]) => lines.filter(l => l.startsWith('measured ')).map(l => { const [, sheet, ...n] = l.split(' '), [a, b] = [new Vector3(+n[0], +n[1], +n[2]), new Vector3(+n[3], +n[4], +n[5])]; return { sheet, a, b, long: a.distanceTo(b) } })
const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < .001, `${what}: ${a}, not ${b}`)

before(async () => {
  if (skip) return
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'stage-plan-')); stage = (await lightList('afrikaburn-2027', 'why-not')).built; says = readings(stage.def.drawing!.measure(stage, stage.sizes))
  fs.writeFileSync(path.join(folder, 'plan.txt'), planText('Why Not 2027', stage)); fs.writeFileSync(path.join(folder, 'wiring.txt'), planText('Why Not 2027', stage, stage.def.wiring))
  const source = path.join(import.meta.dirname, 'Source/StageSimulator/Plan'), parts = ['Drawing', 'Notes', 'Painter', 'Measure', 'Board'].map(n => path.join(source, `Plan${n}.cpp`))
  const built = spawnSync('clang++', ['-std=c++20', '-O1', '-Wall', '-Wextra', '-Wshadow', '-Werror', path.join(import.meta.dirname, 'Tests/plan.cpp'), ...parts, '-o', path.join(folder, 'plan')], { encoding: 'utf8' })
  assert.equal(built.status, 0, built.stderr)
})
after(() => { if (folder) fs.rmSync(folder, { recursive: true }) })

test('plan mode gets the whole drawing', { skip }, () => {
  const text = fs.readFileSync(path.join(folder, 'plan.txt'), 'utf8').split('\n'), { solids, lines } = drawnParts(stage.def, stage, stage.sizes), count = (word: string) => text.filter(l => l.startsWith(word + ' ')).length
  assert.equal(count('solid'), solids.length); assert.equal(count('lines'), lines.length); assert.equal(count('reading'), says.length)
})

test('every sheet shows the same numbers as the stage page', { skip }, () => {
  for (const sheet of Object.keys(SHEETS) as DrawingSheet[]) {
    const out = plan(`sheet ${sheet}`, 'zoom 1 0 0', 'labels'), labels = out.filter(l => l.split('|').length > 5).map(l => l.split('|')), mine = says.filter(r => r.at[sheet])
    for (const [code, words] of labels) if (code) assert.equal(words.trim(), mine.find(r => r.code === code)?.text, `${sheet} ${code}`)
    const hidden = parseInt(out.find(l => l.includes('without room'))!)
    assert.equal(labels.filter(l => l[0]).length + hidden, mine.length, sheet)
  }
})

test('measuring from end to end of a written measurement gives its number', { skip }, () => {
  for (const [code, sheet] of [['S4', 'front'], ['C1', 'plan'], ['M2', 'front'], ['C4', 'front']] as const) {
    const [a, b] = says.find(r => r.code === code)!.at[sheet]!, [A, B] = places(sheet, [a, b])
    // clicks a little beside the ends, with a room for labels that leaves none, because a click on a label opens it
    const out = plan(`${SIZE} 0 0 9999 9999`, `sheet ${sheet}`, `click ${A[0] + 1} ${A[1] + 1} 0 0`, `move ${B[0] + 1} ${B[1] - 1} 0 0`, `click ${B[0] + 1} ${B[1] - 1} 0 0`, 'keep'), [m] = kept(out)
    assert.equal(out[0], 'Click the second point.|'); assert.match(out[1], new RegExp(`^${a.distanceTo(b).toFixed(2)} m\\|`)); assert.equal(m.sheet, sheet); near(m.long, a.distanceTo(b), code)
  }
})

test('the pointer catches the grid, or with Alt any point, and Shift keeps it straight', { skip }, () => {
  // far from everything, on the ground plan
  const [[x0, y0], [x1]] = places('plan', [new Vector3(0, 0, 0), new Vector3(1, 0, 0)]), k = x1 - x0, spot = (x: number, z: number) => `${x0 + x * k} ${y0 + z * k}`, step = gridStep(k)
  const from = new Vector3(-9.13, 0, 11.38), to = new Vector3(-6.71, 0, 12.11), axes = [new Vector3(1, 0, 0), new Vector3(0, 0, 1)], measure = (alt: number, shift: number) => kept(plan('sheet plan', `click ${spot(from.x, from.z)} ${alt} 0`, `click ${spot(to.x, to.z)} ${alt} ${shift}`, 'keep'))[0].long
  near(measure(0, 0), onGrid(from, axes, step).distanceTo(onGrid(to, axes, step)), 'on the grid')
  near(measure(1, 0), from.distanceTo(to), 'any point')
  near(measure(1, 1), to.x - from.x, 'straight')
})

test('Shift goes straight up in the 3D drawing', { skip }, () => {
  const foot = new Vector3(4, 0, 9), [low, high] = places('3d', [foot, new Vector3(4, 2.5, 9)]), [m] = kept(plan('sheet 3d', `click ${low.join(' ')} 0 1`, `click ${low.join(' ')} 0 1`, `click ${high.join(' ')} 0 1`, 'keep'))
  assert.ok(m, 'something was measured'); near(m.b.y - m.a.y, 2.5, 'height'); near(m.long, 2.5, 'length')
})

test('corrections make a text to send, and everything is there the next time', { skip }, () => {
  const [a, b] = [says[0], says.at(-1)!], out = plan(`fix ${a.code} 5,1`, `fix ${b.code} 2.345`, 'fix nothing', 'click 40 700 0 0', 'click 300 740 1 0', 'again', 'letter', 'undo', `fix ${a.code} 0`, 'letter')
  const line = (r: typeof a, size: string) => `${r.code} (${r.part}: ${midSentence(r.name)}) is ${size} m. The drawing says ${r.text} m.`, title = `Corrections to the Why Not 2027 stage drawing of ${stage.def.drawing!.date}`
  assert.deepEqual(out.filter(l => l && !l.startsWith('Click')), ['same', title, line(a, '5.10'), line(b, '2.35'), title, line(b, '2.35')])
})

test('the wiring is another drawing at the same place, with corrections of its own', { skip }, () => {
  const wiring = stage.def.wiring!, cables = readings(wiring.measure(stage, stage.sizes)), ends = cables.find(r => r.code === 'WD1')!.at.plan!, [a, b] = places('plan', ends.slice(0, 2)), point = `screen ${ends[0].toArray().join(' ')}`
  const out = plan('sheet plan', 'zoom 2 300 300', point, 'fix M2 6', 'fix WD1 4.5', `measure plan ${ends.slice(0, 2).flatMap(p => p.toArray()).join(' ')}`, 'wiring 1', point, 'letter', 'wiring 0', 'letter', 'again', 'keep')
  assert.equal(out[0], out[3], 'the same place on the screen'); assert.equal(out[2], 'wiring, wiring plan, 1'); assert.match(out[4], /^Corrections to the Why Not 2027 wiring plan of /); assert.match(out[5], /^WD1 .*: to line A, .* is 4\.50 m\./)
  assert.equal(out[7], 'stage, stage drawing, 1'); assert.match(out[9], /^M2 .* is 6\.00 m\./); assert.ok(out.includes('same')); assert.equal(kept(out).length, 1); assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) > 20)
  assert.equal(plan('wiring 1', 'task').slice(1).join('\n'), taskText(wiring, 'Why Not 2027')); assert.equal(plan('wiring 1', 'pick WD1', 'wiring 0', 'labels').filter(l => l.startsWith('WD1|')).length, 0)
  for (const sheet of Object.keys(SHEETS) as DrawingSheet[]) { const labels = plan('wiring 1', `sheet ${sheet}`, 'labels').map(l => l.split('|')).filter(l => l.length > 5 && l[0]); for (const [code, words] of labels) assert.equal(words.trim(), cables.find(r => r.code === code)?.text, `${sheet} ${code}`) }
})

test('an agent can measure without a hand', { skip }, () => {
  const out = plan('measure 3d 0 0 0 3 4 12', 'measure front 0 0 0 3 4 12', 'keep'), made = kept(out)
  assert.deepEqual(out.slice(0, 2), ['1', '2']); near(made[0].long, 13, '3d'); near(made[1].long, 5, 'front')
  const less = plan('measure 3d 0 0 0 1 0 0', 'measure 3d 0 0 0 2 0 0', 'remove 1', 'remove 1', 'keep'); assert.deepEqual(less.slice(2, 4), ['removed', 'not there']); assert.equal(kept(less)[0].long, 2)
})

/** The view of the stage's camera, as StageCamera.cpp has it: the angle goes from the top to the bottom of the window. The drawing is only a part of that window. */
const DRAWN = 'size 1019 685 1', WINDOW = [0, -52, 1391, 731]
function fromStage(name: string) {
  const { at, look, fov = 50, aerial = false, home = [0, 0, 0] } = stage.def.views![name], [left, top, right, bottom] = WINDOW, camera = new PerspectiveCamera(fov, (right - left) / (bottom - top), .1, 500); camera.position.set(...at); camera.lookAt(...look); camera.updateMatrixWorld()
  return { orders: [DRAWN, `window ${WINDOW.join(' ')}`, `stage ${[...at, ...look, fov, +aerial, ...home].join(' ')}`], camera, spot: (p: Vector3): Spot | null => { const s = p.clone().project(camera); return p.clone().applyMatrix4(camera.matrixWorldInverse).z < -.1 ? [left + (s.x + 1) / 2 * (right - left), top + (1 - s.y) / 2 * (bottom - top)] : null } }
}

test('from the stage, the 3D drawing has everything where the camera sees it', { skip }, () => {
  const corners = drawnParts(stage.def, stage, stage.sizes).solids.flatMap(s => { const p = s.edges, out = []; for (let i = 0; i + 2 < p.length; i += 30) out.push(new Vector3(p[i], p[i + 1], p[i + 2])); return out })
  for (const name of VIEW_KEYS) {
    const { orders, spot } = fromStage(name), seen = corners.map(p => ({ p, s: spot(p) })).filter((c): c is { p: Vector3; s: Spot } => !!c.s); assert.ok(seen.length > 9, name)
    const out = plan(...orders, ...seen.map(({ p }) => `screen ${p.x} ${p.y} ${p.z}`)).map(l => l.split(' ').map(Number))
    seen.forEach(({ s }, i) => assert.ok(Math.hypot(out[i][0] - s[0], out[i][1] - s[1]) < .01 + Math.hypot(...s) * 1e-5, `${name}: ${out[i]}, not ${s}`))
  }
})

test('measuring works from the stage too, and Fit shows the whole drawing again', { skip }, () => {
  const { orders, spot } = fromStage('Crowd'), at = (...p: [number, number, number]) => spot(new Vector3(...p))!.join(' ')
  const [up] = kept(plan(...orders, `click ${at(2, 0, 2)} 0 1`, `click ${at(2, 0, 2)} 0 1`, `click ${at(2, 2.5, 2)} 0 1`, 'keep')); assert.ok(up, 'something was measured'); near(up.b.y - up.a.y, 2.5, 'height'); near(up.a.x, 2, 'x'); near(up.a.z, 2, 'z')
  const [flat] = kept(plan(...orders, `click ${at(-1.5, 0, 3)} 1 0`, `click ${at(1.5, 0, 2)} 1 0`, 'keep')); assert.ok(Math.abs(flat.long - Math.hypot(3, 1)) < .001, `along the ground: ${flat.long}`)
  assert.equal(plan(...orders, `move ${at(-3, 30, -20)} 0 0`).at(-1)!.split('|')[0], 'nothing', 'the sky')
  assert.deepEqual(plan(...orders, 'fit', 'standing', 'screen 1 2 3'), ['nowhere', plan(DRAWN, `window ${WINDOW.join(' ')}`, 'sheet 3d', 'screen 1 2 3')[0]])
})

test('a drag that began on the stage goes on in the drawing, as fast as there', { skip }, () => {
  const { orders } = fromStage('Crowd'), high = WINDOW[3] - WINDOW[1], numbers = (l: string) => l.split(' ').map(Number), facing = ([x, , z, tx, , tz]: number[]) => Math.atan2(tx - x, z - tz) * 180 / Math.PI
  // StageCamera.cpp turns all the way round for the height of the window. Already the first pixel counts
  const [before, one, many, up] = plan(...orders, 'standing', 'grab 400 300 0', 'hand 401 300', 'standing', `hand ${400 + high / 8} 300`, 'standing', `let ${400 + high / 8} 300`)
  near(facing(numbers(one)) - facing(numbers(before)), 360 / high, 'one pixel'); near(facing(numbers(many)) - facing(numbers(before)), 45, 'an eighth of the window'); assert.equal(up, 'gone|', 'letting go is no click')
  const [from, to] = plan(...orders, 'standing', 'grab 400 300 1', 'hand 430 300', 'standing').map(numbers); near(facing(from), facing(to), 'with Shift it moves sideways'); assert.ok(Math.hypot(to[0] - from[0], to[2] - from[2]) > .1)
  // a label under the pointer stays closed, although the hand has hardly moved
  const [code, , x, y] = plan(...orders, 'labels').map(l => l.split('|')).find(l => l[0])!; assert.equal(plan(...orders, `click ${x} ${y} 0 0`)[0].split('|')[1], code); assert.equal(plan(...orders, `grab ${x} ${y} 0`, `hand ${x} ${y}`, `let ${x} ${y}`)[0].split('|')[1], '')
})

test('far above the city, the drawing has the wide limits of the camera there', { skip }, () => {
  const { orders } = fromStage('Streets'), numbers = (l: string) => l.split(' ').map(Number), [from, turned, closer] = plan(...orders, 'standing', 'drag 400 300 440 300', 'standing', 'zoom 2 510 339', 'standing').map(numbers), long = ([x, y, z, tx, ty, tz]: number[]) => Math.hypot(x - tx, y - ty, z - tz)
  assert.ok(Math.hypot(turned[3] - from[3], turned[5] - from[5]) < .001, `it turns round the same place: ${turned.slice(3, 6)}, not ${from.slice(3, 6)}`); assert.ok(Math.abs(long(closer) - long(from) / 2) < 1, `${long(closer)}, not half of ${long(from)}`)
})

test('the camera of the stage goes along only if a hand has moved the 3D drawing', { skip }, () => {
  const { orders } = fromStage('Crowd'), end = (...what: string[]) => plan(...orders, ...what, 'let 0 0').at(-1)
  assert.equal(end(), 'still there|'); assert.equal(end('sheet plan', 'drag 200 200 300 300', 'zoom 1.5 300 300', 'sheet 3d'), 'still there|')
  assert.equal(end('drag 200 200 300 300'), 'gone|'); assert.equal(end('zoom 1.5 300 300'), 'gone|'); assert.equal(end('drag 200 200 300 300', 'fit'), 'still there|'); assert.equal(end('drag 200 200 300 300', orders[2]), 'still there|', 'opened again')
})

test('from the stage, a drag turns round what the camera looked at, and zooming keeps the place under the pointer', { skip }, () => {
  const { orders, spot } = fromStage('Outside'), { look } = stage.def.views!.Outside, [x, y] = spot(new Vector3(...look))!, point = `screen ${look.join(' ')}`, numbers = (l: string) => l.split(' ').map(Number)
  const [turned, place] = plan(...orders, 'drag 200 200 330 240', point, 'standing').map(numbers); near(turned[0], x, 'x'); near(turned[1], y, 'y'); assert.ok(Math.abs(place[0] - 9.5) > .5, 'the camera went round')
  // a place as far away as what the camera looks at
  const { camera } = fromStage('Outside'), aside = new Vector3(...look).add(new Vector3(2, 1, 0).applyQuaternion(camera.quaternion)), pointer = spot(aside)!, closer = numbers(plan(...orders, `zoom 1.5 ${pointer.join(' ')}`, `screen ${aside.x} ${aside.y} ${aside.z}`)[0])
  assert.ok(Math.hypot(closer[0] - pointer[0], closer[1] - pointer[1]) < .01, `${closer}, not ${pointer}`)
  const low = numbers(plan(...orders, 'drag 200 600 200 100', 'drag 200 600 200 100', 'standing')[0]); assert.ok(low[1] >= .2999, `the eye stays above the ground: ${low[1]}`)
})

test('the page sees the 3D drawing from the stage as the app does, also after a hand has moved it', { skip }, () => {
  const [left, top, right, bottom] = WINDOW, points = [[1, 2, 3], [-4, 0, 2], [0, 5, -3]], numbers = (l: string) => l.split(' ').map(Number)
  for (const name of ['Crowd', 'Outside', 'Streets', 'Burning heart']) {
    const { orders } = fromStage(name), { at, look, fov = 50, aerial: high = false, home = [0, 0, 0] } = stage.def.views![name], page = standing({ at: new Vector3(...at), target: new Vector3(...look), fov, high, home: { x: home[0], z: home[2] } }, { left, top, right, bottom }); assert.ok(!page.gone)
    const done: string[] = [], same = (what: string) => {
      const [place, ...app] = plan(...orders, ...done, 'standing', ...points.map(p => `screen ${p.join(' ')}`)).map(numbers), now = page.now(), L = page.sight(1019, 685); [...now.at.toArray(), ...now.target.toArray(), now.fov].forEach((v, i) => near(v, place[i], `${name}, ${what}, number ${i}`))
      points.forEach((p, i) => { const v = new Vector3(...p); if (L.shows(v)) { const [x, y] = L.toScreen(v); assert.ok(Math.hypot(x - app[i][0], y - app[i][1]) < .01 + Math.hypot(x, y) * 1e-4, `${name}, ${what}: ${x} ${y}, not ${app[i]}`) } })
    }
    same('at first'); page.turn(130, 40); done.push('drag 200 200 330 240'); same('turned'); page.zoom(1.5, 500, 300); done.push('zoom 1.5 500 300'); same('closer'); page.zoom(40, 300, 200); done.push('zoom 40 300 200'); same('past it'); page.turn(0, -900); done.push('drag 300 660 300 -240'); same('from below'); assert.ok(page.gone)
  }
})
