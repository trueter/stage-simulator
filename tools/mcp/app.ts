// Talks to the running app. Source/StageSimulator/ControlDoor.h in tools/unreal/StageSimulator says how.
import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { place } from '../unreal/StageSimulator/bundled.ts'
import { launch } from '../unreal/StageSimulator/launch.ts'

const APP = path.join(import.meta.dirname, '../unreal/StageSimulator/App'), LONGEST = 40_000
/** Tells agents apart: every agent has an MCP server of its own. STAGE_AGENT names one for scripts that ask one question each. */
export const WHO = process.env.STAGE_AGENT || randomUUID()
let holds = false // control of the app

/** The app cannot be reached at all, unlike an app that says no. */
export class NotRunning extends Error {
  constructor() { super('The app does not run, or does not let agents in. If its window is open, ask the person to press Control and D for developer mode, if it is off, and then Control and K in it. Otherwise use start_app.') }
}

/** The app hung up without an answer. */
export class Closed extends Error {
  constructor() { super('The app closed the connection. It may have been closed just now.') }
}

/** Where the app writes control.json: StageControl.cpp has the same places. STAGE_CONTROL names another folder, for tests. */
export const folder = () => process.env.STAGE_CONTROL || (process.platform === 'win32' ? path.join(process.env.LOCALAPPDATA ?? '', 'Stage Simulator') : path.join(os.homedir(), process.platform === 'linux' ? '.local/state' : 'Library/Application Support', 'Stage Simulator'))

/** Asks the app one question. Every question has a connection of its own, so it does not matter if the app was started again in between. Door: the file with its address. */
export async function ask(what: string, more: Record<string, unknown> = {}, file = 'control.json'): Promise<Record<string, any>> {
  let door: { port: number; token: string }
  try { door = JSON.parse(fs.readFileSync(path.join(folder(), file), 'utf8')) } catch { throw new NotRunning() }
  const line = await new Promise<string>((done, fail) => {
    const parts: Buffer[] = [], socket = net.connect(door.port, '127.0.0.1', () => socket.write(`${door.token}\n${JSON.stringify({ do: what, who: WHO, ...more })}\n`))
    socket.setTimeout(LONGEST, () => socket.destroy(new Error('The app does not answer. It may be busy, or its window may be minimised.')))
    socket.on('data', (part: Buffer) => { parts.push(part); if (part.at(-1) === 10) { done(Buffer.concat(parts).toString('utf8')); socket.end() } })
    socket.on('error', (e: NodeJS.ErrnoException) => fail(e.code === 'ECONNREFUSED' ? new NotRunning() : e)) // a crashed app leaves its file behind
    socket.on('close', () => fail(new Closed()))
  })
  const { ok, error, ...answer } = JSON.parse(line)
  if (!ok) throw new Error(error ?? 'The app gave no reason.')
  if (what === 'begin') holds = true; else if (what === 'end') holds = false
  return answer
}

/** Waits until the app shows that stage. Meanwhile it lets nobody in, because everything ends with the old stage. */
export async function arrival(name: string): Promise<Record<string, any>> {
  for (const until = Date.now() + 60_000; Date.now() < until;) {
    await wait(300)
    try { const { stage } = await ask('status'); if (stage?.now === name) return stage } catch (e) { if (!(e instanceof NotRunning || e instanceof Closed || (e as NodeJS.ErrnoException).code === 'ECONNRESET')) throw e }
  }
  throw new Error(`The app does not show ${name} after a minute. Look at its window.`)
}

/** Gives up control when the agent is gone without finish_work. */
export async function leave() { if (holds) await ask('end').catch(() => {}) }

/** Starts the packaged app with the control on, and waits until it answers. */
export async function start(): Promise<string> {
  try { await ask('status'); return 'The app runs already.' } catch (e) { if (!(e instanceof NotRunning)) throw e }
  const mac = process.platform === 'darwin', linux = process.platform === 'linux', program = mac ? path.join(APP, 'Stage Simulator.app') : path.join(APP, 'Stage Simulator', `StageSimulator.${linux ? 'sh' : 'exe'}`)
  if (!mac && !linux && process.platform !== 'win32') throw new Error('The app runs on a Mac, on Windows and on Linux only.')
  if (place() === 'open') throw new Error('The app is open, but lets no agents in, and a newer one is ready. restart_app asks the person for the restart.')
  if (!fs.existsSync(program)) throw new Error(`There is no packaged app yet. Make it with pnpm bundle, or start it from Unreal with "run" and let the person press Control and D for developer mode, if it is off, and then Control and K.`)
  await (mac ? launch('open', ['-n', program, '--args', '-StageControl']) : launch(program, ['-StageControl']))
  for (const until = Date.now() + 60_000; Date.now() < until;) {
    await wait(500)
    try { await ask('status'); return 'The app has started.' } catch (e) { if (!(e instanceof NotRunning)) throw e }
  }
  throw new Error('The app was started, but does not answer after a minute. Look at its window. An app from before the control was built has to be packaged again.')
}
