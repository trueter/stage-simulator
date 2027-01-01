// Play live on the real stage: what the buttons do to the light.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildStage } from '@stage/core'
import { BEATS, createEar, createLimiter, createLivePlay, createSpectrum, lightPoints, pixelMap, PRESSES, run, testBeat } from '@stage/lights'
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
  const means = plan.levels.map((l, level) => l.looks.map((_, look) => { const p = player(); p.press('level', level); p.press('look', look); p.step(5); assert.equal(p.live.now.program, l.looks[look].name); let sum = 0; p.step(6, () => { sum += whole() }); return sum / (6 * FPS) }).reduce((a, b) => a + b) / l.looks.length)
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
  p.press('drop'); p.step(.3); assert.deepEqual([p.live.now.level, p.live.now.build, p.live.now.program], [3, 0, 'Full stage']); assert.ok(bright(star) > rest * 3)
  p.press('drop'); p.step(1); assert.equal(p.live.now.program, 'Great star', 'another drop, another look')
  p.press('build'); p.step(2); p.press('build', 0); p.step(1.1); assert.equal(p.live.now.build, 0)
})

test('the safe light is steady, whatever else is pressed, and goes back to what was there', () => {
  const p = player(); p.press('level', 3); p.press('look', 1); p.step(3); p.press('safe'); p.step(1); const first = buf.slice(); assert.ok(bright(zone('front')) > .1 && bright(zone('centre')) > .02); p.press('accent', 0); p.press('build'); p.step(3, () => assert.deepEqual(buf, first)); p.press('safe', 0); p.step(2); assert.equal(p.live.now.program, 'Great star')
})

test('the blackout is dark at once for as long as it is held, and the show goes on underneath', () => {
  const p = player(), q = player(); for (const x of [p, q]) { x.press('level', 2); x.step(3) } assert.ok(whole() > .1); p.press('blackout'); assert.equal(p.live.now.dark, true)
  p.step(2, () => { assert.ok(buf.every((v, i) => i % 4 === 3 || v === 0)); assert.equal(whole(), 0); assert.equal(p.live.laser(3), null); assert.equal(p.live.draw(px, 1, buf, spill).strength, 0) })
  p.press('level', 3); p.step(1.5); p.press('blackout', 0); p.step(.1); const after = buf.slice(); q.step(2); q.press('level', 3); q.step(1.6); assert.deepEqual(after, buf.slice(), 'as if it had never been dark')
  p.press('blackout'); p.live.begin(show.programs[0].name); assert.equal(p.live.now.dark, false, 'a new show begins with light')
})

test('an accent shows and goes away again', () => {
  plan.accents.forEach((a, i) => { const p = player(), q = player(), its = (v: typeof px[number]) => (a.rest?.(v) ?? 1) === 1 /* what the accent lights: the rest may step back for it */; for (const x of [p, q]) { x.press('level', 0); x.step(6) } p.press('accent', i); let more = 0; for (let k = 0; k < a.beats / 2 * FPS + 4; k++) { p.step(1 / FPS); const with_ = sumOf(its); q.step(1 / FPS); more = Math.max(more, with_ / sumOf(its) - 1) } assert.ok(more > .2, `${a.name}: ${more}`); p.step(.1); const end = buf.slice(); q.step(.1); assert.deepEqual(end, buf.slice()) })
})

test('what a hand picks is there after a second, and what the music brings takes its time', () => {
  const p = player(), q = player(), settled = (x: typeof p, seconds: number) => { x.step(seconds); return x.live.laser(3)!.bright }; for (const x of [p, q]) { x.press('level', 1); x.step(4); x.live.follow(true, x.t) }
  q.live.hear({ level: 3 }, q.t); const slow = settled(q, 1.1); p.press('level', 3); const fast = settled(p, 1.1); assert.ok(fast > slow * 2, `${fast} and ${slow}`)
})

test('the rest of the stage steps back for an accent and comes back, and the sign stays', () => {
  plan.accents.forEach((a, i) => { if (!a.rest) return; const p = player(), q = player(), rest = (v: typeof px[number]) => a.rest!(v) < 1, sign = (v: typeof px[number]) => v.role === 'outline'; for (const x of [p, q]) { x.press('level', 2); x.step(5) }
    p.press('accent', i); p.step(a.beats / 4); const [low, kept] = [sumOf(rest), sumOf(sign)]; q.step(a.beats / 4); assert.ok(low < sumOf(rest) * .45, a.name); assert.ok(kept >= sumOf(sign), `${a.name}: the sign`); p.step(a.beats / 4 + .1); const end = buf.slice(); q.step(a.beats / 4 + .1); assert.deepEqual(end, buf.slice()) })
})

test('Lanterns lights some flowers and never all of them, and Sap rises leaves them still and moves the trees', () => {
  const flowers = [...new Set(px.filter(v => v.role === 'flower').map(v => v.spiral))], of = (role: string) => (v: typeof px[number]) => v.role === role, swing = (all: number[]) => 1 - Math.min(...all) / Math.max(...all)
  const watch = (look: number) => { const p = player(), seen = { each: flowers.map(() => [] as number[]), flowers: [] as number[], trees: [] as number[] }; p.press('level', 1); p.press('look', look); p.step(3); for (let k = 0; k < 32; k++) { p.step(.25); flowers.forEach((f, i) => { seen.each[i].push(sumOf(v => v.spiral === f && v.role === 'flower')) }); seen.flowers.push(sumOf(of('flower'))); seen.trees.push(sumOf(of('tree'))) } return seen }
  const lanterns = watch(0), sap = watch(2); assert.deepEqual([0, 2].map(i => plan.levels[1].looks[i].name), ['Lanterns', 'Sap rises'])
  for (const one of lanterns.each) assert.ok(swing(one) > .8); assert.ok(swing(lanterns.flowers) < .35, `${swing(lanterns.flowers)}`); assert.ok(swing(lanterns.trees) < .05); assert.ok(swing(sap.trees) > .7); assert.ok(swing(sap.flowers) < .05)
})

test('Spirals and Pinwheels move inside each flower, whose light stays about the same', () => {
  for (const [level, name] of [[1, 'Spirals'], [2, 'Pinwheels']] as const) {
    const p = player(), one = (v: typeof px[number]) => v.role === 'flower' && v.spiral === 3, mine = px.filter(one), all: number[] = [], least = mine.map(() => 999), most = mine.map(() => 0); p.press('level', level); p.press('look', plan.levels[level].looks.findIndex(l => l.name === name)); p.step(3)
    for (let k = 0; k < 32; k++) { p.step(.25); all.push(sumOf(one)); mine.forEach((v, i) => { const now = buf[v.id * 4] + buf[v.id * 4 + 1] + buf[v.id * 4 + 2]; least[i] = Math.min(least[i], now); most[i] = Math.max(most[i], now) }) }
    const whole = 1 - Math.min(...all) / Math.max(...all), each = mine.reduce((s, _, i) => s + 1 - least[i] / most[i], 0) / mine.length; assert.ok(whole < .45, `${name}: the flower ${whole}`); assert.ok(each > .75, `${name}: its LEDs ${each}`)
  }
})

test('looks change by themselves only when asked, and stay on their level', () => {
  const p = player(200); p.press('level', 1); p.step(45); assert.equal(p.live.now.program, 'Lanterns'); p.press('auto'); const seen = new Set<string>(); p.step(90, () => { seen.add(p.live.now.program); assert.equal(p.live.now.level, 1) }); assert.deepEqual([...seen], plan.levels[1].looks.slice(0, 2).map(l => l.name))
})

test('a source may know only a part: a beat without a level, or a level without a beat', () => {
  const p = player(); p.press('level', 1); p.live.hear({ bpm: 126, beat: 0 }, p.t); p.step(4); assert.equal(p.live.now.bpm, 126); assert.equal(p.live.now.level, 1); p.live.follow(true, p.t); p.live.hear({ level: 2 }, p.t); p.step(1); assert.deepEqual([p.live.now.level, p.live.now.bpm], [2, 126]); p.live.hear({ drop: true, level: 99 }, p.t); assert.equal(p.live.now.level, 3)
})

test('a source never ends the safe light, but its level counts afterwards', () => {
  const p = player(); p.press('level', 1); p.step(3); p.press('safe'); p.step(1); const first = buf.slice()
  p.live.hear({ bpm: 130, moment: 0, accent: 0, build: true, drop: true }, p.t); p.step(3, () => assert.deepEqual(buf, first)); assert.deepEqual([p.live.now.safe, p.live.now.building, p.live.now.moment, p.live.now.bpm], [true, false, 0, 130])
  p.live.hear({ level: 3 }, p.t); p.press('safe', 0); p.step(2); assert.equal(p.live.now.level, 3); assert.equal(p.live.now.program, plan.levels[3].looks[0].name)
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
  for (const bpm of [100, 128, 174]) plan.levels.forEach((l, level) => l.looks.forEach(({ name }, look) => { const live = createLivePlay(plan, show.programs); live.press('bpm', bpm, 0); live.press('level', level, 0); live.press('look', look, 0); const { held } = flashes(12, 3, t => { live.step(t); live.draw(px, 1, buf, spill) }); assert.ok(held < .06, `${name} at ${bpm}: held back ${(held * 100).toFixed(1)}% of the time`) }))
})

test('no one can make the stage flash too often, however wildly they press', () => {
  for (const allowed of [1, 3]) { let seed = 11; const chance = (n: number) => (seed = seed * 16807 % 2147483647) % n, live = createLivePlay(plan, show.programs); live.press('bpm', 200, 0); const { most, held } = flashes(20, allowed, t => { if (chance(6) === 0) live.press(PRESSES[chance(PRESSES.length - 3)], chance(4), t); live.step(t); live.draw(px, 1, buf, spill) }); assert.ok(most <= allowed, `${most} flashes`); assert.ok(held > 0) }
})

const sumOf = (of: (p: typeof px[number]) => boolean) => { let s = 0; for (const p of px) if (of(p)) s += buf[p.id * 4] + buf[p.id * 4 + 1] + buf[p.id * 4 + 2]; return s }

test('the legs of the pyramid keep the beat while there is a kick', () => {
  const swing = (bass: number, of: (p: typeof px[number]) => boolean) => { const p = player(); p.press('level', 1); p.step(6); p.step(4, t => p.live.hear({ sound: { bass, mid: .5, high: .5 } }, t)); assert.equal(p.live.now.hears, true); let least = Infinity, most = 0; p.step(2, t => { p.live.hear({ sound: { bass, mid: .5, high: .5 } }, t); const v = sumOf(of); least = Math.min(least, v); most = Math.max(most, v) }); return 1 - least / most }
  const soft = swing(1, p => p.role === 'pole'); assert.ok(soft > .12 && soft < .35, `${soft}`); assert.ok(swing(0, p => p.role === 'pole') < .05, 'without a kick they stand still')
})

test('every chapter that the music brings has another look, and only a short break gives the old one back', () => {
  const p = player(), hear = (s: Parameters<typeof p.live.hear>[0]) => { p.live.hear(s, p.t); p.step(1); return p.live.now.program }, names = (level: number) => plan.levels[level].looks.map(l => l.name)
  assert.equal(hear({ level: 1 }), names(1)[0]); assert.equal(hear({ level: 2 }), names(2)[0]); assert.equal(hear({ moment: 0 }), 'Open sky'); assert.equal(hear({ level: 2, again: true }), names(2)[0], 'the same as before'); assert.equal(hear({ level: 2 }), names(2)[0], 'nothing new'); assert.equal(hear({ level: 2, part: true }), names(2)[1]); assert.equal(hear({ moment: 0 }), 'Deep water')
  assert.equal(hear({ drop: true }), names(3)[0]); assert.equal(hear({ level: 2 }), names(2)[2]); assert.equal(hear({ drop: true }), names(3)[1]); assert.equal(hear({ level: 1 }), names(1)[1]); assert.equal(hear({ moment: 0 }), 'Open sky')
})

test('nothing but the legs of the pyramid blinks with the beat', () => {
  plan.levels.forEach((l, level) => l.looks.forEach(({ name }, look) => {
    const p = player(); p.press('level', level); p.press('look', look); p.step(6); const all: number[] = []; p.step(8, () => { all.push(sumOf(q => q.role !== 'pole')) }) // 16 beats
    const mean = all.reduce((a, b) => a + b) / all.length; let re = 0, im = 0; all.forEach((v, i) => { const a = 2 * Math.PI * i / (FPS / 2); re += v * Math.cos(a); im += v * Math.sin(a) }); const beat = 2 * Math.hypot(re, im) / all.length / mean; assert.ok(beat < .01, `${name}: ${beat}`)
  }))
})

test('the looks of a level move in different ways', () => {
  const shape = (level: number, look: number) => { const p = player(); p.press('level', level); p.press('look', look); p.step(6); const by = new Float64Array(px.length); const frames: Float64Array[] = []; for (let k = 0; k < 16; k++) { p.step(.5); const f = Float64Array.from(px, q => buf[q.id * 4] + buf[q.id * 4 + 1] + buf[q.id * 4 + 2]); f.forEach((v, i) => { by[i] += v / 16 }); frames.push(f) } return frames.flatMap(f => Array.from(f, (v, i) => px[i].role === 'laser' ? 0 : v - by[i])) }
  plan.levels.forEach((l, level) => { const all = l.looks.map((_, i) => shape(level, i)); for (let a = 0; a < all.length; a++) for (let b = 0; b < a; b++) { let ab = 0, aa = 0, bb = 0; for (let i = 0; i < all[a].length; i++) { ab += all[a][i] * all[b][i]; aa += all[a][i] ** 2; bb += all[b][i] ** 2 } const alike = Math.abs(ab) / Math.sqrt(aa * bb); assert.ok(alike < .6, `${l.looks[a].name} and ${l.looks[b].name}: ${alike.toFixed(2)}`) } })
})

/** The colour of a pixel, whatever its brightness: how much of its light is red, green and blue. */
const tint = (i: number) => { const s = buf[i * 4] + buf[i * 4 + 1] + buf[i * 4 + 2]; return s < 90 ? null : [buf[i * 4] / s, buf[i * 4 + 1] / s, buf[i * 4 + 2] / s] }

test('the beat never changes a colour: they hold until a chapter, a mood or a look changes', () => {
  plan.levels.forEach((l, level) => l.looks.forEach(({ name }, look) => {
    const p = player(), first: (number[] | null)[] = px.map(() => null); p.press('level', level); p.press('look', look); p.step(5); let most = 0
    p.step(16, () => { for (let i = 0; i < px.length; i += 5) { const now = tint(i); if (!now) continue; const was = first[i] ??= now; most = Math.max(most, Math.abs(now[0] - was[0]), Math.abs(now[1] - was[1]), Math.abs(now[2] - was[2])) } }); assert.ok(most < .04, `${name}: ${most}`)
  }))
})

test('a mood has its own colours for rest, for playing and for the peak, and another one follows after a while, when it is quiet', () => {
  const p = player(), colours = () => p.live.now.colours; p.live.begin('Golden hour'); p.press('auto'); p.live.follow(true, p.t, { level: 1 }); p.step(5); assert.equal(colours(), plan.moods[0].play); p.live.hear({ level: 2 }, p.t); { const [a, b, c] = plan.moods[0].play; assert.deepEqual(colours(), [b, a, c], 'the same three for groove and lift, in other places') } p.live.hear({ drop: true }, p.t); assert.equal(colours(), plan.moods[0].peak); p.live.hear({ moment: 0 }, p.t); assert.equal(colours(), plan.moods[0].rest)
  p.live.hear({ level: 1 }, p.t); p.step(BEATS.mood / 2); assert.equal(p.live.now.mood, 0); p.live.hear({ moment: 0 }, p.t); assert.equal(p.live.now.mood, 1); p.press('mood', 3); p.live.follow(true, p.t, { level: 1 }); p.step(BEATS.mood / 2 + 5); p.live.hear({ level: 0 }, p.t); assert.equal(p.live.now.mood, 3, 'one that a person picks stays')
})

test('the laser belongs to the picture: its colour, its level, the build and the drop', () => {
  const p = player(), laser = () => p.live.laser(3), at = (level: number) => { p.press('level', level); p.step(4); let most = 0; p.step(2, () => { most = Math.max(most, laser()?.bright ?? 0) }); return most }
  const [rest, groove, lift, peak] = [0, 1, 2, 3].map(at); assert.equal(rest, 0, 'dark at rest'); assert.ok(groove > 0 && lift > groove && peak > lift); assert.deepEqual(laser()!.colour, plan.moods[0].peak[1]); const wide = laser()!.spread
  p.press('build'); p.step(BEATS.build / 2 + .1); assert.ok(laser()!.spread <= wide * .06, 'closed to a line'); p.press('drop'); p.step(.3); assert.ok(laser()!.spread > wide * .8, 'open again'); p.press('mood', 1); p.step(6); assert.deepEqual(laser()!.colour, plan.moods[1].peak[1]); p.press('safe'); assert.equal(laser(), null)
  let was = 0, most = 0; p.press('safe', 0); p.press('level', 2); p.step(8); was = laser()!.bright; const watch = () => { const now = laser()?.bright ?? 0; most = Math.max(most, now - was); was = now }; p.press('level', 1); p.step(1, watch); p.press('level', 3); p.step(3, watch); assert.ok(most < .45, `it fades in: ${most}`)
  p.press('bpm', 140); p.step(4); let least = 9; most = 0; p.step(2, () => { const b = p.live.laser(1)!.bright; least = Math.min(least, b); most = Math.max(most, b) }); assert.ok(most - least < 1e-9, 'it shines evenly when the beat is faster than the flashes that are allowed')
})

test('without sound the lights go back to the beat', () => { const p = player(), q = player(); for (const x of [p, q]) { x.press('level', 2); x.step(4) } p.step(1, t => p.live.hear({ sound: { bass: 1, mid: 1, high: 1 } }, t)); p.step(2); assert.equal(p.live.now.hears, false); const end = buf.slice(); q.step(3); assert.deepEqual(end, buf.slice()) })

test('a level picked by hand holds until the music may pick again, and the tempo follows all the time', () => {
  const p = player(); p.live.hear({ level: 2 }, p.t); assert.equal(p.live.now.level, 2); p.press('level', 1); p.live.hear({ level: 3, drop: true, build: true, bpm: 130 }, p.t); assert.deepEqual([p.live.now.level, p.live.now.building, p.live.now.follows, p.live.now.bpm], [1, false, false, 130])
  p.live.follow(true, p.t, { level: 3 }); assert.deepEqual([p.live.now.level, p.live.now.follows], [3, true]); p.press('accent', 1); p.press('build'); assert.equal(p.live.now.follows, true, 'an accent or a build by hand changes nothing about that')
})

test('music never makes the stage flash more often than allowed, and the limit takes little away', () => {
  for (const bpm of [124, 174]) {
    const whole = testBeat(24_000, bpm), bar = Math.round(240 / bpm * 24_000), song = whole.subarray(bar * 8, bar * 20) /* half the groove, the break and half the drop */, long = song.length / 24_000, spectrum = createSpectrum(24_000), ear = createEar(spectrum.pace), live = createLivePlay(plan, show.programs); live.begin('Golden hour'); live.follow(true, 0, { level: 0 }); let next = 0, lost = 0, n = 0
    const limiter = createLimiter(), seen = zones.map(() => [] as { t: number; v: number }[])
    const hearTo = (t: number) => { while (next / 24_000 < t && next + 600 <= song.length) { spectrum.feed(song.subarray(next, next + 600), (next + 599) / 24_000, look => live.hear(ear.hear(look).signal, look.at)); next += 600 } }
    for (let i = 1; i < long * FPS; i++) { const t = i / FPS; hearTo(t); live.step(t); live.draw(px, 1, buf, spill); limiter.apply(px, buf, spill, t, 3); lost += limiter.lost; n++; zones.forEach(z => seen[z].push({ t, v: spill[z * 3] })) }
    for (const z of zones) { const total = px.reduce((s, p) => s + (p.z8 === z ? p.weight ?? 0 : 0), 0), most = mostFlashes(seen[z].map(({ t, v }) => ({ t, v: v / total }))); assert.ok(most <= 3, `${stage.zones[z].id}: ${most} flashes at ${bpm}`) } assert.ok(lost / n < .12, `${bpm}: ${lost / n}`)
  }
})
