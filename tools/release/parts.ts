// What a release is made of. A release has a version such as 0.1.0, a tag v0.1.0 on main, and one file for each system.
export type System = 'Mac' | 'Windows';
export type Release = { id: number; tag_name: string; draft: boolean; prerelease: boolean; upload_url: string; html_url: string; assets: { id: number; name: string; state: string }[] };

/** The names stay the same in every release, so that the links in the README always lead to the newest one. */
export const FILES: Record<System, string> = { Mac: 'Why-Not-Stage-Mac.zip', Windows: 'Why-Not-Stage-Windows.zip' };
export const systemOf = (platform: string): System | undefined => ({ darwin: 'Mac', win32: 'Windows' } as const)[platform as 'darwin'];

/** 0.1.0 or v0.1.0, or nothing if it is neither. */
export const versionOf = (text: string) => /^v?((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*))$/.exec(text)?.[1];

export const has = (release: Release, system: System) => release.assets.some(a => a.name === FILES[system] && a.state === 'uploaded');
/** What an upload that broke off has left behind. GitHub takes no second file with the same name. */
export const brokenOff = (release: Release, system: System) => release.assets.filter(a => a.name === FILES[system] && a.state !== 'uploaded');
/** Every system has its file, so people may get it. Until then a release is marked as a pre-release, and the links lead to the one before. */
export const isComplete = (release: Release) => (Object.keys(FILES) as System[]).every(system => has(release, system));
/** The release that still needs this system: only the newest one counts. */
export function waitingFor(system: System, releases: Release[]) {
  const parts = (r: Release) => versionOf(r.tag_name)!.split('.').map(Number);
  const [newest] = releases.filter(r => !r.draft && versionOf(r.tag_name)).sort((a, b) => { const x = parts(a), y = parts(b); return y[0] - x[0] || y[1] - x[1] || y[2] - x[2]; });
  return newest && !has(newest, system) ? newest : undefined;
}
