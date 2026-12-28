import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AWAY, createRunner } from '../src/modes.ts'

const start = () => { const heard: string[] = [], r = createRunner((now, was) => { heard.push(`${was} ${now}`) }); return { r, heard } }

test('light data takes the lights by itself, and Take back returns them', () => {
  const { r, heard } = start(); r.pick('auto'); r.data(true, 0); assert.deepEqual([r.now, r.before, r.took], ['mad', 'auto', true])
  r.takeBack(); assert.deepEqual([r.now, r.took], ['auto', false]); r.data(true, 1); assert.equal(r.now, 'auto', 'data that goes on arriving does not take them again'); assert.deepEqual(heard, ['demo auto', 'auto mad', 'mad auto'])
})
test('a short gap in the data does not take the lights from a hand, a long one lets new data in', () => {
  const { r } = start(); r.data(true, 0); r.pick('live'); r.data(false, 10, false); r.data(true, 12); assert.equal(r.now, 'live')
  r.data(false, 20, false); r.data(true, 20 + AWAY); assert.equal(r.now, 'mad')
})
test('the last light stays while the data is only quiet, and the one before comes back when it is over', () => {
  const { r } = start(); r.pick('live'); r.data(true, 0); r.data(false, 5, false); assert.equal(r.now, 'mad'); r.data(false, 9); assert.deepEqual([r.now, r.took], ['live', false])
})
test('whoever picks MadMapper keeps it, also while nothing arrives', () => {
  const { r } = start(); r.pick('mad'); r.data(true, 0); r.data(false, 5); assert.equal(r.now, 'mad')
})
test('data does not take the lights when that is switched off', () => {
  const { r } = start(); r.takes = false; r.data(true, 0); assert.equal(r.now, 'demo'); r.takes = true; r.data(true, 1); assert.equal(r.now, 'mad')
})
