// Uploads what Sentry needs to turn a crash of the app into lines of our code. release.ts does it before a version is public, and only on the computer that built it, because every build is different.
//   node tools/release/symbols.ts          uploads. Needs SENTRY_AUTH_TOKEN, a token of the organization that may only upload, and SENTRY_ORG
//   node tools/release/symbols.ts look     only says what it would upload
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { PLUGIN, uploader } from '../unreal/StageSimulator/sentry.ts'

/** The project in Sentry, by its short name. */
export const PROJECT = 'app'
const binaries = path.join(import.meta.dirname, '../unreal/StageSimulator/Binaries', process.platform === 'darwin' ? 'Mac' : 'Win64')
/** The app's own files in there, not those of Unreal's editor. */
export const ours = (names: string[]) => names.filter(name => /^StageSimulator(?!Editor)[\w-]*(?:\.dSYM|\.pdb|\.exe|\.app)?$/.test(name))
/** What is missing before anything can be uploaded, or nothing. */
export const missing = () => ['SENTRY_AUTH_TOKEN', 'SENTRY_ORG'].filter(name => !process.env[name])

export function uploadSymbols(only: 'look' | 'send' = 'send') {
  const files = fs.existsSync(binaries) ? ours(fs.readdirSync(binaries)) : [], program = path.join(PLUGIN, uploader())
  if (!fs.existsSync(program)) return 'Sentry\'s plugin is not there: node tools/unreal/StageSimulator/sentry.ts'
  if (!files.some(name => /\.(dSYM|pdb)$/.test(name))) return `There are no debug symbols in ${binaries}, so crashes of this build could not be read.`
  if (only === 'send' && missing().length) return `Not set: ${missing().join(' and ')}`
  const { status } = spawnSync(program, ['debug-files', 'upload', ...only === 'look' ? ['--no-upload'] : ['--wait'], ...files.map(name => path.join(binaries, name))], { stdio: 'inherit', env: { ...process.env, SENTRY_PROJECT: PROJECT, SENTRY_CLI_NO_TELEMETRY: '1' } }) // it would tell Sentry about its own use
  return status === 0 ? undefined : 'Sentry did not take the debug symbols.'
}
if (import.meta.main) { const problem = uploadSymbols(process.argv[2] === 'look' ? 'look' : 'send'); if (problem) { console.error(problem); process.exit(1) } }
