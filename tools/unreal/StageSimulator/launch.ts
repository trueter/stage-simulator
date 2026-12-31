// Starts a program that goes on by itself, and lets go of it.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import path from 'node:path'

/** What starts it. On Windows a program that is started directly also gets the output of pnpm and mise, and whoever reads that, as agents do, would wait until the program is closed. Start-Process does not hand it on. */
export function starter(program: string, words: string[], system: NodeJS.Platform = process.platform): { file: string; args: string[]; env?: NodeJS.ProcessEnv } {
  if (system === 'linux' && program.endsWith('.sh')) return { file: 'sh', args: [program, ...words] } // a package made on Windows comes without the right to be started
  if (system !== 'win32') return { file: program, args: words }
  const line = words.map(word => /\s/.test(word) ? `"${word}"` : word).join(' ')
  return { // as variables, so that nothing in them can be taken for a command
    file: path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32/WindowsPowerShell/v1.0/powershell.exe'), env: { STAGE_PROGRAM: program, STAGE_WORDS: line },
    args: ['-NoProfile', '-NonInteractive', '-Command', `$ErrorActionPreference = 'Stop'; Start-Process -FilePath $env:STAGE_PROGRAM${line ? ' -ArgumentList $env:STAGE_WORDS' : ''}`],
  }
}

export async function launch(program: string, words: string[] = []) {
  const { file, args, env } = starter(program, words), child = spawn(file, args, { stdio: 'ignore', detached: !env, windowsHide: true, env: { ...process.env, ...env } })
  if (!env) { await once(child, 'spawn'); child.unref(); return }
  const [status] = await once(child, 'exit'); if (status !== 0) throw new Error(`Windows did not start ${program}`)
}
