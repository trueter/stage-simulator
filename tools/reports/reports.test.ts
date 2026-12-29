import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clean } from '../../packages/viewer/src/reports-sentry.ts'
import { createGate, framesStep, maker, tidy } from '../../packages/viewer/src/reports.ts'
import { ours } from '../release/symbols.ts'
import { isWanted } from '../unreal/StageSimulator/sentry.ts'
import { holds, parts } from './listen.ts'

test('a report has no folders, addresses or what follows a page\'s address', () => {
  assert.equal(tidy('Cannot read /Users/somebody/My Songs/a.mp3'), 'Cannot read <path>'); assert.equal(tidy('no C:\\Users\\somebody\\x "or" \'~/y\''), 'no <path>"or" \'<path>\'')
  assert.equal(tidy('at https://example.org/a.js?name=x#y failed'), 'at https://example.org/a.js failed'); assert.equal(tidy('no answer from 192.168.1.20:5568'), 'no answer from <address>:5568'); assert.equal(tidy('a/b and 3/4 stay'), 'a/b and 3/4 stay')
})
test('each error once, and only a few', () => { const gate = createGate(2); assert.deepEqual(['a', 'a', 'b', 'c', 'b'].map(gate), [true, false, true, false, false]) })
test('what Sentry\'s library adds is taken out', () => {
  const left = clean({ type: undefined, exception: { values: [{ type: 'Error', value: 'in /home/x', stacktrace: { frames: [{ filename: 'https://example.org/a.js?who=me' }] } }] }, tags: { mode: 'DMX' }, user: { id: '1' }, request: { url: 'https://example.org/?who=me' }, contexts: { culture: { timezone: 'Europe/Berlin' } }, breadcrumbs: [{ message: 'click' }], extra: { a: 1 }, server_name: 'x' })
  assert.deepEqual(Object.entries(left).filter(([, value]) => value !== undefined).map(([key]) => key).toSorted(), ['exception', 'tags']); assert.doesNotMatch(JSON.stringify(left), /home|who|Berlin/)
})
test('steps instead of exact numbers', () => { assert.deepEqual([0, 20, 59.9, 60].map(framesStep), ['under 20', '20 to 40', '40 to 60', '60 or more']); assert.deepEqual(['ANGLE (Apple, ANGLE Metal Renderer: Apple M4)', 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4080 Direct3D11)', 'AMD Radeon', 'Adreno (TM) 750', '?'].map(maker), ['Apple', 'NVIDIA', 'AMD', 'Qualcomm', 'other']) })
test('only what the app needs of Sentry\'s plugin', () => {
  const T = 'Source/ThirdParty'; for (const yes of ['Sentry.uplugin', 'LICENSE', 'Source/Sentry/Sentry.Build.cs', `${T}/Mac/Cocoa/bin/SentryObjC.dylib`, `${T}/Win64/Crashpad/bin/crashpad_handler.exe`, `${T}/CLI/sentry-windows-x64.exe`]) assert.equal(isWanted(yes, 'win32'), true, yes)
  for (const no of ['Source/', `${T}/Android/a.aar`, `${T}/LinuxArm64/x`, `${T}/Win64/Sentry.CrashReporter.exe`, `${T}/Mac/Native/x`, `${T}/CLI/sentry-darwin-arm64`]) assert.equal(isWanted(no, 'win32'), false, no)
  assert.deepEqual(ours(['StageSimulator-Win64-Shipping.exe', 'StageSimulator-Win64-Shipping.pdb', 'StageSimulatorEditor.pdb', 'StageSimulator.dSYM', 'StageSimulator.target', 'UnrealEditor-StageSimulator.pdb']), ['StageSimulator-Win64-Shipping.exe', 'StageSimulator-Win64-Shipping.pdb', 'StageSimulator.dSYM'])
})
test('the stand-in for Sentry reads a letter', () => {
  const letter = Buffer.from('{"dsn":"x"}\n{"type":"event"}\n{"a":1}\n{"type":"attachment","length":3,"filename":"b"}\n1\n2\n{"type":"event","length":2}\n{}')
  assert.deepEqual(parts(letter).map(p => [p.type, p.name, p.body.toString()]), [['event', undefined, '{"a":1}'], ['attachment', 'b', '1\n2'], ['event', undefined, '{}']])
  assert.deepEqual(holds(Buffer.from('C:\\Users\\somebody', 'utf16le'), ['somebody', 'else']), ['somebody'])
})
