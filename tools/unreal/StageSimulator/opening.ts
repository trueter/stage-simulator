// How the stage opens, for the app, as on the stage page. app.ts writes it to Content/Data/opening.json. Which light comes when is in the light programs, see demos.ts.
import { show } from '../../../events/afrikaburn-2027/stages/why-not/show.ts'

export function openingData() { const { long, laser, quick, arrives } = show.opening!; return { long, laser, quick, arrives } }
