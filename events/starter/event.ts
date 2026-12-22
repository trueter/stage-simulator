// The smallest event there is. `pnpm new event <name>` copies this folder.
import { defineEvent } from '@stage/core';
import starter from './stages/starter/stage.ts';

export default defineEvent({
  id: 'starter',
  title: 'Starter',
  site: { latitude: 52.52, longitude: 13.4, declination: 23, solarNoon: 13.12, sidereal: 17.5 }, // Berlin in June. sunOn() works out the last three for another place and date
  stages: [
    { stage: starter, at: [0, 0], heading: 270 },
  ],
});
