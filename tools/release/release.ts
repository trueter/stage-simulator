// Builds the app for this computer's system and adds it to a release on GitHub. Run it once on a Mac and once on a Windows PC.
//   node tools/release/release.ts          the newest release that has no file for this system yet, or nothing
//   node tools/release/release.ts 0.1.0    this one
//   node tools/release/release.ts 0.1.0 build     only builds and packs it, to try it out first
//   node tools/release/release.ts 0.1.0 upload    uploads what build has packed
// With mise: mise exec -- node tools/release/release.ts
// It changes to the tag, so give it a folder of its own: git worktree add --detach ../stage-release origin/main
// It needs what the app needs to be built, see tools/unreal/StageApp/README.md, and a GitHub login that may write to the repo: GITHUB_TOKEN, gh, or the one git uses.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { upload } from './upload.ts';
import { brokenOff, FILES, isComplete, systemOf, versionOf, waitingFor } from './parts.ts';
import type { Release } from './parts.ts';

const REPO = 'trueter/stage-simulator', here = import.meta.dirname, root = path.join(here, '../..'), app = path.join(root, 'tools/unreal/StageApp');
function stop(why: string): never { console.error(why); process.exit(1); }

function run(program: string, words: string[], { env, input }: { env?: NodeJS.ProcessEnv; input?: string } = {}) {
  const { status, stdout, error } = spawnSync(program, words, { cwd: root, encoding: 'utf8', input, stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'ignore'], env: { ...process.env, ...env } });
  return !error && status === 0 ? stdout.trim() : undefined;
}
const git = (...words: string[]) => run('git', words) ?? stop(`git ${words.join(' ')} failed.`);
/** Like run, but shows what the program says, and stops if it fails. */
function show(program: string, words: string[], options: { env?: NodeJS.ProcessEnv; shell?: boolean } = {}) {
  const { status } = spawnSync(program, words, { cwd: root, stdio: ['ignore', 'inherit', 'inherit'], shell: options.shell, env: { ...process.env, ...options.env } });
  if (status !== 0) stop(`${program} ${words.join(' ')} failed.`);
}

function login() {
  const token = process.env.GITHUB_TOKEN || run('gh', ['auth', 'token']) || run('git', ['credential', 'fill'], { input: 'protocol=https\nhost=github.com\n\n', env: { GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' } })?.match(/^password=(.+)$/m)?.[1];
  return token ?? stop('No GitHub login found. Sign in with `gh auth login`, or put a token into GITHUB_TOKEN.');
}
async function github<T>(where: string, token?: string, method = 'GET', body?: string): Promise<T> {
  const answer = await fetch(new URL(where, `https://api.github.com/repos/${REPO}/`), { method, body, headers: { accept: 'application/vnd.github+json', ...token && { authorization: `Bearer ${token}` }, ...body !== undefined && { 'content-type': 'application/json' } } });
  if (!answer.ok) stop(`GitHub says ${answer.status} to ${method} ${where}: ${(await answer.text()).slice(0, 300)}`);
  return (answer.status === 204 ? undefined : await answer.json()) as T;
}

const [wanted, how] = process.argv.slice(2), system = systemOf(process.platform) ?? stop('The app can be built on a Mac or on Windows.');
if (wanted && !versionOf(wanted) || how && how !== 'build' && how !== 'upload') stop('node tools/release/release.ts [version such as 0.1.0] [build or upload]');
let release: Release | undefined;
if (how !== 'build') {
  const releases = await github<Release[]>('releases?per_page=30');
  release = wanted ? releases.find(r => versionOf(r.tag_name) === versionOf(wanted)) : waitingFor(system, releases);
  if (!release) { if (wanted) stop(`There is no release ${wanted} yet. README.md says how to make one.`); console.log('Nothing to build.'); process.exit(); }
}
const token = release && login(), version = versionOf(release?.tag_name ?? wanted)!, tag = `v${version}`; // the login is checked before the long build
const name = 'Why Not Stage', folder = path.join(app, 'Saved/Release'), inside = path.join(folder, name), zip = path.join(folder, FILES[system]), note = path.join(folder, 'packed.json');

if (how !== 'upload') {
  if (run('git', ['symbolic-ref', '-q', 'HEAD'])) stop('This folder is on a branch. Use a folder of its own for releases: git worktree add --detach ../stage-release origin/main');
  if (git('status', '--porcelain')) stop('This folder has changes that are not committed.');
  git('fetch', '--quiet', 'origin', 'main', '--tags');
  if (run('git', ['merge-base', '--is-ancestor', `refs/tags/${tag}`, 'origin/main']) === undefined) stop(`The tag ${tag} is not on main, so it is not built.`);
  git('checkout', '--quiet', '--detach', `refs/tags/${tag}`);

  console.log(`Building ${version} for ${system}…`);
  const env = { STAGE_VERSION: version };
  show('pnpm', ['install', '--frozen-lockfile'], { shell: system === 'Windows' });
  if (system === 'Mac') {
    for (const mode of ['simple', 'material']) show('sh', [path.join(app, '../StageTest/run.sh'), mode]); // app.sh does not notice when the stage has changed, windows.ts does
    show('sh', [path.join(app, 'app.sh')], { env });
  } else show(process.execPath, [path.join(app, 'windows.ts')], { env });

  fs.rmSync(folder, { recursive: true, force: true }); fs.mkdirSync(inside, { recursive: true });
  fs.copyFileSync(path.join(here, 'licence.txt'), path.join(inside, 'Licence.txt'));
  if (system === 'Mac') { // ditto keeps the signature and the links inside an app
    show('ditto', [path.join(app, 'App', `${name}.app`), path.join(inside, `${name}.app`)]);
    const its = path.join(inside, `${name}.app`); // Unreal writes its own version there, and Finder shows it. A change needs a new signature
    for (const key of ['CFBundleShortVersionString', 'CFBundleVersion']) show('plutil', ['-replace', key, '-string', version, path.join(its, 'Contents/Info.plist')]);
    show('codesign', ['--force', '--sign', '-', '--preserve-metadata=identifier,entitlements,flags', its]); show('codesign', ['--verify', '--deep', '--strict', its]);
    show('ditto', ['-c', '-k', '--keepParent', inside, zip]);
  } else {
    fs.cpSync(path.join(app, 'App', name), inside, { recursive: true }); // Windows brings a tar that writes zip files
    show(path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32/tar.exe'), ['-a', '-c', '-f', zip, '-C', folder, name]);
  }
  const hash = createHash('sha256'); for await (const part of fs.createReadStream(zip)) hash.update(part);
  fs.writeFileSync(note, JSON.stringify({ version })); // last, so that it is only there when all went well
  console.log(`${zip}\n${(fs.statSync(zip).size / 1e6).toFixed()} MB, sha256 ${hash.digest('hex')}`);
} else if (!fs.existsSync(note) || JSON.parse(fs.readFileSync(note, 'utf8')).version !== version) stop(`${version} is not packed here. Run this with "build" first.`);

if (release) {
  console.log('Uploading…');
  for (const { id } of brokenOff(await github<Release>(`releases/${release.id}`, token), system)) await github(`releases/assets/${id}`, token, 'DELETE');
  const { status, text } = await upload(`${release.upload_url.replace(/\{.*$/, '')}?name=${FILES[system]}`, zip, { authorization: `Bearer ${token}`, 'user-agent': 'stage-release', 'content-type': 'application/zip' });
  if (status !== 201) stop(`GitHub says ${status} to the upload: ${text.slice(0, 300)}`);
  const now = await github<Release>(`releases/${release.id}`, token);
  if (isComplete(now)) await github(`releases/${release.id}`, token, 'PATCH', JSON.stringify({ prerelease: false, make_latest: 'true' }));
  console.log(`${isComplete(now) ? 'Mac and Windows are both there, so this is the newest release now' : 'Uploaded. The other system is still missing'}: ${release.html_url}`);
}
