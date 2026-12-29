// All that the page of this event needs, for its own main.ts and for the page of Why Not, which can go here.
import type { EventPage } from '@stage/viewer'
import event from './event.ts'
import { smokeRings } from './extras/smoke-rings.ts'
import { trees } from './extras/trees.ts'
import { look } from './stages/main-stage/look.ts'

export default { event, looks: { 'main-stage': look }, extras: [trees, smokeRings] } satisfies EventPage
