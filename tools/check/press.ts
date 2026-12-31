// Presses every button of every built stage page in a browser that nobody sees, and fails if the page breaks: node tools/check/press.ts [event] [stage]
// It finds a button that throws an error. It can't tell whether a button does the right thing.
import path from 'node:path'
import { EVENTS, ROOT, allStages, stop } from '@tools/events'
import type { Found } from '@tools/events'
import { chromium } from 'playwright-core'
import type { Browser } from 'playwright-core'
import { preview } from 'vite'

/** Of a list with more buttons than this, such as all lights, only the first, the middle and the last are pressed. */
const LONG = 40
/** Longer than this, in milliseconds, no page may take to open. */
const PATIENCE = 120_000
interface Control { /** Says which one it is, also after the page has opened again. */ key: string; what: string; /** Leads to other buttons, so it is pressed again and again. */ way: boolean; /** Is on, if it is a switch. */ on: boolean }

/** Runs in the page, before any of its own code. The page does all its work, only the graphics card has none: without one, drawing would take most of the time, and `pnpm replay` looks at the picture. */
function drawNothing() { for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements'] as const) WebGL2RenderingContext.prototype[name] = () => {} }
/** Runs in the page: every button, switch and folded section that somebody could press now. */
function controls(long: number): Control[] {
  const seen = new Map<string, number>(), all = [...document.querySelectorAll<HTMLElement>('button, summary, input[type=checkbox], a[href^="#"]')].filter(b => !b.matches(':disabled') && !b.closest('[inert]') && (b.closest('label') ?? b).checkVisibility({ visibilityProperty: true }))
  const of = new Map<Element, HTMLElement[]>(); for (const b of all) { const box = b.closest('[id]:not(button, summary, input)') ?? document.body; of.set(box, [...of.get(box) ?? [], b]) }
  ;(window as any).controls = {}
  return [...of].flatMap(([box, its]) => (its.length > long ? [its[0], its[its.length >> 1], its.at(-1)!] : its).map(b => {
    const words = (b.getAttribute('aria-label') ?? (b.closest('label') ?? b).textContent).replace(/\s+/g, ' ').trim(), same = b.id || `${box.id} ${words}`, n = seen.get(same) ?? 0; seen.set(same, n + 1)
    const key = n ? `${same} ${n}` : same; (window as any).controls[key] = b
    return { key, what: `"${words || b.id}"${box.id ? ` in #${box.id}` : ''}`, way: b.matches('[data-mode], [data-who], [aria-controls], [aria-expanded], #v-dev'), on: b.matches(':checked, [aria-pressed=true]') }
  }))
}
/** Runs in the page: presses, and waits until the page has gone on for two frames. */
async function press(key: string) { ((window as any).controls[key] as HTMLElement).click(); for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame) }

async function pressAll(browser: Browser, { event, placement }: Found) {
  const server = await preview({ configFile: path.join(ROOT, 'vite.config.ts'), root: path.join(EVENTS, event.id), logLevel: 'error', preview: { port: 0, host: '127.0.0.1', open: false } })
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } }), at = `${server.resolvedUrls!.local[0]}?stage=${encodeURIComponent(placement.stage.id)}`
  try {
    await context.route(url => url.origin !== new URL(at).origin && url.protocol.startsWith('http'), route => route.abort()) // the same with and without the internet
    await context.addInitScript(drawNothing); const page = await context.newPage(), problems = new Set<string>(), pressed = new Set<string>(), off = new Set<string>(); let last = 'opening the page', moved = false
    page.on('pageerror', e => { problems.add(`After ${last}: ${e.message}`) }); page.on('framenavigated', () => { moved = true })
    const ready = async () => { await page.waitForFunction(() => 'stage' in window && !document.getElementById('wait'), null, { timeout: PATIENCE, polling: 100 }); moved = false }
    async function open() { await page.goto(at); await ready() }
    const ours = () => page.url().startsWith(at) || page.url() === 'about:blank'
    /** Does something in the page. If that opens the page again, or another one, it waits for ours and gives nothing. */
    async function here<T>(does: () => Promise<T>): Promise<T | undefined> {
      const leaving = (e: unknown) => { if (!/context was destroyed|navigat|ERR_ABORTED/i.test(String(e))) throw e }
      try { if (ours()) { const it = await does(); if (!moved) return it } } catch (e) { leaving(e) }
      for (let i = 0; i < 9; i++) try { await page.waitForLoadState('domcontentloaded'); if (!ours()) await page.goto(at); await ready(); return undefined } catch (e) { leaving(e) }
      throw new Error(`The page does not stop opening again after ${last}.`)
    }
    const now = () => here(() => page.evaluate(controls, LONG)), push = (c: Control) => { last = `pressing ${c.what}`; if (pressed.has(c.key)) off.add(c.key); pressed.add(c.key); return here(() => page.evaluate(press, c.key)) }
    // Every mode, every panel in it and whoever runs the lights there bring buttons of their own. Pressing one may bring more, or hide some, so look again after each.
    // One that folds the panel hides all the others in it, until it is pressed once more. So it goes round until two rounds in a row bring nothing new.
    await open()
    for (let idle = 0; idle < 2;) {
      const before = pressed.size, tried = new Set<string>()
      for (;;) {
        const its = await now(); if (!its) continue
        const next = its.find(c => !c.way && !pressed.has(c.key)) ?? its.find(c => !c.way && c.on && !off.has(c.key)) ?? its.find(c => c.way && !tried.has(c.key)); if (!next) break
        if (next.way) tried.add(next.key); await push(next)
      }
      if (!tried.size) await here(open) // everything is hidden, as in full screen
      idle = pressed.size > before ? 0 : idle + 1
    }
    return { problems: [...problems], pressed: pressed.size }
  } finally { await context.close(); await server.close() }
}

const [event, stage] = process.argv.slice(2), stages = (await allStages(event)).filter(f => !stage || f.placement.stage.id === stage); if (!stages.length) stop(`${event} has no stage "${stage}".`)
const { CHROME, CI } = process.env, browser = await chromium.launch({ ...CHROME ? { executablePath: CHROME } : { channel: 'chrome' }, args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] }).catch((e: unknown) => { if (CI) throw e; return null })
if (!browser) console.log('NOT CHECKED: no button was pressed, because there is no Chrome here. Install it, or name another Chromium browser in CHROME.')
else try {
  // All at once: each spends much of its time waiting for pages to open
  await Promise.all(stages.map(async found => {
    const t = performance.now(), { problems, pressed } = await pressAll(browser, found); if (!pressed) problems.push('There was no button to press.'); if (problems.length) process.exitCode = 1
    console.log([`${found.event.id} / ${found.placement.stage.id}: ${pressed} buttons pressed, ${problems.length ? problems.length + (problems.length === 1 ? ' problem' : ' problems') : 'fine'}, ${Math.round((performance.now() - t) / 1000)} seconds`, ...problems.map(p => '  ' + p)].join('\n'))
  }))
} finally { await browser.close() }
