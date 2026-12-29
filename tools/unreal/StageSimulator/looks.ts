// What people can change about all light programs: brightness, speed, the patterns along the wire and those of the sign, in the words and with the limits of the page.
// app.ts writes it to Content/Data/looks.json. demos.ts gets what they chose, with the patterns as numbers in the order of these lists.
import { FLASHES, LASER_COLORS, LIGHT_RANGES, PATTERN_MODES, SIGN_AUTO, SIGN_MODES, STEPS, TEMPO } from '@stage/lights'
import { standsOf, wordsOf } from '@stage/core'
import { laserDefaults } from '@stage/renderer/laser-beams'
import type { Letters, View } from '@stage/core'
import { DUNE } from '../../../events/afrikaburn-2027/stages/why-not/letters.ts'
import { ABOUT } from '../../../events/afrikaburn-2027/extras/dune.ts'
import { lightList } from '../../bridge/light-list.ts'
import { HOME } from './places.ts'
import type { Where } from './places.ts'

/** How a button under Fun is written: a picture from iconFiles in app.ts, 24 high and so wide, or nothing. */
export const picture = (name: string) => `letters-${name.toLowerCase()}`
const buttonOf = (name: string, letters?: Letters) => ({ picture: letters ? picture(name) : '', wide: letters?.wide ?? 0 })
const viewFrom = ({ at, look, fov }: View) => ({ at, look, fov })

/** isles, high and dancers: where the stage stands in a theme, see Island in packages/core/src/types.ts, who dances on a podium, what people walk round there (stands: x, z and how far it reaches), and which parts of the stage are not there with it (without). dune: the joke beside them. places: what can have a pattern of its own, in the order of ELightPlace, and has: which of them this stage has. ways: 1 for clockwise, -1 for the other way, for the two parts of the sign. live: the buttons for playing live, from which strength of the music on it gets the next level, and the names of the light zones. themes: what the stage can wear, with what each set of colours is then, and which colour of the laser goes with it. */
export async function looksData(where: Where = HOME) {
  const { built } = await lightList(where.event, where.stage), { levels = [], moments = [], moods = [], accents = [] } = built.def.show!.live ?? {}, themes = built.def.show!.themes ?? [], { spirals, poles, both, sign, signParts } = wordsOf(built.def)
  const { fixtures } = built, isSign = fixtures.some(f => f.sign), has = [fixtures.some(f => f.spiral), fixtures.some(f => f.role === 'pole'), isSign, isSign] // as the page asks before it shows the buttons
  return { places: [spirals, poles, ...signParts], has, both, sign, wirePatterns: PATTERN_MODES, signPatterns: SIGN_MODES, ways: SIGN_AUTO.map(p => p.dir), ranges: LIGHT_RANGES, flashes: FLASHES, themes: themes.map(t => ({ name: t.name, about: `${t.about}.`, moods: (t.moods ?? moods).map(m => m.about), laser: LASER_COLORS.findIndex(([c]) => c === (t.laser ?? laserDefaults().color)), isles: t.place?.isles ?? [], high: t.place ? viewFrom(t.place.high) : null, dancers: t.dancers ?? [], stands: standsOf(t.place?.crafts ?? {}).map(p => p.map(v => +v.toFixed(3))), without: t.without ?? [], ...buttonOf(t.name, t.letters) })),
    dune: { name: 'Dune', about: `${ABOUT}.`, ...buttonOf('Dune', DUNE) },
    live: { tempo: TEMPO, steps: STEPS, zones: built.zones.map(z => z.id), levels: levels.map(({ name, about, looks }) => ({ name, about, looks: looks.map(l => l.name) })), moods: moods.map(({ name, about }) => ({ name, about })), moments: moments.map(({ name, about }) => ({ name, about })), accents: accents.map(({ name, about }) => ({ name, about })) } }
}
