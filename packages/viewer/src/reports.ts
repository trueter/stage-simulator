// Reports errors of the published page to Sentry, but only after somebody has switched it on in the help. Until then not even Sentry's code is loaded. docs/error-reports.md says in full, for people, what goes with a report. Nothing else may be sent.
// Only a page that was built to be published reports, see README.md. The app has the same words and steps in Reports.h, and tools/unreal/StageSimulator/reports.test.ts compares the two.
import { read, write } from './prefs.ts'
import type { Using } from './usage.ts'
import { machine } from './usage.ts'

/** Where the page and the app send to: Sentry calls it DSN. It only lets somebody send, and is made to be public. Empty: nothing is reported. */
export const REPORTS = { page: '', app: '' }
/** The names of what goes with a report. Usage numbers have the same names for the same things. */
export const TAGS = ['from', 'stage', 'version', 'system', 'graphics', 'mode', 'who', 'theme', 'frames', 'data'] as const
/** No visit sends more errors than this: the picture is drawn 60 times a second, and could fail each time. */
export const MOST = 5

/** Frames a second as a step: enough to see whether errors come with a slow picture. */
export const framesStep = (frames: number) => frames < 20 ? 'under 20' : frames < 40 ? '20 to 40' : frames < 60 ? '40 to 60' : '60 or more'
/** Who makes the graphics chip. The full name would help to recognise a browser. */
export const maker = (chip: string) => (['Apple', 'NVIDIA', 'AMD', 'Intel', 'Qualcomm', 'ARM'] as const).find((_, i) => [/apple/i, /nvidia|geforce/i, /\bamd\b|radeon/i, /intel/i, /adreno|qualcomm/i, /\bmali\b/i][i].test(chip)) ?? 'other'
/** Words without the folders of somebody's computer. */
export const withoutPaths = (text: string) => text.replace(/(^|[ "'(])(?:~?\/|[A-Za-z]:[\\/]|\\\\)[^"'\n)]*/g, '$1<path>')
/** An error in words, without folders, what follows the ? or # of an address, and addresses in somebody's network. */
export const tidy = (text: string) => withoutPaths(text.replace(/(\bhttps?:\/\/[^\s?#"')]+)[?#][^\s"')]*/g, '$1').replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, '<address>')).slice(0, 1000)

/** Lets each error through once, and only the first few of a visit. */
export function createGate(most = MOST) {
  const seen = new Set<string>(); return (what: string) => { if (seen.has(what) || seen.size >= most) return false; seen.add(what); return true }
}

export interface ReportsHost {
  $: (id: string) => any
  storage: Parameters<typeof write>[0]
  stage: string
  using: () => Using
  /** Whether light data comes in, and how. */
  data: () => string
  /** Nothing moves now, so the frames say nothing. */
  rests: () => boolean
  gl: WebGLRenderingContext | WebGL2RenderingContext
}
/** What the build says: yes, or an address of one's own to try it. */
const built: string = import.meta.env?.VITE_STAGE_REPORTS ?? '', version: string = import.meta.env?.VITE_STAGE_VERSION || 'own build'
const KEY = 'stage/reports'

/** Tells an error that the page has noticed itself. Does nothing while reports are off. */
export let report: (error: unknown) => void = () => { /* off */ }

export function reports({ $, storage, stage, using, data, rests, gl }: ReportsHost) {
  const test = /^https?:/.test(built), address = test ? built : built ? REPORTS.page : ''
  if (!address || (navigator.webdriver && !test)) return
  let on = read<{ on: boolean }>(storage, KEY).on === true, wanted = 0, ends: (() => void) | undefined
  $('reports').hidden = false; $('v-reports').checked = on
  async function begin() {
    const mine = ++wanted, { startSentry } = await import('./reports-sentry.ts'); if (!on || mine !== wanted) return // switched off again meanwhile
    const chip = gl.getExtension('WEBGL_debug_renderer_info'), sentry = startSentry({ address, release: `stage-simulator-page@${version}`, environment: test ? 'test' : 'release', allows: () => on })
    let tags = '', frames = 0, since = performance.now(), alive = true
    const fixed = { from: 'page', stage, version, ...machine(navigator.userAgent), graphics: chip ? maker(String(gl.getParameter(chip.UNMASKED_RENDERER_WEBGL))) : 'unknown' }
    const look = (speed?: string) => { const { mode, who, theme } = using(), now = { ...fixed, mode, who, theme, data: data(), ...speed && { frames: speed } }, text = JSON.stringify(now); if (text !== tags) { tags = text; sentry.tag(now) } }
    const count = () => { if (!alive) return; frames++; requestAnimationFrame(count) }, clock = setInterval(() => { const now = performance.now(), long = (now - since) / 1000; look(document.hidden || rests() || long > 2 ? undefined : framesStep(frames / long)); frames = 0; since = now }, 1000)
    look(); requestAnimationFrame(count); report = sentry.report; ends = () => { alive = false; clearInterval(clock); report = () => { /* off */ }; void sentry.stop() }
  }
  const set = (yes: boolean) => { ends?.(); ends = undefined; on = yes; if (yes) void begin().catch(() => { /* a blocker, or no internet: the page is the same without it */ }) }
  $('v-reports').onchange = () => { write(storage, KEY, { on: $('v-reports').checked }); set($('v-reports').checked) }
  if (on) set(true)
}
