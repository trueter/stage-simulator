import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSky, sunOn } from '../src/index.ts';

const near = (a: number, b: number, by: number) => assert.ok(Math.abs(a - b) < by, `${a} is not near ${b}`);
test('sunOn finds the sun for a date and place', () => { const s = sunOn('2027-04-28', 19.96, 2); near(s.declination, 14.1, .2); near(s.solarNoon, 12.63, .02); });
test('on the equator at equinox, day and night are twelve hours', () => {
  const sky = createSky({ latitude: 0, longitude: 0, declination: 0, solarNoon: 12, sidereal: 0 }, 90); near(sky.sunup % 24, 6, .3); near(sky.sundown, 18, .3);
});
test('the evening ends when the sun is low enough, or at midnight by the sun', () => {
  const sky = createSky({ latitude: 52.52, longitude: 13.4, declination: 23, solarNoon: 13, sidereal: 0 }); near(sky.sunAt(sky.evening(-6)).alt, -6, .1); near(sky.evening(-40), 25, .02);
});
