// The clock of the demo: where it is, whether it runs, and whether the camera flies along. It knows nothing about the page or the picture.
import type { Flight, FlightPart } from '@stage/core';

export interface Playback {
  readonly on: boolean;
  readonly paused: boolean;
  /** Seconds since the demo began. */
  readonly t: number;
  /** Whether the camera flies along. Only start(), stop() and follow() change it, so whoever looks round on their own keeps their view when they jump in the demo. */
  readonly following: boolean;
  readonly long: number;
  readonly parts: FlightPart[];
  /** Number of the part that plays, and whether it is the last. */
  readonly part: number;
  readonly last: boolean;
  /** Goes on from where it was stopped, or from the beginning after the end. */
  start(following: boolean): void;
  stop(): void;
  pause(v?: boolean): void;
  follow(v?: boolean): void;
  seek(t: number): void;
  /** The next part. There is none after the last one. */
  next(): void;
  previous(): void;
  /** Lets time pass. Returns true when the demo has come to its end. */
  step(dt: number): boolean;
}
/** Going back within this many seconds after a part began goes to the part before; later it starts the same part again. */
const AGAIN = 2;

export function createPlayback({ long, parts }: Pick<Flight, 'long' | 'parts'>): Playback {
  let on = false, paused = false, t = 0, following = false;
  const part = () => Math.max(0, parts.findLastIndex(p => t >= p.from - 1e-6));
  return {
    long, parts,
    get on() { return on; }, get paused() { return paused; }, get t() { return t; }, get following() { return following; }, get part() { return part(); }, get last() { return part() === parts.length - 1; },
    start(v) { if (t >= long - .1) t = 0; on = true; paused = false; following = v; },
    stop() { on = paused = following = false; },
    pause(v = !paused) { paused = on && v; },
    follow(v = !following) { following = on && v; },
    seek(v) { t = Math.min(long, Math.max(0, v)); },
    next() { const i = part(); if (i < parts.length - 1) t = parts[i + 1].from; },
    previous() { const i = part(); t = parts[t - parts[i].from < AGAIN ? Math.max(0, i - 1) : i].from; },
    step(dt) { if (!on || paused) return false; t = Math.min(long, t + dt); return t >= long; },
  };
}
