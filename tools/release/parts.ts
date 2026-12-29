// What a release is made of. A release has a version such as 0.1.0, a tag v0.1.0 on main, and one file for each system.
export type System = 'Mac' | 'Windows'
export type Release = { id: number; tag_name: string; draft: boolean; prerelease: boolean; upload_url: string; html_url: string; assets: { id: number; name: string; state: string; browser_download_url?: string }[] }

/** The names stay the same in every release, so that the links in the README always lead to the newest one. */
export const FILES: Record<System, string> = { Mac: 'Stage-Simulator-Mac.zip', Windows: 'Stage-Simulator-Windows.zip' }
/** What Velopack calls the systems. The app reads the list of its kind from the newest releases, and finds in it what to load. */
export const CHANNELS: Record<System, string> = { Mac: 'osx', Windows: 'win' }
export const listOf = (system: System) => `releases.${CHANNELS[system]}.json`
export const systemOf = (platform: string): System | undefined => ({ darwin: 'Mac', win32: 'Windows' } as const)[platform as 'darwin']

/** 0.1.0 or v0.1.0, or nothing if it is neither. */
export const versionOf = (text: string) => /^v?((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*))$/.exec(text)?.[1]

export const has = (release: Release, system: System) => release.assets.some(a => a.name === FILES[system] && a.state === 'uploaded')
/** What an upload that broke off has left behind, whole files too. GitHub takes no second file with the same name. The file for people goes up last, so nothing counts without it. */
export const brokenOff = (release: Release, system: System, names: string[]) => has(release, system) ? [] : release.assets.filter(a => names.includes(a.name))
/** Every system has its file, so people may get it. Until then a release is marked as a pre-release, and the links lead to the one before. */
export const isComplete = (release: Release) => (Object.keys(FILES) as System[]).every(system => has(release, system))
const parts = (r: Release) => versionOf(r.tag_name)!.split('.').map(Number)
const newestFirst = (releases: Release[]) => releases.filter(r => !r.draft && versionOf(r.tag_name)).sort((a, b) => { const x = parts(a), y = parts(b); return y[0] - x[0] || y[1] - x[1] || y[2] - x[2] })
/** The release that still needs this system: only the newest one counts. */
export function waitingFor(system: System, releases: Release[]) {
  const [newest] = newestFirst(releases)
  return newest && !has(newest, system) ? newest : undefined
}
/** The public release before this version that an app can be updated from. An update from there loads only what has changed. */
export function releaseBefore(version: string, system: System, releases: Release[]) {
  const all = newestFirst([...releases.filter(r => versionOf(r.tag_name) !== version), { tag_name: version } as Release])
  return all.slice(all.findIndex(r => r.tag_name === version) + 1).find(r => !r.prerelease && r.assets.some(a => a.name === listOf(system) && a.state === 'uploaded'))
}
