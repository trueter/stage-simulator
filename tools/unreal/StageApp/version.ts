// The version of the app. A release has its number from the tag, such as 0.1.0 from v0.1.0. In between it also says how many changes later it is, and the commit: 0.1.0-5-g3880f5c.
import { spawnSync } from 'node:child_process';

export function appVersion() {
  if (process.env.STAGE_VERSION) return process.env.STAGE_VERSION;
  const { status, stdout } = spawnSync('git', ['describe', '--tags', '--always', '--match', 'v[0-9]*'], { cwd: import.meta.dirname, encoding: 'utf8' });
  return status === 0 ? stdout.trim().replace(/^v/, '') : 'unknown';
}
