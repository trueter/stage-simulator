import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildStage, defaults, drawnParts, readings, taskText } from '@stage/core'
import definition from './stage.ts'
import { LINES, PORT, wires } from './wiring.ts'

const S = defaults(definition), stage = buildStage(definition, S), wiring = definition.wiring!, rows = readings(wiring.measure(stage, S)), strip = (id: string) => stage.fixtures.find(f => f.id === id)!

test('the two lines take every strip of the star and the pyramids once, each beginning where the one before ended', () => {
  const w = wires(stage, S), all = [LINES.A, LINES.B].flatMap(line => {
    let at = line === LINES.A ? w.rear : w.side
    return line.flatMap(one => {
      if (typeof one !== 'string') { const { ways } = w.legs(one.legs); for (const [top] of ways) assert.ok(top.distanceTo(at) < .35, `${one.legs}: ${top.distanceTo(at).toFixed(2)} m from the end before`); return { main: 'pyramid', left: 'small_pyramid_left', right: 'small_pyramid_right' }[one.legs] }
      const { pts } = strip(one); assert.ok(pts[0].distanceTo(at) < .2, `${one} begins ${pts[0].distanceTo(at).toFixed(2)} m from the end before`); at = pts.at(-1)!; return one
    })
  })
  const wanted = stage.fixtures.filter(f => f.kind === 'line' && /^star_\d|pyramid_/.test(f.id)).map(f => /^star/.test(f.id) ? f.id : /^(small_pyramid_(?:left|right)|pyramid)/.exec(f.id)![1])
  assert.deepEqual(all.toSorted(), [...new Set(wanted)].toSorted())
})
test('no line has more pixels than one output takes', () => { const w = wires(stage, S); for (const line of ['A', 'B'] as const) assert.ok(w.pixels(line) <= PORT, `${line}: ${w.pixels(line)}`) })
test('a code means one thing in both drawings', () => {
  const codes = [...rows, ...readings(definition.drawing!.measure(stage, S)), ...wiring.questions!].map(r => r.code); assert.equal(new Set(codes).size, codes.length); for (const c of wiring.first) assert.ok(codes.includes(c), c)
})
test('the ways follow the sizes of the stage', () => {
  const taller = { ...S, postH: S.postH + 1 }, now = readings(wiring.measure(buildStage(definition, taller), taller)), long = (of: typeof rows, code: string) => of.find(r => r.code === code)!.v
  assert.ok(Math.abs(long(now, 'WD1') - long(rows, 'WD1') - 1) < .01); assert.notEqual(long(now, 'WN1'), long(rows, 'WN1')); assert.ok(drawnParts(definition, stage, S, wiring).lines.every(l => Array.from(l.points).every(Number.isFinite)))
})
test('the questions name the heights that the model has, and ask for readings', () => {
  const heights = wiring.questions!.find(q => q.code === 'Q5')!.assumed; for (const v of [S.postH, S.aH, S.sH]) assert.ok(heights.includes(v.toFixed(2)), v.toFixed(2))
  const task = taskText(wiring, 'Why Not 2027'); for (const q of wiring.questions!) assert.ok(task.includes(q.ask)); assert.match(task, /AGENTS\.md/)
})
