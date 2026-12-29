// The guide says the same on the page and in the app, and sees the same things as done.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { BACK, hasDone, LAST_IN_APP, STEPS } from '../../../packages/viewer/src/guide.ts'

test('the guide has the same words in the app', () => {
  const code = fs.readFileSync(path.join(import.meta.dirname, 'Source/StageSimulator/Guide.h'), 'utf8')
  const app = [...code.matchAll(/^\t\t\{"(.*)", "(.*)", "(.*)"\},$/gm)].map(([, title, says, done]) => ({ title, says, done }))
  assert.deepEqual(app, STEPS.map(({ title, says, done = '' }, i) => ({ title, says: i === STEPS.length - 1 ? LAST_IN_APP : says, done })))
  assert.ok(code.includes(`GuideBack = "${BACK}";`))
  assert.match(code, new RegExp(`GuideCount = ${STEPS.length};`)); assert.match(code, /Moved = \.3;/)
})
test('a step is done once somebody has tried it', () => {
  const was = { eye: [0, 2, 10], look: [0, 2, 0], mode: 'stage', runner: 'demo' }
  assert.deepEqual([0, 1, 2, 3].map(step => hasDone(step, was, was)), [false, false, false, false])
  assert.ok(!hasDone(0, was, { ...was, eye: [0, 2, 10.1] })); assert.ok(hasDone(0, was, { ...was, eye: [1, 2, 10] })); assert.ok(hasDone(0, was, { ...was, look: [0, 3, 0] }))
  assert.ok(hasDone(1, was, { ...was, mode: 'dmx' })); assert.ok(!hasDone(1, was, { ...was, runner: 'live' }))
  assert.ok(hasDone(2, was, { ...was, runner: 'live' })); assert.ok(!hasDone(2, was, { ...was, mode: 'plan' }))
})
