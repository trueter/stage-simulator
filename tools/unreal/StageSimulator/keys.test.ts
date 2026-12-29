// The page and the app have the same keys. This reads the app's from its C++ and asks the page what it makes of each.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { VIEW_KEYS } from '../../../events/afrikaburn-2027/stages/why-not/stage.ts'
import { actionOf, helpRows, KEYS, LIVE_KEYS, WALK } from '../../../packages/viewer/src/keys.ts'

const code = fs.readFileSync(path.join(import.meta.dirname, 'Source/StageSimulator/StageOverlay.cpp'), 'utf8')
const between = (from: string, to: string) => { const a = code.indexOf(from), b = code.indexOf(to, a); assert.ok(a >= 0 && b > a, `${from} is not in StageOverlay.cpp`); return code.slice(a, b) }
const NAMES: Record<string, string> = { Comma: ',', Period: '.', SpaceBar: ' ', Up: 'arrowup', Down: 'arrowdown', Left: 'arrowleft', Right: 'arrowright' }
const named = (text: string) => [...new Set([...text.matchAll(/EKeys::(\w+)/g)].map(m => NAMES[m[1]] ?? m[1].toLowerCase()))].toSorted()
const down = between('FReply SStageOverlay::OnKeyDown', 'FReply SStageOverlay::OnKeyUp'), plain = down.slice(down.indexOf('Held.Add(Key)')), live = plain.slice(plain.indexOf('the hand is on the music'), plain.indexOf('Key == EKeys::H)'))

/** The browser needs these for its tabs, so the page has Alt instead. */
const APP_MODES = 'Control and 1, 2, 3 or 4'

test('the same keys on the page and in the app', () => {
  assert.deepEqual(named(live), Object.keys(LIVE_KEYS).toSorted())
  assert.deepEqual(named(plain.replace(live, '')), [...Object.keys(KEYS).filter(k => k !== '0'), 'escape'].toSorted())
  assert.deepEqual(named(between('void SStageOverlay::Steer()', '\n}')), Object.keys(WALK).toSorted())
  const accents = [...between('const int32 Accent = ', ';').matchAll(/EKeys::(\w) \? (\d)/g)]; assert.equal(accents.length, 4)
  for (const [, key, n] of accents) assert.deepEqual(actionOf({ key, code: `Key${key}`, shiftKey: true, ctrlKey: false, metaKey: false, altKey: false }, true), { do: 'accent', n: +n })
})
test('the same keys in both helps', () => {
  const app = [...between('Rows[] = {', '\n\t};').matchAll(/LOCTEXT\("(\w+)", "([^"]+)"\), LOCTEXT/g)].map(m => m[2]).filter(k => !k.startsWith('Control and') || k === APP_MODES).map(k => k === APP_MODES ? 'Alt and 1, 2, 3 or 4' : k) // the others are about the app itself
  const page = helpRows({ views: VIEW_KEYS.length, flight: true, live: { levels: 4, accents: 4 }, laser: true, plan: true, wiring: true, more: [] }, false).map(([key]) => key)
  assert.deepEqual(page.toSorted(), app.toSorted())
})
