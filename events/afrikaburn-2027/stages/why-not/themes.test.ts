import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createLivePlay, LASER_COLORS, lightPoints, paintWeb, pixelMap, plainLook, run } from '@stage/lights'
import { lightList } from '../../../../tools/bridge/light-list.ts'
import { buildStage, createFlight, createSky, DANCERS, growthOf, hitBlock, landAt } from '@stage/core'
import { crowd } from '@stage/renderer/crowd'
import event from '../../event.ts'
import { HEART } from '../../extras/fire-shapes.ts'
import { EACH, WEARS } from '../../extras/animal-shapes.ts'
import { show } from './show.ts'

const [usual, thai] = show.themes!, { built } = await lightList('afrikaburn-2027', 'why-not'), px = pixelMap(built); lightPoints(px, built)
/** Red, white, blue, or a mix of them: then there is hardly more green than what comes with the white. off: how far the numbers are rounded. */
const isOfFlag = ([r, g, b]: ArrayLike<number> & Iterable<number>, off = 1e-9) => g <= Math.min(r, b) * 1.1 + Math.max(r, b) * .13 + off
const painted = (hex: string) => { const o = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255); thai.paint!(o); return o }

test('the first theme is the stage as it is', () => { assert.equal(usual.paint, undefined); assert.equal(usual.moods, undefined); assert.equal(paintWeb('#12ab34', usual), '#12ab34'); assert.equal(paintWeb('rainbow', usual), 'rainbow') })

test('every colour becomes one of the flag, as bright as before', () => {
  for (const [hex, want] of [['#ff0000', 'red'], ['#ff5500', 'red'], ['#ff2090', 'red'], ['#ffb020', 'white'], ['#ffee20', 'white'], ['#ffffff', 'white'], ['#20ff40', 'blue'], ['#20e0ff', 'blue'], ['#7030ff', 'blue']]) {
    const [r, g, b] = painted(hex), is = Math.min(r, g, b) > .7 ? 'white' : r > .9 && b < .2 ? 'red' : b > .9 && r < .2 ? 'blue' : 'something else'; assert.equal(is, want, hex)
  }
  for (let i = 0; i < 4000; i++) { const o = [i % 16, (i >> 4) % 16, (i >> 8) % 16].map(v => v / 15), top = Math.max(...o); thai.paint!(o); assert.ok(o.every(v => v >= 0 && v <= top + 1e-9)); assert.ok(Math.max(...o) >= top * .5, 'red and blue share the light on the way from one to the other'); assert.ok(isOfFlag(o), String(o)) }
  for (const [web] of LASER_COLORS) assert.match(paintWeb(web, thai), /^#[0-9a-f]{6}$/)
})

test('all light programs wear the flag, but for those that say what a light does', () => {
  const plain = new Uint8Array(px.length * 4), worn = new Uint8Array(px.length * 4), spill = new Float32Array(24)
  for (const p of show.programs) for (const t of [3, 47.5]) {
    run(px, p, p, 1, t, 1, plain, spill, plainLook(t)); run(px, p, p, 1, t, 1, worn, spill, plainLook(t, thai.paint)); if (p.plain) { assert.deepEqual(worn, plain, p.name); continue }
    let lit = 0, wrong = 0; for (let i = 0; i < px.length; i++) { const o = worn.subarray(i * 4, i * 4 + 3); if (Math.max(...o) < 40) continue; lit++; if (!isOfFlag(o, 3)) wrong++ } assert.equal(wrong, 0, `${p.name}: ${wrong} of ${lit} pixels have another colour`)
  }
})

test('playing live wears the flag, and the buttons keep their names', () => {
  assert.deepEqual(thai.moods!.map(m => m.name), show.live!.moods.map(m => m.name)); const live = createLivePlay(show.live!, show.programs), buf = new Uint8Array(px.length * 4), spill = new Float32Array(24); let t = 0
  const go = () => { for (let i = 0; i < 400; i++) live.step(t += .025); live.draw(px, 1, buf, spill) }, right = () => { let wrong = 0; for (let i = 0; i < px.length; i++) { const o = buf.subarray(i * 4, i * 4 + 3); if (Math.max(...o) >= 40 && !isOfFlag(o, 3)) wrong++ } return wrong === 0 }
  live.begin(show.programs[0].name); live.press('auto', 0, t); live.press('mood', 1, t); live.press('level', 2, t); go(); const before = live.now, was = JSON.stringify(before.colours); live.wear(thai); go(); assert.equal(live.now.level, before.level); assert.equal(live.now.look, before.look, 'the look stays'); assert.notEqual(JSON.stringify(live.now.colours), was)
  for (let level = 0; level < show.live!.levels.length; level++) for (let mood = 0; mood < 4; mood++) { live.press('level', level, t); live.press('mood', mood, t); go(); assert.ok(right(), `level ${level}, ${thai.moods![mood].name}`) } for (let i = 0; i < show.live!.moments.length; i++) { live.press('moment', i, t); go(); assert.ok(right(), show.live!.moments[i].name) }
  live.press('level', 2, t); live.press('mood', 1, t); go(); live.wear(usual); go(); assert.equal(live.now.colours.flat().length, 9); assert.ok(show.live!.moods.some(m => [m.play, m.peak, m.rest].some(c => c.every(v => live.now.colours.some(o => String(o) === String(v))))), 'the old colours are back')
})

test('every theme has its animals', () => {
  assert.deepEqual(Object.keys(WEARS), show.themes!.map(t => t.name)); for (const kinds of Object.values(WEARS)) { assert.equal(kinds.length, EACH); kinds.forEach((k, i) => assert.equal(k.step, WEARS['Why Not'][i].step)) }
})

test('the islands hold everything that the stage needs', () => {
  const placement = event.stages.find(p => p.stage.id === 'why-not')!, stage = buildStage(placement.stage), path = createFlight(placement.stage.show!.flight!(createSky(event.site, placement.heading))).low(), places = show.themes!.flatMap(t => t.place ? [t.place] : []); assert.equal(places.length, 2)
  for (const { isles, palms = [], cherries = [], lanterns, gates = [], high } of places) {
    const land = (x: number, z: number) => landAt(isles, x, z)
    for (const b of stage.blocks) for (const x of [b.x0, b.x1]) for (const z of [b.z0, b.z1]) { const p = b.m.elements, wx = p[0] * x + p[8] * z + p[12], wz = p[2] * x + p[10] * z + p[14]; assert.ok(land(wx, wz) > 3, `the stage reaches into the sea at ${wx}, ${wz}`) }
    assert.ok(landAt(isles.slice(1), ...HEART.at) > 8, 'the heart burns on its own sandbank'); assert.ok(high.aerial)
    const trees = [...palms, ...cherries], standing = [...trees, ...lanterns?.stone ?? [], ...lanterns?.paper ?? []]; assert.ok(trees.length > 5)
    for (const [x, z] of standing) assert.ok(land(x, z) > 1, `something stands in the sea at ${x}, ${z}`)
    for (const [x, z] of [...gates, ...lanterns?.floating ?? []]) assert.ok(land(x, z) < -3, `something should be in the water at ${x}, ${z}`)
    // Nobody flies or looks through what stands there, and nothing stands on the stage
    for (const [px, pz] of standing) { for (const [x, z] of path) assert.ok(Math.hypot(x - px, z - pz) > 1.2, `the flight passes something at ${px}, ${pz}`); for (const [name, v] of Object.entries(placement.stage.views ?? {})) assert.ok(Math.hypot(v.at[0] - px, v.at[2] - pz) > 1.2, `${name} stands in something at ${px}, ${pz}`) }
    for (const [x, z] of standing) for (const b of stage.blocks) for (let a = 0; a < 8; a++) assert.ok(hitBlock(b, x, 1, z, Math.cos(a * Math.PI / 4), 0, Math.sin(a * Math.PI / 4)) > .25, `something of the stage is at ${x}, ${z}`)
    // The camera flies past the crowns of the cherry trees, not through them
    for (const [px, pz, , reach] of cherries) for (const [x, z] of path) assert.ok(Math.hypot(x - px, z - pz) > reach * .9, `the flight goes through the blossom at ${px}, ${pz}`)
  }
})

test('red, white and pink are all that is left of a colour in the Japanese theme', () => {
  const { paint, moods } = show.themes!.find(t => t.name === 'Japanese')!; assert.deepEqual(moods!.map(m => m.name), show.live!.moods.map(m => m.name))
  for (let h = 0; h < 360; h += 5) for (const pale of [0, .3, .8, 1]) for (const bright of [.1, .6, 1]) { const o = [0, 2, 4].map(k => { const c = Math.min(1, Math.max(0, Math.abs((h / 60 + 6 - k) % 6 - 3) - 1)); return bright * (c + (1 - c) * pale) }), top = Math.max(...o); paint!(o); assert.ok(Math.abs(Math.max(...o) - top) < 1e-9, 'as bright as before'); assert.ok(o[0] >= o[2] - 1e-9 && o[2] >= o[1] * .9, `${o} from ${h}`) }
})

/** The theme on the stage: what is still there with it, the path of the demo flight at head height, and the people. */
function thaiStage() {
  const placement = event.stages.find(p => p.stage.id === 'why-not')!, stage = buildStage(placement.stage), flight = createFlight(placement.stage.show!.flight!(createSky(event.site, placement.heading))), path = flight.low(), people = crowd(path); people.stage(stage, placement.stage.crowd!(stage), () => {})
  return { stage, flight, path, people, views: Object.entries(placement.stage.views ?? {}), meshes: stage.meshes.filter(m => !thai.without!.includes(m.group)) }
}

test('what the theme does without is on the stage, and what comes instead is in nobody\'s way', () => {
  const { isles, crafts } = thai.place!, { chairs, baskets, posts, fair, shop } = crafts!, { stage, path, people, views } = thaiStage(), beside = (x: number, z: number, turned: number, u: number, v: number, r: number) => [x + Math.cos(turned) * u + Math.sin(turned) * v, z - Math.sin(turned) * u + Math.cos(turned) * v, r]
  const groups = new Set([...stage.meshes.map(m => m.group), ...stage.fixtures.map(f => f.group)]); for (const g of thai.without!) assert.ok(groups.has(g), `there is no ${g}`); assert.equal(stage.blocks.filter(b => thai.without!.includes(b.group ?? '')).length, 2)
  assert.ok(!stage.fixtures.some(f => /_uplight_/.test(f.id) && !thai.without!.includes(f.group)), 'a lamp of a container stands on its own')
  const things = [
    ...chairs!.map(([x, , z]) => [x, z, .4]), ...posts!.map(([x, , z]) => [x, z, .07]), ...baskets!.flatMap(({ at: [x, z], turned, size: [w, d] }) => [-1, 1].flatMap(i => [-1, 1].map(k => beside(x, z, turned, i * w / 2, k * d / 2, .1)))),
    ...fair!.flatMap(({ kind, at: [x, , z], size, turned }) => [-1, -.5, 0, .5, 1].map(u => beside(x, z, turned, u * size * (kind === 'wheel' || kind === 'flower' ? .55 : 1), 0, .6))), ...[-1.5, 0, 1.5].map(u => beside(shop![0], shop![1], shop![2], u, 0, 1.9)),
  ], far = (x: number, z: number, [a, b, r]: number[]) => Math.hypot(x - a, z - b) - r
  for (const it of things) {
    assert.ok(landAt(isles, it[0], it[1]) > 1, `${it} stands in the sea`); for (const [x, z] of path) assert.ok(far(x, z, it) > .35, `the flight passes ${it} at ${x}, ${z}`)
    for (const [name, v] of views) if (v.at[1] < 4) assert.ok(far(v.at[0], v.at[2], it) > .7, `${name} stands at ${it}, ${far(v.at[0], v.at[2], it)}`); for (const s of people.spots()) assert.ok(far(s.x, s.z, it) > .15, `somebody stands in ${it}, at ${s.x}, ${s.z}`)
  }
  for (const [x, z] of thai.place!.palms!) for (const it of things) assert.ok(far(x, z, it) > .3, `a palm grows through ${it}`)
})

test('beer and tissues stand on the tables where the candles were, and not in each other', () => {
  const { towers, glasses, tissues } = thai.place!.crafts!.table!, { meshes } = thaiStage(), tables = meshes.filter(m => /^(side_)?table_(left|right)$/.test(m.name)).map(m => { m.geo.computeBoundingBox(); return m.geo.boundingBox! }); assert.equal(tables.length, 4); assert.ok(!meshes.some(m => m.name.startsWith('lantern_')))
  const things = [...towers.map(([x, y, z]) => [x, y, z, .115]), ...glasses.map(p => [...p, .037]), ...tissues.map(([x, y, z]) => [x, y, z, .092])]
  for (const [x, y, z, r] of things) assert.ok(tables.some(b => Math.hypot(x - (b.min.x + b.max.x) / 2, z - (b.min.z + b.max.z) / 2) + r < (b.max.x - b.min.x) / 2 && Math.abs(y - b.max.y) < .004), `${x}, ${z} is not on a table`)
  things.forEach(([x, , z, r], i) => { for (const [a, , b, q] of things.slice(0, i)) assert.ok(Math.hypot(x - a, z - b) > r + q, `${x}, ${z} stands in ${a}, ${b}`) })
})

test('lamps and lanterns hang from the tent, the lanterns along its edge, and touch nothing', () => {
  const { lamps, lanterns } = thai.place!.crafts!, { meshes, stage, flight } = thaiStage(), roof = stage.meshes.find(m => m.roof)!.geo.attributes.position, rim: { x: number; z: number }[] = stage.plan.rim
  const near = (x: number, y: number, z: number) => { let d = 9; for (let i = 0; i < roof.count; i++) d = Math.min(d, Math.hypot(roof.getX(i) - x, roof.getZ(i) - z, (roof.getY(i) - y) * 2)); return d }
  for (const [x, , z, , hook] of lamps!) assert.ok(near(x, hook, z) < .5, `no tent above the lamp at ${x}, ${z}`)
  for (const [x, hook, z] of lanterns!) { assert.ok(near(x, hook, z) < .6, `no tent above the lantern at ${x}, ${z}`); assert.ok(Math.min(...rim.map((a, i) => { const b = rim[(i + 1) % rim.length], k = Math.min(1, Math.max(0, ((x - a.x) * (b.x - a.x) + (z - a.z) * (b.z - a.z)) / ((b.x - a.x) ** 2 + (b.z - a.z) ** 2))); return Math.hypot(a.x + (b.x - a.x) * k - x, a.z + (b.z - a.z) * k - z) })) < 1.25, 'on the edge') }
  const hung = [...lamps!.map(([x, y, z, r]) => [x, z, r, y - r * .5, y + r * .6]), ...lanterns!.map(([x, hook, z]) => [x, z, .26, hook - 1.6, hook - .2])]
  for (const [x, , , bottom] of hung) assert.ok(bottom > 2.1, `somebody hits their head at ${x}`)
  for (let i = 0; i < hung.length; i++) for (let k = 0; k < i; k++) assert.ok(Math.hypot(hung[i][0] - hung[k][0], hung[i][1] - hung[k][1]) > hung[i][2] + hung[k][2], `${hung[i]} touches ${hung[k]}`)
  for (let i = 0; i < 3000; i++) { const [px, py, pz] = flight.at(i / 2999 * flight.long).p; for (const [x, z, r, low, high] of hung) assert.ok(py < low - .3 || py > high + .3 || Math.hypot(px - x, pz - z) > r + .3, `the flight goes through what hangs at ${x}, ${z}`) }
  const hits = new Set<string>(); for (const m of meshes) { if (m.roof || m.exportOnly || m.group === 'Star garland' || m.group === 'Tent') continue; const p = m.geo.attributes.position; for (let i = 0; i < p.count; i++) for (const [x, z, r, low, high] of hung) if (p.getY(i) > low && p.getY(i) < high && Math.hypot(p.getX(i) - x, p.getZ(i) - z) < r) hits.add(`${m.name} at ${x}, ${z}`) }
  assert.deepEqual([...hits], [])
})

test('the dancers stand in the main pyramid, on podiums and in front of nothing', () => {
  const { dancers } = thai, stage = buildStage(event.stages.find(p => p.stage.id === 'why-not')!.stage); assert.ok(dancers!.length <= DANCERS)
  for (const [x, y, z] of dancers!) { assert.ok(y > .3 && y < 1.5); for (const b of stage.blocks) for (let a = 0; a < 8; a++) assert.ok(hitBlock(b, x, y + 1, z, Math.cos(a * Math.PI / 4), 0, Math.sin(a * Math.PI / 4)) > .3, `something stands at ${x}, ${z}`) }
  for (const t of show.themes!) {
    const { at, facing, colour, sway, piece } = growthOf(t); assert.equal(at.length, facing.length); assert.equal(at.length, colour.length); assert.equal(at.length / 3, sway.length); assert.equal(sway.length, piece.length); assert.ok(at.every(Number.isFinite) && sway.length < 300_000 && sway.every(v => v >= -3 && v < 3))
    for (let i = 0; i < sway.length; i += 3) { // corners that run the wrong way round are lit from behind, in the app and on the page
      const p = (k: number) => at.slice((i + k) * 3, (i + k) * 3 + 3), [a, b, c] = [p(0), p(1), p(2)], u = b.map((v, k) => v - a[k]), v = c.map((w, k) => w - a[k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
      assert.ok(n.reduce((sum, w, k) => sum + w * (facing[i * 3 + k] + facing[i * 3 + 3 + k] + facing[i * 3 + 6 + k]), 0) > -1e-9, `the triangle at ${a} faces the other way`)
    }
  }
})
