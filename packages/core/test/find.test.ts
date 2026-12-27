import assert from 'node:assert/strict'
import { test } from 'node:test'
import { aboutLight, addressText, buildStage, channelsOf, channelText, csv, defineStage, layout, madmapperSvg, usesByChannel, usesText, V, findFixtures, patchKey, pixelAddress } from '@stage/core'
import type { Fixture } from '@stage/core'

const strip = (id: string, label: string, px: number, universe: number, address: number, group = 'Strips') => ({ id, label, group, kind: 'line', px, channels: px * 3, universe, address }) as Fixture
const lamp = (id: string, label: string, universe: number, address: number, channels = 3, group = 'Lamps') => ({ id, label, group, kind: 'point', px: 1, channels, universe, address }) as Fixture
const LIGHTS = [lamp('cloud_1', 'Cloud 1', 1, 1), lamp('fills', 'Sign, filled areas', 1, 10, 4), strip('edge', 'Top edge', 119, 2, 1), strip('ring', 'Ring', 100, 2, 361), strip('long', 'Garland', 400, 4, 31, 'Star 12')]
const ids = (q: string) => findFixtures(LIGHTS, q).map(f => f.id)

test('a strip that spans universes has its channels in each of them', () => {
  assert.deepEqual(channelsOf(LIGHTS[3]), [{ universe: 2, from: 361, to: 510 }, { universe: 3, from: 1, to: 150 }])
  assert.deepEqual(channelsOf(LIGHTS[4]), [{ universe: 4, from: 31, to: 510 }, { universe: 5, from: 1, to: 510 }, { universe: 6, from: 1, to: 210 }])
  assert.deepEqual(channelsOf(LIGHTS[1]), [{ universe: 1, from: 10, to: 13 }]); assert.equal(channelText(LIGHTS[1]), '1.10–13'); assert.equal(channelText(LIGHTS[3]), '2.361 to 3.150')
})
test('the address says where a light begins and where it ends', () => {
  assert.equal(addressText(LIGHTS[2]), 'universe 2, channels 1 to 357 (357 channels)'); assert.equal(addressText(LIGHTS[3]), 'universe 2, channel 361 to universe 3, channel 150 (300 channels)')
  assert.equal(addressText(LIGHTS[0]), 'universe 1, channels 1 to 3'); const one = lamp('dimmer', 'Dimmer', 1, 7, 1); assert.equal(addressText(one), 'universe 1, channel 7'); assert.equal(channelText(one), '1.7')
})
test('a light says what its channels do, and what is not known', () => {
  assert.equal(usesText(LIGHTS[2]), '3 channels each (red, green, blue)'); assert.equal(usesByChannel(LIGHTS[2]), ''); assert.equal(usesByChannel(LIGHTS[0]), '1 red, 2 green, 3 blue')
  assert.equal(usesText(LIGHTS[1]), '4 channels kept free, their use is not decided'); assert.equal(usesByChannel(LIGHTS[1]), ''); assert.equal(usesText({ ...LIGHTS[1], uses: ['red', 'green', 'blue'] }), '4 channels: red, green, blue, and 1 not decided')
  assert.equal(usesText({ ...LIGHTS[0], kind: 'laser' }), '3 channels kept free, their use is not decided')
})
test('a smoke machine has an address and channels, but no pixels, and moves no light', () => {
  const build = (smoke: boolean) => buildStage(defineStage({ id: 'test', title: 'Test', sizes: [], zones: [{ id: 'a' }], build: kit => {
    if (smoke) kit.machine('smoke', { label: 'Smoke machine', group: 'Machines', at: V(1, 0, 0), uses: ['smoke', 'fan'] })
    kit.light('lamp', { group: 'g', role: 'uplight', zone: 'a', at: V(0, 0, 0) }); kit.laser('laser', { group: 'g', role: 'laser', zone: 'a', at: V(0, 1, 0) }); kit.line('strip', { group: 'g', role: 'edge', zone: 'a', path: [V(0, 0, 0), V(1, 0, 0)], pixels: 5 })
  } })), st = build(true), [smoke, ...rest] = st.fixtures
  assert.deepEqual([smoke.px, smoke.channels, addressText(smoke), aboutLight(smoke), usesByChannel(smoke)], [0, 2, 'universe 1, channels 20 to 21', 'Machine without light, 2 channels: smoke, fan', '20 smoke, 21 fan'])
  assert.deepEqual(rest.map(channelText), build(false).fixtures.map(channelText)); assert.deepEqual(findFixtures(st.fixtures, '1.21').map(f => f.id), ['smoke'])
  assert.match(csv(st), /smoke,"Smoke machine",Machines,"machine without light",.*,0,2,1,20,1,21,"smoke fan"/); assert.doesNotMatch(madmapperSvg(st), /smoke/); const listed = JSON.parse(layout(st)).fixtures[0]; assert.deepEqual([listed.kind, listed.uses], ['machine', ['smoke', 'fan']])
})
test('every pixel has its own address', () => {
  assert.deepEqual(pixelAddress(LIGHTS[3], 0), { universe: 2, address: 361 }); assert.deepEqual(pixelAddress(LIGHTS[3], 49), { universe: 2, address: 508 }); assert.deepEqual(pixelAddress(LIGHTS[3], 50), { universe: 3, address: 1 }); assert.deepEqual(pixelAddress(LIGHTS[4], 399), { universe: 6, address: 208 })
})
test('lights are found by name, universe and channel', () => {
  assert.deepEqual(ids(''), LIGHTS.map(f => f.id)); assert.deepEqual(ids('ring'), ['ring']); assert.deepEqual(ids('strips top'), ['edge'])
  assert.deepEqual(ids('u3'), ['ring']); assert.deepEqual(ids('Universe 2'), ['edge', 'ring']); assert.deepEqual(ids('uni 5'), ['long'])
  assert.deepEqual(ids('3.150'), ['ring']); assert.deepEqual(ids('3.151'), []); assert.deepEqual(ids('u2 ch 361'), ['ring']); assert.deepEqual(ids('universe 2, channel 360'), []); assert.deepEqual(ids('2/357'), ['edge'])
  assert.deepEqual(ids('channel 12'), ['fills', 'edge', 'ring', 'long']); assert.deepEqual(ids('ch 511'), [])
})
test('a plain number is a universe or part of a name', () => { assert.deepEqual(ids('12'), ['long']); assert.deepEqual(ids('1'), ['cloud_1', 'fills']); assert.deepEqual(ids('cloud 1'), ['cloud_1']) })
test('nothing that someone types breaks the search', () => { for (const q of ['(', '[', '\\', '.', '..', '*', 'u', 'ch', '1.', '.5']) assert.doesNotThrow(() => ids(q)) })
test('the key of a patch changes with every address and pixel count', () => {
  const key = patchKey({ fixtures: LIGHTS }), other = (i: number, change: Partial<Fixture>) => patchKey({ fixtures: LIGHTS.map((f, k) => k === i ? { ...f, ...change } : f) })
  assert.equal(key, patchKey({ fixtures: LIGHTS.map(f => ({ ...f })) })); for (const change of [{ address: 4 }, { universe: 9 }, { px: 118 }, { id: 'x' }]) assert.notEqual(key, other(2, change)); assert.notEqual(key, patchKey({ fixtures: LIGHTS.toReversed() }))
})
