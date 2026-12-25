// The sky of the stage page at twelve times of day, to compare the app's sky with: sky.png. After the page's sky has changed and Shaders/Sky.ush with it:
//   node tools/unreal/StageApp/Tests/sky-pictures.ts [address of the simulator]
// Start the simulator first (pnpm dev afrikaburn-2027). Needs Playwright with Chromium, which is not part of this repo.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { HILL_FRAG, SKY_FRAG } from '@stage/renderer/sky-shaders';
import { png } from '../png.ts';

/** Both skies are drawn FINER times as large and then made smaller, or the stars would fill such small pictures. */
export const WIDE = 128, HIGH = 72, FINER = 4, ACROSS = 4, FILE = path.join(import.meta.dirname, 'sky.png');
/** ahead: where it looks, as x, y and z on the stage. fov: degrees from top to bottom. white: the light that is white in the picture. */
export interface SkyPicture { name: string; hour: number; clouds: number; eye: number; ahead: [number, number, number]; fov: number; white: number }
export const PICTURES: SkyPicture[] = ([
  ['midday', 12.6, .55, 1.7, [0, .35, -1], 60, 1.5], ['afternoon', 15.8, .55, 1.7, [1, .35, -.3], 60, 3], ['sunset', 17.75, .55, 1.7, [-1, .3, .6], 60, 1], ['sunrise', 7.8, .55, 1.7, [.35, .2, 1], 50, 3], ['dawn', 6.96, .55, 1.7, [.2, .25, 1], 50, .8], ['dusk', 18.56, .55, 1.7, [-1, .35, .4], 60, .3],
  ['night', 23, .55, 1.7, [.5, .5, 1], 60, .4], ['Milky Way', 4, .55, 1.7, [-.6, .55, -.4], 60, .4], ['stars', 23, 0, 1.7, [.5, .8, 1], 30, .4], ['mountains', 15.8, .55, 1.7, [0, .09, 1], 20, 1.2], ['mountains to the south', 17, .55, 1.7, [-1, .09, .5], 20, 1.2], ['many clouds', 16.5, .8, 20, [.8, .5, -.4], 60, 3],
] as [string, number, number, number, [number, number, number], number, number][]).map(([name, hour, clouds, eye, ahead, fov, white]) => ({ name, hour, clouds, eye, ahead, fov, white }));
/** Changes with the page's sky shaders. */
export const shaders = () => createHash('sha256').update(SKY_FRAG + HILL_FRAG).digest('hex').slice(0, 16);
/** Averages FINER x FINER pixels. */
export function smaller(light: ArrayLike<number>) {
  const out = new Float64Array(WIDE * HIGH * 3); for (let y = 0, i = 0; y < HIGH * FINER; y++) for (let x = 0; x < WIDE * FINER; x++) for (let c = 0; c < 3; c++, i++) out[((y / FINER | 0) * WIDE + (x / FINER | 0)) * 3 + c] += light[i] / FINER ** 2; return out;
}
/** Light to a byte. The root leaves more steps for the dark. */
export const toByte = (light: number, white: number) => Math.round(255 * Math.sqrt(Math.max(0, Math.min(1, light / white))));

if (import.meta.main) {
  const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright'), browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  await page.goto(process.argv[2] ?? 'http://localhost:5173/'); await page.waitForFunction("window.stage?.pixels?.().leds > 0 && !document.body.classList.contains('loading')", null, { timeout: 120000 });
  const inside = '/@fs' + path.join(import.meta.dirname, 'sky-page.ts'), light = (await page.evaluate(`import(${JSON.stringify(inside)}).then(m => m.skies(${JSON.stringify(PICTURES)}, ${WIDE * FINER}, ${HIGH * FINER}))`) as number[][]).map(smaller); await browser.close();
  const sheet = new Uint8Array(WIDE * ACROSS * HIGH * Math.ceil(PICTURES.length / ACROSS) * 3);
  PICTURES.forEach((p, n) => { for (let y = 0; y < HIGH; y++) for (let x = 0; x < WIDE; x++) for (let c = 0; c < 3; c++) sheet[(((n / ACROSS | 0) * HIGH + y) * WIDE * ACROSS + n % ACROSS * WIDE + x) * 3 + c] = toByte(light[n][(y * WIDE + x) * 3 + c], p.white); });
  fs.writeFileSync(FILE, png(WIDE * ACROSS, HIGH * Math.ceil(PICTURES.length / ACROSS), 3, sheet, shaders())); console.log(`${PICTURES.length} pictures in ${FILE}`);
}
