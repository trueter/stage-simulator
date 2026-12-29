import { test } from 'node:test'
import assert from 'node:assert/strict'
import { standsOf } from '@stage/core'
import { PEOPLE, ROWS } from '@stage/renderer/crowd'
import { ISLAND } from '../../../events/afrikaburn-2027/stages/why-not/island.ts'
import { CELLS, herd } from '../../../events/afrikaburn-2027/extras/animal-moves.ts'
import { animalsData } from './animals.ts'
import { crowdData, thePeople } from './crowd.ts'
import { clang, crowdPlan, numbers, program } from './Tests/processor.ts'

const MOST = 16, ROW = 72, FLIES = 2, d = await animalsData(), long = (v: number[]) => [v.length, ...v], floats = (packed: string) => numbers(Buffer.from(packed, 'base64')), bytes = (v: ArrayLike<number>) => Buffer.from(new Float32Array(v).buffer)
const kinds = d.kinds.map(k => ({ ...k, at: floats(k.at), facing: floats(k.facing), part: floats(k.part) }))

test('animals are well made', () => {
  assert.deepEqual(kinds.map(k => k.name), ['cat', 'bunny', 'flying coconut', 'coconut', 'carp', 'lucky cat']); assert.deepEqual(d.worn, [0, 1, 2], 'every theme has its own'); kinds.forEach((k, i) => { assert.equal(k.step, kinds[i % d.each].step, `${k.name} can turn into the others at its place`) })
  for (const { name, at, facing, part, corners, coats } of kinds) {
    const n = at.length / 3, three = (v: Float32Array, i: number) => [v[i * 3], v[i * 3 + 1], v[i * 3 + 2]], minus = (a: number[], b: number[]) => a.map((v, i) => v - b[i]); assert.ok(at.every(Number.isFinite) && facing.every(Number.isFinite), name); assert.equal(facing.length, n * 3); assert.equal(part.length, n * 4); assert.ok(Math.max(...corners) < n && n < 10_000, `${name} has ${n} corners`)
    for (let i = 0; i < n; i++) { const [bone, stuff, light] = part.slice(i * 4); assert.ok(Number.isInteger(bone) && bone >= 0 && bone <= 9 && Number.isInteger(stuff) && stuff >= 0 && stuff <= 7, `${name}: bone ${bone}, stuff ${stuff}`); assert.ok(bone === 9 || (light >= 0 && light <= 1), `${name}: light ${light}`); if (bone === 9) assert.ok(at[i * 3 + 2] > -1e-6 && at[i * 3 + 2] < 1 + 1e-6, 'the rainbow is 1 long') }
    let wrong = 0; for (let i = 0; i < corners.length; i += 3) { const [a, b, c] = corners.slice(i, i + 3).map(k => three(at, k)), [p, q, r] = minus(b, a), [x, y, z] = minus(c, a), way = [q * z - r * y, r * x - p * z, p * y - q * x]; if (way.reduce((sum, v, k) => sum + v * (facing[corners[i] * 3 + k] + facing[corners[i + 1] * 3 + k] + facing[corners[i + 2] * 3 + k]), 0) < -1e-9) wrong++ }
    assert.equal(wrong, 0, `${name}: ${wrong} triangles show their back`) // Unreal would light them from the wrong side
    assert.ok(coats.length > 2 && coats.every(c => c.length === 18 && c.every(v => v >= 0 && v <= 1)), name)
  }
})

const isle = ISLAND.isles[0], stands = standsOf(ISLAND.crafts!)

test('bunnies run between the people without sliding, and cats fly', { skip: !clang && 'needs clang++', timeout: 120_000 }, async t => {
  const c = await crowdData(), map = (await thePeople()).map(), crowd = program(t, 'crowd'), { write, run } = program(t, 'animals'), DT = 1 / 40, STEPS = 3200, TURNS = 2000, worn = (i: number) => Math.floor(i / 410) % 3, kindOf = (i: number, a: number) => kinds[a % d.each + worn(i) * d.each] // so many steps with all of them, then a third stays. Every now and then the theme changes
  crowd.write('solid', map.solid); crowd.write('plan', crowdPlan(c))
  const bits = Buffer.from(d.covered, 'base64'), covered = Uint8Array.from({ length: map.solid.length }, (_, i) => bits[i >> 3] >> (i & 7) & 1); write('covered', covered)
  write('solid', map.solid); write('plan', Buffer.from(new Float64Array([...d.focus, ...isle, ...long(d.spots), ...long(stands.flat()), d.each, ...d.kinds.flatMap(k => [k.step, k.size, ...k.speed, ...long(k.dances), ...long(k.coats.flat())])]).buffer))
  const wait = (i: number) => i % 500 < 4, beats: number[] = []; let beat = 0; for (let i = 0; i < STEPS; i++) beats.push(beat += wait(i) ? 0 : DT * 2.03) // sometimes time stands still
  const all = numbers(crowd.run([], beats.map((b, i) => `${wait(i) ? 0 : DT} ${b} 23 1 0 60 0 1 0`).join('\n'))), size = 1 + ROWS * 56
  const people = beats.map((_, i) => { const list: [number, number][] = []; for (let p = 0; p < PEOPLE; p++) { const at = i * size + 1 + p * 56; if (all[at + 55]) list.push([all[at + 52], all[at + 53]]) } return list })
  const out = numbers(run([], beats.map((b, i) => `${wait(i) ? 0 : DT} ${b} ${i < TURNS ? 1 : .33} 0 60 0 1 ${worn(i)} ${people[i].length} ${people[i].flat().join(' ')}`).join('\n'))); assert.equal(out.length, STEPS * MOST * ROW)
  // The page moves them in the same way
  const ways = await thePeople(), page = herd(Array.from({ length: d.spots.length / 2 }, (_, i) => ({ x: d.spots[i * 2], z: d.spots[i * 2 + 1] })), d.focus, ways, covered); let off = 0
  beats.forEach((b, i) => { page.wear(worn(i)); if (worn(i) !== worn(i - 1)) ways.settleOn(worn(i) ? isle : null, [], worn(i) ? stands : []); page.settle(worn(i) ? isle : null); page.update(wait(i) ? 0 : DT, b, i < TURNS ? 1 : .33, people[i], { x: 0, y: 60, z: 0 }); for (let a = 0; a < MOST; a++) if (out[(i * MOST + a) * ROW + 55]) for (let k = 0; k < ROW; k++) { const by = Math.abs(out[(i * MOST + a) * ROW + k] - page.table[a * CELLS * 4 + k]); off = Math.max(off, by); assert.ok(by < 1e-3, `picture ${i}, animal ${a}, number ${k}: ${page.table[a * CELLS * 4 + k]} on the page instead of ${out[(i * MOST + a) * ROW + k]}`) } })
  const row = (i: number, a: number) => out.subarray((i * MOST + a) * ROW, (i * MOST + a + 1) * ROW), cell = (x: number, z: number) => Math.floor((z - 6 + 63) / .3) * 420 + Math.floor((x + 63) / .3)
  let touching = 0, seen = 0, runs = 0, still = 0, high = 0, low = 0; const slides: number[] = [], rainbows = { runs: [] as number[], stays: [] as number[] }
  for (let i = 1; i < STEPS; i++) for (let a = 0; a < MOST; a++) {
    const now = row(i, a), old = row(i - 1, a); if (!now[55]) continue; const [x, z, yaw, tall] = now.slice(52, 56), kind = kindOf(i, a); seen++; assert.ok(now.every(Number.isFinite), `animal ${a}, picture ${i}`)
    if (!old[55]) { assert.ok(Math.hypot(x, z - 6) > (worn(i) ? isle[2] * .9 - 1.5 : 40), `animal ${a} appears at ${x}, ${z}`); continue }
    if (worn(i)) assert.ok(Math.hypot(x - isle[0], z - isle[1]) < isle[2] * .95, `animal ${a} is in the sea at ${x}, ${z}`)
    if (worn(i) !== worn(i - 1)) continue // whoever was where the sea is now stands on the beach at once
    if (wait(i)) { assert.ok(now.every((v, k) => Math.abs(v - old[k]) < 1e-9), 'time stands still'); continue }
    assert.ok(!map.solid[cell(x, z)], `animal ${a} is in something at ${x}, ${z}`); const v = Math.hypot(x - old[52], z - old[53]) / DT; assert.ok(v < 3.05, `animal ${a}: ${v} m/s`)
    const y = now[31], flies = kind.step === FLIES; if (flies) { // how high it is
      if (y > 1.95) high++; else low++; assert.ok(y > .2 && y < 3.4, `animal ${a} flies ${y} m high`); assert.ok(Math.abs(y - old[31]) / DT < 1.25, `animal ${a} goes up or down with ${(y - old[31]) / DT} m/s`); assert.ok(!covered[cell(x, z)] || y < 1.2, `animal ${a} is ${y} m high below the tent`)
    } else assert.equal(y, 0)
    if (y < 1.95 && people[i].some(([px, pz]) => Math.hypot(px - x, pz - z) < .25)) touching++
    let far = 0; const past = [11, 11.5, 12, 12.5, 14, 14.5, 15, 15.5].map(k => [now[k * 4], now[k * 4 + 1]]); for (let k = 1; k < 8; k++) far += Math.hypot(past[k][0] - past[k - 1][0], past[k][1] - past[k - 1][1], now[64 + k] - now[63 + k])
    if (v > 1.4) { runs++; if (flies) rainbows.runs.push(far) } else if (v < .02) { still++; if (flies) rainbows.stays.push(far) }
    if (flies || v < 1 || tall < kind.size * .85) continue
    for (let f = 0; f < 4; f++) { // a foot that is down stays where it is
      const at = 8 + f * 2; if (now[at + 1] > 1e-6 || old[at + 1] > 1e-6) continue; const place = (r: Float32Array) => { const px = (f % 2 ? .085 : -.085) * r[55], pz = ((f < 2 ? -.15 : .17) + r[at]) * r[55]; return [r[52] + px * Math.cos(r[54]) + pz * Math.sin(r[54]), r[53] - px * Math.sin(r[54]) + pz * Math.cos(r[54])] }
      const [p, q] = [place(now), place(old)]; if (Math.abs(yaw - old[54]) < .01) slides.push(Math.hypot(p[0] - q[0], p[1] - q[1]) / DT / v)
    }
  }
  const middle = (v: number[]) => v.toSorted((a, b) => a - b)[v.length >> 1]; assert.ok(runs > seen * .15 && still > seen * .15, `${runs} run and ${still} stay of ${seen}`); assert.ok(touching < seen * .01, `${touching} of ${seen} touch somebody`)
  assert.ok(slides.length > 1000 && middle(slides) < .1, `feet slide with ${middle(slides)} of the speed`); assert.ok(middle(rainbows.runs) > 1.5 && middle(rainbows.stays) > .8 && middle(rainbows.stays) < 1.7, `the rainbow is ${middle(rainbows.runs)} and ${middle(rainbows.stays)} m long`)
  assert.ok(high > (high + low) * .2 && low > (high + low) * .3, `cats are over the heads in ${high} of ${high + low} pictures`)
  const there = (i: number) => Array.from({ length: MOST }, (_, a) => row(i, a)[55] > 0).filter(Boolean).length; assert.equal(there(5), MOST); assert.equal(there(TURNS - 1), MOST); assert.ok(there(STEPS - 1) < MOST, 'some have left')
  // Every corner of every animal, at some moments
  let highest = 0, flown = 0; for (const i of [200, 611, 1022, 1433, 1844]) { write('table', bytes(out.subarray(i * MOST * ROW, (i + 1) * MOST * ROW))); for (let a = 0; a < MOST; a++) {
    const { at, facing, part, name } = kindOf(i, a), n = at.length / 3, here = row(i, a), rows: number[] = []; for (let k = 0; k < n; k++) rows.push(...at.subarray(k * 3, k * 3 + 3), ...facing.subarray(k * 3, k * 3 + 3), ...part.subarray(k * 4, k * 4 + 4)); write('corners', bytes(rows))
    const bent = numbers(run([a])); assert.equal(bent.length, n * 12); let low = 9, tall = 0; for (let k = 0; k < n; k++) { const o = k * 12, trail = part[k * 4] === 9, away = Math.hypot(bent[o] - here[52], bent[o + 2] - here[53]); low = Math.min(low, bent[o + 1]); tall = Math.max(tall, bent[o + 1]); assert.ok(away < (trail ? 3.4 : .75), `${name}: something is ${away} m away`); assert.ok(Math.abs(Math.hypot(bent[o + 3], bent[o + 4], bent[o + 5]) - 1) < .02, `${name}: a direction is not 1 long`); for (let v = 6; v < 12; v++) assert.ok(bent[o + v] >= 0 && bent[o + v] <= 1.05, `${name}: paint or light ${bent[o + v]}`) }
    if (kindOf(i, a).step === FLIES) { flown = Math.max(flown, tall); assert.ok(low > .2 && tall - low < 1.9, `${name}: from ${low} to ${tall} m`); if (covered[cell(here[52], here[53])]) assert.ok(tall < 2.1, `${name}: ${tall} m high below the tent`) } else { highest = Math.max(highest, tall); assert.ok(low > -.03 && low < .32, `${name}: its lowest place is at ${low} m`) }
  } }
  assert.ok(highest > .6 && highest < 1.2, `${highest} m high`); assert.ok(flown > 2.5 && flown < 4.6, `cats up to ${flown} m`)
  t.diagnostic(`page and app are at most ${off.toExponential(1)} apart; ${(runs / seen * 100).toFixed(0)}% of the time they run and ${(still / seen * 100).toFixed(0)}% they stand, ${(touching / seen * 100).toFixed(2)}% they touch somebody, feet slide with ${(middle(slides) * 100).toFixed(1)}% of the speed, the rainbow is ${middle(rainbows.stays).toFixed(2)} to ${middle(rainbows.runs).toFixed(2)} m long, bunnies are at most ${highest.toFixed(2)} m high and cats ${flown.toFixed(2)}, over the heads in ${(high / (high + low) * 100).toFixed(0)}% of the time`)
})
