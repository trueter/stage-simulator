import { defineEvent } from '@stage/core'
import { khaoYai } from './site/site.ts'
import mainStage from './stages/main-stage/stage.ts'

export default defineEvent({
  id: 'playground',
  title: 'Playground',
  site: khaoYai,
  stages: [
    { stage: mainStage, at: [0, 0], heading: 150 }, // our guess: in one photo the sun stands behind the camera on the right, which fits a morning with the audience in the south-east
  ],
})
