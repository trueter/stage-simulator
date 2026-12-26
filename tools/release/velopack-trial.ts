// The trial: packs the app that is in App twice, as 0.1.8 and 0.1.9, so that one can be updated to the other. Uses folders of its own only.
//   node tools/release/velopack-trial.ts <dotnet> <work folder>
import { spawnSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { unzip, VELOPACK } from '../unreal/StageApp/velopack.ts'

const [dotnet, work] = process.argv.slice(2), mac = process.platform === 'darwin'; if (!dotnet || !work) throw new Error('node tools/release/velopack-trial.ts <dotnet> <work folder>')
const app = path.join(import.meta.dirname, '../unreal/StageApp/App', mac ? 'Why Not Stage.app' : 'Why Not Stage'), out = path.resolve(work, 'releases'), copy = path.resolve(work, mac ? 'Why Not Stage.app' : 'app'), tool = path.resolve(work, 'vpk')
if (!fs.existsSync(tool)) {
  const answer = await fetch(`https://api.nuget.org/v3-flatcontainer/vpk/${VELOPACK}/vpk.${VELOPACK}.nupkg`), zip = Buffer.from(await answer.arrayBuffer())
  if (createHash('sha256').update(zip).digest('hex') !== 'ac9be73846d9a7a76483f8684abd1503cd50703b992727429dcdc045589c5e08') throw new Error('This is not the vpk that was checked')
  for (const [name, bytes] of unzip(zip)) if (!name.endsWith('/')) { const to = path.resolve(tool, name); if (!to.startsWith(tool + path.sep)) throw new Error(name); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, bytes, { mode: 0o755 }) }
}
const run = (program: string, words: string[]) => { const { status } = spawnSync(program, words, { stdio: 'inherit', env: { ...process.env, DOTNET_ROLL_FORWARD: 'Major' } }); if (status !== 0) throw new Error(`${program} ended with ${status}`) }
const dll = ['net10.0', 'net9.0', 'net8.0'].map(net => path.join(tool, 'tools', net, 'any', 'vpk.dll')).find(file => fs.existsSync(file))!
for (const version of ['0.1.8', '0.1.9']) {
  fs.rmSync(copy, { recursive: true, force: true }); if (mac) run('ditto', [app, copy]); else fs.cpSync(app, copy, { recursive: true })
  fs.writeFileSync(path.join(copy, mac ? 'Contents/Resources/trial.bin' : 'trial.bin'), Buffer.concat([Buffer.from(version), randomBytes(1e6)])) // so that the two differ
  run(dotnet, [dll, 'pack', '-y', '--packId', 'WhyNotStageTrial', '--packTitle', 'Why Not Stage trial', '--packVersion', version, '--packDir', copy, '--outputDir', out,
    ...mac ? ['--mainExe', process.env.STAGE_EXE!, '--runtime', 'osx-arm64', '--noInst', ...process.env.STAGE_SIGN ? ['--signAppIdentity', process.env.STAGE_SIGN, '--signDisableDeep', '--signEntitlements', path.join(import.meta.dirname, '../unreal/StageApp/Build/Mac/Resources/App.entitlements')] : []] : ['--mainExe', 'StageApp.exe', '--runtime', 'win-x64', '--shortcuts', 'None']])
  if (version === '0.1.8') for (const name of fs.readdirSync(out)) if (name.includes('Portable')) fs.copyFileSync(path.join(out, name), path.resolve(work, 'installed-0.1.8.zip'))
}
console.log(fs.readdirSync(out).map(name => `${name} ${fs.statSync(path.join(out, name)).size}`).join('\n'))
