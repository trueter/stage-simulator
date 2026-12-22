// Tankwa Karoo in late April, at the festival's streets. All distances on the map count from the Why Not stage.
import type { Site } from '@stage/core';
import { skyline } from './mountains.ts';
import { PHOTO } from './roads-data.ts';

export const tankwa: Site = {
  latitude: -32.51, longitude: 19.96,
  declination: 13.8, solarNoon: 12.63, sidereal: 14.42, // for another date: sunOn('2027-04-28', 19.96, 2)
  steepSunrise: true, // by request: about 57 degrees in reality
  skyline,
  streets: { lines: PHOTO, centre: [-380, -380] },
  grass: true,
};
