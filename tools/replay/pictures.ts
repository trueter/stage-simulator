// Takes pictures and videos of a stage page in a browser that nobody sees. The page's clock stands still and is moved by hand, and its chance is always the same, so one computer makes the same picture every time, bit by bit.
// Another computer or browser may round differently: compare only pictures that one computer has made.
import { spawn } from 'node:child_process'
import path from 'node:path'
import { EVENTS, ROOT } from '@tools/events'
import type { Found } from '@tools/events'
import { chromium } from 'playwright-core'
import type { Page } from 'playwright-core'
import { createServer } from 'vite'
import { png } from '../unreal/StageSimulator/png.ts'
import { USUAL } from './setups.ts'
import type { Batch, Setup } from './setups.ts'

/** Milliseconds between two frames that are only worked out, not drawn. As long as the app's. */
const STEP = 25
export interface Size { width: number; height: number; /** Pixels of the picture for each point of the page. */ sharp: number }

/** Runs in the page, before any of its own code. */
function standStill() {
  let seed = 7; Math.random = () => (seed = seed * 16_807 % 2_147_483_647) / 2_147_483_647
  const w = window as any; w.clock = 0; performance.now = () => w.clock; window.requestAnimationFrame = () => 0 // nothing is drawn unless it is asked for
}
/** Runs in the page. Brings it to the moment that the setup names, and leaves the last frame to be drawn. */
function prepare({ s, step }: { s: Setup & { at: number; hour: number; bpm: number }; step: number }) {
  const w = window as any, { stage } = w, { scene } = stage; w.draws ??= scene.draw; scene.draw = () => {}
  const place = (list: { name: string }[], name: string | undefined) => list.findIndex(l => l.name === name)
  if (w.clock === 0) {
    document.documentElement.classList.add('full'); stage.setGraphics('Ultra') // the picture alone, and never less sharp because the computer is slow
    if (s.theme !== undefined) stage.wear(s.theme)
    if (s.demo !== undefined) { stage.play(true); const seek = document.getElementById('seek') as HTMLInputElement; seek.value = String(s.demo); seek.dispatchEvent(new Event('input')) }
    if (s.live !== undefined) { const { plan } = stage.live.live, level = place(plan.levels, s.live); stage.live.press('bpm', s.bpm); if (level >= 0) stage.live.press('level', level); else stage.live.press('moment', place(plan.moments, s.live)); if (s.look !== undefined) stage.live.press('look', place(plan.levels[level].looks, s.look)); if (s.mood !== undefined) stage.live.press('mood', place(plan.moods, s.mood)) }
    if (s.demo === undefined) for (let t = step; t <= s.at * 1000; t += step) { w.clock = t; stage.frame(t) }
  }
  if (s.demo !== undefined) return
  stage.go(s.view ?? Object.keys(scene.stage.def.views ?? { Front: 0 })[0]); stage.setHour(s.hour); if (s.live === undefined) stage.setProgram(stage.byName(s.light ?? stage.programs[0].name), true)
  for (const part of s.hide ?? []) scene.hide(part, true)
}
/** Runs in the page. Draws the frame of this moment, or of one that comes later, and gives it back as rgb or as a JPEG. */
function draw({ later, jpeg }: { later: number; jpeg: boolean }) {
  const w = window as any, { stage } = w, { scene } = stage; scene.draw = w.draws; w.clock += later; if (later) stage.frame(w.clock); else stage.frame(w.clock, 0)
  const from = stage.gl.domElement as HTMLCanvasElement; if (jpeg) return from.toDataURL('image/jpeg', .95).split(',')[1]
  const c = document.createElement('canvas'); c.width = from.width; c.height = from.height; const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(from, 0, 0)
  const { data } = g.getImageData(0, 0, c.width, c.height), out = new Uint8Array(c.width * c.height * 3); for (let i = 0, o = 0; i < data.length; i += 4) { out[o++] = data[i]; out[o++] = data[i + 1]; out[o++] = data[i + 2] }
  return (out as any).toBase64() as string
}

export async function openPages({ event, placement }: Found, { width, height, sharp }: Size) {
  const server = await createServer({ configFile: path.join(ROOT, 'vite.config.ts'), root: path.join(EVENTS, event.id), logLevel: 'error', server: { port: 0, hmr: false } }); await server.listen()
  const { CHROME } = process.env, browser = await chromium.launch({ ...CHROME ? { executablePath: CHROME } : { channel: 'chrome' }, args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] }).catch(async (e: unknown) => { await server.close(); throw e }) // always drawn by the processor: a graphics chip and its driver change the picture
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: sharp }); await context.addInitScript(standStill)
  const at = `${server.resolvedUrls!.local[0]}?stage=${encodeURIComponent(placement.stage.id)}`, full = (s: Setup) => ({ s: { ...USUAL, ...Object.fromEntries(Object.entries(s).filter(([, v]) => v !== undefined)) } as Setup & typeof USUAL, step: STEP })
  async function open() { const page = await context.newPage(); page.on('pageerror', e => { console.error(`The page says: ${e.message}`) }); await page.goto(at); await page.waitForFunction(() => 'stage' in window && !document.getElementById('wait'), null, { timeout: 180_000, polling: 100 }); return page }
  async function take(page: Page, s: Setup) { await page.evaluate(prepare, full(s)); const rgb = Buffer.from(await page.evaluate(draw, { later: 0, jpeg: false }), 'base64'); return png(width * sharp, height * sharp, 3, rgb) }
  return {
    /** The pictures of one batch, one after the other in one page. */
    async pictures(batch: Batch, got: (s: Setup, file: Buffer) => void) { const page = await open(); try { for (const s of batch) got(s, await take(page, s)) } finally { await page.close() } },
    /** Writes a video, frame by frame, however long each of them takes. */
    async video(s: Setup, { seconds, fps, file, says }: { seconds: number; fps: number; file: string; says(share: number): void }) {
      const page = await open(), many = Math.max(1, Math.round(seconds * fps)), film = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(fps), '-i', '-', '-c:v', 'libx264', '-crf', '18', '-vf', 'crop=trunc(iw/2)*2:trunc(ih/2)*2,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', file], { stdio: ['pipe', 'inherit', 'inherit'] })
      const done = new Promise<void>((good, bad) => { film.on('error', () => bad(new Error('A video needs ffmpeg. On a Mac: brew install ffmpeg'))); film.on('close', code => { if (code) bad(new Error(`ffmpeg ended with ${code}`)); else good() }) }); done.catch(() => {}); film.stdin.on('error', () => {})
      try { await page.evaluate(prepare, full(s)); for (let i = 0; i < many && film.exitCode === null; i++) { const frame = Buffer.from(await page.evaluate(draw, { later: i ? 1000 / fps : 0, jpeg: true }), 'base64'); if (!film.stdin.write(frame)) await Promise.race([new Promise(r => film.stdin.once('drain', r)), done]); says((i + 1) / many) } film.stdin.end(); await done } finally { film.stdin.destroy(); await page.close() }
    },
    async close() { await browser.close(); await server.close() },
  }
}
