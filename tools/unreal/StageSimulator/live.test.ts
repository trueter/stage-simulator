import fs from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { asLight, channelMap, createLivePlay, createTestBeat, LASER_PATTERNS, lightPoints, pixelMap, PRESSES, STEPS, SURE } from '@stage/lights'
import type { Press } from '@stage/lights'
import { lightList } from '../../bridge/light-list.ts'
import { mostFlashes } from '../../../packages/lights/test/flashes.ts'
import { show } from '../../../events/afrikaburn-2027/stages/why-not/show.ts'
import { looksData } from './looks.ts'
import { names } from './demos.ts'
import { CHOICE_BYTES, demoPlayer, HEARD_BYTES, LIVE_BYTES, OLD, SOUND_BYTES, TENT_BYTES } from './Tests/demo-frame.ts'
import { clang, program } from './Tests/processor.ts'
import { dat, ext, PARTS } from '../../rekordbox/made-up.ts'

const { built } = await lightList('afrikaburn-2027', 'why-not'), px = pixelMap(built), { at, size } = channelMap(built, px); lightPoints(px, built)
const press = (what: Press, value = 1, ago = 0) => ({ pressed: PRESSES.indexOf(what) + 1, value, ago })

test('playing live in the app shows what it shows on the page, also in the old engine of Windows', async () => {
  for (const [windows, theme] of [[false, 0], [true, 1]] as const) {
    const drawn = await demoPlayer(size, windows, windows ? OLD : ''), draw = (choice: number, t: number, more: Parameters<typeof drawn>[2] = {}, sound?: Parameters<typeof drawn>[3]) => drawn(choice, t, { theme, ...more }, sound), page = createLivePlay(show.live!, show.programs); page.wear(show.themes![theme]); const buf = new Uint8Array(px.length * 4), spill = new Float32Array(24); let t = 10
    draw(1, t); page.begin(show.programs[0].name); const presses: [Press, number, number][] = [['level', 1, 0], ['bpm', 128, 0], ['look', 1, 0], ['mood', 2, 0], ['level', 2, 0], ['accent', 1, 0], ['build', 1, 0], ['drop', 1, 0], ['tap', 1, .01], ['tap', 1, .01], ['tap', 1, .01], ['moment', 0, 0], ['safe', 1, 0], ['safe', 0, 0], ['blackout', 1, 0], ['blackout', 0, 0]]
    presses.forEach(([what, value, ago], i) => {
      t += .025; const first = draw(1, t, { live: 1, ...press(what, value, ago) }); page.press(what, value, t - ago); page.step(t); page.draw(px, 1, buf, spill); assert.equal(first.live.on, 1)
      for (let k = 0; k < 18 + i; k++) { t += .025; page.step(t); if (k < 17 + i) { draw(1, t, { live: 1 }); page.draw(px, 1, buf, spill) } }
      const got = draw(1, t, { live: 1 }), n = page.now; page.draw(px, 1, buf, spill); let other = 0; for (let p = 0; p < px.length; p++) if (at[p] >= 0 && [0, 1, 2].some(c => Math.abs(got.lights[at[p] + c] - buf[p * 4 + c]) > 3)) other++
      assert.ok(other < px.length * .015, `${what}: ${other} pixels have another colour`); assert.deepEqual([got.live.level, got.live.look, got.live.moment, !!got.live.safe, !!got.live.dark, !!got.live.building], [n.level, n.look, n.moment, n.safe, n.dark, n.building]); assert.ok(Math.abs(got.live.bpm - n.bpm) < .01 && Math.abs(got.live.build - n.build) < 1e-5)
      const l = got.live, near = (a: number[], b: number[]) => assert.ok(a.every((v, i) => Math.abs(v - b[i]) < 1e-3), `${what}: ${a} instead of ${b}`), beam = page.laser(3); assert.equal(l.mood, n.mood); near([l.since, l.red, l.green, l.blue, l.red2, l.green2, l.blue2, l.red3, l.green3, l.blue3], [n.since, ...n.colours.flat()]); assert.equal(l.pattern, beam ? LASER_PATTERNS.indexOf(beam.pattern) : -1)
      if (beam) near([l.beams, l.spread, l.tilt, l.turn, l.moved, l.rate, l.bright, l.laserRed, l.laserGreen, l.laserBlue], [beam.beams, beam.spread, beam.tilt, beam.turn, beam.moved, beam.rate, beam.bright, ...beam.colour.map(asLight)])
    })
    assert.equal(draw(1, t + .025).live.on, 0); t += 4; draw(1, t); assert.equal(names[draw(1, t).shows], show.programs[0].name, 'afterwards the demo from before comes back')
  }
})

test('the app limits flashes too, in every light demo', async () => {
  const draw = await demoPlayer(size), wild = names.indexOf('Full power'), sum = (lights: Uint8Array) => { let s = 0; for (let i = 0; i < px.length; i++) if (at[i] >= 0) s += (lights[at[i]] / 255) ** 2; return s / px.length }
  const most = (flashes: number) => { const seen: { t: number; v: number }[] = []; let held = 0; for (let i = 0; i < 160; i++) { const t = 100 + i / 40, f = draw(wild, t, { flashes, level: i % 8 < 4 ? 1 : .1 }); if (i > 60) { seen.push({ t, v: sum(f.lights) }); held = Math.max(held, f.live.held) } } assert.ok(held > .3); return mostFlashes(seen, .05) }
  assert.ok(most(3) <= 3); assert.ok(most(1) <= 1)
})

test('the app has the buttons of the page for playing live', async () => {
  const { live, flashes } = await looksData(), code = fs.readFileSync(new URL('Source/StageSimulator/DemoScript.h', import.meta.url), 'utf8')
  const words = /enum class Press : uint8_t \{ (.*) \}/.exec(code)![1].split(', ').map(w => w.toLowerCase()); assert.deepEqual(words, ['nothing', ...PRESSES, 'hit'], 'and the drums of the prayer grove, which the page strikes by itself')
  assert.equal(Number(/HearsSure = ([.\d]+)f/.exec(fs.readFileSync(new URL('Source/StageSimulator/HearsView.cpp', import.meta.url), 'utf8'))![1]), SURE); assert.deepEqual([live.steps, live.zones.length], [STEPS, 8]); assert.deepEqual(live.levels.map(l => l.looks), show.live!.levels.map(l => l.looks.map(k => k.name))); assert.deepEqual(live.moods.map(m => m.name), show.live!.moods.map(m => m.name)); assert.equal(Number(/Flashes = (\d)/.exec(code)![1]), flashes.opens); assert.equal(Number(/Bpm = (\d+)/.exec(code)![1]), live.tempo.opens)
})

test('nothing that is pressed gets lost, and the light knows when it was', { skip: !clang && 'needs clang++', timeout: 60_000 }, t => {
  const lines = program(t, 'live').run(['presses']).toString().trim().split(/\r?\n/).map(l => l.split(' ').map(Number)); assert.equal(lines.length, 7)
  assert.deepEqual(lines.slice(0, 6).map(l => l.slice(0, 3)), [[1, 1, 2], [1, 8, 1], [1, 8, 1], [1, 8, 1], [1, 9, 126.5], [1, 6, 1]], 'in this order'); for (let i = 1; i < 6; i++) assert.ok(lines[i][3] > lines[i - 1][3] - .002 && lines[i][3] < 10, 'one a frame, and each says how long it has waited')
  assert.deepEqual(lines[6], [0, 0, 0, 0], 'what was pressed during a rest is forgotten')
})

test('the app hears the music as the page does, also in the old engine of Windows', async () => {
  for (const windows of [false, true]) {
    const draw = await demoPlayer(size, windows, windows ? OLD : ''), song = createTestBeat(44_100, 128), LOT = 1102, said: string[] = [], signs = new Set<string>(), signed = new Set<number>(), levels = new Set<number>(); let t = 5, last = draw(1, t), told = 0, bass = 0
    // the made-up song comes from the microphone for its quiet start, the groove, the break and a bit of the drop
    for (let i = 0; i < 34 / .025; i++) { t += LOT / 44_100; last = draw(1, t, { live: 1, ...i === 4 ? press('level', 0) : i === 8 ? press('follow') : {} }, { from: 2, rate: 44_100, samples: song.next(LOT), ago: .005 }); const h = last.heard; bass = Math.max(bass, h.bass); levels.add(last.live.level); if (h.told !== told) { told = h.told; said.push(`${h.byHand ? 'hand' : 'music'}: ${h.what}`); if (h.sign) signs.add(h.sign); signed.add(h.byHand) } }
    const { heard } = last; assert.ok(Math.abs(heard.bpm - 128) < 1.3 && heard.sure > .3, `${heard.bpm}, ${heard.sure} sure`); assert.ok(Math.abs(last.live.bpm - heard.bpm) < .5); assert.match(heard.words, /^I hear music with 12[789] beats a minute/)
    assert.deepEqual([heard.arrives, heard.silent, heard.trouble, heard.follows, heard.moves], [1, 0, 0, 1, 1]); assert.equal(bass, 1); assert.ok(heard.kicks > 20); assert.ok(levels.has(3) && levels.size > 2); assert.ok(heard.bands.some(v => v > -40)); assert.ok(heard.zones.some(v => v > .1))
    assert.equal(said[0], 'music: Listening to the microphone'); assert.ok(said.includes('hand: Level Rest') && said.includes('hand: The music picks the level')); assert.ok(said.some(s => /^music: Peak: the bass is back after \d/.test(s)), said.join('\n')); assert.ok(signs.has('Drop') && signs.has('Break')); assert.equal(signed.size, 2)
    for (let i = 0; i < 160; i++) { t += .025; last = draw(1, t, { live: 1 }) } assert.deepEqual([last.heard.arrives, last.heard.moves, last.heard.words, last.live.on], [0, 0, '', 1], 'without a source the lights go on with the beat')
  }
})

test('the test beat of the app needs no sound, and silence is called silence', async () => {
  const draw = await demoPlayer(size); let t = 0, last = draw(1, t); for (let i = 0; i < 600; i++) { t += .025; last = draw(1, t, { live: 1 }, { from: 3 }) } assert.ok(Math.abs(last.heard.bpm - 124) < 1.3, String(last.heard.bpm)); assert.equal(last.heard.trouble, 0)
  for (let i = 0; i < 200; i++) { t += .025; last = draw(1, t, { live: 1 }, { from: 1, samples: new Float32Array(1200) }) } assert.equal(last.heard.trouble, 2); assert.match(last.heard.words, /^Only silence arrives/); assert.equal(last.live.level, 0)
})

test('the app takes the beat from Ableton Link, also in the old engine of Windows', async () => {
  for (const windows of [false, true]) {
    const draw = await demoPlayer(size, windows, windows ? OLD : ''), song = createTestBeat(48_000, 128), said: string[] = []; let t = 3, last = draw(1, t), told = 0
    const go = (seconds: number, link?: { programs: number; bpm: number; beat: (t: number) => number }, more = {}) => { for (let i = 0; i < seconds * 40; i++) { t += .025; last = draw(1, t, { live: 1, ...i ? {} : more }, { from: 2, samples: song.next(1200), link: link && { programs: link.programs, bpm: link.bpm, beat: link.beat(t - .01), ago: .01 } }); if (last.heard.told !== told) { told = last.heard.told; said.push(last.heard.what) } } }
    const beat = (t: number) => (t * 126 / 60 + 1.3) % 4, off = (a: number, b: number) => Math.abs((a - b + 6) % 4 - 2)
    go(1, { programs: 0, bpm: 0, beat: () => -1 }); assert.deepEqual([last.heard.linked, last.heard.linkWords], [0, 'Looking for a program with Link.'])
    go(15, { programs: 1, bpm: 126, beat }); assert.equal(last.heard.linked, 1); assert.ok(Math.abs(last.live.bpm - 126) < .001, 'not the 128 that it hears'); assert.ok(off(last.live.beat, beat(t)) < .01, `${last.live.beat}, ${beat(t)}`); assert.match(last.heard.linkWords, /^126 beats a minute from 1 program\. J on/); assert.ok(said.includes('Link: 126 beats a minute from 1 program')); assert.ok(last.heard.bass > 0 || last.heard.moves > 0, 'the sound moves the lights all the same')
    go(1, { programs: 1, bpm: 126, beat }, press('bpm', 90)); assert.ok(Math.abs(last.live.bpm - 126) < .001 && said.some(s => s.startsWith('Link has the tempo')))
    go(16, undefined); assert.equal(last.heard.linked, 0); assert.ok(Math.abs(last.live.bpm - 128) < 1.3, 'afterwards the ear has the beat again')
  }
})

test('a song that rekordbox knows leads the lights of the app while it plays, also in the old engine of Windows', async () => {
  for (const windows of [false, true]) {
    const draw = await demoPlayer(size, windows, windows ? OLD : ''), sound = createTestBeat(48_000, 128), said: string[] = []; let t = 3, second = 0, told = 0, last = draw(1, t)
    assert.equal(draw.know(7, dat(), ext(1, PARTS, 129)), 4); assert.equal(draw.know(8, Buffer.from('broken')), 0); assert.equal(draw.know(7, dat(), ext(1, PARTS, 129)), 4)
    const go = (seconds: number, number = 7, from = 1) => { for (let i = 0; i < seconds * 40; i++) { t += .025; second += .025; last = draw(1, t, { live: 1 }, { from, samples: sound.next(1200), song: [number, second + (i % 40 ? 0 : -.02)] }); if (last.heard.told !== told) { told = last.heard.told; said.push(last.heard.what) } } }
    go(4); assert.deepEqual([last.heard.known, last.heard.next, last.heard.nextIn], [1, 'Lift', 7]); assert.ok(Math.abs(last.live.bpm - 120) < .01, 'not the 128 that it hears'); assert.ok(Math.abs((last.live.beat - (second - .1) * 2 + 402) % 4 - 2) < .1); assert.match(last.heard.words, /^rekordbox knows this song/)
    go(13); assert.equal(last.live.level, 2); go(16); assert.equal(last.live.level, 3); assert.equal(said.filter(s => s.startsWith('Peak with a drop')).length, 1, 'a player that corrects itself begins no chapter twice'); assert.deepEqual([last.heard.next, last.live.bpm], ['Lift', 120])
    go(12, 0); assert.deepEqual([last.heard.known, last.heard.next, last.heard.nextIn], [0, '', 0]); assert.ok(Math.abs(last.live.bpm - 128) < 1.3, `the ear has the beat again, ${last.live.bpm}`); assert.ok(said.includes('rekordbox does not lead any more'))
    second = 40; go(1); assert.deepEqual([last.heard.known, last.live.level], [1, 3]); go(1, 9); assert.equal(last.heard.known, 0, 'a number that nobody knows'); go(1, 7, 3); assert.equal(last.heard.known, 0, 'the test beat is another song')
    go(1, 7, 2); assert.equal(last.heard.known, 1); go(1, 7, 0); assert.equal(last.heard.known, 0, 'nobody listens')
  }
})

test('the app and its light programs agree on where everything is', { skip: !clang && 'needs clang++', timeout: 60_000 }, t => {
  assert.deepEqual(program(t, 'live').run(['sizes']).toString().trim().split(' ').map(Number), [TENT_BYTES, LIVE_BYTES, HEARD_BYTES, CHOICE_BYTES, SOUND_BYTES])
})

test('no sound gets lost on its way to the light programs', { skip: !clang && 'needs clang++', timeout: 60_000 }, t => {
  const lots = program(t, 'live').run(['sound']).toString().trim().split(/\r?\n/).map(l => l.split(' ').map(Number)), big = lots.pop()!; let next = 0
  for (const [from, rate, count, ago, first] of lots) { assert.deepEqual([from, rate, first], [2, 44_100, next]); assert.ok(ago >= 0 && ago < 10); next += count } assert.equal(next, 20 * 441); assert.deepEqual([big[2], big[4]], [8192, 20 * 441 + 20_000 - 8192], 'after a hiccup only the newest')
})
