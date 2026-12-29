import { test } from 'node:test'
import assert from 'node:assert/strict'
import { crowd } from '@stage/renderer/crowd'
import { buildStage, createFlight, createSky } from '@stage/core'
import event from '../../event.ts'

test('people dance on the carpets, and leave the DJ in sight', () => {
  const placement = event.stages.find(p => p.stage.id === 'why-not')!, stage = buildStage(placement.stage)
  const people = crowd(createFlight(placement.stage.show!.flight!(createSky(event.site, placement.heading))).low()); people.stage(stage, placement.stage.crowd!(stage), () => {})
  const floor = people.spots().filter(s => s.kind === 'floor'), front = floor.filter(s => Math.abs(s.x) < 2.7 && s.z > 2.65 && s.z < 5.65) // the large carpet
  assert.ok(front.length >= 20, `${front.length} places on the large carpet`); assert.ok(front.some(s => s.x < -.4 && s.x > -1) && front.some(s => s.x > .4 && s.x < 1), 'also near the middle')
  assert.ok(floor.every(s => Math.abs(s.x) > .4), 'nobody dances between the DJ and the view Crowd')
})
