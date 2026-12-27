import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Opening } from '@stage/core'
import { createOpening } from '../src/opening.ts'
import type { Eye } from '../src/opening.ts'

const plan: Opening = { long: 3, light: (_, t) => t / 3, tent: [1, 2], laser: [2, 3], quick: 2, arrives: { seconds: 6, dark: 1, from: { at: [20, 9, 50], look: [0, 7, 0], fov: 40 }, by: { at: [0, 4, 20], look: [0, 3, 0] } } }
const home: Eye = { at: [0, 2, 8], look: [0, 2, -2], fov: 58 }
function stage() { let eye = home; const says: boolean[] = [], opening = createOpening({ plan, eye: () => eye, put: e => { eye = e }, changed: on => { says.push(on) } }); return { opening, says, eye: () => eye } }

test('the first time it arrives from the plain and ends in the view', () => {
  const { opening, says, eye } = stage(); opening.play(true); assert.deepEqual(eye(), plan.arrives.from); assert.equal(opening.light!.t, 0)
  opening.step(3); assert.equal(opening.light!.t, 2); assert.ok(eye().at[2] < 50 && eye().at[2] > 8); opening.step(3.1); assert.equal(opening.on, false); assert.equal(opening.light, null); assert.deepEqual(eye(), home); assert.deepEqual(says, [true, false])
})

test('later only the lights come on, in the same view', () => {
  const { opening, eye } = stage(); opening.play(false); assert.ok(Math.abs(eye().at[2] - 9) < 1e-9); opening.step(1); assert.equal(opening.light!.t, 1.5); opening.step(1); assert.deepEqual(eye(), home); assert.ok(!opening.on)
})

test('whoever skips it is there at once, and a view that somebody picks keeps the camera', () => {
  const { opening, says, eye } = stage(); opening.play(true); opening.step(1); opening.end(); assert.deepEqual(eye(), home); opening.end(); assert.deepEqual(says, [true, false])
  opening.play(true); opening.step(1); const was = eye(); opening.end(false); assert.equal(eye(), was)
})
