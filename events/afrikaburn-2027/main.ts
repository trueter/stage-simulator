import { compass, mount } from '@stage/viewer'
import event from './event.ts'
import { animals } from './extras/animals.ts'
import { dune } from './extras/dune.ts'
import { fire } from './extras/fire.ts'
import { moop } from './extras/moop.ts'
import { places } from './extras/places.ts'
import { look } from './stages/why-not/look.ts'

mount(event, { looks: { 'why-not': look }, extras: [compass, dune, moop, animals, fire], places })
