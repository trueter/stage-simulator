// Other events under Fun. Each is a stage of its own and is loaded only when somebody goes there. The Unreal app has them too, see tools/unreal/StageSimulator/places.ts.
import type { Place } from '@stage/viewer'
import { GROVE, PLAY } from '../stages/why-not/letters.ts'

export const places: Place[] = [
  { id: 'playground', name: 'Playground', letters: PLAY, about: 'A party in the courtyard of a finca in Thailand', load: async () => (await import('../../playground/page.ts')).default },
  { id: 'prayer-grove', name: 'Prayer grove', letters: GROVE, about: 'A tent of prayer flags between trees, with drums that play the lights', load: async () => (await import('../../prayer-grove/page.ts')).default },
]
