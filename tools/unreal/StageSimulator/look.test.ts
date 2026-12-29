// The page and the app have the same colours. This reads the app's from its C++ and the page's from its CSS.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { LOOK } from '../../../packages/viewer/src/look.ts'

const here = import.meta.dirname, source = path.join(here, 'Source/StageSimulator')
const read = (file: string) => fs.readFileSync(file, 'utf8')

test('the app has the colours of the page', () => {
  const app = Object.fromEntries([...read(path.join(source, 'StageStyle.h')).matchAll(/FLinearColor (\w+) = Of\(0x([0-9a-f]{6})\)/g)].map(([, name, hex]) => [name[0].toLowerCase() + name.slice(1), `#${hex}`]))
  assert.deepEqual(app, { ...LOOK })
})
test('the variables of the page have the colours', () => {
  const root = /:root\{([^}]*)\}/.exec(read(path.join(here, '../../../packages/viewer/src/page.css')))![1]
  for (const [name, colour] of Object.entries(LOOK)) assert.ok(root.split(';').includes(`--${name.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}:${colour}`), name)
})
test('the letters of the app are there, with their license', () => {
  const its = fs.readdirSync(path.join(here, 'Fonts')).toSorted(); assert.deepEqual(its, ['FamiljenGrotesk-500.ttf', 'FamiljenGrotesk-700.ttf', 'OFL-Sriracha.txt', 'OFL.txt', 'Sriracha-Regular.ttf'])
})
