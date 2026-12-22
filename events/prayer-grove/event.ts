import { defineEvent } from '@stage/core';
import { clearing } from './site/site.ts';
import prayerTree from './stages/prayer-tree/stage.ts';

export default defineEvent({
  id: 'prayer-grove',
  title: 'Prayer grove',
  site: clearing,
  stages: [
    { stage: prayerTree, at: [0, 0], heading: 180 }, // our guess: the picture looks north
  ],
});
