// The other stages that the app can go to, from the buttons under Fun: those of the page, in events/afrikaburn-2027/extras/places.ts.
// Each has its own folder in Content/Data and in StageBuilder/Places, and its own level, see Scripts/level.py. Source/StageSimulator/StagePlace.h reads the list.
import { places } from '../../../events/afrikaburn-2027/extras/places.ts'

/** A stage and its event, by their names in the folder events. */
export interface Where { event: string; stage: string }
export const HOME: Where = { event: 'afrikaburn-2027', stage: 'why-not' }

export interface AppPlace extends Where {
  id: string; name: string; about: string;
  /** Its level, which Scripts/level.py makes. */
  level: string;
  /** The keys 1 to 9 pick no view there, as on the page. */
  drums: boolean;
}
const STAGES: Record<string, string> = { playground: 'main-stage', 'prayer-grove': 'prayer-tree' }
export const PLACES: AppPlace[] = places.map(({ id, name, about }) => {
  const stage = STAGES[id]; if (!stage) throw new Error(`Which stage of the event "${id}" does the app show? Write it into places.ts.`)
  return { id, event: id, stage, name, about, level: `/Game/Show_${levelName(id)}`, drums: id === 'prayer-grove' }
})
/** Names of things in Unreal have no dash. */
export function levelName(id: string) { return id.replace(/\W+/g, '_') }
/** All levels of the app, as Unreal's packaging wants them. app.sh asks for it. */
export const levels = () => ['/Game/Show', ...PLACES.map(({ level }) => level)].join('+')
if (import.meta.main) console.log(levels())
