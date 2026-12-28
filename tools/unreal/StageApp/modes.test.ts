// The app and the page have the same modes, tabs and four who can run the lights, and light data takes them at the same moments.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AWAY, createRunner, MODES, RUNNERS, TABS } from '../../../packages/viewer/src/modes.ts'
import { clang, program } from './Tests/processor.ts'

test('who runs the lights, in the app as on the page', { skip: !clang && 'needs clang++' }, t => {
  let seed = 7; const random = (below: number) => { seed = seed * 1103515245 + 12345 & 0x7fffffff; return (seed >> 8) % below }
  const runner = createRunner(() => {}), ids = RUNNERS.map(r => r.id), asked: string[] = [], page: string[] = []; let at = 0
  for (let i = 0; i < 5000; i++) {
    at += random(4) ? random(3) : random(90); const what = random(10) < 6 ? 3 : random(3), number = what === 0 ? random(4) : what === 2 ? random(2) : what === 3 ? random(3) : 0
    if (what === 0) runner.pick(ids[number]); else if (what === 1) runner.takeBack(); else if (what === 2) runner.takes = number > 0; else runner.data(number === 1, at, number === 2)
    asked.push(`${what} ${number} ${at}`); page.push(`${ids.indexOf(runner.now)} ${ids.indexOf(runner.before)} ${+runner.took}`)
  }
  assert.ok(new Set(page).size > 10)
  const [modes, tabs, runners, away, ...app] = program(t, 'modes').run([], asked.join('\n')).toString().trim().split('\n').map(line => line.trim())
  assert.deepEqual([modes, tabs, runners, away], [...[MODES, TABS, RUNNERS].map(all => all.map(one => one.name).join(' ')), String(AWAY)]); assert.deepEqual(app, page)
})
