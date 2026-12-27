// Developer mode: a switch at the bottom of the help. It adds a wrench with tools for whoever works on the stage, and takes nothing away. Off at first, and it stays as somebody left it.
// The app has the same in DevBar.cpp, with more tools, because a browser has its own for speed and slow frames.
import { read, write } from './prefs.ts'

const KEY = 'stage/developer', ASKS = 6000 // milliseconds

export interface DevHost {
  $: (id: string) => any
  storage: Parameters<typeof write>[0]
  /** Plays the opening. Missing if the stage has none. */
  open?: (arrive: boolean) => void
  /** What the page remembers, except for developer mode itself: the names in the storage. Never the sizes and corrections of the plan. */
  forgets: string[]
  /** Developer mode goes on or off. */
  changed: (on: boolean) => void
  /** For a report: the stage, and how it is drawn. */
  about: () => string
}

export function developer({ $, storage, open, forgets, changed, about }: DevHost) {
  let on = !!read<{ on: boolean }>(storage, KEY).on, asks = 0
  const build = () => `${about()}, window ${innerWidth} x ${innerHeight} at ${devicePixelRatio}, ${navigator.userAgent}`
  const show = (it: boolean) => { $('devbar').hidden = !it; $('wrench').setAttribute('aria-pressed', String(it)); if (it) $('d-build').textContent = build() }
  const draw = () => { $('v-dev').checked = on; $('wrench').hidden = !on; if (!on) show(false) }
  const say = (id: string, words: string, long: number) => { const b = $(id), was = b.dataset.was ??= b.textContent; b.textContent = words; return setTimeout(() => { b.textContent = was }, long) }
  $('v-dev').onchange = () => { on = $('v-dev').checked; write(storage, KEY, { on }); draw(); changed(on) }
  $('wrench').onclick = () => show($('devbar').hidden)
  for (const id of ['d-arrive', 'd-lights']) { $(id).hidden = !open; $(id).onclick = () => open?.(id === 'd-arrive') }
  $('d-first').onclick = () => {
    if (!asks) { asks = Number(say('d-first', 'Forget everything? Press again', ASKS)); setTimeout(() => { asks = 0 }, ASKS); return }
    for (const key of [KEY, ...forgets]) write(storage, key, {})
    location.reload()
  }
  $('d-copy').onclick = async () => { try { await navigator.clipboard.writeText(build()); say('d-copy', 'Copied', 2000) } catch { say('d-copy', 'The browser does not allow it', 3000) } }
  draw()
  return { get on() { return on }, show }
}
