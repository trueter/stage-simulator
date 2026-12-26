// Play live on the real stage: what the buttons do to the light.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildStage } from '@stage/core'
import { BEATS, createLimiter, createLivePlay, lightPoints, pixelMap, PRESSES, run } from '@stage/lights'
import type { Press } from '@stage/lights'
import { mostFlashes } from '../../../../packages/lights/test/flashes.ts'
import event from '../../event.ts'
import { show } from './show.ts'

const stage = buildStage(event.stages[0].stage), px = pixelMap(stage), plan = show.live!, FPS = 40; lightPoints(px, stage)
const buf = new Uint8Array(px.length * 4), spill = new Float32Array(24), zones = [...Array(8).keys()], zone = (id: string) => stage.zones.findIndex(z => z.id === id)
const bright = (z: number) => spill[z * 3] + spill[z * 3 + 1] + spill[z * 3 + 2], whole = () => zones.reduce((s, z) => s + bright(z), 0)

function player(bpm = 120) {
  const live = createLivePlay(plan, show.programs); let t = 0; live.press('bpm', bpm, 0)
  const step = (seconds: number, each?: (t: number) => void) => { for (let i = Math.round(seconds * FPS); i > 0; i--) { t += 1 / FPS; live.step(t); live.draw(px, 1, buf, spill); each?.(t) } }
  return { live, step, press: (what: Press, value = 1) => live.press(what, value, t), get t() { return t } }
}

test('every look of every level shows, and each level is brighter than the one before', () => {
  const means = plan.levels.map((l, level) => l.looks.map((_, look) => { const p = player(); p.press('level', level); p.press('look', look); p.step(5); assert.equal(p.live.now.program, l.looks[look]); let sum = 0; p.step(6, () => { sum += whole() }); return sum / (6 * FPS) }).reduce((a, b) => a + b) / l.looks.length)
  for (let i = 1; i < means.length; i++) assert.ok(means[i] > means[i - 1] * 1.05, `light of the levels: ${means.map(v => v.toFixed(2))}`)
})

test('nothing jumps when a level or look is picked, also in the middle of another change', () => {
  const p = player(); p.press('level', 0); p.step(6); let was = buf.slice(), most = 0, when = 0
  const watch = (t: number) => { let sum = 0; for (let i = 0; i < buf.length; i++) sum += Math.abs(buf[i] - was[i]); sum /= px.length * 3 * 255; if (sum > most) { most = sum; when = t } was = buf.slice() }
  p.press('level', 1); p.step(.7, watch); p.press('level', 0); p.step(.6, watch); p.press('look', 1); p.step(1, watch); p.press('level', 1); p.step(1.2, watch); p.press('moment', 0); p.step(3, watch); assert.ok(most < .04, `${most} from one frame to the next, at ${when}`)
})

test('the build gathers the light in the legs of the pyramid until the drop lets it go', () => {
  const p = player(); p.press('level', 2); p.step(5); const legs = zone('centre'), star = zone('star'), before = bright(star)
  p.press('build'); p.step(BEATS.build / 2 + .1); assert.equal(p.live.now.build, 1); let rest = 0, poles = 0; p.step(4, () => { rest = Math.max(rest, bright(star)); poles += bright(legs) / 4 / FPS }); assert.ok(rest < before * .1, 'the star is dark'); assert.ok(poles > .5, `the legs shine: ${poles}`); assert.ok(p.live.now.build === 1, 'it waits for the drop')
  p.press('drop'); p.step(.3); assert.deepEqual([p.live.now.level, p.live.now.build, p.live.now.program], [3, 0, 'Full power']); assert.ok(bright(star) > rest * 3)
  p.press('drop'); p.step(1); assert.equal(p.live.now.program, 'Rainbow', 'another drop, another look')
  p.press('build'); p.step(2); p.press('build', 0); p.step(1.1); assert.equal(p.live.now.build, 0)
})

test('the safe light is steady, whatever else is pressed, and goes back to what was there', () => {
  const p = player(); p.press('level', 3); p.press('look', 2); p.step(3); p.press('safe'); p.step(1); const first = buf.slice(); assert.ok(bright(zone('front')) > .1 && bright(zone('centre')) > .02); p.press('accent', 0); p.press('build'); p.step(3, () => assert.deepEqual(buf, first)); p.press('safe', 0); p.step(2); assert.equal(p.live.now.program, 'Heartbeat')
})

test('an accent shows and goes away again', () => {
  plan.accents.forEach((a, i) => { const p = player(), q = player(); for (const x of [p, q]) { x.press('level', 0); x.step(6) } p.press('accent', i); let more = 0; for (let k = 0; k < a.beats / 2 * FPS + 4; k++) { p.step(1 / FPS); const with_ = whole(); q.step(1 / FPS); more = Math.max(more, with_ - whole()) } assert.ok(more > .05, `${a.name}: ${more}`); p.step(.1); const end = buf.slice(); q.step(.1); assert.deepEqual(end, buf.slice()) })
})

test('looks change by themselves only when asked, and stay on their level', () => {
  const p = player(200); p.press('level', 1); p.step(25); assert.equal(p.live.now.program, 'Golden hour'); p.press('auto'); const seen = new Set<string>(); p.step(80, () => { seen.add(p.live.now.program); assert.equal(p.live.now.level, 1) }); assert.deepEqual([...seen], plan.levels[1].looks)
})

test('a source may know only a part: a beat without a level, or a level without a beat', () => {
  const p = player(); p.press('level', 1); p.live.hear({ bpm: 126, beat: 0 }, p.t); p.step(4); assert.equal(p.live.now.bpm, 126); assert.equal(p.live.now.level, 1); p.live.hear({ level: 2 }, p.t); p.step(1); assert.deepEqual([p.live.now.level, p.live.now.bpm], [2, 126]); p.live.hear({ drop: true, level: 99 }, p.t); assert.equal(p.live.now.level, 3)
})

test('a source never ends the safe light, but its level counts afterwards', () => {
  const p = player(); p.press('level', 1); p.step(3); p.press('safe'); p.step(1); const first = buf.slice()
  p.live.hear({ bpm: 130, level: 3, moment: 0, accent: 0, build: true, drop: true }, p.t); p.step(3, () => assert.deepEqual(buf, first)); assert.deepEqual([p.live.now.safe, p.live.now.building, p.live.now.moment, p.live.now.bpm], [true, false, -1, 130])
  p.press('safe', 0); p.step(2); assert.equal(p.live.now.level, 3); assert.equal(p.live.now.program, plan.levels[3].looks[0])
})

test('while time stands still a change shows at once', () => { const live = createLivePlay(plan, show.programs); live.press('level', 1, 5); live.step(5); live.step(5); live.draw(px, 1, buf, spill); const first = buf.slice(); live.step(5); live.draw(px, 1, buf, spill); assert.deepEqual(buf, first); assert.ok(whole() > .3) })

/** The most flashes in a second of any zone and of the whole stage, and for which share of the time the limiter held something back. */
function flashes(seconds: number, allowed: number, draw: (t: number) => void) {
  const limiter = createLimiter(), seen = Array.from({ length: 27 }, () => [] as { t: number; v: number }[]); let held = 0
  for (let i = 0; i < seconds * FPS; i++) { const t = i / FPS; draw(t); limiter.apply(px, buf, spill, t, allowed); if (limiter.held > .05) held++; for (let k = 0; k < 24; k++) seen[k].push({ t, v: spill[k] }); for (let c = 0; c < 3; c++) seen[24 + c].push({ t, v: zones.reduce((s, z) => s + spill[z * 3 + c], 0) / 8 }) }
  return { most: Math.max(...seen.map(s => mostFlashes(s))), held: held / seconds / FPS }
}

test('the flash limiter leaves the programs as they are at their usual speed', () => {
  for (const p of show.programs) { const { held } = flashes(12, 3, t => run(px, p, p, 1, t, 1, buf, spill)); assert.equal(held, 0, p.name) }
  for (const bpm of [100, 128, 174]) plan.levels.forEach((l, level) => l.looks.forEach((name, look) => { const live = createLivePlay(plan, show.programs); live.press('bpm', bpm, 0); live.press('level', level, 0); live.press('look', look, 0); const { held } = flashes(12, 3, t => { live.step(t); live.draw(px, 1, buf, spill) }); assert.ok(held < .06, `${name} at ${bpm}: held back ${(held * 100).toFixed(1)}% of the time`) }))
})

test('no one can make the stage flash too often, however wildly they press', () => {
  let seed = 11; const chance = (n: number) => (seed = seed * 16807 % 2147483647) % n
  for (const allowed of [1, 3]) { const live = createLivePlay(plan, show.programs); live.press('bpm', 200, 0); const { most, held } = flashes(20, allowed, t => { if (chance(6) === 0) live.press(PRESSES[chance(PRESSES.length - 3)], chance(4), t); live.step(t); live.draw(px, 1, buf, spill) }); assert.ok(most <= allowed, `${most} flashes`); assert.ok(held > 0) }
})
