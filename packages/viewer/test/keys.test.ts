import assert from 'node:assert/strict'
import { test } from 'node:test'
import { actionOf, helpRows } from '../src/keys.ts'

const press = (key: string, code = '', held: Partial<Record<'shiftKey' | 'ctrlKey' | 'metaKey' | 'altKey', boolean>> = {}) => ({ key, code, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, ...held })

test('H opens the help, also as a capital', () => {
  assert.deepEqual(actionOf(press('h'), false), { do: 'help' }); assert.deepEqual(actionOf(press('H', 'KeyH', { shiftKey: true }), false), { do: 'help' })
})
test('Z hides everything but the picture, also while somebody plays', () => {
  for (const playing of [false, true]) assert.deepEqual(actionOf(press('z', 'KeyZ'), playing), { do: 'bare' })
  assert.equal(actionOf(press('z', 'KeyZ', { metaKey: true }), false), null)
})
test('digits are views, also on a keyboard that needs Shift for them', () => {
  assert.deepEqual(actionOf(press('1', 'Digit1'), false), { do: 'view', n: 0 }); assert.deepEqual(actionOf(press('ç', 'Digit9'), false), { do: 'view', n: 8 }); assert.deepEqual(actionOf(press('0', 'Numpad0'), false), { do: 'home' })
})
test('the keys for playing live count only while somebody plays', () => {
  assert.equal(actionOf(press('j'), false), null); assert.deepEqual(actionOf(press('j'), true), { do: 'tap' })
  const shift = { shiftKey: true }
  assert.deepEqual(actionOf(press('!', 'Digit1', shift), true), { do: 'level', n: 0 }); assert.deepEqual(actionOf(press('=', 'Digit0', shift), true), { do: 'safe' })
  assert.deepEqual(actionOf(press('W', 'KeyW', shift), true), { do: 'accent', n: 1 }); assert.deepEqual(actionOf(press('W', 'KeyW', shift), false), { do: 'walk', key: 'w' }); assert.deepEqual(actionOf(press('w', 'KeyW'), true), { do: 'walk', key: 'w' })
})
test('Control, Command and Alt belong to the browser', () => {
  for (const held of ['ctrlKey', 'metaKey', 'altKey'] as const) assert.equal(actionOf(press('l', 'KeyL', { [held]: true }), true), null)
})
test('Alt and a digit is a mode, also where the key then writes another sign. With Control as well it is AltGr, which writes', () => {
  assert.deepEqual(actionOf(press('¡', 'Digit1', { altKey: true }), true), { do: 'mode', n: 0 }); assert.deepEqual(actionOf(press('3', 'Digit3', { altKey: true }), false), { do: 'mode', n: 2 })
  assert.equal(actionOf(press('5', 'Digit5', { altKey: true }), false), null); assert.equal(actionOf(press('2', 'Digit2', { altKey: true, ctrlKey: true }), false), null); assert.equal(actionOf(press('1', 'Digit1', { metaKey: true }), false), null)
})
test('the help names only what the stage has', () => {
  const keys = helpRows({ views: 0, flight: false, live: null, laser: false, plan: false, wiring: false, more: [['1 to 6', 'Play the drums']] }, false).map(([key]) => key)
  assert.ok(keys.includes('H') && keys.includes('1 to 6') && keys.includes('Alt and drag')); assert.ok(!keys.some(k => ['L', 'Space'].includes(k) || k.startsWith('J')))
})
