// The app and the page send the same things with an error report, and none of somebody's folders.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { framesStep, REPORTS, TAGS, withoutPaths } from '../../../packages/viewer/src/reports.ts'
import { clang, program } from './Tests/processor.ts'

test('the app reports what the page reports', { skip: !clang && 'needs clang++' }, t => {
  const lines = ['Cannot open /Users/somebody/My Songs/a.mp3', 'C:\\Users\\somebody\\a (b) is gone', 'the file "~/x y" and \'\\\\server\\z\' too', 'and/or 3/4, 12:30, a:b', '/at the start', '']
  const [address, tags, steps, ...rest] = program(t, 'reports').run([], `${lines.join('\n')}\n`).toString().replaceAll('\r', '').split('\n')
  assert.equal(address, REPORTS.app); assert.equal(tags.trim(), TAGS.join(' ')); assert.equal(steps, [0, 19.9, 20, 39.9, 40, 59.9, 60, 120].map(f => `${framesStep(f)},`).join(''))
  assert.deepEqual(rest.slice(0, lines.length), lines.map(withoutPaths)); assert.doesNotMatch(rest.join('\n'), /somebody|server/)
})
test('the app names everything that the page names', () => {
  const code = fs.readFileSync(path.join(import.meta.dirname, 'Source/StageSimulator/StageReports.cpp'), 'utf8'), named = new Set([...code.matchAll(/Tag\(TEXT\("(\w+)"\)/g)].map(m => m[1])); for (const tag of TAGS) assert.ok(named.has(tag), tag)
})
test('an address of Sentry has no secret part', () => { for (const address of Object.values(REPORTS)) assert.match(address, /^(https:\/\/\w+@\w+\.ingest\.de\.sentry\.io\/\d+)?$/) })
