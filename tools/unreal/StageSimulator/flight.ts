// The demo flight for the app: one day without a cut, as on the stage page. app.ts writes it to Content/Data/flight.json.
import { createFlight, createSky } from '@stage/core'
import type { Theme } from '@stage/core'
import { ALL_IN_TURN, LASER_PATTERNS, paintWeb } from '@stage/lights'
import { laserDefaults } from '@stage/renderer/laser-beams'
import type { LaserSettings } from '@stage/renderer/laser-beams'
import { findStage } from '@tools/events'
import { lightOf } from './laser.ts'
import { HOME } from './places.ts'
import type { Where } from './places.ts'

export async function theFlight(where: Where = HOME) {
  const { event, placement } = await findStage(where.event, where.stage); return createFlight(placement.stage.show!.flight!(createSky(event.site, placement.heading)))
}

/** What a part shows. program: its number among the light demos. A part without a laser is dark there. lights: the colour of the laser in each theme. */
function partOf(program: string, names: string[], themes: readonly Theme[], laser?: Partial<LaserSettings>) {
  const number = names.indexOf(program); if (number < 1) throw new Error(`The app has no light demo "${program}".`)
  if (!laser) return { program: number }
  const { pattern, color, beams, spread, tilt } = { ...laserDefaults(), ...laser }; return { program: number, laser: { pattern: LASER_PATTERNS.indexOf(pattern), lights: themes.map(t => lightOf(paintWeb(color, t))), beams, spread, tilt } }
}
export async function flightData(where: Where = HOME) {
  const { seconds, pace, curves, parts } = await theFlight(where), { placement } = await findStage(where.event, where.stage), { themes = [], programs } = placement.stage.show!, names = [ALL_IN_TURN, ...programs.map(p => p.name)]; return { seconds, pace, curves, parts: parts.map(p => ({ from: p.from, ...partOf(p.program, names, themes, p.cue.laser) })) }
}
