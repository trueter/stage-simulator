// Packs the app with Velopack, so that it can replace itself with a newer version. Needs .NET 8 or newer, which Unreal brings.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { ReadableStream } from 'node:stream/web'
import { unzip, VELOPACK } from '../unreal/StageSimulator/velopack.ts'
import { CHANNELS, listOf } from './parts.ts'
import type { Release, System } from './parts.ts'

/** Never change it after a release: an app only takes updates with its own name. Not StageSimulator, because an installer would put the app into %LOCALAPPDATA%\<ID> and take that folder away again, and Unreal keeps the settings in StageSimulator there. */
const ID = 'StageSimulatorApp', TITLE = 'Stage Simulator', VPK_SHA256 = 'ac9be73846d9a7a76483f8684abd1503cd50703b992727429dcdc045589c5e08'

export async function sha256(file: string) { const hash = createHash('sha256'); for await (const part of fs.createReadStream(file)) hash.update(part); return hash.digest('hex') }

/** The packer, only this very file. Gives back the path of its program. */
async function fetchPacker(folder: string) {
  const program = path.join(folder, 'tools/net8.0/any/vpk.dll'), note = path.join(folder, 'version.txt')
  if (fs.existsSync(note) && fs.readFileSync(note, 'utf8') === VELOPACK) return program
  const answer = await fetch(`https://api.nuget.org/v3-flatcontainer/vpk/${VELOPACK}/vpk.${VELOPACK}.nupkg`); if (!answer.ok) throw new Error(`The packer of Velopack cannot be fetched: ${answer.status}`)
  const zip = Buffer.from(await answer.arrayBuffer()), hash = createHash('sha256').update(zip).digest('hex'); if (hash !== VPK_SHA256) throw new Error(`This is not the packer that was checked: sha256 ${hash}`)
  fs.rmSync(folder, { recursive: true, force: true })
  for (const [name, bytes] of unzip(zip)) if (!name.endsWith('/')) {
    const to = path.resolve(folder, name); if (!to.startsWith(path.resolve(folder) + path.sep)) throw new Error(`${name} would lie outside`)
    fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, bytes, { mode: 0o755 })
  }
  fs.writeFileSync(note, VELOPACK); return program // last, so that it is only there when all went well
}

/** Fetches the whole package of an earlier release, to find out what has changed since. */
export async function fetchBefore(release: Release, system: System, folder: string) {
  const address = (name: string) => release.assets.find(a => a.name === name)?.browser_download_url ?? (() => { throw new Error(`${release.tag_name} has no ${name}`) })()
  const get = async (name: string) => { const answer = await fetch(address(name)); if (!answer.ok || !answer.body) throw new Error(`GitHub says ${answer.status} to ${name}`); return answer }
  const { Assets } = await (await get(listOf(system))).json() as { Assets: { Version: string; Type: string; FileName: string; SHA256: string }[] }
  const its = Assets.find(a => a.Type === 'Full' && `v${a.Version}` === release.tag_name); if (!its || path.basename(its.FileName) !== its.FileName) throw new Error(`${release.tag_name} has no whole package for ${system}`)
  const file = path.join(folder, its.FileName), hash = createHash('sha256'); fs.mkdirSync(folder, { recursive: true })
  await pipeline(Readable.fromWeb((await get(its.FileName)).body as ReadableStream), new Transform({ transform(part, _, next) { hash.update(part); next(null, part) } }), fs.createWriteStream(file))
  if (hash.digest('hex').toUpperCase() !== its.SHA256.toUpperCase()) throw new Error(`${its.FileName} did not arrive whole`)
  return its.FileName
}

/** Packs a folder, or an app of macOS, into out. Gives back the files that the app looks for in a release, and the zip that has the app as people get it. */
export async function pack({ system, version, from, program, out, tools, dotnet, icon }: { system: System; version: string; from: string; program: string; out: string; tools: string; dotnet: string; icon?: string }) {
  const vpk = await fetchPacker(path.join(tools, 'vpk')), before = new Set(fs.existsSync(out) ? fs.readdirSync(out) : [])
  const words = [vpk, system === 'Mac' ? '[osx]' : '[win]', 'pack', '-y', '--packId', ID, '--packTitle', TITLE, '--packVersion', version, '--packDir', from, '--mainExe', program, '--outputDir', out, '--noInst',
    ...system === 'Mac' ? ['--runtime', 'osx-arm64', '--signAppIdentity', '-', '--signDisableDeep', '--signEntitlements', path.join(import.meta.dirname, 'app.entitlements')] : ['--runtime', 'win-x64', '--shortcuts', 'None'], ...icon ? ['--icon', icon] : []]
  const { status, error } = spawnSync(dotnet, words, { stdio: ['ignore', 'inherit', 'inherit'], env: { ...process.env, DOTNET_ROLL_FORWARD: 'Major' } })
  if (error || status !== 0) throw new Error(`The packer ended with ${error?.message ?? status}`)
  const made = fs.readdirSync(out).filter(name => !before.has(name)), portable = made.find(name => name.endsWith('-Portable.zip')), updates = [...made.filter(name => name.startsWith(`${ID}-${version}-`) && name.endsWith('.nupkg')), listOf(system)]
  if (!portable || !updates.some(name => name.endsWith('-full.nupkg')) || !made.includes(listOf(system))) throw new Error(`The packer made only ${made.join(', ')}`)
  return { portable: path.join(out, portable), updates: updates.map(name => path.join(out, name)), channel: CHANNELS[system] }
}
