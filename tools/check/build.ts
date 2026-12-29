// Builds the page of every event, as `pnpm build <event>` does for one: node tools/check/build.ts
// `mise run check` and GitHub call this, because a loop over folders is written differently on Windows.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const root = path.join(import.meta.dirname, '../..')
const events = fs.readdirSync(path.join(root, 'events'), { withFileTypes: true }).filter(entry => entry.isDirectory() && fs.existsSync(path.join(root, 'events', entry.name, 'event.ts'))).map(entry => entry.name).sort()
for (const event of events) {
  const { status } = spawnSync(`pnpm build "${event}"`, { cwd: root, stdio: 'inherit', shell: true }) // on Windows pnpm is a script, which only a shell starts
  if (status !== 0) { console.error(`The page of ${event} was not built.`); process.exit(1) }
}
