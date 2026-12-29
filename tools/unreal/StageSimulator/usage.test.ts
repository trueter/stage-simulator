// The app and the page count the same things at the same moments.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createWatch, EVENTS, FRAMES, letter, USAGE, VALUES } from '../../../packages/viewer/src/usage.ts'
import { clang, program } from './Tests/processor.ts'

test('the app counts what the page counts', { skip: !clang && 'needs clang++' }, t => {
  let seed = 5; const random = (below: number) => { seed = seed * 1103515245 + 12345 & 0x7fffffff; return (seed >> 8) % below }
  const watch = createWatch({ mode: '0', who: '0', theme: '0', demo: false }), asked: string[] = [], page: string[] = []
  for (let i = 0; i < 60; i++) { const [mode, who, theme] = [random(3), random(4), random(3)].map(String), demo = i > 20 && !random(3); asked.push(`${mode} ${who} ${theme} ${+demo}`); page.push(watch({ mode, who, theme, demo }).map(([e, v]) => `${e}:${v},`).join('')) }
  assert.equal(page.filter(Boolean).join('').split(',').length - 1, 2 + 3 + 2 + 1, 'each thing once')
  const [token, address, frames, events, ...app] = program(t, 'usage').run([], asked.join('\n')).toString().replace(/\r?\n$/, '').split(/\r?\n/)
  assert.deepEqual([token, address, frames], [USAGE.token, USAGE.address, `${FRAMES.after} ${FRAMES.long}`]); assert.equal(events, Object.values(EVENTS).map(e => `${e}=${VALUES[e] ?? ''},`).join('')); assert.deepEqual(app, page)
})
test('a letter names nobody', () => {
  const { batch: [one] } = letter('phc_x', EVENTS.mode, { mode: 'DMX' }, { host: 'example.org', agent: 'Browser' }); assert.equal(one.distinct_id, '$posthog_cookieless')
  assert.deepEqual(one.properties, { mode: 'DMX', $cookieless_mode: true, $process_person_profile: false, $geoip_disable: true, $host: 'example.org', $raw_user_agent: 'Browser' })
})
test('no key of somebody\'s account is in the code', () => { assert.match(USAGE.token, /^(phc_\w+)?$/) })
