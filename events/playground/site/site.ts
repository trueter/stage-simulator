// The hills near Khao Yai in Thailand. The date is a guess: the group plans the party around the turn of the year, but has not named a day to us. Which way the courtyard faces is a guess as well.
import { sunOn } from '@stage/core'
import type { Point2, Range, Site } from '@stage/core'

const LONGITUDE = 101.4
/** Low wooded hills, as [compass degrees, degrees above the horizon]. */
const hills = (haze: number, height: number, swing: number, seed: number, leafy = 0): Range => [haze, Array.from({ length: 181 }, (_, i): Point2 => { const a = i / 180 * 2 * Math.PI; return [i * 2, Math.max(.4, height + swing * (.6 * Math.sin(a * 2 + seed) + .4 * Math.sin(a * 5 + seed * 3)) + leafy * (Math.sin(i * 2.4 + seed) + .7 * Math.sin(i * 5.1 + seed)))] })]

export const khaoYai: Site = {
  latitude: 14.5, longitude: LONGITUDE, ...sunOn('2027-01-15', LONGITUDE, 7),
  opens: 18.15, grass: true,
  skyline: () => [hills(.75, 4.6, 2.2, 1), hills(.45, 3.4, 1.6, 4), hills(.12, 3.2, .8, 2, .35)],
}
