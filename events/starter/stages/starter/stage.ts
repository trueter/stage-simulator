// The smallest stage there is: one box with one LED strip. `pnpm new stage <event> <name>` copies this folder.
// Metres, y up, x to the right as the audience sees it, z towards the audience.
import { box, defineStage, at, V } from '@stage/core';

export default defineStage({
  id: 'starter',
  title: 'Starter',
  // Sliders in Setup: key, label, default, smallest, largest, step, where the number comes from
  sizes: [
    ['width', 'Box width', 4, 1, 12, .1, 'our guess'],
    ['height', 'Box height', 1, .3, 3, .05, 'our guess'],
  ],
  zones: [{ id: 'front' }], // which part of the stage a light shines on: at most eight
  paint: { box: 0x8a5a3c }, // colour of each material
  pixelsPerMetre: 60,

  build({ prop, line }, { width, height }) {
    prop('box', { group: 'Box', material: 'box', shape: box(width, height, 2), at: at(0, height / 2, 0) });
    line('edge', { label: 'Front edge', group: 'Lights', role: 'edge', zone: 'front', color: 0xff8a2b, path: [V(-width / 2, height, 1.02), V(width / 2, height, 1.02)] });
  },

  views: {
    Front: { at: [0, 1.7, 9], look: [0, 1.2, 0], fov: 50 },
    Side: { at: [7, 2.2, 6], look: [0, .8, 0], fov: 46 },
  },
});
