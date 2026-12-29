import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { findFixtures, pixelAddress } from '@stage/core'
import { applyCheck, CHASE, channelMap, chased, pixelMap, receive } from '@stage/lights'
import { lightList } from '../../bridge/light-list.ts'
import { fixturesData, partsData } from './app.ts'
import { clang, program } from './Tests/processor.ts'

const { built } = await lightList('afrikaburn-2027', 'why-not'), lights = fixturesData(built.fixtures), size = built.fixtures.reduce((n, f) => n + f.channels, 0)
const HEADER = fs.readFileSync(path.join(import.meta.dirname, 'Source/StageSimulator/Fixtures.h'), 'utf8')
const LIST = [...lights.map(f => ['light', f.id, f.name, f.group, +f.laser, f.out, f.pixels, ...f.at.flat()].join('\t')), `size\t${size}`].join('\n') + '\n'
const ask = (t: Parameters<typeof program>[0], orders: (string | number)[][]) => program(t, 'fixtures').run([], LIST + orders.map(o => o.join('\t')).join('\n') + '\n').toString().split('\n').slice(0, orders.length)

test('the app finds the same lights as the page', { skip: !clang && 'needs clang++' }, t => {
  const typed = ['', 'u12', 'U 12', 'universe 12', 'uni12', 'ch 100', 'channel 100', 'c100', '12.100', '12 / 100', '12:100', '3 . 7', 'u3 ch 7', 'universe 3, channel 7', 'u3c7', 'Universe 3: chan 7', '1.2.3', '1', '8', '08', '12', 'cloud 8', 'cloud 08', 'pyramid leg', 'PYRAMID', 'star, garland', 'tree 1 left', 'menu 12', 'u', 'ch', 'uu12', 'x12', 'u12x', '.', '..', '1.', '.5', '(', '\\', '*', '0', '000', 'u0', 'ch 0', 'ch 512', 'laser', 'no such light', '9'.repeat(400), 'cloud_right_8', 'left  ,  tree', 'ch 1 u 1', 'u 1 u 2']
  const ours = ask(t, typed.map(q => ['find', q])); let found = 0
  typed.forEach((q, i) => { const page = findFixtures(built.fixtures, q).map(f => f.id); found += page.length; assert.deepEqual(ours[i].split(' ').filter(Boolean), page, `"${q}"`) }); assert.ok(found > 300)
})

test('a check changes the light in the app as on the page', { skip: !clang && 'needs clang++' }, t => {
  const px = pixelMap(built), channels = channelMap(built, px), at = (id: string) => built.fixtures.findIndex(f => f.id === id), numbers = new Map(px.map(p => [p.id, p]))
  const checks = ['pyramid_front_left', 'cloud_right_8', 'why_not_fills', 'why_not_rays', 'laser', 'left_tree_front_twig_2'].flatMap(id => ['nothing', 'light', 'group'].flatMap(only => [[0, 8, 1], [1, 8, 0], [1, 60, 1.99], [1, 7.5, 23], [1, 100, 41.7], [1, .1, 5]].map(([chase, pace, seconds]) => [at(id), only, chase, pace, seconds] as const)))
  ask(t, checks.map(c => ['check', ...c])).forEach((line, i) => {
    const [light, only, chase, pace, seconds] = checks[i], f = built.fixtures[light], set = new Set(only === 'group' ? built.fixtures.flatMap((g, n) => g.group === f.group ? [n] : []) : [light]), [hex, l, p, u, c, news, hides] = line.split(' ')
    const theirs = Uint8Array.from({ length: size }, (_, n) => n * 7 + 50), buf = new Uint8Array(px.length * 4), runs = chase && f.kind !== 'laser', step = seconds * Math.min(60, Math.max(1, pace)); receive(px, channels, theirs, buf, new Float32Array(24))
    if (only !== 'nothing' || runs) applyCheck(px, { only: only === 'nothing' ? null : set, chase: runs ? set : null, step }, buf, new Float32Array(24))
    const ours = Buffer.from(hex, 'hex'); for (let k = 0; k < px.length; k++) { const from = channels.at[k]; if (from >= 0) for (let n = 0; n < 3; n++) assert.equal(ours[from + n], buf[k * 4 + n], `${f.id}, ${checks[i]}, pixel ${k}`) }
    const way = runs ? chased(px, set) : [], head = way.length ? numbers.get(way[Math.floor(step) % way.length].id)! : null, address = head && pixelAddress(built.fixtures[head.f], head.i)
    assert.deepEqual([l, p, u, c].map(Number), head ? [head.f, head.i, address!.universe, address!.address] : [-1, 0, 0, 0], `${f.id}, ${checks[i]}`); assert.equal(news, '10', 'it makes the picture again once')
    assert.equal(hides, `${+(only !== 'nothing' && !set.has(at('laser')))}${+(only !== 'nothing')}`)
  })
})

test('a check in the app pauses outside DMX and comes back with it', { skip: !clang && 'needs clang++' }, t => {
  const light = built.fixtures.findIndex(f => f.id === 'pyramid_front_left'), untouched = Buffer.from(Uint8Array.from({ length: size }, (_, n) => n * 7 + 50)).toString('hex')
  for (const [only, chase] of [['light', 0], ['group', 0], ['nothing', 1], ['group', 1]] as const) {
    const [on, rest, back] = ask(t, ['check', 'rest', 'back'].map(order => [order, light, only, chase, 8, 3])), its = rest.split(' ')
    assert.notEqual(on.split(' ')[0], untouched); assert.equal(its[0], untouched, `${only}, ${chase}`); assert.equal(its[6], '00', 'laser and tent are as they were'); assert.equal(back, on)
  }
})

test('a pixel runs as fast in the app as on the page can be', () => {
  const [, least, most] = /Slowest = (\d+), Fastest = (\d+);/.exec(HEADER)!, [, usual] = /Speed = (\d+);/.exec(HEADER)!; assert.deepEqual({ min: +least, max: +most, usual: +usual }, CHASE)
})

test('every mesh in the level belongs to one part of the stage that can be hidden', () => {
  const file = fs.readFileSync(path.join(import.meta.dirname, 'StageBuilder/Scene/stage.glb')), { nodes } = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12))) as { nodes: { name: string }[] }, parts = partsData(built), views = Object.values(built.def.views ?? {}).flatMap(v => v.hide ?? [])
  for (const { name } of nodes) assert.equal(parts.filter(p => p.meshes.includes(name.replace(/_\d+$/, ''))).length, 1, name); for (const name of views) assert.ok(parts.some(p => p.name === name), name)
  assert.ok(parts.every(p => p.group && p.group !== 'Other'), 'a part is in no group of stage.ts')
  for (const name of ['Crowd', 'Laser', 'Disco balls', 'Candles']) assert.ok(parts.some(p => p.name === name), `${name}: C++ asks for it`)
})
