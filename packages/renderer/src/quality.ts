// How much work the picture may be. Auto keeps an eye on the speed; the other settings stay as chosen.

export interface Quality {
  /** The most device pixels per CSS pixel. The screen's own number is never exceeded. */
  sharp: number;
  /** Samples per pixel that smooth the edges. */
  samples: number;
  /** Resolution of the glow, compared with the picture. */
  glow: number;
  /** Width of the sun's shadow map. */
  shadow: number;
  /** Share of the people, and of grass, dust, stars and leaves. */
  crowd: number; scenery: number;
  /** The most frames a second, or 0 for as many as the screen shows. */
  fps: number;
}
export const QUALITIES = ['Auto', 'Battery saver', 'Balanced', 'Ultra'] as const;
export type QualityName = typeof QUALITIES[number];
const PLANS: Record<QualityName, Quality> = {
  Auto: { sharp: 2, samples: 4, glow: 1, shadow: 2048, crowd: 1, scenery: 1, fps: 0 },
  'Battery saver': { sharp: 1, samples: 2, glow: .5, shadow: 1024, crowd: .4, scenery: .35, fps: 30 },
  Balanced: { sharp: 1.5, samples: 4, glow: .75, shadow: 2048, crowd: .75, scenery: .7, fps: 0 },
  Ultra: { sharp: 3, samples: 8, glow: 1, shadow: 4096, crowd: 1, scenery: 1, fps: 0 },
};
/** A setting, as far as this device can do it. */
export function qualityFor(name: QualityName, device: { ratio: number; samples: number; texture: number }): Quality {
  const q = PLANS[name]; return { ...q, sharp: Math.min(q.sharp, Math.max(1, device.ratio)), samples: Math.min(q.samples, device.samples), shadow: Math.min(q.shadow, device.texture) };
}

const STEP = .82, SLOW = .027, FAST = .0195, PATIENCE = 5, COOL = 10, LONGEST = 160; // share of the sharpness in one step; seconds a frame; seconds of fast frames before a step up; seconds of rest after a change, and the longest rest

/**
 * Finds the sharpness that a device can keep up with. Feed it the average length of a frame, and how many seconds that average covers.
 * It goes down when frames are slow, but takes that step back if it bought no speed: a phone in Low Power Mode is held at 30 frames a second, however little there is to draw.
 * It goes up again after some seconds of fast frames. If the step up makes frames slow, it goes back and waits twice as long before it tries again, so that it does not swing to and fro.
 */
export function createGovernor(top: number) {
  let sharp = top, before = 0, heldAt = 0, good = 0, rest = 0, wait = COOL, trial = 0;
  return {
    get sharp() { return sharp; },
    /** Another screen, or another setting: starts again from the top. */
    reset(v: number) { top = sharp = v; before = heldAt = good = rest = trial = 0; wait = COOL; },
    step(frame: number, seconds = frame * 50): number {
      rest = Math.max(0, rest - seconds);
      if (before) { // the last step was down: did it help?
        if (frame > before * .92) { sharp = Math.min(top, sharp / STEP); heldAt = frame; } before = good = 0; return sharp;
      }
      if (frame > SLOW) {
        good = 0;
        if (trial > 0) { trial = 0; sharp = Math.max(1, sharp * STEP); wait = Math.min(LONGEST, wait * 2); rest = wait; } // the step up was too much
        else if (sharp > 1 && frame > heldAt * 1.25) { before = frame; sharp = Math.max(1, sharp * STEP); rest = wait; }
        return sharp;
      }
      if (trial > 0) { trial = Math.max(0, trial - seconds); if (!trial) wait = COOL; } // it holds, so the next step may come as soon as the first
      good = frame < FAST ? good + seconds : 0;
      if (sharp < top && good >= PATIENCE && !rest) { sharp = Math.min(top, sharp / STEP); good = 0; rest = wait; trial = wait; heldAt = 0; }
      return sharp;
    },
  };
}
