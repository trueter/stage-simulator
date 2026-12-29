// Fetches Sentry's plugin for Unreal, which reports crashes when somebody has said yes. Its own releases are the only source, and only this very file counts. Without it the app is the same, but reports nothing.
//   node sentry.ts            into Plugins/Sentry. Does nothing if it is there already
//   node sentry.ts remove     takes it away again
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { unzip } from './velopack.ts'

/** This one has no package for Unreal 5.9 yet, only one for all versions. When a newer one has, take that. */
export const SENTRY = '1.29.0'
const SHA256 = 'ba6c85ad4be2713d8d29b7f9f03d105979ca75b788cf048b37e668f61ff1e64b'
export const PLUGIN = path.join(import.meta.dirname, 'Plugins', 'Sentry')
/** Of 1 GB only what the app is built from, and the program that uploads debug symbols. Not other systems, the experimental way to catch crashes, and Sentry's own window after a crash. */
const CLI = { darwin: 'sentry-darwin-arm64', win32: 'sentry-windows-x64.exe', linux: 'sentry-linux-x64' } as Partial<Record<NodeJS.Platform, string>>
export const uploader = (platform = process.platform) => `Source/ThirdParty/CLI/${CLI[platform] ?? 'none'}`
export const isWanted = (name: string, platform = process.platform) => !/\/$|^Source\/ThirdParty\/(?:(?:Android|IOS|Linux|LinuxArm64|WinArm64|CLI)\/|(?:Mac|Win64)\/(?:Native\/|Sentry\.CrashReporter))/.test(name) || name === uploader(platform)

export async function fetchSentry(folder = PLUGIN) {
  const note = path.join(folder, 'version.txt'); if (fs.existsSync(note) && fs.readFileSync(note, 'utf8') === SENTRY) return folder
  const answer = await fetch(`https://github.com/getsentry/sentry-unreal/releases/download/${SENTRY}/sentry-unreal-${SENTRY}.zip`); if (!answer.ok) throw new Error(`Sentry's plugin cannot be fetched: GitHub answers with ${answer.status}`)
  const zip = Buffer.from(await answer.arrayBuffer()), hash = createHash('sha256').update(zip).digest('hex'); if (hash !== SHA256) throw new Error(`This is not the plugin of Sentry that was checked: sha256 ${hash}`)
  fs.rmSync(folder, { recursive: true, force: true })
  for (const [name, data] of unzip(zip, name => isWanted(name))) {
    const file = path.resolve(folder, name); if (!file.startsWith(path.resolve(folder) + path.sep)) throw new Error(`${name} would be outside of the folder`)
    fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, data)
  }
  if (process.platform !== 'win32') fs.chmodSync(path.join(folder, uploader()), 0o755)
  fs.writeFileSync(note, SENTRY); return folder // last, so that it is only there when all went well
}
if (import.meta.main) { if (process.argv[2] === 'remove') fs.rmSync(PLUGIN, { recursive: true, force: true }); else console.log(await fetchSentry()) }
