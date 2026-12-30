// Makes what the Unreal test needs: node tools/unreal/prepare.ts [address of the simulator] [prayer-grove or playground, for another stage under Fun]
// Start the simulator first (pnpm dev afrikaburn-2027). Needs Playwright with Chromium, which is not part of this repo.
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

const here = import.meta.dirname, place = process.argv[3], out = path.join(here, 'StageSimulator/StageBuilder', place ? `Places/${place}` : 'Scene'), pictures = path.join(here, 'pictures/simulator'), address = (process.argv[2] ?? 'http://localhost:5173/') + (place ? `?place=${place}` : '')
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright')
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })
page.on('pageerror', (e: Error) => console.error(e.message))
const file = '/@fs' + path.join(here, 'page.ts')
async function open() {
  await page.goto(address); await page.waitForFunction('window.stage && !document.getElementById("wait")', null, { timeout: 120000 })
  await page.addStyleTag({ content: '#view{position:fixed!important;inset:0!important;width:1920px!important;height:1080px!important}' })
  await page.evaluate(`import(${JSON.stringify(file)}).then(m => { window.unreal = m; window.only = m.setUp(); })`)
}
fs.mkdirSync(out, { recursive: true }); fs.mkdirSync(pictures, { recursive: true })
for (let tries = 3; ; tries--) try { await open(); break } catch (e) { if (tries === 1) throw e } // the first time, Vite prepares the exporter and loads the page again
if (!place) for (const name of ['front', 'booth', 'tent']) { const url: string = await page.evaluate(`window.unreal.picture(window.only, '${name}')`); fs.writeFileSync(path.join(pictures, name + '.jpg'), Buffer.from(url.split(',')[1], 'base64')) }
const { glb, about } = await page.evaluate('window.unreal.scene()')
fs.writeFileSync(path.join(out, 'stage.glb'), Buffer.from(glb, 'base64')); fs.writeFileSync(path.join(out, 'scene.json'), JSON.stringify(about, null, 1) + '\n')
console.log(`${about.objects} objects, ${about.lights.length} lights, ${(glb.length * .75 / 1e6).toFixed(1)} MB`); await browser.close()
