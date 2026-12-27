// Takes the pictures of a stage that its page shows while it loads: pnpm poster [event]
// It opens the page in Chrome. CHROME names another browser to use, by its path.
import fs from 'node:fs'
import path from 'node:path'
import { EVENTS, eventNames, ROOT, stop } from '@tools/events'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { APP_POSTER, POSTERS } from '../shell/shell.ts'

const event = process.argv[2] ?? eventNames().find(n => n !== 'starter')!; if (!eventNames().includes(event)) stop(`There is no event "${event}". There are: ${eventNames().join(', ')}.`)
const server = await createServer({ configFile: path.join(ROOT, 'vite.config.ts'), root: path.join(EVENTS, event), logLevel: 'error', server: { port: 0 } }); await server.listen()
const { CHROME } = process.env, browser = await chromium.launch({ ...(CHROME ? { executablePath: CHROME } : { channel: 'chrome' }), args: ['--enable-unsafe-swiftshader'] })
try {
  for (const { file, width, height } of [...Object.values(POSTERS), APP_POSTER]) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: file === APP_POSTER.file ? 1 : 2 }); await page.goto(server.resolvedUrls!.local[0])
    await page.waitForFunction(() => 'stage' in window && !document.getElementById('wait'), null, { timeout: 120000 })
    if (file === APP_POSTER.file && !await page.evaluate(() => (window as any).stage.opening)) { await page.close(); continue }
    const data = await page.evaluate(async ([w, h, type, quality]) => {
      const { stage } = window as any; stage.stop(); document.documentElement.classList.add('full'); await new Promise(r => setTimeout(r, 300)) // the picture alone, in its new size
      stage.go(document.querySelector<HTMLElement>('#views button')!.dataset.k); stage.openStage(true) /* a stage that opens shows its first moment, so that the page goes on from there */; stage.frame(performance.now(), 0)
      const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(stage.gl.domElement, 0, 0, w, h); return c.toDataURL(type, quality)
    }, [width, height, file.endsWith('.jpg') ? 'image/jpeg' : 'image/webp', file.endsWith('.jpg') ? .9 : .6] as const)
    const out = path.join(EVENTS, event, file); fs.writeFileSync(out, Buffer.from(data.split(',')[1], 'base64')); console.log(`${path.relative(ROOT, out)}, ${Math.round(fs.statSync(out).size / 1000)} kB`); await page.close()
  }
} finally { await browser.close(); await server.close() }
