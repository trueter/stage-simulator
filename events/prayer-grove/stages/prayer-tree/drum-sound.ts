// How a drum sounds, and what its beat does to the light. The page and the Unreal app both take it from here, so nothing is imported.

/** The note of each drum, in hertz: a minor scale, the lowest on the big drums in front. */
export const NOTES = [146.8, 293.7, 110, 164.8, 349.2, 220]
/** A soft metal tone: the note, its octave and the fifth above. How many times the note, how loud, and for how many seconds. */
export const RINGS: [number, number, number][] = [[1, .32, 2.6], [2, .13, 1.7], [3, .06, .9]]
/** The colour of the ring of light that a beat sends out: a little paler than the drum. */
export const struck = (color: number[]) => color.map(c => .12 + .88 * c)
