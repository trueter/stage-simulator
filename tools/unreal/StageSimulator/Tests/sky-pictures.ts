// The sky of the stage page at twelve times of day and in the themes with a sky of their own, its plain from four places, its mirror balls and its laser, to compare the app's with: sky.png, ground.png, mirror.png and laser.png. After the page's have changed, and the files in Shaders with them:
//   node tools/unreal/StageSimulator/Tests/sky-pictures.ts [address of the simulator]
// Start the simulator first (pnpm dev afrikaburn-2027). Needs Playwright with Chromium, which is not part of this repo.
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { GROUND_PAINT, ROAD_GLSL } from '@stage/renderer/ground-shader'
import { laserDefaults } from '@stage/renderer/laser-beams'
import type { LaserSettings } from '@stage/renderer/laser-beams'
import { BEAM_FRAG, BEAM_VERT, SHEET_FRAG, SPOT } from '@stage/renderer/laser-shader'
import { ballShader, SPOTS } from '@stage/renderer/mirror-shader'
import { HILL_FRAG, SKY_FRAG } from '@stage/renderer/sky-shaders'
import { look } from '../../../../events/afrikaburn-2027/stages/why-not/look.ts'
import { png } from '../png.ts'

/** Both skies are drawn FINER times as large and then made smaller, or the stars would fill such small pictures. */
export const WIDE = 128, HIGH = 72, FINER = 4, ACROSS = 4, FILE = path.join(import.meta.dirname, 'sky.png')
/** ahead: where it looks, as x, y and z on the stage. fov: degrees from top to bottom. white: the light that is white in the picture. theme: one that has a sky of its own. These come last. */
export interface SkyPicture { name: string; hour: number; clouds: number; eye: number; ahead: [number, number, number]; fov: number; white: number; theme?: string }
export const PICTURES: SkyPicture[] = ([
  ['midday', 12.6, .55, 1.7, [0, .35, -1], 60, 1.5], ['afternoon', 15.8, .55, 1.7, [1, .35, -.3], 60, 3], ['sunset', 17.75, .55, 1.7, [-1, .3, .6], 60, 1], ['sunrise', 7.8, .55, 1.7, [.35, .2, 1], 50, 3], ['dawn', 6.96, .55, 1.7, [.2, .25, 1], 50, .8], ['dusk', 18.56, .55, 1.7, [-1, .35, .4], 60, .3],
  ['night', 23, .55, 1.7, [.5, .5, 1], 60, .4], ['Milky Way', 4, .55, 1.7, [-.6, .55, -.4], 60, .4], ['stars', 23, 0, 1.7, [.5, .8, 1], 30, .4], ['mountains', 15.8, .55, 1.7, [0, .09, 1], 20, 1.2], ['mountains to the south', 17, .55, 1.7, [-1, .09, .5], 20, 1.2], ['many clouds', 16.5, .8, 20, [.8, .5, -.4], 60, 3],
  ['Thai, midday', 12.6, .55, 1.7, [0, .35, -1], 60, 1.5, 'Thai'], ['Thai, rocks', 15.8, .55, 1.7, [-1, .09, .25], 20, 1.2, 'Thai'], ['Thai, rocks at sunset', 17.9, .55, 1.7, [-.35, .09, -1], 24, 1, 'Thai'], ['Thai, night', 23, .55, 1.7, [.5, .3, 1], 60, .4, 'Thai'],
  ['Japanese, midday', 12.6, .4, 1.7, [-1, .12, .3], 50, 1.5, 'Japanese'], ['Japanese, snow', 15.8, .2, 1.7, [-1, .14, .36], 20, 1.2, 'Japanese'], ['Japanese, sunset', 17.9, .4, 1.7, [-1, .12, -.2], 50, 1, 'Japanese'], ['Japanese, night', 23, .55, 1.7, [-1, .2, .3], 60, .4, 'Japanese'],
] as [string, number, number, number, [number, number, number], number, number, string?][]).map(([name, hour, clouds, eye, ahead, fov, white, theme]) => ({ name, hour, clouds, eye, ahead, fov, white, theme }))
/** Eye and what it looks at, in metres on the stage. Only the colour of the plain, without light. */
export interface GroundPicture { name: string; at: [number, number, number]; look: [number, number, number]; fov: number; white: number }
export const GROUND_FILE = path.join(import.meta.dirname, 'ground.png'), GROUND_FINER = 2
export const GROUND: GroundPicture[] = [
  { name: 'a street close by', at: [-44, 9, 6], look: [-44, 0, 0], fov: 50, white: .7 }, { name: 'sand and street', at: [-20, 40, 30], look: [-30, 0, 0], fov: 60, white: .7 },
  { name: 'round the stage', at: [0, 330, 1], look: [0, 0, 0], fov: 55, white: .7 }, { name: 'the city', at: [-330, 1500, -1500], look: [-330, 0, -470], fov: 44, white: .7 },
]
/** The painted sand is not part of the comparison. This even colour takes its place. */
export const SAND = [.25, .17, .11]
/** One ball close by, or the spots of light that one throws on the floor or on a wall at z = -3. number: which ball, or which of the two that throw spots. */
export interface MirrorPicture extends GroundPicture { shows: 'ball' | 'floor' | 'wall'; ball: [number, number, number]; radius: number; number: number }
export const MIRROR_FILE = path.join(import.meta.dirname, 'mirror.png'), MIRROR_FINER = 4
export const MIRRORS: MirrorPicture[] = [
  { name: 'a ball from the crowd', shows: 'ball', ball: [-1.05, 3, .35], radius: .22, number: 0, at: [-1.4, 1.7, 2.6], look: [-1.05, 3, .35], fov: 11, white: 2 }, { name: 'a ball from below', shows: 'ball', ball: [1.1, 3.3, .1], radius: .17, number: 3, at: [1.5, 1.5, -.6], look: [1.1, 3.3, .1], fov: 12, white: 2 },
  { name: 'spots on the floor', shows: 'floor', ball: [-1.05, 3, .35], radius: .22, number: 0, at: [0, 7, 5], look: [0, 0, .5], fov: 60, white: .8 }, { name: 'spots on a wall', shows: 'wall', ball: [1.65, 2.82, .5], radius: .23, number: 1, at: [1, 2, 4], look: [1, 2.4, -3], fov: 55, white: .8 },
]
/** The light for these pictures. No hour looks like this, but every part of it shows. */
export const MIRROR_LIGHT = {
  spin: 7.31, zones: [[.9, .1, .3], [.2, .3, 1], [1, .5, .1], [.1, .8, .3], [.7, .1, .8], [.9, .8, .2], [.1, .6, .9], [.5, .5, .5]], sky: [.2, .28, .4], ground: [.3, .2, .12], under: [.08, .05, .06], key: [1.1, 1, .8], keyWay: [.35, .5, .79],
}
/** The laser alone in the dark, with one box in the way of its beams and nothing above. */
export interface LaserPicture extends GroundPicture { time: number; laser: LaserSettings }
export const LASER_FILE = path.join(import.meta.dirname, 'laser.png'), LASER_FINER = 4, LASER_FROM: [number, number, number] = [0, 3.7, -1.3], LASER_BOX = { m: [1, .5, 5], x: [-.8, .8], y: [0, 2.6], z: [-.3, .3] }
export const LASERS: LaserPicture[] = [
  { name: 'a fan from the crowd', at: [.6, 1.7, 9], look: [0, 3, -1], fov: 58, white: .6, time: 11.3, laser: { ...laserDefaults(), beams: 9 } },
  { name: 'a cone from the side', at: [-9, 2.4, 3], look: [0, 2.6, 5], fov: 60, white: .4, time: 40.2, laser: { ...laserDefaults(), pattern: 'Cone', color: 'rainbow', beams: 16, spread: 60 } },
  { name: 'liquid sky', at: [.6, 1.7, 9], look: [0, 3, -1], fov: 58, white: .3, time: 7.7, laser: { ...laserDefaults(), pattern: 'Liquid sky', color: '#ffffff', spread: 95 } },
  { name: 'a tunnel', at: [2, 2.2, 8], look: [0, 3.4, -1], fov: 58, white: .3, time: 23.9, laser: { ...laserDefaults(), pattern: 'Tunnel', color: '#2a5aff', spread: 60 } },
]
const hash = (code: string) => createHash('sha256').update(code).digest('hex').slice(0, 16)
/** Change with the page's shaders. */
export const shaders = () => hash(SKY_FRAG + HILL_FRAG), groundShaders = () => hash(ROAD_GLSL + GROUND_PAINT), mirrorShaders = () => hash(SPOTS + ballShader(look.mirrors)), laserShaders = () => hash(BEAM_VERT + BEAM_FRAG + SHEET_FRAG + JSON.stringify(SPOT))
/** Averages finer x finer pixels. */
export function smaller(light: ArrayLike<number>, finer = FINER) {
  const out = new Float64Array(WIDE * HIGH * 3); for (let y = 0, i = 0; y < HIGH * finer; y++) for (let x = 0; x < WIDE * finer; x++) for (let c = 0; c < 3; c++, i++) out[((y / finer | 0) * WIDE + (x / finer | 0)) * 3 + c] += light[i] / finer ** 2; return out
}
/** Light to a byte. The root leaves more steps for the dark. */
export const toByte = (light: number, white: number) => Math.round(255 * Math.sqrt(Math.max(0, Math.min(1, light / white))))

if (import.meta.main) {
  const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright'), browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), page = await browser.newPage({ viewport: { width: 640, height: 360 } })
  await page.goto(process.argv[2] ?? 'http://localhost:5173/'); await page.waitForFunction("window.stage?.pixels?.().leds > 0 && !document.body.classList.contains('loading')", null, { timeout: 120000 })
  const ask = async (what: string, pictures: { white: number }[], finer: number, file: string, note: string) => {
    const inside = '/@fs' + path.join(import.meta.dirname, 'sky-page.ts'), light = (await page.evaluate(`import(${JSON.stringify(inside)}).then(m => m.${what}(${JSON.stringify(pictures)}, ${WIDE * finer}, ${HIGH * finer}))`) as number[][]).map(l => smaller(l, finer)), rows = Math.ceil(pictures.length / ACROSS), sheet = new Uint8Array(WIDE * ACROSS * HIGH * rows * 3)
    pictures.forEach((p, n) => { for (let y = 0; y < HIGH; y++) for (let x = 0; x < WIDE; x++) for (let c = 0; c < 3; c++) sheet[(((n / ACROSS | 0) * HIGH + y) * WIDE * ACROSS + n % ACROSS * WIDE + x) * 3 + c] = toByte(light[n][(y * WIDE + x) * 3 + c], p.white) })
    fs.writeFileSync(file, png(WIDE * ACROSS, HIGH * rows, 3, sheet, note)); console.log(`${pictures.length} pictures in ${file}`)
  }
  await ask('skies', PICTURES, FINER, FILE, shaders()); await ask('mirrors', MIRRORS.map(p => ({ ...p, light: MIRROR_LIGHT })), MIRROR_FINER, MIRROR_FILE, mirrorShaders()); await ask('lasers', LASERS.map(p => ({ ...p, from: LASER_FROM, box: LASER_BOX })), LASER_FINER, LASER_FILE, laserShaders()); await ask('grounds', GROUND, GROUND_FINER, GROUND_FILE, groundShaders()); await browser.close()
}
