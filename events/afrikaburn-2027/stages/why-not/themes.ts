// What Why Not can wear. The first theme is the stage as it is. Who is about between the people in each of them is in extras/animal-shapes.ts.
import type { LiveMood, Theme } from '@stage/core'
import { max, min, smooth } from '@stage/lights'
import { THAI } from './letters.ts'
import { DANCERS, ISLAND } from './island.ts'
import { ISAN } from './isan.ts'

// The flag of Thailand: red, white, blue, white, red, the blue twice as wide. As LEDs show it, because its own blue would be nearly dark on a strip.
const RED = [1, .03, .06], WHITE = [1, .93, .86], BLUE = [.05, .12, 1]

/** Every colour becomes red, white or blue, as bright as it was. Red to orange and pink give red, amber to yellow and whatever is pale give white, green to violet give blue. The way from one to the next is short, so that a fade does not stay between two of them. */
function flag(o: number[]) {
  const top = max(o[0], o[1], o[2]), low = min(o[0], o[1], o[2]), by = top - low; if (top <= 0) return
  const [r, g, b] = o, hue = by <= 0 ? 0 : (top === r ? (g - b) / by + 6 : top === g ? (b - r) / by + 2 : (r - g) / by + 4) % 6 * 60
  const pale = 1 - smooth(.42, .58, by / top), blue = smooth(72, 88, hue) * (1 - smooth(288, 304, hue)), gold = smooth(23, 27, hue) * (1 - smooth(72, 88, hue)), white = pale + (1 - pale) * gold, rest = 1 - white
  for (let i = 0; i < 3; i++) o[i] = top * (WHITE[i] * white + rest * (BLUE[i] * blue + RED[i] * (1 - blue)))
}

/** The same sets as in show.ts, in the order that they have there. The names stay, so that a button always does the same. */
const FLAG_MOODS: LiveMood[] = [
  { name: 'Ember', about: 'Red leads: blue in the breaks, red and blue to dance, red and white at the peak', rest: [BLUE, RED, WHITE], play: [RED, BLUE, WHITE], peak: [RED, WHITE, WHITE] },
  { name: 'Ocean', about: 'Blue leads: blue in the breaks, blue and white to dance, blue and red at the peak', rest: [BLUE, BLUE, WHITE], play: [BLUE, WHITE, WHITE], peak: [BLUE, RED, WHITE] },
  { name: 'Dusk', about: 'From blue to red: blue with white in the breaks, blue and red to dance, red and blue at the peak', rest: [BLUE, WHITE, RED], play: [BLUE, RED, WHITE], peak: [RED, BLUE, WHITE] },
  { name: 'Oasis', about: 'White leads: red in the breaks, white and red to dance, white and blue at the peak', rest: [RED, BLUE, WHITE], play: [WHITE, RED, BLUE], peak: [WHITE, BLUE, RED] },
]

export const themes: Theme[] = [
  { name: 'Why Not', about: 'The stage as it is, with cats and bunnies between the people' },
  { name: 'Thai', about: 'A small island with palm trees, the lights, the laser and the tent in the colours of the Thai flag, happy coconuts instead of cats and bunnies, two dancers in the main pyramid, and chairs, rice baskets, bamboo lamps, lanterns and the neon of a temple fair in place of the containers, umbrellas, clouds, flowers and couches. Light data from outside keeps its own colours', paint: flag, moods: FLAG_MOODS, laser: '#2a5aff', letters: THAI, place: ISLAND, without: ['Umbrellas', 'Clouds', 'Stars', 'Flowers', 'Trees', 'Container left', 'Container right', 'Couches'], dancers: DANCERS, textiles: ISAN },
]
