import assert from 'node:assert/strict'
import path from 'node:path'
import { test } from 'node:test'
import { build } from 'vite'
import { differences, sources } from './bundled.ts'
import { PLACES } from './places.ts'

const here = import.meta.dirname, root = path.join(here, '../../..')

test('the list of what the app is made from has all the code that its data comes from', async () => {
  const known = sources(); assert.ok(known)
  // events are loaded by name while app.ts runs, so a bundler does not see them from there. The pages of the stages under Fun are only for the browser: the app has their models, see prepare.ts
  const entries = [path.join(here, 'app.ts'), ...['afrikaburn-2027', ...PLACES.map(p => p.event)].map(name => path.join(root, 'events', name, 'event.ts'))], used = new Set<string>()
  await build({ configFile: false, root, logLevel: 'silent', build: { write: false, ssr: true, rollupOptions: { input: entries, external: ['vite', /^\.\.\/.*\/page\.ts$/] } }, plugins: [{ name: 'list', moduleParsed({ id }) { const file = path.relative(root, id.split('?')[0]).replaceAll('\\', '/'); if (/^(packages|events|tools)\//.test(file) && !file.includes('node_modules')) used.add(file) } }] })
  assert.ok(used.has('packages/core/src/build.ts') && used.has('events/afrikaburn-2027/stages/why-not/stage.ts'), 'the bundler saw the code')
  assert.deepEqual([...used].filter(file => !(file in known)), [])
  for (const file of ['tools/unreal/StageSimulator/Source/StageSimulator/StageData.cpp', 'tools/unreal/StageSimulator/Shaders/Crowd.ush', 'tools/unreal/StageSimulator/StageBuilder/Scene/stage.glb', 'tools/unreal/StageSimulator/StageBuilder/Places/playground/stage.glb', 'events/prayer-grove/stages/prayer-tree/exports/pixel-positions.json', 'events/afrikaburn-2027/stages/why-not/exports/pixel-positions.json']) assert.ok(file in known, file)
  for (const file of Object.keys(known)) assert.doesNotMatch(file, /\.test\.ts$|\.md$|DefaultEngine\.ini$|\/reference\//)
})

test('a file that is new, changed or gone is a difference', () => {
  assert.deepEqual(differences({ a: '1', b: '1', c: '1' }, { a: '1', b: '2', d: '1' }), ['b', 'c', 'd'])
})
