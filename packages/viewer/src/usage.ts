// Counts what people use, for PostHog: that a stage was opened, and which modes, themes and kinds of light somebody tried. docs/usage.md says it in full, for people. Nothing else may be sent.
// Only a page that was built to be published counts, see README.md. The app asks first; it has the same in Usage.h, and tools/unreal/StageSimulator/usage.test.ts compares the two.
import { read, write } from './prefs.ts'

/** The token only lets somebody send. PostHog makes it to be public. Empty: nothing is counted, in the page or in the app. */
export const USAGE = { token: 'phc_vVPHDjzBgtGbAhU3MvbXGEPVLrSg8sgxD6wcVox2s5UY', address: 'https://eu.i.posthog.com/batch/' }
export const EVENTS = { opened: 'stage opened', mode: 'mode opened', who: 'lights run by', theme: 'theme chosen', demo: 'demo started', speed: 'picture speed' } as const
/** After how many seconds the frames are counted, and for how long. The first ones are slow everywhere. */
/** slow: a frame that takes longer than this many milliseconds is felt as a jerk. */
export const FRAMES = { after: 20, long: 30, slow: 34 }

/** How things are now, in the words that people see. */
export interface Using { mode: string; who: string; theme: string; demo: boolean }
export type Told = [event: string, value: string]

/** Tells what somebody has tried since the start. Each thing once, however often they come back to it, so nobody's steps can be followed. */
export function createWatch(first: Using) {
  const told = new Set<string>(), parts = ['mode', 'who', 'theme'] as const; for (const p of parts) told.add(`${p} ${first[p]}`)
  return (now: Using): Told[] => {
    const news: Told[] = [], tell = (key: string, event: string, value: string) => { if (told.has(key)) return; told.add(key); news.push([event, value]) }
    for (const p of parts) tell(`${p} ${now[p]}`, EVENTS[p], now[p])
    if (now.demo) tell('demo', EVENTS.demo, ''); return news
  }
}
/** The name of the value beside each event. */
export const VALUES: Record<string, string> = { [EVENTS.mode]: 'mode', [EVENTS.who]: 'who', [EVENTS.theme]: 'theme' }

/** What is sent for one event. In cookieless mode PostHog makes a number for the day out of internet address, browser and host, and then throws these away: people are counted, but nobody is known again tomorrow. Nothing is kept on their device for it. */
export const letter = (token: string, event: string, about: object, from: { host: string; agent: string }, at = new Date()) => ({
  api_key: token, batch: [{ event, distinct_id: '$posthog_cookieless', timestamp: at.toISOString(), properties: { ...about, $cookieless_mode: true, $process_person_profile: false, $geoip_disable: true, $host: from.host, $raw_user_agent: from.agent } }],
})

/** The kind of computer and the browser with its main number, read only from what the browser tells every website anyway. Screen, graphics chip and memory would have to be asked for on the device, and make a browser easy to recognise, so the page leaves them out. An iPad calls itself a Mac. */
export function machine(agent: string) {
  const system = ([['iPhone or iPad', /iPhone|iPad/], ['Android', /Android/], ['Windows', /Windows/], ['Mac', /Macintosh/], ['Linux', /Linux|CrOS/]] as const).find(([, sign]) => sign.test(agent))?.[0] ?? 'other'
  for (const [name, sign] of [['Edge', /Edg\w*\/(\d+)/], ['Opera', /OPR\/(\d+)/], ['Samsung', /SamsungBrowser\/(\d+)/], ['Firefox', /(?:Firefox|FxiOS)\/(\d+)/], ['Chrome', /(?:Chrome|CriOS)\/(\d+)/], ['Safari', /Version\/(\d+).*Safari/]] as const) { const its = sign.exec(agent); if (its) return { system, browser: `${name} ${its[1]}` } }
  return { system, browser: 'other' }
}

export interface UsageHost {
  $: (id: string) => any
  storage: Parameters<typeof write>[0]
  stage: string
  using: () => Using
  /** Nothing moves now, so the frames say nothing. */
  rests: () => boolean
  quality: () => string
}
/** What the build says: yes, or an address of one's own to try it. */
const built: string = import.meta.env?.VITE_STAGE_USAGE ?? ''
/** Which state of the code the page was built from. */
const version: string = import.meta.env?.VITE_STAGE_VERSION || 'own build'
const KEY = 'stage/usage'

export function usage({ $, storage, stage, using, rests, quality }: UsageHost) {
  const test = /^https?:/.test(built), token = test ? 'test' : built ? USAGE.token : '', address = test ? built : USAGE.address
  const asksNot = !!(navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl || navigator.doNotTrack === '1' // the browser says so for them, until they choose here
  let on = read<{ on: boolean }>(storage, KEY).on ?? !asksNot, watch: ReturnType<typeof createWatch> | undefined
  if (!token || (navigator.webdriver && !test)) return { start() {} }
  $('usage').hidden = false; $('v-usage').checked = on
  const send = (event: string, about: object) => { if (on) void fetch(address, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(letter(token, event, { from: 'page', stage, version, ...machine(navigator.userAgent), ...about }, { host: location.host, agent: navigator.userAgent })) }).catch(() => { /* no internet, or a blocker: the page is the same without it */ }) }
  $('v-usage').onchange = () => { on = $('v-usage').checked; write(storage, KEY, { on }) }
  function frames() {
    let count = 0, slow = 0, began = 0, last = 0; const step = (now: number) => {
      if (document.hidden || rests()) return // then this visit has no number
      began ||= now; const long = (now - began) / 1000; if (long < FRAMES.long) { if (last) { count++; if (now - last > FRAMES.slow) slow++ } last = now; requestAnimationFrame(step); return } send(EVENTS.speed, { frames: Math.round(count / long), slow: Math.round(100 * slow / Math.max(count, 1)), quality: quality() })
    }; requestAnimationFrame(step)
  }
  return {
    /** The stage is there. */
    start() {
      const first = using(); watch = createWatch(first); const { mode, who, theme } = first; send(EVENTS.opened, { seconds: Math.round(performance.now() / 100) / 10, mode, who, theme })
      setInterval(() => { for (const [event, value] of watch!(using())) send(event, value ? { [VALUES[event]]: value } : {}) }, 1000); setTimeout(frames, FRAMES.after * 1000)
    },
  }
}
