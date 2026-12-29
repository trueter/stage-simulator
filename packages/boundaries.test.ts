// The rules that keep the engine an engine.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'

const sources = (dir: string) => fs.readdirSync(path.join(import.meta.dirname, dir, 'src'), { recursive: true, encoding: 'utf8' }).filter(f => f.endsWith('.ts')).map(f => ({ name: `${dir}/src/${f}`, text: fs.readFileSync(path.join(import.meta.dirname, dir, 'src', f), 'utf8') }))
const imports = (text: string) => [...text.matchAll(/(?<!')(?:from|import\(?)\s*'([^']+)'/g)].map(m => m[1])
const allowed: Record<string, string[]> = { core: [], lights: ['core'], renderer: ['core', 'lights'], viewer: ['core', 'lights', 'renderer'] }

/** Libraries from outside, each in the one file that knows it. */
const libraries: Record<string, string> = { 'viewer/src/reports-sentry.ts': '@sentry/browser' }

for (const [name, may] of Object.entries(allowed)) test(`${name} imports no event and no package above it`, () => {
  for (const f of sources(name)) for (const i of imports(f.text)) assert.ok(i.startsWith('./') || /^three($|\/)/.test(i) || may.some(p => i === `@stage/${p}`) || libraries[f.name] === i, `${f.name} imports ${i}`)
})
