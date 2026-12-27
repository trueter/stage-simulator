// What people can change about all light programs: brightness, speed, the patterns along the wire and those of the sign, in the words and with the limits of the page.
// app.ts writes it to Content/Data/looks.json. demos.ts gets what they chose, with the patterns as numbers in the order of these lists.
import { FLASHES, LIGHT_RANGES, PATTERN_MODES, SIGN_AUTO, SIGN_MODES, STEPS, TEMPO } from '@stage/lights'
import { wordsOf } from '@stage/core'
import { lightList } from '../../bridge/light-list.ts'

/** places: what can have a pattern of its own, in the order of ELightPlace. ways: 1 for clockwise, -1 for the other way, for the two parts of the sign. live: the buttons for playing live, from which strength of the music on it gets the next level, and the names of the light zones. */
export async function looksData() {
  const { built } = await lightList('afrikaburn-2027', 'why-not'), { levels, moments, moods, accents } = built.def.show!.live!, { spirals, poles, both, sign, signParts } = wordsOf(built.def)
  return { places: [spirals, poles, ...signParts], both, sign, wirePatterns: PATTERN_MODES, signPatterns: SIGN_MODES, ways: SIGN_AUTO.map(p => p.dir), ranges: LIGHT_RANGES, flashes: FLASHES,
    live: { tempo: TEMPO, steps: STEPS, zones: built.zones.map(z => z.id), levels: levels.map(({ name, about, looks }) => ({ name, about, looks: looks.map(l => l.name) })), moods: moods.map(({ name, about }) => ({ name, about })), moments: moments.map(({ name, about }) => ({ name, about })), accents: accents.map(({ name, about }) => ({ name, about })) } }
}
