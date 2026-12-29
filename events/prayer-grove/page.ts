// All that the page of this event needs, for its own main.ts and for the page of Why Not, which can go here.
import type { EventPage } from '@stage/viewer'
import event from './event.ts'
import { flagLights } from './extras/flag-lights.ts'
import { forest } from './extras/forest.ts'
import { playDrums } from './extras/play-drums.ts'
import { look } from './stages/prayer-tree/look.ts'

export default { event, looks: { 'prayer-tree': look }, extras: [forest, flagLights, playDrums] } satisfies EventPage
