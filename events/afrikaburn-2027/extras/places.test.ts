import assert from 'node:assert/strict'
import { test } from 'node:test'
import { places } from './places.ts'

test('every other event under Fun opens as itself, with a look for its stages', async () => {
  for (const place of places) {
    const { event, looks } = await place.load()
    assert.equal(event.id, place.id); for (const { stage } of event.stages) assert.ok(looks?.[stage.id], `${place.id} has no look for ${stage.id}`)
  }
})
