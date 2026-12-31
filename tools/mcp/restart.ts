// Asks the open app for a restart, waits until it has closed, puts a newer app in its place if one is ready, and starts it again.
// A process of its own does that, so that it goes on when the agent has gone: node tools/mcp/restart.ts <number of the question>
// It asks the app every second. When it stops, the app forgets the question, so the app never closes with nobody there to start it again.
// How it goes stands in restarting.json beside the app's restart.json, for restart() to read.
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { FOLDER, isReady, place, runs } from '../unreal/StageSimulator/bundled.ts'
import { launch } from '../unreal/StageSimulator/launch.ts'
import { ask, Closed, folder, NotRunning, WHO } from './app.ts'

const DOOR = 'restart.json', FRESH = 10_000, LONGEST = 12 * 3600_000, NEWS = 3600_000
/** What the app says about a restart. Words, project: only when it closes. */
interface Reply { step: 'nobody' | 'waits' | 'counts' | 'later' | 'agreed' | 'closes'; next: string; pid: number; program: string; version: string; words?: string[]; project?: string }
interface State { id: string; who: string; name: string; why: string; over: 'no' | 'done' | 'later' | 'failed'; text: string; at: number; /** The agent has heard how it went. */ told?: boolean }

const file = () => path.join(folder(), 'restarting.json')
/** Stands there once a question is taken back. The process that asks may just be writing how it goes, and would bring the question back with it. */
const taken = (id: string) => `${file()}.${id}.taken`
function read(): State | undefined { try { return JSON.parse(fs.readFileSync(file(), 'utf8')) as State } catch { return undefined } }
function write(state: State) { const part = `${file()}.${state.id}`; fs.writeFileSync(part, JSON.stringify({ ...state, at: Date.now() })); fs.renameSync(part, file()) }
/** Somebody works on it right now. */
const isGoing = (state: State) => state.over === 'no' && Date.now() - state.at < FRESH

const askApp = async (more = {}) => await ask('restart', more, DOOR) as Reply
const isThere = (pid: number) => { try { process.kill(pid, 0); return true } catch (e) { return (e as NodeJS.ErrnoException).code === 'EPERM' } }

/** What to start for a program that ran: on a Mac the whole app, on Windows and Linux the one that a person starts, because it is there for that. */
export function toStart(program: string, words: string[], project?: string, system: NodeJS.Platform = process.platform): [string, string[]] {
  const all = project ? [project, '-game', ...words.filter(word => word !== '-game')] : words, at = program.replaceAll('\\', '/')
  if (system === 'darwin') { const app = /^.*?\.app(?=\/Contents\/MacOS\/)/.exec(at); return app ? ['open', ['-n', app[0], '--args', ...all]] : [program, all] }
  const inside = /^(.*)\/StageSimulator\/Binaries\/(?:Win64|Linux)\/[^/]+$/.exec(at), outer = !project && inside ? (system === 'linux' ? ['StageSimulator.sh'] : ['StageSimulator.exe', 'Stage Simulator.exe']).map(name => path.join(inside[1], name)).find(name => fs.existsSync(name)) : undefined
  return [outer ?? program, all]
}

/** The process of its own. */
async function carry(id: string) {
  const mine = read(); if (mine?.id !== id) return
  const say = (text: string, over: State['over'] = 'no') => { if (read()?.id === id) write({ ...mine, text, over }) }
  let last: Reply | undefined
  let missed = 0
  for (const until = Date.now() + LONGEST; ; await wait(1000)) {
    if (read()?.id !== id || fs.existsSync(taken(id))) { if (read()?.id === id) fs.rmSync(file(), { force: true }); await askApp({ cancel: true }).catch(() => {}); return } // taken back
    if (Date.now() > until) { await askApp({ cancel: true }).catch(() => {}); return say('Nobody answered for 12 hours. Ask again if it still matters.', 'failed') }
    try { last = await askApp({ name: mine.name, why: mine.why }); missed = 0 } catch (e) {
      if (last && !isThere(last.pid)) break // the person has closed it, which is as good as a yes
      missed += 1
      if (missed < 8 && (!last || e instanceof NotRunning || e instanceof Closed)) continue // another copy of the app that closes takes the address away for a moment
      return say((e as Error).message, 'failed')
    }
    if (last.step === 'later') return say(last.next + '.', 'later')
    if (last.step === 'closes') break
    say(`${last.next}.`)
  }
  const closed = last.step !== 'closes'
  for (const until = Date.now() + 60_000; isThere(last.pid); await wait(200)) { say('The app closes.'); if (Date.now() > until) return say('The app said yes, but is still open after a minute. Look at its window.', 'failed') }

  let swapped = false, trouble = ''
  if (isReady()) {
    say('A newer app takes the place of the old one.')
    for (const until = Date.now() + 15_000; ; await wait(500)) { // Windows holds on to the files for a moment
      try { const how = place(); swapped = how === 'placed'; trouble = how === 'open' ? 'another copy of it is still open' : ''; if (how !== 'open') break } catch (e) { trouble = (e as Error).message }
      if (Date.now() > until) break
    }
  }
  const about = swapped ? ' The newer app is in its place.' : trouble ? ` But the newer app could not take its place: ${trouble}.` : ''
  if (closed) return say(`The person has closed the app.${about} It was not opened again: start_app or pnpm app does that.`, trouble ? 'failed' : 'done')
  const [program, words] = toStart(last.program, last.words ?? [], last.project)
  say('The app starts again.')
  let beats = 60; const alive = setInterval(() => { if (beats-- > 0) say('The app starts again.') }, 1000) // on a busy Windows computer the start alone can take longer than FRESH, and the agent would think that this process has stopped
  try { await launch(program, words) } catch (e) { return say(`The app has closed, but did not start again: ${(e as Error).message}`, 'failed') } finally { clearInterval(alive) }
  for (const until = Date.now() + 90_000; Date.now() < until; await wait(500)) {
    say('The app starts again.')
    const now = await askApp().catch(() => undefined)
    if (now && now.pid !== last.pid) return say(`The app has restarted, version ${now.version}.${about}`, trouble ? 'failed' : 'done')
  }
  say(`The app was started again, but does not answer after 90 seconds. Look at its window.${about}`, 'failed')
}

/** Asks for a restart, or looks how the question that this agent has asked already goes. Comes back when it is over, or after so many milliseconds. */
export async function restart({ name, why }: { name: string; why: string }, longest: number, told: (text: string) => void = () => {}): Promise<Pick<State, 'over' | 'text'>> {
  let state = read()
  if (!state || !isGoing(state)) {
    if (longest < Infinity && state && state.who === WHO && state.over !== 'no' && !state.told && Date.now() - state.at < NEWS) { write({ ...state, told: true }); return { over: state.over, text: `How your question from before went: ${state.text}` } }
    try { await askApp() } catch (e) { // before anything else, so that the reason comes at once
      if (!(e instanceof NotRunning)) throw e
      throw new Error(runs() ? `The open app cannot be asked: it is from before restarts were built. Ask the person to close it once: ${FOLDER}` : 'The app does not run. start_app or pnpm app opens it, and puts a newer one in its place first if one is ready.', { cause: e })
    }
    state = { id: randomUUID(), who: WHO, name, why, over: 'no', text: 'Asking the app.', at: Date.now() }; write(state)
    spawn(process.execPath, [import.meta.filename, state.id], { stdio: 'ignore', detached: true, windowsHide: true, env: { ...process.env, STAGE_AGENT: WHO } }).unref()
  } else if (state.who !== WHO) throw new Error(`${state.name} asks for a restart already: ${state.why} ${state.text} One is enough for both.`)
  const { id } = state
  for (const until = Date.now() + longest; ; await wait(300)) {
    const now = read()
    if (now?.id !== id) return { over: 'failed', text: 'The question was taken back.' }
    if (now.over === 'no' && now.text !== state.text) { state = now; told(now.text) }
    if (now.over !== 'no') { write({ ...now, told: true }); return now }
    if (Date.now() - now.at > FRESH) return { over: 'failed', text: 'The process that asks the app has stopped. Ask again.' }
    if (Date.now() > until) return { over: 'no', text: `Not yet. ${now.text} The question stays in the app. Go on with other work, and call this again later to see how it went.` }
  }
}

/** Takes the question of this agent back. */
export async function cancel(): Promise<string> {
  const state = read()
  if (!state || !isGoing(state) || state.who !== WHO) return 'You have not asked for a restart.'
  fs.writeFileSync(taken(state.id), ''); fs.rmSync(file(), { force: true }); await askApp({ cancel: true }).catch(() => {}); return 'Taken back.'
}

if (import.meta.main) { const id = process.argv[2]; try { await carry(id) } finally { fs.rmSync(taken(id), { force: true }) } }
