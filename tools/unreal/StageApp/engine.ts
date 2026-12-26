// Finds Unreal Engine 5.9 on this computer, and the .NET that it brings.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const mac = process.platform === 'darwin'
/** The folder Engine: the one in UNREAL_ENGINE, otherwise where the Epic Games Launcher has put it. */
export function findEngine() {
  const places = [process.env.UNREAL_ENGINE ?? '']
  if (mac) for (const place of ['/Users/Shared/Epic Games', path.join(os.homedir(), 'dev/unreal')]) places.push(path.join(place, 'UE_5.9/Engine')) // as in app.sh
  else {
    try { // the list of the Epic Games Launcher until version 20
      const { InstallationList } = JSON.parse(fs.readFileSync(path.join(process.env.ProgramData || 'C:\\ProgramData', 'Epic', 'UnrealEngineLauncher', 'LauncherInstalled.dat'), 'utf8'))
      for (const { AppName, InstallLocation } of InstallationList) if (AppName === 'UE_5.9') places.push(path.join(InstallLocation, 'Engine'))
    } catch { /* no such launcher here */ }
    let last: { complete?: boolean; dir: string } | undefined
    try { // the one of its successor: a line for each installation, the last one counts
      const lines = fs.readFileSync(path.join(process.env.LOCALAPPDATA ?? '', 'com.epicgames.eglv2', 'installations.jsonl'), 'utf8').split(/\r?\n/).filter(Boolean)
      last = lines.map(line => JSON.parse(line)).findLast(({ artifactId }) => artifactId === 'UE_5.9')
    } catch { /* no such launcher here */ }
    if (last?.complete) places.push(path.join(last.dir, 'Engine')); else if (last && !process.env.UNREAL_ENGINE) throw new Error('The Epic Games Launcher is still installing Unreal Engine 5.9.')
    places.push(path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Epic Games', 'UE_5.9', 'Engine'))
  }
  const engine = places.find(place => place && fs.existsSync(path.join(place, 'Binaries', mac ? 'Mac/UnrealEditor.app' : 'Win64/UnrealEditor.exe')))
  if (!engine) throw new Error('Unreal Engine 5.9 not found. Install it with the Epic Games Launcher, or put the path of its folder Engine in UNREAL_ENGINE.')
  return engine
}

/** Unreal builds itself with .NET, in a folder with its version, such as 8.0.300. STAGE_DOTNET names another one. */
export function findDotnet() {
  if (process.env.STAGE_DOTNET) return process.env.STAGE_DOTNET
  const all = path.join(findEngine(), 'Binaries', 'ThirdParty', 'DotNet'), its = mac ? (process.arch === 'arm64' ? 'mac-arm64/dotnet' : 'mac-x64/dotnet') : 'win-x64/dotnet.exe'
  const found = (fs.existsSync(all) ? fs.readdirSync(all) : []).sort((a, b) => b.localeCompare(a, 'en', { numeric: true })).map(version => path.join(all, version, its)).find(file => fs.existsSync(file))
  if (!found) throw new Error(`Unreal has no .NET in ${all}. Put the path of the program dotnet, version 8 or newer, in STAGE_DOTNET.`)
  return found
}
