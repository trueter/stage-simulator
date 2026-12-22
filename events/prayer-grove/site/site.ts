// A clearing in a wood. The real place and month are not known yet, so this is Berlin in June; sunOn() in @stage/core works out the sun for another place and date.
import type { Point2, Range, Site } from '@stage/core';

/** The tops of the trees round the clearing, as [compass degrees, degrees above the horizon]. */
const treetops = (haze: number, height: number, seed: number): Range => [haze, Array.from({ length: 181 }, (_, i): Point2 => [i * 2, height + 1.1 * Math.sin(i * 2.4 + seed) + .8 * Math.sin(i * 5.1 + seed * 2) + .7 * Math.sin(i / 180 * 2 * Math.PI * 3 + seed)])];

export const clearing: Site = {
  latitude: 52.52, longitude: 13.4,
  declination: 23, solarNoon: 13.12, sidereal: 17.5,
  opens: .5,
  skyline: () => [treetops(.35, 8.5, 1), treetops(.1, 7, 4)],
};
