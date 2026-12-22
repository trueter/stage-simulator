import { defineEvent } from '@stage/core';
import { tankwa } from './site/site.ts';
import whyNot from './stages/why-not/stage.ts';

export default defineEvent({
  id: 'afrikaburn-2027',
  title: 'Why Not 2027',
  site: tankwa,
  stages: [
    { stage: whyNot, at: [0, 0], heading: 90 }, // the DJ looks east, into the sunrise
  ],
});
