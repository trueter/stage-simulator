import { mount } from '@stage/viewer'
import event from './event.ts'
import { smokeRings } from './extras/smoke-rings.ts'
import { trees } from './extras/trees.ts'
import { look } from './stages/main-stage/look.ts'

mount(event, { looks: { 'main-stage': look }, extras: [trees, smokeRings] })
