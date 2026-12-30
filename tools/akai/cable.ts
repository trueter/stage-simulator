// The cable between the virtual Akai and other programs on this computer: a MIDI device made by midi.swift. macOS only. Windows has no such thing without a driver.
import { execFile, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { midiReader } from './apc.ts'

export interface Cable { send(message: number[]): void; unplug(): void }

const code = join(import.meta.dirname, 'midi.swift')
/** Builds the program once for each version of its code. */
async function built() {
  const folder = join(tmpdir(), 'virtual-akai'), program = join(folder, createHash('sha256').update(readFileSync(code)).digest('hex').slice(0, 16)); if (existsSync(program)) return program
  mkdirSync(folder, { recursive: true }); await promisify(execFile)('xcrun', ['swiftc', '-O', code, '-o', program]); return program
}

/** hears: what a program sends to the device. gone: it went away without unplug(). */
export async function plugIn(name: string, hears: (message: number[]) => void, gone: (why: string) => void): Promise<Cable> {
  if (process.platform !== 'darwin') throw new Error('The way through MadMapper needs a Mac. Playing straight to the stage works everywhere.')
  const its = spawn(await built(), [name], { stdio: ['pipe', 'pipe', 'pipe'] }), read = midiReader(hears); let rest = '', why = '', out = false
  its.stdin.on('error', () => {}); its.stderr.on('data', d => { why += d })
  return new Promise((done, fail) => {
    its.on('error', fail)
    its.on('exit', () => { const e = why.trim() || 'The MIDI device went away.'; fail(new Error(e)); if (!out) gone(e) })
    its.stdout.on('data', d => {
      const lines = (rest + d).split('\n'); rest = lines.pop()!
      for (const line of lines) if (line === 'ready') done({ send(m) { its.stdin.write(Buffer.from(m).toString('hex') + '\n') }, unplug() { out = true; its.kill() } }); else read(Buffer.from(line, 'hex'))
    })
  })
}
