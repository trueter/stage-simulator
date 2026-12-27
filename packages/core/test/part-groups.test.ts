import assert from 'node:assert/strict'
import { test } from 'node:test'
import { partGroups } from '../src/part-groups.ts'

const stage = (groups?: Record<string, string[]>) => ({ def: { crowd: () => null, partGroups: groups }, meshes: [{ group: 'Tent' }, { group: 'Booth' }, { group: 'Tent' }], fixtures: [{ group: 'Laser' }] }) as unknown as Parameters<typeof partGroups>[0]

test('every part of a stage is in one group, in the order of its definition', () => {
  assert.deepEqual(partGroups(stage({ Overhead: ['Tent', 'Clouds'], Stage: ['Laser', 'Booth'], Empty: ['Sea'] })), [{ name: 'Overhead', parts: ['Tent'] }, { name: 'Stage', parts: ['Laser', 'Booth'] }, { name: 'Other', parts: ['Crowd'] }])
  assert.deepEqual(partGroups(stage()), [{ name: '', parts: ['Crowd', 'Tent', 'Booth', 'Laser'] }])
})
