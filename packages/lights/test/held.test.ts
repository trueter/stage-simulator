import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { LivePlan, Program } from '@stage/core'
import { createLivePlay } from '@stage/lights'

const none = () => { /* no light */ }, look = (name: string) => ({ name, f: none }), mood = { name: 'One', about: '', rest: [[0, 0, 0]], play: [[0, 0, 0], [0, 0, 0]], peak: [[0, 0, 0]] }
const plan = { safe: { name: 'Safe', f: none }, levels: ['Rest', 'Groove', 'Peak'].map(name => ({ name, about: '', looks: [look(name)] })), moments: [], accents: [], moods: [mood] } as unknown as LivePlan
const start = () => { const live = createLivePlay(plan, [{ name: 'First', f: none } as unknown as Program]); live.begin('First'); live.step(0); return live }

test('a level that a hand picks in Autopilot holds until the music comes to its next part', () => {
  const live = start(); live.hear({ level: 1 }, 1); live.press('level', 2, 2); live.hear({ level: 0 }, 3); assert.equal(live.now.level, 2, 'the hand wins')
  live.nextPart(); live.hear({ level: 0 }, 4); assert.equal(live.now.level, 0)
})
test('without the autopilot a level stays', () => {
  const live = start(); live.follow(false, 0); live.press('level', 2, 1); live.nextPart(); live.hear({ level: 0 }, 2); assert.equal(live.now.level, 2)
})
