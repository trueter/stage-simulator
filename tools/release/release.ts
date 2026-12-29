// Builds the app for this computer's system and adds it to a release on GitHub. Run it once on a Mac and once on a Windows PC.
//   node tools/release/release.ts          the newest release that has no file for this system yet, or nothing
//   node tools/release/release.ts 0.1.0    this one
//   node tools/release/release.ts 0.1.0 build     only builds and packs it, to try it out first
//   node tools/release/release.ts 0.1.0 upload    uploads what build has packed
//   node tools/release/release.ts 0.1.0 try       builds and packs the code that is in this folder, tag or not, under this number. It cannot be uploaded
// With mise: mise exec -- node tools/release/release.ts
// It changes to the tag, so give it a folder of its own: git worktree add --detach ../stage-release origin/main
// It needs what the app needs to be built, see tools/unreal/StageSimulator/README.md, and a GitHub login that may write to the repo: GITHUB_TOKEN, gh, or the one git uses.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { REPORTS } from '../../packages/viewer/src/reports.ts'
import { findDotnet } from '../unreal/StageSimulator/engine.ts'
import { fetchBefore, pack, sha256 } from './pack.ts'
import { missing, uploadSymbols } from './symbols.ts'
import { upload } from './upload.ts'
import { brokenOff, FILES, has, isComplete, releaseBefore, systemOf, versionOf, waitingFor } from './parts.ts'
import type { Release } from './parts.ts'

const TAR = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32/tar.exe') // Windows brings one that reads and writes zip files
const REPO = 'trueter/stage-simulator', here = import.meta.dirname, root = path.join(here, '../..'), app = path.join(root, 'tools/unreal/StageSimulator')
function stop(why: string): never { console.error(why); process.exit(1) }

function run(program: string, words: string[], { env, input }: { env?: NodeJS.ProcessEnv; input?: string } = {}) {
  const { status, stdout, error } = spawnSync(program, words, { cwd: root, encoding: 'utf8', input, stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'ignore'], env: { ...process.env, ...env } })
  return !error && status === 0 ? stdout.trim() : undefined
}
const git = (...words: string[]) => run('git', words) ?? stop(`git ${words.join(' ')} failed.`)
/** Like run, but shows what the program says, and stops if it fails. */
function show(program: string, words: string[], options: { env?: NodeJS.ProcessEnv; shell?: boolean } = {}) {
  const { status } = spawnSync(program, words, { cwd: root, stdio: ['ignore', 'inherit', 'inherit'], shell: options.shell, env: { ...process.env, ...options.env } })
  if (status !== 0) stop(`${program} ${words.join(' ')} failed.`)
}

function login() {
  const token = process.env.GITHUB_TOKEN || run('gh', ['auth', 'token']) || run('git', ['credential', 'fill'], { input: 'protocol=https\nhost=github.com\n\n', env: { GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' } })?.match(/^password=(.+)$/m)?.[1]
  return token ?? stop('No GitHub login found. Sign in with `gh auth login`, or put a token into GITHUB_TOKEN.')
}
async function github<T>(where: string, token?: string, method = 'GET', body?: string): Promise<T> {
  const answer = await fetch(new URL(where, `https://api.github.com/repos/${REPO}/`), { method, body, headers: { accept: 'application/vnd.github+json', ...token && { authorization: `Bearer ${token}` }, ...body !== undefined && { 'content-type': 'application/json' } } })
  if (!answer.ok) stop(`GitHub says ${answer.status} to ${method} ${where}: ${(await answer.text()).slice(0, 300)}`)
  return (answer.status === 204 ? undefined : await answer.json()) as T
}

const [wanted, how] = process.argv.slice(2), system = systemOf(process.platform) ?? stop('The app can be built on a Mac or on Windows.')
if (wanted && !versionOf(wanted) || how && !['build', 'upload', 'try'].includes(how)) stop('node tools/release/release.ts [version such as 0.1.0] [build, upload or try]')
let release: Release | undefined
const releases = await github<Release[]>('releases?per_page=30')
if (how !== 'build' && how !== 'try') {
  release = wanted ? releases.find(r => versionOf(r.tag_name) === versionOf(wanted)) : waitingFor(system, releases)
  if (!release) { if (wanted) stop(`There is no release ${wanted} yet. README.md says how to make one.`); console.log('Nothing to build.'); process.exit() }
  if (has(release, system)) stop(`${wanted} already has its file for ${system}. Take it away on GitHub first if it has to be replaced.`)
}
const token = release && login(), version = versionOf(release?.tag_name ?? wanted)!, tag = `v${version}` // the login is checked before the long build
if (release && REPORTS.app && missing().length) stop(`Not set: ${missing().join(' and ')}. Crashes of this version could not be read in Sentry. See "Make a release" in README.md.`)
const name = 'Stage Simulator', folder = path.join(app, 'Saved/Release'), inside = path.join(folder, name), packages = path.join(folder, 'Packages'), zip = path.join(folder, FILES[system]), note = path.join(folder, 'packed.json')

if (how !== 'upload') {
  const dotnet = findDotnet() // before the long build too
  if (how !== 'try') {
    if (run('git', ['symbolic-ref', '-q', 'HEAD'])) stop('This folder is on a branch. Use a folder of its own for releases: git worktree add --detach ../stage-release origin/main')
    if (git('status', '--porcelain')) stop('This folder has changes that are not committed.')
    git('fetch', '--quiet', 'origin', 'main', '--tags')
    if (run('git', ['merge-base', '--is-ancestor', `refs/tags/${tag}`, 'origin/main']) === undefined) stop(`The tag ${tag} is not on main, so it is not built.`)
    git('checkout', '--quiet', '--detach', `refs/tags/${tag}`)
  }

  console.log(`Building ${version} for ${system}…`)
  const env = { STAGE_VERSION: version }
  show('pnpm', ['install', '--frozen-lockfile'], { shell: system === 'Windows' })
  show(process.execPath, [path.join(app, 'velopack.ts')])
  show(process.execPath, [path.join(app, 'sentry.ts'), ...REPORTS.app ? [] : ['remove']]) // without an address the app cannot report, and does not need it
  if (system === 'Mac') show('sh', [path.join(app, 'app.sh')], { env })
  else show(process.execPath, [path.join(app, 'windows.ts')], { env })

  fs.rmSync(folder, { recursive: true, force: true }); fs.mkdirSync(inside, { recursive: true })
  const earlier = releaseBefore(version, system, releases)
  console.log(earlier ? `An update from ${earlier.tag_name} will load only what has changed.` : 'No earlier release has packages, so an update loads the whole app.')
  if (earlier) await fetchBefore(earlier, system, packages)
  const more = { system, version, out: packages, tools: path.join(app, 'Saved'), dotnet }
  let updates: string[]
  if (system === 'Mac') { // ditto keeps the signature and the links inside an app
    const its = path.join(folder, 'Plain', `${name}.app`), done = path.join(inside, `${name}.app`), plist = path.join(its, 'Contents/Info.plist')
    show('ditto', [path.join(app, 'App', `${name}.app`), its])
    for (const key of ['CFBundleShortVersionString', 'CFBundleVersion']) show('plutil', ['-replace', key, '-string', version, plist]) // Unreal writes its own version there, and Finder shows it. A change needs a new signature
    show('plutil', ['-replace', 'CFBundleName', '-string', name, plist]) // Xcode puts the name of the program there, StageSimulator-Mac-Shipping, and macOS may show it in the menu bar
    show('codesign', ['--force', '--sign', '-', '--preserve-metadata=identifier,entitlements,flags', its])
    const packed = await pack({ ...more, from: its, program: run('plutil', ['-extract', 'CFBundleExecutable', 'raw', plist]) ?? stop('The app does not say what its program is called.') }); updates = packed.updates
    const open = path.join(folder, 'Open'); show('ditto', ['-x', '-k', packed.portable, open])
    show('ditto', [path.join(open, fs.readdirSync(open).find(file => file.endsWith('.app')) ?? stop('The packer made no app.')), done])
    show('codesign', ['--verify', '--deep', '--strict', done])
  } else {
    const packed = await pack({ ...more, from: path.join(app, 'App', name), program: 'StageSimulator.exe', icon: path.join(app, 'Build/Windows/Application.ico') }); updates = packed.updates
    show(TAR, ['-x', '-f', packed.portable, '-C', inside])
    if (!fs.existsSync(path.join(inside, `${name}.exe`))) stop('The packer made no program to start.')
  }
  fs.copyFileSync(path.join(here, 'licence.txt'), path.join(inside, 'Licence.txt'))
  if (system === 'Mac') show('ditto', ['-c', '-k', '--keepParent', inside, zip]); else show(TAR, ['-a', '-c', '-f', zip, '-C', folder, name])
  const files = [...updates.map(file => path.relative(folder, file)), FILES[system]] // people's file last: see brokenOff
  for (const file of files) console.log(`${path.join(folder, file)}\n  ${(fs.statSync(path.join(folder, file)).size / 1e6).toFixed(1)} MB, sha256 ${await sha256(path.join(folder, file))}`)
  if (how !== 'try') fs.writeFileSync(note, JSON.stringify({ version, files })) // last, so that it is only there when all went well
  console.log(`To try it: ${inside}`)
} else if (!fs.existsSync(note) || JSON.parse(fs.readFileSync(note, 'utf8')).version !== version) stop(`${version} is not packed here. Run this with "build" first.`)

if (release) {
  if (REPORTS.app) { const problem = uploadSymbols(); if (problem) stop(problem) } // first, so that no version is public whose crashes nobody can read
  console.log('Uploading…')
  const files = (JSON.parse(fs.readFileSync(note, 'utf8')).files as string[]).map(file => path.join(folder, file))
  for (const { id } of brokenOff(await github<Release>(`releases/${release.id}`, token), system, files.map(file => path.basename(file)))) await github(`releases/assets/${id}`, token, 'DELETE')
  for (const file of files) {
    const { status, text } = await upload(`${release.upload_url.replace(/\{.*$/, '')}?name=${path.basename(file)}`, file, { authorization: `Bearer ${token}`, 'user-agent': 'stage-release', 'content-type': file.endsWith('.zip') ? 'application/zip' : file.endsWith('.json') ? 'application/json' : 'application/octet-stream' })
    if (status !== 201) stop(`GitHub says ${status} to the upload of ${path.basename(file)}: ${text.slice(0, 300)}`)
  }
  const now = await github<Release>(`releases/${release.id}`, token)
  if (isComplete(now)) await github(`releases/${release.id}`, token, 'PATCH', JSON.stringify({ prerelease: false, make_latest: 'true' }))
  console.log(`${isComplete(now) ? 'Mac and Windows are both there, so this is the newest release now' : 'Uploaded. The other system is still missing'}: ${release.html_url}`)
}
